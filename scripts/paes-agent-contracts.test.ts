import { existsSync, readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';

const agentRoot = new URL('../paes-agents/', import.meta.url);
const markdown = new MarkdownIt();
const roles = [
  'coordinator', 'vault-curator', 'source-researcher', 'curriculum-planner',
  'm1-author', 'm2-author', 'math-validator', 'language-reviewer',
  'originality-auditor', 'difficulty-calibrator', 'exam-assembler',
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
    expect(schema.properties.role.enum).toEqual(roles);

    const itemSchema = JSON.parse(readFileSync(new URL('schemas/item.schema.json', agentRoot), 'utf8'));
    expect(schema.properties.verdict.enum).toEqual(itemSchema.$defs.review.properties.verdict.enum);
    verifyReferences(schema, schema);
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
