import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

const read = file => JSON.parse(readFileSync(new URL('../paes-agents/' + file, import.meta.url), 'utf8'));
const blueprint = read('blueprints/m1-exam-65-visual.json');
const catalog = read('text-items/m1-text-specs-gp.json');
const axes = ['geometria', 'probabilidad_y_estadistica'];
const slots = blueprint.slots.filter(s => !s.requiereFigura && axes.includes(s.eje));
const validate = new Ajv2020().compile(read('schemas/m1-text-specs-gp.schema.json'));
const spec = number => catalog.specs.find(s => s.slotId === 'M1-' + number);
const choices = item => [item.answer, ...item.distractors.map(d => d.text)];
const numbers = text => (text.match(/\d+(?:,\d+)?/gu) ?? []).map(s => Number(s.replace(',', '.')));
const sum = values => values.reduce((total, value) => total + value, 0);
const rows = item => item.data.split('\n').slice(2).map(row => row.slice(1, -1).split('|').map(s => s.trim()));

function amounts(item, unit = '') {
  return choices(item).map(value => {
    if (unit) expect(value.endsWith(' ' + unit)).toBe(true);
    const text = unit ? value.slice(0, -(unit.length + 1)) : value;
    expect(text).toMatch(/^\d+(?:,\d+)?(?:\/\d+)?$/u);
    const [numerator, denominator = 1] = numbers(text);
    return numerator / denominator;
  });
}

