import { execFileSync } from 'node:child_process';
import { SaxesParser } from 'saxes';
import { describe, expect, it } from 'vitest';
import * as engine from './paes-svg-assets.mjs';

const plane = { xDomain: [-2, 2], yDomain: [-2, 2], points: [[-1, 1], [1, -1]] };
const triangle = { vertices: [[0, 0], [4, 0], [0, 3]], unit: 'cm' };
const tree = { root: { label: 'Inicio', children: [
  { label: 'Cara', probability: 0.5, children: [
    { label: 'A', probability: 0.25 }, { label: 'B', probability: 0.75 },
  ] }, { label: 'Sello', probability: 0.5 },
] } };
const fixtures = {
  numberLine: { domain: [-2, 6], step: 2, points: [{ value: 0, label: 'A' }, { value: 4, label: 'B' }] },
  coordinatePlane: plane,
  functionPlot: { ...plane, points: [[-1, 0], [1, 0]], coefficients: [1, 0, -1] },
  barChart: { bars: [{ label: 'Lunes', value: -2 }, { label: 'Martes', value: 4 }] },
  boxPlot: { summary: [1, 2, 3, 5, 9] },
  scatterPlot: plane,
  triangle, polygon: { vertices: [[0, 0], [3, 0], [3, 2], [0, 2]] },
  circle: { radius: 5 }, chord: { radius: 5, chordAngles: [0, 180] },
  rectangularPrism: { length: 4, width: 3, height: 2 },
  probabilityTree: tree,
};

function tags(svg) {
  const result = [];
  const parser = new SaxesParser();
  parser.on('opentag', ({ name, attributes }) => result.push({ name, ...attributes }));
  parser.write(svg).close();
  return result;
}

describe.each(Object.entries(fixtures))('%s', (kind, data) => {
  it('produces portable, deterministic SVG with an accessible name and description', () => {
    const result = engine.renderSvgAsset(kind, data);
    expect(engine[kind](data)).toEqual(result);
    const nodes = tags(result.svg);
    const root = nodes[0];
    expect(root).toMatchObject({ name: 'svg', role: 'img', xmlns: 'http://www.w3.org/2000/svg' });
    expect(root.viewBox.split(' ').map(Number)).toEqual([0, 0, Number(root.width), Number(root.height)]);
    expect(result.svg).toMatch(/<title>[^<]+<\/title>/u);
    expect(result.svg).toMatch(/<desc>[^<]+<\/desc>/u);
    expect(result.verification.kind).toBe(kind);
    expect(result.svg).not.toMatch(/NaN|Infinity/u);
  });
});

it('locates marked numbers on the same affine scale as numbered ticks', () => {
  const result = engine.numberLine(fixtures.numberLine);
  const [a, b] = result.verification.points;
  const ticks = result.verification.ticks;
  expect(ticks.map(t => t.value)).toEqual([-2, 0, 2, 4, 6]);
  expect(a.x).toBe(ticks[1].x);
  expect(b.x - a.x).toBeCloseTo((ticks.at(-1).x - ticks[0].x) / 2);
  expect(tags(result.svg).filter(n => n.name === 'circle').map(n => Number(n.cx))).toEqual([a.x, b.x]);
});

it.each(['coordinatePlane', 'scatterPlot'])('%s preserves Cartesian orientation and aspect ratio', kind => {
  const result = engine[kind]({ ...plane, xDomain: [-10, 10] });
  const marks = tags(result.svg).filter(n => n.name === 'circle');
  expect(marks).toHaveLength(2);
  expect(Number(marks[1].cx) - Number(marks[0].cx)).toBeCloseTo(Number(marks[1].cy) - Number(marks[0].cy));
  expect(Number(marks[1].cy)).toBeGreaterThan(Number(marks[0].cy));
});

it('samples the actual polynomial and clips visible runs separately at the viewport', () => {
  const result = engine.functionPlot({ xDomain: [-3, 3], yDomain: [1, 4], coefficients: [1, 0, 0] });
  const runs = result.verification.segments;
  expect(runs).toHaveLength(2);
  expect(tags(result.svg).filter(n => n.name === 'polyline')).toHaveLength(2);
  expect(runs[0].at(-1)[0]).toBeCloseTo(-1, 2);
  expect(runs[1][0][0]).toBeCloseTo(1, 2);
  for (const [x, y] of runs.flat()) {
    expect(y).toBeGreaterThanOrEqual(1);
    expect(y).toBeLessThanOrEqual(4);
    expect(y).toBeCloseTo(x * x, 2);
  }
});

