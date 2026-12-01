import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { expect, it } from 'vitest';

const read = name => JSON.parse(readFileSync(new URL('../paes-agents/' + name, import.meta.url), 'utf8'));
const catalog = read('text-items/m1-text-specs-na.json');
const target = read('blueprints/m1-exam-65-visual.json').slots.filter(
  s => ['numeros', 'algebra_y_funciones'].includes(s.eje) && !s.requiereFigura,
);
const validate = new Ajv2020().compile(read('schemas/m1-text-specs-na.schema.json'));
const options = item => [item.answer, ...item.distractors.map(o => o.text)];
const numbers = text => (text.replaceAll('−', '-').replaceAll('\\,', '').replaceAll('{,}', ',')
  .replace(/(?<=\d) (?=\d{3}(?!\d))/gu, '').match(/-?\d+(?:,\d+)?/gu) ?? []).map(n => Number(n.replace(',', '.')));
const scalar = item => numbers(item.answer)[0];
const latex = value => '$' + value + '$';

it('cumple el esquema y asigna exactamente los 36 cupos textuales en orden', () => {
  expect(validate(catalog), JSON.stringify(validate.errors)).toBe(true);
  expect(catalog.specs.map(s => s.slotId)).toEqual(target.map(s => s.slotId));
  expect(new Set(catalog.specs.map(s => s.id)).size).toBe(target.length);
});

it.each(target)('$slotId conserva la clasificación y cuatro alternativas con tres errores distintos', slot => {
  const spec = catalog.specs.find(s => s.slotId === slot.slotId);
  for (const key of ['eje', 'contenido', 'habilidad', 'dificultad']) expect(spec[key]).toBe(slot[key]);
  expect(spec.id).toBe('m1-text-' + slot.slotId.slice(-2));
  expect(spec.solverCertificate.computedAnswer).toBe(spec.answer);
  expect(new Set(options(spec).map(s => s.normalize('NFKC').trim())).size).toBe(4);
  expect(new Set(spec.distractors.map(s => s.errorId)).size).toBe(3);
  if (slot.representacion === 'tabular') expect(spec.data).toMatch(/^\|.+\|\n\|[-: |]+\|\n\|/u);
});

