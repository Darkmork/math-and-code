import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseItemNote } from './paes-obsidian-item.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import { findDuplicates, runItemValidation, validateAnswerUniqueness, validateDistractors } from './paes-item-validation.mjs';

const template = fileURLToPath(new URL('../paes-agents/templates/item.md', import.meta.url));
const item = parseItemNote(readFileSync(template, 'utf8'), dirname(template));
function options(...texts: string[]) {
  return texts.map((text, index) => ({ key: 'ABCDE'[index], text }));
}
const sample = {
  ...item,
  itemId: 'M1-PANTALLA',
  author: 'autora',
  stem: '¿Cuántas fichas verdes guarda Ana en la bolsa de fichas que llevará mañana a la feria del colegio?',
  data: 'Ana guarda 12 fichas verdes y 7 fichas rojas.',
  options: options('12', '7', '5', '19'),
};

it('blocks two equal distractors even when neither is keyed correct', () => {
  const result = validateAnswerUniqueness({ ...sample, options: options('verdes', 'dos  rojas', 'dos rojas ', 'azules') });
  expect(result.valid).toBe(false);
  expect(result.errors.join(' ')).toMatch(/B.*C/);
});

it.each([
  ['1/2', '50%'], ['$\\frac{1}{2}$', '$0{,}5$'], ['0,1 + 0,2', '0.3'],
  ['(8 − 2) ÷ 12', '0,5'], ['2+3×4', '14'], ['1/3', '2/6'],
  ['$(1{,}2+3)$', '4.2'], ['$(\\frac{1,2}{0,4}+1)$', '4'],
])('rejects two representations of the same value: %s and %s', (first, second) => {
  const result = validateAnswerUniqueness({ ...sample, options: options(first, '9', second, '8') });
  expect(result.valid).toBe(false);
  expect(result.errors.join(' ')).toMatch(/A.*C/);
});

it('keeps distinct exact decimals and case-sensitive symbols separate', () => {
  expect(validateAnswerUniqueness({ ...sample, options: options('9007199254740992', '9007199254740993', '$a$', '$A$') }))
    .toMatchObject({ valid: true, uncheckedOptionKeys: ['C', 'D'] });
});

it('leaves unsupported and undefined forms for independent review', () => {
  const result = runItemValidation({ ...sample, options: options('Math.sqrt(9)', '3', '1/0', '2 cm') }, []);
  expect(result).toMatchObject({ status: 'needs_review', errors: [], uncheckedOptionKeys: ['A', 'C', 'D'] });
});

it('leaves the ambiguous Chilean thousands separator in 1.000 for independent review', () => {
  expect(runItemValidation({ ...sample, options: options('1.000', '1', '0,001', '1000') }, []))
    .toMatchObject({ status: 'needs_review', errors: [], uncheckedOptionKeys: ['A'] });
});

it.each([['$(0,1)$', '10%'], ['(-2,5)', '-5/2'], ['(1,2+3)', '4.2']])(
  'sends the ambiguous parenthesized pair %s to review', (pair, number) => {
    expect(runItemValidation({ ...sample, options: options(pair, number, '2', '3') }, []))
      .toMatchObject({ status: 'needs_review', errors: [], uncheckedOptionKeys: ['A'] });
  },
);

it('rejects a missing key and incomplete alternatives without crashing', () => {
  expect(runItemValidation({ ...sample, options: undefined }, []).status).toBe('blocked');
  expect(validateAnswerUniqueness({ ...sample, correctKey: 'E' }).valid).toBe(false);
  expect(validateAnswerUniqueness({ ...sample, options: options('12') }).valid).toBe(false);
});

it('requires one nonblank explanation for each incorrect key including E', () => {
  const five = { ...sample, format: { type: 'data_sufficiency', optionCount: 5 }, options: options('1', '2', '3', '4', '5') };
  expect(validateDistractors(five).valid).toBe(false);
  expect(validateDistractors({ ...five, distractors: [...five.distractors, { key: 'E', rationale: ' ' }] }).valid).toBe(false);
  expect(validateDistractors({ ...five, distractors: [...five.distractors, { key: 'E', rationale: 'Invierte los datos.' }] }).valid).toBe(true);
});