it('scales signed bars from a shared zero baseline', () => {
  const { svg, verification } = engine.barChart(fixtures.barChart);
  const bars = tags(svg).filter(n => n.name === 'rect' && n.fill === '#444');
  expect(bars).toHaveLength(2);
  expect(Number(bars[0].y)).toBeCloseTo(verification.baseline);
  expect(Number(bars[1].y) + Number(bars[1].height)).toBeCloseTo(verification.baseline);
  expect(Number(bars[1].height) / Number(bars[0].height)).toBeCloseTo(2);
});

it('maps the five-number summary to the correct distances, including tied quartiles', () => {
  const { positions } = engine.boxPlot(fixtures.boxPlot).verification;
  expect((positions[2] - positions[0]) / (positions[4] - positions[0])).toBeCloseTo(0.25);
  const tied = engine.boxPlot({ summary: [3, 3, 3, 3, 3] }).verification;
  expect(new Set(tied.positions).size).toBe(1);
});

it('measures sides in mathematical units and projects the 3–4–5 triangle to scale', () => {
  const { svg, verification } = engine.triangle(triangle);
  expect(verification.sideLengths).toEqual([4, 5, 3]);
  expect(verification.area).toBe(6);
  expect(svg).toContain('5 cm');
  const corners = tags(svg).find(n => n.name === 'polygon').points.split(' ').map(p => p.split(',').map(Number));
  expect((corners[1][0] - corners[0][0]) / (corners[0][1] - corners[2][1])).toBeCloseTo(4 / 3);
  expect(engine.triangle({ ...triangle, showMeasures: false }).svg).not.toContain('5 cm');
  expect(engine.polygon(fixtures.polygon).verification.area).toBe(6);
});

it('places chord endpoints on the circle with the specified central angle', () => {
  const { verification } = engine.chord({ radius: 5, chordAngles: [0, 60] });
  expect(verification.chordLength).toBeCloseTo(5);
  const [a, b] = verification.endpoints;
  expect(Math.hypot(...a)).toBeCloseTo(5);
  expect(Math.hypot(...b)).toBeCloseTo(5);
  expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(5);
});

it('projects all twelve prism edges and reports physical dimensions', () => {
  const { verification, svg } = engine.rectangularPrism(fixtures.rectangularPrism);
  expect(verification.volume).toBe(24);
  expect(verification.surfaceArea).toBe(52);
  const edges = tags(svg).filter(n => n.name === 'line');
  expect(edges).toHaveLength(12);
  expect(edges.filter(n => n['stroke-dasharray'])).toHaveLength(3);
});

it('multiplies conditional probabilities along each path', () => {
  const { verification, svg } = engine.probabilityTree(tree);
  expect(verification.leaves.map(l => [l.path, l.probability])).toEqual([
    [['Inicio', 'Cara', 'A'], 0.125], [['Inicio', 'Cara', 'B'], 0.375], [['Inicio', 'Sello'], 0.5],
  ]);
  expect(tags(svg).filter(n => n.name === 'line')).toHaveLength(4);
});

it('escapes author text in visible labels and accessible metadata', () => {
  const value = '¿"<&>' + "'?";
  const { svg } = engine.barChart({ title: value, desc: value, bars: [{ label: value, value: 0 }] });
  const strings = [];
  const parser = new SaxesParser();
  parser.on('text', text => strings.push(text));
  parser.write(svg).close();
  expect(strings.filter(s => s === value)).toHaveLength(3);
});

it.each([
  ['numberLine', { domain: [1, 1], step: 1 }], ['numberLine', { domain: [0, 1], step: 0 }],
  ['numberLine', { domain: [0, 1], points: [{ value: 2, label: 'A' }] }],
  ['scatterPlot', { ...plane, points: [[NaN, 0]] }], ['scatterPlot', { ...plane, points: [] }],
  ['coordinatePlane', { ...plane, points: [[0, 3]] }], ['functionPlot', { ...plane, coefficients: [Infinity] }],
  ['barChart', { bars: [{ label: 'A', value: '4' }] }], ['boxPlot', { summary: [1, 2, 5, 4, 6] }],
  ['triangle', { vertices: [[1, 1], [2, 2], [3, 3]] }], ['triangle', fixtures.polygon],
  ['polygon', { vertices: [[0, 0], [4, 4], [0, 4], [3, 0]] }],
  ['circle', { radius: -1 }], ['chord', { radius: 5, chordAngles: [10, 370] }],
  ['rectangularPrism', { length: 0, height: 3, width: 3 }],
  ['rectangularPrism', { length: 1e200, height: 1e200, width: 1e200 }],
  ['probabilityTree', { root: { label: 'R', children: [{ label: 'A', probability: 0.4 }] } }],
  ['barChart', { bars: [{ label: 'invalid\u0000', value: 3 }] }],
  ['toString', {}],
])('rejects invalid %s data', (kind, data) => {
  expect(() => engine.renderSvgAsset(kind, data)).toThrow(RangeError);
});