// Cada prueba usa los datos que verá el estudiante. Las identidades se
// contrastan con coeficientes, puntos de prueba o condiciones de frontera.
const solvers = {
  1(item, [debt, credit]) {
    expect(scalar(item)).toBe(debt + credit);
  },
  3(item, [start, coefficient, factor, offset]) {
    expect(item.data).toMatch(/-\d+\\cdot\(-\d+\)\+\d+/u);
    expect(scalar(item)).toBe(start + coefficient * factor + offset);
  },
  4(item, [a, b]) {
    expect(scalar(item) * b).toBe(a);
  },
  5(item, [total]) {
    expect(item.data).toMatch(/un cuarto.*cinco octavos del hilo restante/u);
    expect(scalar(item)).toBe(total * (1 - 1 / 4) * (1 - 5 / 8));
  },
  7(item, [grams, c, kilograms, d]) {
    const costC = c / (grams / 1000), costD = d / kilograms;
    expect(item.answer).toBe((costC < costD ? 'C' : 'D') + ', con un ahorro de ' + Math.abs(costC - costD) + ' pesos');
  },
  8(item, [lost, remaining]) {
    expect(item.data).toMatch(/dos quintos.*un sexto de las hojas que quedaban/u);
    expect(scalar(item) * (1 - 2 / 5) * (1 - 1 / 6) - lost).toBe(remaining);
  },
  9(item, [rate, total]) {
    expect(scalar(item)).toBe(total * rate / 100);
  },
  10(item, [rate]) {
    expect(scalar(item)).toBeCloseTo(1 - rate / 100);
  },
  11(item, [price, rate]) {
    expect(scalar(item) * (1 - rate / 100)).toBe(price);
  },
  12(item, [target, actual]) {
    expect(scalar(item)).toBe(actual * 100 / target);
  },
  13(item, [fee, rate]) {
    const factor = ((100 - rate) / 100).toString().replace('.', '{,}');
    expect(item.answer).toBe(latex(factor + 'p+' + fee));
  },
  14(item, [up, down, claimed]) {
    expect((1 + up / 100) * (1 - down / 100)).toBe(1);
    expect(up - down).toBe(claimed);
    expect(item.answer).toBe('La cuota vuelve al valor inicial, pues el ' + down + ' % de la cuota aumentada equivale al ' + up + ' % de la inicial.');
  },
  15(item, [base, exponent]) {
    expect(scalar(item)).toBe(base ** exponent);
  },
  16(item, [numerator, denominator]) {
    expect(item.answer).toBe(latex('b^' + (numerator - denominator)));
  },
  17(item, [radicand]) {
    expect(item.data).toContain('raíz cuarta positiva');
    expect(item.answer).toBe(latex('r^4=' + radicand));
  },
  18(item, [base1, exponent1, base2, exponent2]) {
    expect(scalar(item)).toBe(base1 ** exponent1 / base2 ** exponent2);
  },
  19(item, [index, a, secondIndex, b]) {
    expect(index).toBe(secondIndex);
    const [factor, rootIndex, remainder] = numbers(item.answer);
    expect(rootIndex).toBe(index);
    expect(factor ** index * remainder).toBe(a * b);
    for (let i = 2; i ** index <= remainder; i++) expect(remainder % (i ** index)).not.toBe(0);
  },
  20(item) {
    const falsifies = options(item).map(opt => {
      const [a, b] = numbers(opt);
      return Math.sqrt(a + b) !== Math.sqrt(a) + Math.sqrt(b);
    });
    expect(falsifies).toEqual([true, false, false, false]);
  },
  21(item, [index, value]) {
    const [a, b] = numbers(item.answer);
    expect(a ** index).toBeLessThan(value);
    expect(b ** index).toBeGreaterThan(value);
    expect(b - a).toBe(1);
  },
  22(item, [a, constant, b, c]) {
    expect(item.answer).toBe(latex((a + b + c) + 't+' + constant));
  },
  23(item) {
    expect(item.data).toMatch(/triple.*faltan al estante inferior para igualar al superior/u);
    expect(item.answer).toBe('$3(s-i)$');
  },
  24(item, [a, degree, b, z]) {
    expect(degree).toBe(2);
    const [factor, linear, constant, result] = numbers(item.answer);
    expect([factor * linear, factor * constant, result]).toEqual([a, b, a * z ** 2 + b * z]);
    expect(factor).toBe(7);
  },
  25(item) {
    expect(item.data.split('\n')).toEqual(['1. $8x-4-3(x+2)$', '2. $8x-4-3x+6$', '3. $5x+2$']);
    expect(item.stem).toContain('$4(2x-1)-3(x+2)$');
    for (const x of [-1, 0, 1]) {
      expect(4 * (2 * x - 1) - 3 * (x + 2)).toBe(8 * x - 4 - 3 * (x + 2));
      expect(8 * x - 4 - 3 * (x + 2)).not.toBe(8 * x - 4 - 3 * x + 6);
      expect(8 * x - 4 - 3 * x + 6).toBe(5 * x + 2);
    }
    expect(item.answer).toBe('En el paso 2, porque al multiplicar −3 por 2 debe quedar −6.');
  },
  26(item, [t1, n1, t2, n2, t3]) {
    expect(n1 / t1).toBe(n2 / t2);
    expect(scalar(item)).toBe(t3 * n1 / t1);
  },
  27(item, [minutes]) {
    expect(item.data).toContain('Cuatro escáneres iguales');
    expect(item.answer).toBe(latex('T(n)=' + 4 * minutes + '/n'));
  },
  28(item, [concentrate, water, addition]) {
    expect(scalar(item) * concentrate).toBe(water * addition);
  },
  29(item, [a, b, c, d]) {
    const x = scalar(item);
    expect(a).not.toBe(c);
    expect(a * x + b).toBe(c * x + d);
  },
  30(item, [budget, fixed, unit]) {
    expect(item.answer).toBe(latex(String(fixed).replace(/000$/u, '\\,000') + '+' + unit + 'n\\le ' + String(budget).replace(/000$/u, '\\,000')));
    expect((budget - fixed) % unit).toBe(0);
  },
  31(item) {
    const match = item.data.match(/\$(-?\d+)<p\\le (\d+)\$/u);
    expect(match).not.toBeNull();
    expect(item.answer).toBe('Mayores que ' + match[1].replace('-', '−') + ' m y menores o iguales que ' + match[2] + ' m.');
  },
  32(item, [limit, fixed, unit]) {
    expect(item.stem).toMatch(/mayor cantidad de piezas completas/u);
    const n = scalar(item);
    expect(fixed + n * unit).toBeLessThan(limit);
    expect(fixed + (n + 1) * unit).toBeGreaterThanOrEqual(limit);
  },
  33(item, [weight, price, white, red]) {
    const kgRed = (price - white * weight) / (red - white);
    expect(kgRed).toBeGreaterThan(0);
    expect(kgRed).toBeLessThan(weight);
    expect(item.answer).toBe('$b+r=' + weight + '$ y $' + white + 'b+' + red + 'r=' + String(price).replace('200', '\\,200') + '$');
  },
  34(item, [a, b, total, c, other]) {
    expect(item.data).toMatch(/\d+u-v=/u);
    const u = (total + b * other) / (a + b * c), v = c * u - other;
    expect(scalar(item)).toBe(v - u);
  },
  36(item, [x1, y1, x2, y2]) {
    const slope = (y2 - y1) / (x2 - x1), intercept = y1 - slope * x1;
    expect(item.answer).toBe(latex('F(d)=' + slope + 'd+' + intercept));
  },
  38(item, [exponent, linear, constant]) {
    const [goal] = numbers(item.stem), [a, b] = numbers(item.answer);
    expect(exponent).toBe(2);
    expect(a).not.toBe(b);
    for (const x of [a, b]) expect(x ** exponent + linear * x + constant).toBe(goal);
  },
  40(item, [min, max, a, exponent, b, c]) {
    const gains = Array.from({ length: max - min + 1 }, (_, i) => a * (min + i) ** exponent + b * (min + i) + c);
    expect(scalar(item)).toBe(Math.max(...gains));
  },
  41(item, [a, offset, exponent, height]) {
    expect(a).toBeLessThan(0);
    expect(exponent).toBe(2);
    const vertex = -offset, h = x => a * (x + offset) ** exponent + height;
    expect(h(vertex - 2)).toBeLessThan(h(vertex - 1));
    expect(h(vertex - 1)).toBeLessThan(h(vertex));
    expect(h(vertex + 1)).toBeLessThan(h(vertex));
    expect(item.answer).toMatch(/^Crece hasta x = −3 inclusive\..*izquierda, el cuadrado disminuye.*−2 hace aumentar el resultado/u);
  },
};

it.each(target)('$slotId verifica la solución con los datos del enunciado', slot => {
  const spec = catalog.specs.find(s => s.slotId === slot.slotId);
  solvers[slot.numero](spec, numbers(spec.data));
});

function windows(text) {
  const words = text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  return Array.from({ length: Math.max(0, words.length - 8) }, (_, i) => words.slice(i, i + 9).join(' '));
}

const referencePath = process.env.PAES_REFERENCE_CORPUS;
it.skipIf(!referencePath)('contrasta secuencias de nueve palabras con las referencias externas', () => {
  const refs = JSON.parse(readFileSync(referencePath, 'utf8'));
  expect(refs.length).toBeGreaterThan(0);
  const candidates = new Set(catalog.specs.flatMap(item => [
    [item.stem, item.data, ...options(item)].join(' '),
    item.resolution, item.structure, item.solverCertificate.evidence, ...item.distractors.map(o => o.rationale),
  ].flatMap(windows)));
  const hits = new Set();
  for (const ref of refs) {
    expect(typeof ref.stem).toBe('string');
    for (const text of windows([ref.stem, ref.data].join(' '))) if (candidates.has(text)) hits.add(ref.itemId);
  }
  expect(hits.size).toBe(0);
});
