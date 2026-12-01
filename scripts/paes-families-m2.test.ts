import { describe, expect, it } from 'vitest';
import { families } from '../paes-agents/families/m2.mjs';

describe('borradores M2', () => {
  it('reconstruye el saldo inicial desde el abono publicado, incluso al cambiar las alternativas', () => {
    const finance = families.find(f => f.familyId === 'm2-movimientos-de-saldo')!;
    const item = finance.generate('saldo-anterior', { int: (min: number) => min });
    const options = [...item.distractors.map(d => d.text), item.answer]
      .map((text, i) => ({ key: 'ABCD'[i], text }));
    expect(finance.verifyVisible({ stem: item.stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['D'] });
    expect(finance.verifyVisible({ stem: item.stem + ' Hay otra deducción.', options }).decision).toBe('undetermined');
    options[0].text = 'x + 1';
    expect(finance.verifyVisible({ stem: item.stem, options }).decision).toBe('undetermined');
  });
});

it('cubre los cuatro ejes con diez familias y cincuenta trayectorias verificables', () => {
  expect(families).toHaveLength(10);
  expect(new Set(families.map(f => f.eje)).size).toBe(4);
  expect(new Set(families.map(f => f.familyId)).size).toBe(10);
  for (const family of families) {
    expect(family.modes).toHaveLength(5);
    const structures = new Set<string>();
    for (const mode of family.modes) {
      let successes = 0;
      for (const k of [2, 3, 4, 5]) for (const j of [2, 3, 4]) for (const edition of [0, 1]) {
        const draws = [k, j, edition];
        const item = family.generate(mode, { int: () => draws.shift()! });
        if (item.rejected) continue;
        structures.add(item.structure);
        const options = [...item.distractors.map(d => d.text), item.answer]
          .map((text, i) => ({ key: 'BDAC'[i], text }));
        expect(family.verifyVisible({ stem: item.stem, options }), mode + ': ' + item.stem)
          .toMatchObject({ decision: 'proved', derivedKeys: ['C'] });
        expect(family.verifyVisible({ stem: item.stem, options, data: 'Se modifica una condición.' }).decision).toBe('undetermined');
        expect(new Set(item.distractors.map(d => d.errorId)).size).toBe(3);
        options[0].text = options[3].text;
        expect(family.verifyVisible({ stem: item.stem, options }).decision).toBe('invalid');
        successes++;
      }
      expect(successes, mode).toBeGreaterThanOrEqual(12);
    }
    expect(structures.size).toBe(5);
  }
});

it('reconoce límites de su prueba, incluso con todas las opciones numéricas', () => {
  const logs = families.find(f => f.content === 'logaritmos')!;
  const options = ['5', '1', '2', '3'].map((text, i) => ({ key: 'ABCD'[i], text }));
  // 3 and 32 cannot both be written as integer powers of 2.
  const stem = 'Para calcular el logaritmo en base 3 de 32, se escriben ambos números como potencias de 2. ¿Qué valor exacto se obtiene?';
  expect(logs.verifyVisible({ stem, options }).decision).toBe('undetermined');
});

it('deduce una fracción desde números visibles nuevos y reconoce opciones equivalentes', () => {
  const family = families.find(f => f.content === 'probabilidad condicional')!;
  const stem = 'Hay 18 tarjetas rojas y 13 verdes en una caja. Se extraen dos sucesivamente al azar sin reposición. Si la primera fue verde, ¿cuál es la probabilidad de que la segunda también sea verde?';
  const options = ['11/30', '8/20', '13/31', '13/30'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(family.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  options[0].text = '2/5';
  expect(family.verifyVisible({ stem, options })).toMatchObject({ decision: 'invalid', derivedKeys: ['A', 'B'] });
});

it.each([
  ['m2-seleccion-condicionada', 'universo-restringido', 'exactamente una de estas dos voces', 'una sola voz'],
  ['m2-ciclo-de-una-senal', 'nivel-medio', 'mínimo de la función', 'mínimo observado'],
])('exige la condición matemática explícita en %s', (id, mode, precise, ambiguous) => {
  const family = families.find(f => f.familyId === id)!;
  const item = family.generate(mode, { int: (min: number) => min });
  const options = [item.answer, ...item.distractors.map(d => d.text)].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(item.stem).toContain(precise);
  expect(family.verifyVisible({ stem: item.stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['A'] });
  expect(family.verifyVisible({ stem: item.stem.replace(precise, ambiguous), options }).decision).toBe('undetermined');
});

it('reconstructs the midline from a full-cycle minimum and the visible peak-to-peak distance', () => {
  const f = families.find(f => f.familyId === 'm2-ciclo-de-una-senal')!;
  const draws = [2, 3, 1];
  const item = f.generate('nivel-medio', { int: () => draws.shift()! });
  const options = ['17', '20', '23', '26'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(item.stem).toContain('En un ciclo completo');
  expect(item.stem).toContain('extremos es 6 unidades');
  expect(f.verifyVisible({ stem: item.stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['C'] });
  expect(f.verifyVisible({ stem: item.stem.replace('6 unidades', '12 unidades'), options }).derivedKeys).toEqual(['D']);
});

it('determines the preimage from the stated side of the axis for each point', () => {
  const f = families.find(f => f.familyId === 'm2-homotecia-en-coordenadas')!;
  const draws = [2, 3, 1];
  const { stem } = f.generate('preimagen', { int: () => draws.shift()! });
  // A centre at +10 cm and an image at +13 cm give +19 cm. An image at −13 cm would give −59 cm.
  const options = ['-59', '19', '22', '39'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(stem).toContain('positivo hacia arriba');
  expect(stem).toContain('100 mm por encima del eje horizontal');
  expect(stem).toContain('130 mm por encima del eje horizontal');
  expect(f.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(f.verifyVisible({ stem: stem.replace('130 mm', '140 mm'), options }).derivedKeys).toEqual(['C']);
  expect(f.verifyVisible({ stem: stem.replace('130 mm por encima', 'a 130 mm'), options }).decision).toBe('undetermined');
});

it('determines the per-day fee from a deposit covering exactly one day of sales', () => {
  const f = families.find(f => f.familyId === 'm2-movimientos-de-saldo')!;
  const draws = [2, 3, 1];
  const { stem } = f.generate('cargo-fijo', { int: () => draws.shift()! });
  // After commission 18,000 pesos remain. A 17,700 deposit leaves 300 for one day or 150 each for two.
  const options = ['150', '300', '400', '2000'].map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(stem).toContain('20000 pesos en una única jornada');
  expect(stem).toContain('depósito por las ventas de esa jornada fue de 17700 pesos');
  expect(f.verifyVisible({ stem, options })).toMatchObject({ decision: 'proved', derivedKeys: ['B'] });
  expect(f.verifyVisible({ stem: stem.replace('17700', '17600'), options }).derivedKeys).toEqual(['C']);
  const ambiguous = stem.replace(' en una única jornada', '').replace(' de esa jornada', '');
  expect(f.verifyVisible({ stem: ambiguous, options }).decision).toBe('undetermined');
});
