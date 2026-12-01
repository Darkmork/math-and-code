import { expect, it } from 'vitest';
import curriculum from '../paes-agents/curriculum/m1-admision-2027.json';

import { families } from '../paes-agents/families/m1.mjs';

function sequence(seed: number) {
  let state = seed;
  return {
    int(lo: number, hi: number) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return lo + Math.floor((state / 4294967296) * (hi - lo + 1));
    },
  };
}

it('provides ten distinct M1 families aligned with all four axes and five tasks each', () => {
  expect(families).toHaveLength(10);
  expect(new Set(families.map((f) => f.familyId)).size).toBe(10);
  expect(new Set(families.map((f) => f.eje))).toEqual(new Set(curriculum.axes));
  for (const f of families) {
    expect(f.prueba).toBe('M1');
    expect(f.version).toBe(2);
    expect(curriculum.contents[f.eje as keyof typeof curriculum.contents]).toContain(f.content);
    expect(curriculum.skills).toContain(f.habilidad);
    expect(new Set(f.modes).size).toBe(5);
  }
});

it('reconstructs shuffled alternatives for every task across independent draws and refuses damaged questions', () => {
  expect(families).toHaveLength(10);
  for (const f of families) {
    const structures = new Set();
    for (const mode of f.modes) {
      const seen = new Set();
      for (let seed = 0; seed < 24; seed++) {
        const rng = sequence(Math.imul(seed + 1, 98765));
        let item;
        for (let attempt = 0; attempt < 32; attempt++) {
          item = f.generate(mode, rng);
          if (!item.rejected) break;
        }
        expect(item.rejected, f.familyId + '/' + mode).toBeFalsy();
        seen.add(item.stem);
        structures.add(item.structure);
        expect(item.distractors).toHaveLength(3);
        const values = item.distractors.map((d) => d.text);
        values.splice(seed % 4, 0, item.answer);
        expect(new Set(values).size).toBe(4);
        const options = values.map((text, i) => ({ key: 'ABCD'[i], text }));
        const visible = { stem: item.stem, options };
        const proof = f.verifyVisible(visible);
        expect(proof, f.familyId + '/' + mode).toMatchObject({
          decision: 'proved',
          derivedKeys: ['ABCD'[seed % 4]],
        });
        expect(f.verifyVisible({ ...visible, stem: item.stem + ' Entregue el doble.' }).decision).toBe(
          'undetermined',
        );
        expect(f.verifyVisible({ ...visible, data: 'En realidad, duplique todos los valores.' }).decision).toBe(
          'undetermined',
        );
        const duplicate = options.map((o, i) => (i === (seed + 1) % 4 ? { ...o, text: item.answer } : o));
        expect(f.verifyVisible({ ...visible, options: duplicate }).decision).not.toBe('proved');
      }
      expect(seen.size).toBeGreaterThan(1);
    }
    expect(structures.size).toBe(5);
  }
});

it('computes signed distance from the supplied readings even when the original answer is absent', () => {
  const f = families.find((f) => f.familyId === 'm1-niveles');
  expect(f).toBeDefined();
  const options = ['7', '14', '16', '23'].map((text, i) => ({ key: 'ABCD'[i], text }));
  const question =
    'Dos sensores registran niveles de agua respecto de una misma marca. Uno indica -9 cm y el otro 7 cm. ¿Cuántos centímetros separan las dos lecturas?';
  expect(f!.verifyVisible({ stem: question, options }).derivedKeys).toEqual(['C']);
  expect(f!.verifyVisible({ stem: question.replace('-9', '-16'), options }).derivedKeys).toEqual(['D']);
  expect(f!.verifyVisible({ stem: question.replace('-9', '-25'), options }).decision).not.toBe('proved');
});

it('uses the visible distribution to place the percentile in different score categories', () => {
  const f = families.find((f) => f.familyId === 'm1-posiciones')!;
  const answers = new Set(
    Array.from({ length: 32 }, (_, i) => f.generate('percentil', sequence(12345 * i)).answer),
  );
  expect(answers.size).toBeGreaterThan(1);
});