it('emits a standalone HTML contact sheet to stdout', () => {
  const html = execFileSync(process.execPath, ['scripts/paes-svg-assets.mjs', '--demo'], { encoding: 'utf8' });
  expect(html).toMatch(/<!doctype html>/iu);
  expect(html.match(/<svg /gu)).toHaveLength(Object.keys(fixtures).length);
  expect(html).toContain('lang="es"');
});

it('keeps origin tick labels legible by using integer graduation on a six-unit axis', () => {
  const result = engine.coordinatePlane({ xDomain: [-4, 4], yDomain: [-2, 4] });
  const strings = [];
  const parser = new SaxesParser();
  parser.on('text', s => strings.push(s));
  parser.write(result.svg).close();
  expect(strings).toContain('2');
  expect(strings).not.toContain('-0,5');
});

it('distinguishes approximate side lengths and keeps the accurate verification measurement', () => {
  const figure = engine.triangle({ vertices: [[0, 0], [1, 0], [0, 1]], unit: 'cm' });
  expect(figure.svg).toContain('≈ 1,414 cm');
  expect(figure.verification.sideLengths[1]).toBeCloseTo(Math.SQRT2, 14);
});

it('exposes supplied descriptions explicitly for inline SVGs on the contact sheet', () => {
  const data = { ...fixtures.numberLine, desc: 'P está a la izquierda de Q.' };
  expect(tags(engine.numberLine(data).svg)[0]['aria-description']).toBe(data.desc);
});

it('plots optional function marks above the curve and exposes their projected positions', () => {
  const data = { xDomain: [0, 3], yDomain: [0, 12], xStep: 1, yStep: 1,
    points: [[0, 5], [2, 9]], coefficients: [2, 5], xUnit: 'min', yUnit: 'vueltas' };
  const { svg, verification } = engine.functionPlot(data);
  const nodes = tags(svg);
  expect(verification.points.map(p => p.value)).toEqual([[0, 5], [2, 9]]);
  const markers = nodes.filter(n => n.name === 'circle');
  expect(markers).toHaveLength(2);
  expect(nodes.indexOf(markers[0])).toBeGreaterThan(nodes.findLastIndex(n => n.name === 'polyline'));
  expect(markers.map(n => [Number(n.cx), Number(n.cy)])).toEqual(verification.points.map(p => p.screen));
  expect(svg).toContain('>x (min)</text>');
  expect(svg).toContain('>y (vueltas)</text>');
  expect(svg).toContain('>11</text>');
});

it('accepts floating point rounding on the curve and supports omitting marked points', () => {
  const data = { xDomain: [0, 3], yDomain: [0, 1], coefficients: [0.1, 0] };
  expect(engine.functionPlot(data).verification.points).toEqual([]);
  expect(engine.functionPlot({ ...data, points: [[3, 0.3]] }).verification.points[0].value).toEqual([3, 0.3]);
  const zeroCrossing = { ...data, yDomain: [-1, 1], coefficients: [0.1, -0.3], points: [[3, 0]] };
  expect(engine.functionPlot(zeroCrossing).verification.points[0].value).toEqual([3, 0]);
});

it.each([
  { points: [[2, 3]] }, { points: [[3, 6]] }, { points: [[NaN, 0]] }, { points: [[1]] },
  { xUnit: '' }, { yUnit: {} },
])('rejects invalid marks and units on a function graph', invalid => {
  expect(() => engine.functionPlot({ xDomain: [0, 2], yDomain: [0, 4], coefficients: [2, 0], ...invalid })).toThrow(RangeError);
});

it('keeps the concave corner letter clear of the two measurements in the notch', () => {
  const { svg, verification } = engine.polygon({
    vertices: [[0, 0], [10, 0], [10, 5], [8, 5], [8, 8], [0, 8]], unit: 'cm',
  });
  const corner = verification.screen[3], label = tags(svg).filter(t => t.name === 'text')[6];
  expect(Number(label.x)).toBeLessThan(corner[0]);
  expect(Number(label.y)).toBeGreaterThan(corner[1]);
});

it('keeps each probability label outside the slope of its own tree branch', () => {
  const nodes = tags(engine.probabilityTree(tree).svg);
  for (const [index, line] of nodes.entries()) {
    if (line.name !== 'line') continue;
    const label = nodes[index + 1];
    expect(label.name).toBe('text');
    if (Number(line.y2) > Number(line.y1)) expect(Number(label.y) - Number(line.y2)).toBeGreaterThan(13);
    else expect(Number(label.y)).toBeLessThan(Number(line.y2));
  }
});
