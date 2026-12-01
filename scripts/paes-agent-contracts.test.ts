import { existsSync, readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';

const agentRoot = new URL('../paes-agents/', import.meta.url);
const markdown = new MarkdownIt();
const roles = [
  'coordinator', 'vault-curator', 'source-researcher', 'curriculum-planner',
  'm1-author', 'm2-author', 'math-validator', 'language-reviewer',
  'originality-auditor', 'difficulty-calibrator', 'exam-assembler', 'integral-reviewer',
];
const requiredSections = [
  'Objetivo', 'Entradas autorizadas', 'Salida JSON',
  'Criterios de aceptación y rechazo', 'Acciones prohibidas', 'Escalamiento',
];

function readContract(path: string) {
  const url = new URL(path, agentRoot);
  expect(existsSync(url), `Missing PAES contract: ${path}`).toBe(true);
  const source = readFileSync(url, 'utf8');
  return { source, tokens: markdown.parse(source, {}) };
}

function readSchema(tokens: ReturnType<MarkdownIt['parse']>) {
  const fences = tokens.filter(token => token.type === 'fence' && token.info.trim() === 'json');
  expect(fences).toHaveLength(1);
  return JSON.parse(fences[0].content);
}

function verifyReferences(value: unknown, commonSchema: unknown) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (key !== '$ref') {
      verifyReferences(child, commonSchema);
      continue;
    }
    const [file, pointer = ''] = child.split('#');
    const root = file ? JSON.parse(readFileSync(new URL(file, agentRoot), 'utf8')) : commonSchema;
    const target = pointer.split('/').slice(1).reduce((node, segment) => node?.[segment], root);
    expect(target, `Unresolved PAES schema reference: ${child}`).toBeDefined();
  }
}

describe('PAES editorial contracts', () => {
  it('declares one shared JSON response envelope with the editorial verdicts', () => {
    const schema = readSchema(readContract('README.md').tokens);
    expect(schema.required).toEqual(['role', 'verdict', 'findings', 'result']);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.$defs.role.enum).toEqual(roles);

    const itemSchema = JSON.parse(readFileSync(new URL('schemas/item.schema.json', agentRoot), 'utf8'));
    expect(schema.properties.verdict.enum).toEqual(itemSchema.$defs.review.properties.verdict.enum);
    verifyReferences(schema, schema);
  });

  it('accepts coordinator handoffs to other registered roles', () => {
    const schema = readSchema(readContract('README.md').tokens);
    const coordinator = readSchema(readContract('prompts/coordinator.md').tokens);
    const schemaBase = 'https://paes.invalid/';
    schema.$id = new URL('agent-envelope.schema.json', schemaBase).href;
    schema.properties.role.const = 'coordinator';
    schema.properties.result.anyOf = [coordinator, { type: 'null' }];

    const ajv = new Ajv2020({ strictTypes: false, validateFormats: false });
    for (const path of ['schemas/item.schema.json', 'schemas/source.schema.json']) {
      const registered = JSON.parse(readFileSync(new URL(path, agentRoot), 'utf8'));
      ajv.addSchema(registered, new URL(path, schemaBase).href);
    }
    const validate = ajv.compile(schema);
    const response = {
      role: 'coordinator',
      verdict: 'pass',
      findings: [],
      result: {
        batchId: 'pilot-20',
        itemId: 'M1-NUM-000001',
        slotId: 'M1-01',
        familyId: 'porcentajes-comparacion-01',
        base: null,
        transition: null,
        assignments: [
          { role: 'curriculum-planner', actor: 'planner-1' },
          { role: 'source-researcher', actor: 'researcher-1' },
        ],
      },
    };

    expect(validate(response), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...response, role: 'source-researcher' })).toBe(false);
    expect(validate({
      ...response,
      result: { ...response.result, assignments: [{ role: 'unknown-role', actor: 'unknown-1' }] },
    })).toBe(false);
  });

  it('propagates pilot slot and family lineage through coordinator and curriculum brief', () => {
    const itemSchema = JSON.parse(readFileSync(new URL('schemas/item.schema.json', agentRoot), 'utf8'));
    expect(itemSchema.properties.slotId).toBeDefined();
    expect(itemSchema.properties.familyId).toBeDefined();

    const coordinator = readSchema(readContract('prompts/coordinator.md').tokens);
    expect(coordinator.required).toEqual(expect.arrayContaining(['slotId', 'familyId']));
    expect(coordinator.properties.slotId.$ref).toMatch(/item\.schema\.json.*slotId/);
    expect(coordinator.properties.familyId.$ref).toMatch(/item\.schema\.json.*familyId/);

    const planner = readSchema(readContract('prompts/curriculum-planner.md').tokens);
    expect(planner.properties.fields.required).toEqual(expect.arrayContaining(['slotId', 'familyId']));
    expect(planner.properties.fields.properties.slotId.$ref).toMatch(/item\.schema\.json.*slotId/);
    expect(planner.properties.fields.properties.familyId.$ref).toMatch(/item\.schema\.json.*familyId/);
  });

  it.each(roles)('%s defines a focused role with a resolvable JSON result schema', role => {
    const { source, tokens } = readContract(`prompts/${role}.md`);
    const headings = tokens.flatMap((token, index) => token.type === 'heading_open' && token.tag === 'h2'
      ? [{ title: tokens[index + 1].content, firstBodyToken: tokens[index + 3] }]
      : []);
    for (const section of requiredSections) {
      const matching = headings.filter(heading => heading.title === section);
      expect(matching, `Expected one ${section} section`).toHaveLength(1);
      expect(matching[0].firstBodyToken?.type, `Empty ${section} section`).toBeDefined();
      expect(matching[0].firstBodyToken?.type, `Empty ${section} section`).not.toBe('heading_open');
    }
    expect(source).toContain('../README.md');

    const result = readSchema(tokens);
    expect(result.type ?? result.$ref).toBeTruthy();
    verifyReferences(result, readSchema(readContract('README.md').tokens));
  });

  it('limits reviewer proposals to the review fields owned by each role', () => {
    const ownedReviews = {
      'math-validator': ['math'],
      'language-reviewer': ['language'],
      'originality-auditor': ['rights', 'duplicates'],
      'integral-reviewer': ['math', 'language', 'rights', 'duplicates'],
    };
    for (const [role, fields] of Object.entries(ownedReviews)) {
      const result = readSchema(readContract(`prompts/${role}.md`).tokens);
      const reviews = result.properties.fields.properties.reviews;
      expect(Object.keys(reviews.properties)).toEqual(fields);
      expect(reviews.required).toEqual(fields);
      expect(reviews.additionalProperties).toBe(false);
    }
  });

  it('requires gstack /browse for all source research on the web', () => {
    const { source } = readContract('prompts/source-researcher.md');
    expect(source).toMatch(/exclusivamente gstack `\/browse`/u);
  });
});
