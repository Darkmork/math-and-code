import { expect, it } from 'vitest';
import * as generator from './paes-generator.mjs';
import { createHash } from 'node:crypto';

const modes = ['ida', 'vuelta', 'saldo', 'meta', 'cambio'];
const sample = {
  familyId: 'familia-test', version: 1, prueba: 'M1', eje: 'numeros',
  habilidad: 'resolver_problemas', content: 'Porcentaje', dificultad: 2,
  unit: 'Comparación porcentual', cognitiveDemand: 'Comparar porcentajes de una misma base',
  representations: ['texto'], modes,
  generate(mode, rng) {
    const n = rng.int(20, 200);
    return {
      params: { n }, stem: `Calcula el doble de ${n}.`, structure: mode,
      answer: String(n * 2), resolution: `El doble es ${n} + ${n}.`,
      distractors: [1, 2, 3].map(offset => ({ text: String(n + offset), errorId: 'suma-' + offset, rationale: 'Suma ' + offset })),
    };
  },
  verifyVisible({ stem, options }) {
    const n = Number(stem.match(/(\d+)\./u)[1]);
    return { decision: 'proved', evidence: 'Suma de dos sumandos iguales.', derivedKeys: options.filter(o => Number(o.text) === n+n).map(o => o.key) };
  },
};
const families = Array.from({ length: 20 }, (_, i) => ({
  ...sample, familyId: 'test-' + i, prueba: i < 10 ? 'M1' : 'M2',
}));
const first = () => generator.createPlan(families, 'semilla').forms[0].slots[0];
const familyFor = slot => families.find(f => f.familyId === slot.familyId);

it('draws inclusive SHA-256 words from the documented independent stream', () => {
  const context = ['semilla', 'forma', 'cupo', 'familia', 1, 'modo', 0, 'params'];
  const rng = generator.createRng(...context);
  for (let counter = 0; counter < 4; counter++) {
    const expected = createHash('sha256').update(JSON.stringify([2, ...context, counter])).digest().readUInt32BE(0);
    expect(rng.int(0, 2 ** 32 - 1)).toBe(expected);
  }
  expect(rng.int(1, 1)).toBe(1);
  expect(() => rng.int(8, 2)).toThrow();
});
it('fixes five forms, one unique mode per family, and all 100 slot and item identities', () => {
  const plan = generator.createPlan(families, 'semilla');
  const slots = plan.forms.flatMap(f => f.slots);
  expect(plan.forms).toHaveLength(5);
  expect(new Set(slots.map(s => s.itemId)).size).toBe(100);
  expect(new Set(slots.map(s => s.slotId)).size).toBe(100);
  for (const form of plan.forms) {
    expect(new Set(form.slots.map(s => s.familyId)).size).toBe(20);
    expect(form.slots.filter(s => s.prueba === 'M1')).toHaveLength(10);
    for (const key of 'ABCD') expect(form.slots.filter(s => s.claveObjetivo === key)).toHaveLength(5);
  }
  for (const f of families) expect(new Set(slots.filter(s => s.familyId === f.familyId).map(s => s.mode))).toEqual(new Set(modes));
  expect(generator.createPlan(families.toReversed(), 'semilla')).toEqual(plan);
  expect(() => generator.createPlan([...families.slice(1), families[1]], 'semilla')).toThrow();
  expect(() => generator.createPlan([{ ...families[0], modes: Array(5).fill('misma') }, ...families.slice(1)], 'semilla')).toThrow();
});
it('shuffles five answers of each letter in a reproducible stream per seed and form', () => {
  const sequences = new Set();
  for (const seed of ['sur', 'norte', 'oeste', 'este']) {
    const plan = generator.createPlan(families, seed);
    expect(generator.createPlan(families.toReversed(), seed)).toEqual(plan);
    for (const form of plan.forms) {
      const sequence = form.slots.map(s => s.claveObjetivo).join('');
      for (const key of 'ABCD') expect([...sequence].filter(k => k === key)).toHaveLength(5);
      expect(sequence).not.toBe(sequence.slice(0, 4).repeat(5));
      sequences.add(sequence);
    }
  }
  expect(sequences.size).toBe(20);
});
it('places the independently reconstructed key and preserves reproducible distractor lineage in DRAFT', () => {
  const slot = first();
  const family = familyFor(slot);
  const result = generator.generateSlot(slot, family, 'semilla');
  const repeated = generator.generateSlot(slot, family, 'semilla');
  const { record, trace } = result;
  expect(record.status).toBe('DRAFT');
  expect(record.history.map(e => e.to)).toEqual(['BRIEF', 'DRAFT']);
  expect(record.reviews).toEqual({});
  expect(record.correctKey).toBe(slot.claveObjetivo);
  expect(family.verifyVisible(record).derivedKeys).toEqual([record.correctKey]);
  expect(record.options).toEqual(repeated.record.options);
  expect(trace).toEqual(repeated.trace);
  for (const { key, rationale } of record.distractors) {
    const offset = Number(rationale.split(' ').at(-1));
    expect(trace.optionErrorIds[key]).toBe('suma-' + offset);
    expect(record.options.find(o => o.key === key).text).toBe(String(trace.params.n + offset));
  }
});
it('blocks equivalent distractors, missing visible proof and wrong reconstructed keys', () => {
  const slot = first();
  const family = familyFor(slot);
  const colliding = { ...family, generate(mode, rng) {
    const draw = family.generate(mode, rng);
    draw.distractors[1].text = draw.distractors[0].text + '/1';
    return draw;
  } };
  expect(() => generator.generateSlot(slot, colliding, 'semilla')).toThrow(/equivalent/u);
  for (const decision of ['invalid', 'undetermined', 'proved']) {
    const faulty = { ...family, verifyVisible: () => ({ decision, derivedKeys: ['E'], evidence: 'sin prueba' }) };
    expect(() => generator.generateSlot(slot, faulty, 'semilla')).toThrow(/verificación visible/u);
  }
});
it('rejects incomplete delivery, duplicate identities, or a result assigned to another slot', () => {
  const plan = generator.createPlan(families, 'semilla');
  const entries = plan.forms.flatMap(f => f.slots.map(s => ({ itemId: s.itemId, slotId: s.slotId, familyId: s.familyId })));
  expect(() => generator.verifyCoverage(plan, entries)).not.toThrow();
  expect(() => generator.verifyCoverage(plan, entries.slice(1))).toThrow();
  expect(() => generator.verifyCoverage(plan, [...entries.slice(1), entries[1]])).toThrow();
  expect(() => generator.verifyCoverage(plan, [{ ...entries[0], itemId: entries[1].itemId }, ...entries.slice(1)])).toThrow();
});

it('retries an inadmissible parameter draw reported by the family pack', () => {
  const slot = first();
  const base = familyFor(slot);
  let attempts = 0;
  const family = { ...base, generate(mode, rng) {
    if (attempts++ === 0) return { rejected: true, reason: 'condición de dominio' };
    return base.generate(mode, rng);
  } };
  expect(generator.generateSlot(slot, family, 'semilla').trace.attempt).toBe(1);
});
