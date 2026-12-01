import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

const read = path => JSON.parse(readFileSync(new URL('../paes-agents/' + path, import.meta.url), 'utf8'));
const catalog = read('visual-items/m1-visual-specs.json');
const schema = read('schemas/m1-visual-specs.schema.json');
const curriculum = read('curriculum/m1-admision-2027.json');
const validate = new Ajv2020().compile(schema);

function fraction(numerator, denominator) {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    throw new Error('Se esperaba una fracción de enteros con denominador positivo.');
  }
  let a = Math.abs(numerator), b = denominator;
  while (b) [a, b] = [b, a % b];
  return denominator === a ? String(numerator / a) : `${numerator / a}/${denominator / a}`;
}

// Llave y, en el mismo orden que en la ficha, tres errores matemáticos.
const choices = {
  '01': ({ a, b }) => [-a - b, a + b, b - a, -a],
  '02': ({ a, b }) => [Math.abs(b) - Math.abs(-a), b + a, a - b, b],
  '03': ({ c, m }) => [c, m, c + m, c + 2 * m],
  '04': ({ c, m, t }) => [c + m + (t - 1) * m, t * m, c + m * (t - 1), c + 3 * m],
  '05': ({ h, k }) => [h, k, h ** 2 + k, 2 * h],
  '06': ({ s }) => [3 * s + 4 * s - 5 * s, 5 * s, 7 * s, s],
  '07': ({ w, h, u, v }) => [
    fraction((w - v) * h + v * (h - u), w * h), fraction(u * v, w * h), fraction(w - v, w), fraction(h - u, h),
  ],
  '08': ({ r, d }) => [(r + d) ** 2 - r ** 2, d ** 2, 2 * d, (r + d) ** 2],
  '09': ({ l, w, h }) => {
    const lateral = 2 * l * h + 2 * w * h;
    return [lateral, lateral + 2 * l * w, lateral / 2, lateral + l * w];
  },
  '10': ({ a, b }) => [a, -a, b, -b],
  '11': ({ dx, dy, k }) => [k + 2 * dx, k + dx, k + 2 * dy, k - 2 * dx],
  '12': ({ l, w, h }) => {
    const volume = l * w * h;
    return [fraction(volume, 2), fraction(3 * volume, 4), fraction(volume, 4), volume];
  },
  '13': ({ s, b }) => [2 * Math.hypot(3 * s, 4 * s), 5 * s, 2 * b * s, (b + 4) * s],
  '14': ({ s, t }) => [4 * s * (12 * t) / (12 * s), 3 * t, 5 * t, 4 * s],
  '15': ({ a, b, c, d }) => [Math.max(a, b, c, d), a, c, d],
  '16': ({ a, b, c }) => {
    const chips = a + 2 * b + 3 * c, boxes = a + b + c;
    return [fraction(2 * b, chips), fraction(b, boxes), fraction(b, chips), fraction(2 * b, boxes)];
  },
  '17': ({ u, s }) => [(u + 9 * s) - (u + 5 * s), 3 * s, 6 * s, 7 * s],
  '18': ({ a, b }) => {
    const onlyFirst = a * (8 - b), onlySecond = (8 - a) * b;
    return [onlyFirst + onlySecond, onlyFirst, a * b, 64 - onlyFirst - onlySecond].map(n => fraction(n, 64));
  },
};

function parameterCombinations(parameters) {
  let combinations = [{}];
  for (const [name, { domain }] of Object.entries(parameters)) {
    combinations = combinations.flatMap(previous => domain.map(value => ({ ...previous, [name]: value })));
  }
  return combinations;
}

function checkCartesian(data, points) {
  expect(data.points).toEqual(points);
  for (const [x, y] of points) {
    for (const [value, [min, max], step] of [[x, data.xDomain, data.xStep], [y, data.yDomain, data.yStep]]) {
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThanOrEqual(max);
      expect(Number.isInteger((value - min) / step)).toBe(true);
    }
    if (data.coefficients) {
      const [quadratic, linear, intercept] = data.coefficients;
      expect(quadratic * x ** 2 + linear * x + intercept).toBe(y);
    }
  }
}

function checkPolygon(data, points, labels) {
  expect(data.vertices).toEqual(points);
  expect(data.labels.join('')).toBe(labels);
  expect(data).toMatchObject({ unit: 'cm', showMeasures: true });
}