describe('especificaciones textuales M1 de geometría y estadística', () => {
  it('cumple el esquema y cubre exactamente los slots asignados', () => {
    expect(validate(catalog), JSON.stringify(validate.errors)).toBe(true);
    expect(catalog.specs.map(s => s.slotId)).toEqual(slots.map(s => s.slotId));
    expect(new Set(catalog.specs.map(s => s.id)).size).toBe(slots.length);
  });

  it.each(slots)('$slotId conserva la clasificación y ofrece cuatro respuestas distintas', slot => {
    const item = spec(slot.numero);
    for (const field of ['eje', 'contenido', 'habilidad', 'dificultad']) expect(item[field]).toBe(slot[field]);
    expect(item.id).toBe('m1-text-' + slot.numero);
    expect(item.solverCertificate.computedAnswer).toBe(item.answer);
    expect(new Set(choices(item).map(s => s.normalize('NFC').trim())).size).toBe(4);
    expect(new Set(item.distractors.map(d => d.errorId)).size).toBe(3);
    if (slot.representacion === 'tabular') expect(rows(item).length).toBeGreaterThan(0);
  });

  it('45 deriva la altura y cada error desde las medidas visibles', () => {
    const item = spec(45);
    const [small, large, area] = numbers(item.data);
    expect(amounts(item, 'cm')).toEqual([2 * area / (small + large), area / (small + large), area / large, area / (large - small)]);
  });

  it('47 verifica los modelos lineales para dos alturas interiores', () => {
    const item = spec(47);
    const [margin] = numbers(item.stem);
    const [length, width, litres, cubic] = numbers(item.data.match(/rectángulo de (.*)\. Se/u)[1] + ' ' + item.data.split('equivalencia ')[1]);
    expect(choices(item)).toEqual(['C = 0,72(h − 3)', 'C = 0,72h', 'C = 0,72h − 3', 'C = 7,2(h − 3)']);
    for (const h of [margin + 1, margin + 10]) {
      const area = length * width;
      const volume = area * (h - margin) * litres / cubic;
      const candidates = [0.72 * (h - 3), 0.72 * h, 0.72 * h - 3, 7.2 * (h - 3)];
      expect(candidates[0]).toBeCloseTo(volume);
      for (const wrong of candidates.slice(1)) expect(wrong).not.toBeCloseTo(volume);
    }
  });

  it('54 completa la frecuencia por diferencia con el total', () => {
    const item = spec(54);
    const [total] = numbers(item.stem);
    const [water, , birds, machines] = rows(item).map(([, count]) => Number(count));
    const visible = water + birds + machines;
    expect(amounts(item)).toEqual([total - visible, total - water - birds, visible, total - birds]);
  });

  it('56 pondera las observaciones, incluidos los ceros', () => {
    const item = spec(56);
    const observations = rows(item).flatMap(([value, count]) => Array(Number(count)).fill(Number(value)));
    const distinct = [...new Set(observations)];
    const total = sum(observations);
    const half = observations.length / 2;
    expect(amounts(item)).toEqual([total / observations.length, sum(distinct) / distinct.length,
      (observations[half - 1] + observations[half]) / 2, total / observations.filter(n => n > 0).length]);
  });

  it('57 justifica la comparación con tasas de cada taller', () => {
    const item = spec(57);
    const [center, coast] = rows(item).map(([, total, sameDay]) => 100 * Number(sameDay) / Number(total));
    expect(coast).toBeLessThan(center);
    expect(item.answer).toBe(`Es incorrecta, pues Costa entregó el ${coast} % de sus encargos en el día y Centro el ${center} %.`);
  });

  it('58 ordena los datos y verifica ambos elementos centrales', () => {
    const item = spec(58);
    const original = numbers(item.data), middle = original.length / 2;
    const sorted = original.toSorted((a, b) => a - b);
    const [left, right] = sorted.slice(middle - 1, middle + 1);
    expect(amounts(item, 'min')).toEqual([(left + right) / 2, left, right, (original[middle - 1] + original[middle]) / 2]);
  });

  it('60 distingue rango percentil de puntaje bruto', () => {
    const item = spec(60);
    const [inesScore, inesRank, tomasScore, tomasRank] = numbers(item.data);
    expect(inesScore).toBeLessThan(tomasScore);
    expect(inesRank).toBeGreaterThan(tomasRank);
    expect(item.answer).toBe(`Inés alcanzó una posición relativa más alta, con el ${inesRank} % de su club en su puntaje o por debajo.`);
  });

  it('61 enumera los resultados favorables del intervalo cerrado', () => {
    const item = spec(61);
    const [min, max] = numbers(item.data), [divisor] = numbers(item.stem);
    const all = Array.from({ length: max - min + 1 }, (_, i) => i + min);
    const hits = all.filter(n => n % divisor === 0);
    expect(amounts(item)).toEqual([hits.length / all.length, (hits.length - 1) / all.length, 1 - hits.length / all.length, hits.length / (all.length - 1)]);
  });

  it('62 suma dos categorías disjuntas y verifica contraejemplos para las demás reglas', () => {
    const item = spec(62);
    expect(item.stem).toContain('una sola etiqueta');
    expect(choices(item)).toEqual(['c + t', 'ct', '1 − c − t', 'c + t − ct']);
    const labels = ['color', 'color', 'textura', 'textura', 'textura', 'textura', 'archivo', 'archivo', 'archivo', 'archivo'];
    const c = labels.filter(x => x === 'color').length / labels.length;
    const t = labels.filter(x => x === 'textura').length / labels.length;
    const sent = labels.filter(x => x !== 'archivo').length / labels.length;
    expect(c + t).toBeCloseTo(sent);
    for (const wrong of [c * t, 1 - c - t, c + t - c * t]) expect(wrong).not.toBeCloseTo(sent);
  });

  it('64 distingue al menos uno, ninguno, todos y exactamente uno', () => {
    const item = spec(64);
    const [numerator, denominator] = numbers(item.data);
    const p = numerator / denominator, q = 1 - p;
    expect(item.stem).toContain('tres transmisiones independientes');
    const expected = [1 - q ** 3, q ** 3, p ** 3, 3 * p * q ** 2];
    amounts(item).forEach((value, i) => expect(value).toBeCloseTo(expected[i], 12));
  });

  it('65 reconstruye las celdas de la tabla y cuenta los cuatro eventos', () => {
    const item = spec(65);
    const [[, , , inkText], [, , pencilRuledText], [, plainText, , totalText]] = rows(item);
    const [ink, pencilRuled, plain, total] = [inkText, pencilRuledText, plainText, totalText].map(Number);
    const ruled = total - plain, both = ruled - pencilRuled;
    expect(amounts(item)).toEqual([ink + ruled - both, ink + ruled, both, ink + ruled - 2 * both].map(n => n / total));
  });
});

function nineWordWindows(text) {
  const words = text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  return Array.from({ length: Math.max(0, words.length - 8) }, (_, i) => words.slice(i, i + 9).join(' '));
}

// La exportación privada puede ubicarse fuera del repositorio. No registrar sus textos.
const referencePath = process.env.PAES_REFERENCE_CORPUS;
it.skipIf(!referencePath)('compara las secuencias visibles de nueve palabras con el corpus exportado', () => {
  const references = JSON.parse(readFileSync(referencePath, 'utf8'));
  expect(references.length).toBeGreaterThan(0);
  const windows = new Map(catalog.specs.flatMap(item =>
    [[item.stem, item.data].join(' '), ...choices(item)].flatMap(field =>
      nineWordWindows(field).map(window => [window, item.slotId]))));
  const collisions = new Set();
  for (const ref of references) {
    expect(typeof ref.stem).toBe('string');
    for (const window of nineWordWindows([ref.stem, ref.data].join(' '))) {
      if (windows.has(window)) collisions.add(windows.get(window));
    }
  }
  expect([...collisions]).toEqual([]);
});