describe('local corpus screening', () => {
  it('identifies a normalized exact prompt, includes data, and excludes the same item lineage', () => {
    const exact = { ...sample, itemId: 'exact', stem: sample.stem.toUpperCase().replace('CUÁNTAS', 'CUANTAS').replaceAll(' ', '  ') };
    const dataVariant = { ...exact, itemId: 'variant', data: 'Ahora Ana guarda 18 fichas.' };
    const matches = findDuplicates(sample, [sample, exact, dataVariant]);
    expect(matches).toEqual(expect.arrayContaining([expect.objectContaining({ itemId: 'exact', reasons: expect.arrayContaining(['exact_text']) })]));
    expect(matches.some(match => match.itemId === sample.itemId)).toBe(false);
    expect(matches.find(match => match.itemId === 'variant')?.reasons ?? []).not.toContain('exact_text');
  });

  it('flags a small wording change for comparison without issuing a rights verdict', () => {
    const near = { ...sample, itemId: 'near', stem: sample.stem.replace('mañana', 'hoy') };
    const report = runItemValidation(sample, [near]);
    expect(report.status).toBe('needs_review');
    expect(report.errors).toEqual([]);
    expect(report.duplicateMatches[0]).toMatchObject({ itemId: 'near', reasons: expect.arrayContaining(['near_text']) });
  });

  it('flags reused quantities in a shared context despite a rewrite; unrelated shared numbers alone stay clear', () => {
    const rewritten = { ...sample, itemId: 'rewrite', stem: 'En la feria, Ana cuenta sus fichas. Determina el total.', data: 'Fichas rojas: 7. Fichas verdes: 12.' };
    const unrelated = { ...sample, itemId: 'other', stem: 'Un triángulo rectángulo tiene catetos de 7 y 12 metros. Determine la hipotenusa.', data: undefined };
    const report = runItemValidation(sample, [rewritten, unrelated]);
    expect(report.status).toBe('needs_review');
    expect(report.duplicateMatches).toHaveLength(1);
    expect(report.duplicateMatches[0]).toMatchObject({ itemId: 'rewrite', reasons: expect.arrayContaining(['numeric_context']) });
    expect(runItemValidation(sample, [unrelated])).toMatchObject({ status: 'clear', errors: [], duplicateMatches: [] });
  });

  it('identifies a reused question structure after all quantities change', () => {
    const changed = { ...sample, itemId: 'new-values', data: 'Ana guarda 81 fichas verdes y 29 fichas rojas.' };
    expect(runItemValidation(sample, [changed])).toMatchObject({
      status: 'needs_review', duplicateMatches: [{ reasons: expect.arrayContaining(['numeric_template']) }],
    });
  });

  it('flags a short question template even when its only quantity changes', () => {
    const first = { ...sample, stem: 'Representa 25%.', data: undefined };
    const second = { ...first, itemId: 'other-percent', stem: 'Representa 75%.' };
    expect(runItemValidation(first, [second])).toMatchObject({
      status: 'needs_review', duplicateMatches: [{ itemId: 'other-percent', reasons: ['numeric_template'] }],
    });
  });
});

it('blocks editorial progression with two equivalent answers even if every independent reviewer recorded pass', () => {
  const request = { actor: 'coordinadora', reason: 'Cierre de revisión.', at: '2026-11-30T11:30:00Z' };
  const twoAnswers = { ...sample, options: options('50%', '0,5', '0,25', '0,75') };
  const brief = transitionItem(twoAnswers, { ...request, to: 'BRIEF' });
  const draft = transitionItem(brief, { ...request, to: 'DRAFT' });
  const submitted = transitionItem(draft, { ...request, to: 'PARALLEL_REVIEW' });
  const reviews = Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [role, {
    reviewer: role, verdict: 'pass', evidence: 'Revisión completada.',
  }]));
  expect(() => transitionItem({ ...submitted, reviews }, { ...request, to: 'PROVISIONALLY_CALIBRATED' })).toThrow(/A.*B/);
  expect(runItemValidation(twoAnswers, []).status).toBe('blocked');
});