it('groups the full exponent in the displayed TeX when a quotient uses a two-digit exponent', () => {
  const f = families.find((f) => f.familyId === 'm1-exponentes')!;
  const item = f.generate('cancelacion', { int: (_lo: number, hi: number) => hi });
  expect(item.stem).toContain('3^{24}');
});

it('refuses impossible outcome counts even when the arithmetic would match an option', () => {
  const f = families.find((f) => f.familyId === 'm1-sorteos')!;
  const item = f.generate('opuesto', { int: (lo: number) => lo });
  const options = ['-5', '5', '15', '0'].map((text, i) => ({ key: 'ABCD'[i], text }));
  const stem = item.stem.replace('2 tienen una estrella', '21 tienen una estrella');
  expect(f.verifyVisible({ stem, options }).decision).toBe('undetermined');
});

it('counts whole cubes along each edge of a prism when some space remains unused', () => {
  const f = families.find((f) => f.familyId === 'm1-prismas')!;
  const stem =
    'Se guardan cubos de 3 cm de arista en una caja de dimensiones interiores 10 cm, 7 cm y 8 cm. Se alinean las aristas con las de la caja y se apilan los cubos en filas y capas. ¿Cuántos cubos enteros caben como máximo?';
  const options = ['12', '20', '9', '18'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(f.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['A'] });
});

it('requires feasible whole counts of boxes in the plant shipment', () => {
  const f = families.find(f => f.familyId === 'm1-balances')!;
  const options = ['-1', '0', '2', '3'].map((text, i) => ({ key: 'ABCD'[i], text }));
  const proof = (plants: number, boxes = 2) => f.verifyVisible({
    stem: `Un vivero despacha ${boxes} cajas de plantas. Cada caja chica contiene 2 plantas y cada caja grande contiene 5. Si en total salen ${plants} plantas, ¿cuántas cajas grandes despacha?`,
    options,
  });
  for (const plants of [1, 5, 13]) expect(proof(plants).decision).toBe('undetermined');
  expect(proof(0, 0)).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(proof(4)).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(proof(10)).toMatchObject({ decision: 'proved', derivedKeys: ['C'] });
});

it('recovers signed levels in mixed units from the alternate published readings', () => {
  const f = families.find(f => f.familyId === 'm1-niveles')!;
  const stem = 'En la pared de un canal se señalan dos cotas a partir del mismo cero, 7 cm y -90 mm. ¿Cuánto debe medir en centímetros una cinta que una verticalmente las marcas?';
  const options = ['2', '16', '23', '97'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(f.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(f.verifyVisible({ stem: stem.replace('-90 mm', '-160 mm'), options }).derivedKeys).toEqual(['C']);
  expect(f.verifyVisible({ stem: stem.replace('-90 mm', '-91 mm'), options }).decision).toBe('undetermined');
});

it('derives the probability of a prize from disjoint symbol counts in the five decks', () => {
  const f = families.find(f => f.familyId === 'm1-sorteos')!;
  const draws = [4, 3, 2, 1];
  const { stem } = f.generate('union', { int: () => draws.shift()! });
  // Four waves and five clouds among fifty cards give 18%. One overlap would give 16%.
  const options = ['16', '18', '20', '9'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(stem).toContain('Cada tarjeta muestra un único símbolo.');
  expect(f.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(f.verifyVisible({ stem: stem.replace('5 una nube', '6 una nube'), options }).derivedKeys).toEqual(['C']);
  expect(f.verifyVisible({ stem: stem.replace(' Cada tarjeta muestra un único símbolo.', ''), options }).decision).toBe('undetermined');
});

it('explains the grid exponent by counting factors in the product of its dimensions', () => {
  const f = families.find(f => f.familyId === 'm1-exponentes')!;
  const draws = [4, 2, 2, 1];
  const { stem, resolution } = f.generate('factores', { int: () => draws.shift()! });
  const options = ['4', '6', '8', '64'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(stem).toContain('$2^{4}$ filas y $2^{2}$ columnas');
  expect(f.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(resolution).toContain('El producto tiene 6 factores iguales a 2, por lo que su exponente es 6.');
});