function checkVisual(id, data, p) {
  switch (id) {
    case '01':
    case '02':
      expect(data.points).toEqual([{ value: -p.a, label: 'A' }, { value: p.b, label: 'B' }]);
      expect(data.step).toBe(1);
      expect(data.domain[0]).toBeLessThan(-p.a);
      expect(data.domain[1]).toBeGreaterThan(p.b);
      break;
    case '03':
      expect(data.coefficients).toEqual([0, p.m, p.c]);
      expect(data.xDomain).toEqual([0, 3]);
      checkCartesian(data, [[0, p.c], [2, p.c + 2 * p.m]]);
      break;
    case '04':
      expect(data.coefficients).toEqual([0, p.m, p.c]);
      expect(data.xDomain).toEqual([0, 4]);
      expect(p.t).toBeGreaterThan(data.xDomain[1]);
      checkCartesian(data, [[1, p.m + p.c], [3, 3 * p.m + p.c]]);
      break;
    case '05':
      expect(data.coefficients).toEqual([1, -2 * p.h, p.h ** 2 + p.k]);
      expect(data.xDomain).toEqual([0, 2 * p.h]);
      checkCartesian(data, [[p.h, p.k]]);
      break;
    case '06':
    case '14':
      checkPolygon(data, [[0, 0], [3 * p.s, 0], [0, 4 * p.s]], 'ABC');
      break;
    case '07':
      checkPolygon(data, [[0, 0], [p.w, 0], [p.w, p.h - p.u], [p.w - p.v, p.h - p.u], [p.w - p.v, p.h], [0, p.h]], 'ABCDEF');
      break;
    case '08':
      expect(data).toMatchObject({ radius: p.r, unit: 'cm' });
      break;
    case '09':
    case '12':
      expect(data).toMatchObject({ length: p.l, width: p.w, height: p.h, unit: 'cm' });
      break;
    case '10':
      checkCartesian(data, [[-p.a, p.b], [2, -2]]);
      break;
    case '11':
      checkCartesian(data, [[-1, -2], [p.dx - 1, p.dy - 2]]);
      break;
    case '13':
      checkPolygon(data, [[0, 0], [(p.b + 4) * p.s, 0], [p.b * p.s, 3 * p.s], [0, 3 * p.s]], 'ABCD');
      break;
    case '15':
    case '16': {
      const labels = id === '15' ? ['Hoja', 'Onda', 'Luna', 'Nube'] : ['1 ficha', '2 fichas', '3 fichas'];
      expect(data.bars).toEqual(labels.map((label, i) => ({ label, value: p['abcd'[i]] })));
      break;
    }
    case '17':
      expect(data.summary).toEqual([0, 2, 5, 9, 11].map(offset => p.u + offset * p.s));
      expect(data.summary.every(value => Number.isInteger((value - p.u) / data.step))).toBe(true);
      break;
    case '18': {
      const binary = n => [{ label: 'Acierto', probability: n / 8 }, { label: 'Fallo', probability: (8 - n) / 8 }];
      expect(data.root.children).toEqual(binary(p.a).map(branch => ({ ...branch, children: binary(p.b) })));
      break;
    }
    default: throw new Error('Falta el contrato visual de ' + id);
  }
}

describe('especificaciones visuales M1', () => {
  it('valida los datos contra el esquema cerrado y las cuotas curriculares', () => {
    expect(validate(catalog), JSON.stringify(validate.errors)).toBe(true);
    expect(new Set(catalog.specs.map(spec => spec.id)).size).toBe(18);
    expect(new Set(catalog.specs.map(spec => spec.slotId)).size).toBe(18);
    expect(new Set(catalog.specs.map(spec => spec.visualType))).toEqual(new Set(schema.$defs.spec.properties.visualType.enum));
    expect(curriculum.axes.map(axis => catalog.specs.filter(spec => spec.eje === axis).length)).toEqual([2, 3, 9, 4]);
    for (const spec of catalog.specs) expect(curriculum.contents[spec.eje]).toContain(spec.contenido);
  });

  it.each(catalog.specs)('$id verifica cuatro opciones exactas y el modelo del dibujo', spec => {
    const id = spec.id.slice(-2);
    const { values, answer, distractorValues, assetData } = spec.example;
    const combinations = parameterCombinations(spec.parameters);
    expect(combinations).toContainEqual(values);
    for (const combination of combinations) {
      const options = choices[id](combination).map(String);
      const alternatives = options.map((v, i) => [v, spec.example.justifications?.[i]].join(' '));
      expect(new Set(alternatives).size, JSON.stringify(combination)).toBe(4);
      expect(options.every(option => /^(?:0|-?[1-9]\d*(?:\/[1-9]\d*)?)$/u.test(option))).toBe(true);
    }
    expect(choices[id](values).map(String)).toEqual([answer, ...distractorValues]);
    checkVisual(id, assetData, values);
  });

  it('rechaza un distractor ausente, un tipo ajeno y recursos visuales externos', () => {
    for (const mutate of [
      spec => spec.distractors.pop(),
      spec => { spec.visualType = 'coordinatePlane'; },
      spec => { spec.visualType = 'circle'; },
      spec => { spec.example.assetData.points = [[1, 2]]; },
      spec => { spec.example.assetData.href = 'externo.svg'; },
    ]) {
      const copy = structuredClone(catalog);
      mutate(copy.specs[0]);
      expect(validate(copy)).toBe(false);
    }
  });
});
