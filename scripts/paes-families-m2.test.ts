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
      for (const k of [2, 3, 4, 5]) for (const j of [2, 3, 4]) {
        const draws = [k, j];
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
      expect(successes, mode).toBeGreaterThanOrEqual(6);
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
