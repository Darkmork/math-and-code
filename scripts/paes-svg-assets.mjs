// Run: node scripts/paes-svg-assets.mjs --demo > /tmp/paes-contacto.html
import { pathToFileURL } from 'node:url';

const W = 480, H = 300;
const left = 55, right = W - 38, top = 32, bottom = H - 43;
const ink = '#222';

function requireValue(condition, message) {
  if (!condition) throw new RangeError(message);
}

function finite(value) {
  requireValue(Number.isFinite(value), 'Se esperaba un número finito.');
  return value;
}

function positive(value) {
  requireValue(finite(value) > 0, 'La longitud o paso debe ser positivo.');
  return value;
}

function list(values, min, max, name) {
  requireValue(Array.isArray(values) && values.length >= min && values.length <= max &&
    Array.from(values).every(v => v !== undefined), 'Lista inválida: ' + name);
  return values;
}

function string(s) {
  requireValue(typeof s === 'string' && s.trim() &&
    // oxlint-disable-next-line no-control-regex -- XML 1.0 character repertoire.
    !/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(s), 'Texto XML inválido.');
  return s;
}

function escape(s) {
  return string(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function number(value) {
  return String(Number(finite(value).toPrecision(12)));
}

function display(value) {
  return number(value).replace('.', ',');
}

function line(x1, y1, x2, y2, extra = '') {
  return `<line x1="${number(x1)}" y1="${number(y1)}" x2="${number(x2)}" y2="${number(y2)}" ${extra}/>`;
}

function label(x, y, s, anchor = 'middle') {
  return `<text x="${number(x)}" y="${number(y)}" text-anchor="${anchor}" fill="${ink}" stroke="none">${escape(s)}</text>`;
}

function dot(x, y, radius = 4, fill = ink) {
  return `<circle cx="${number(x)}" cy="${number(y)}" r="${number(radius)}" fill="${fill}"/>`;
}

function rect(x, y, width, height, fill) {
  return `<rect x="${number(x)}" y="${number(y)}" width="${number(width)}" height="${number(height)}" fill="${fill}"/>`;
}

function shape(kind, points) {
  return `<${kind} points="${points.map(p => p.map(number).join(',')).join(' ')}" fill="none"/>`;
}

function asset(kind, data, title, desc, elements, verification, width = W, height = H) {
  const description = escape(data.desc ?? desc);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-description="${description}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>${escape(data.title ?? title)}</title><desc>${description}</desc>` +
    `<rect width="100%" height="100%" fill="white"/><g stroke="${ink}" stroke-width="1.6" fill="none" font-family="sans-serif" font-size="13">${elements.join('')}</g></svg>`;
  return { svg, verification: { kind, ...verification } };
}

function pair(values) {
  return list(values, 2, 2, 'par').map(finite);
}

function domain(values) {
  const [lo, hi] = pair(values);
  positive(hi - lo);
  return [lo, hi];
}

function inside(value, [lo, hi]) {
  requireValue(finite(value) >= lo && value <= hi, 'Valor fuera del dominio.');
  return value;
}

function scale([lo, hi], a, b) {
  return v => finite(a + (v - lo) / (hi - lo) * (b - a));
}

function ticks([lo, hi], step) {
  if (step === undefined) {
    const ideal = positive((hi - lo) / 5);
    const power = positive(10 ** Math.floor(Math.log10(ideal)));
    const fraction = ideal / power;
    step = (fraction < 1.5 ? 1 : fraction < 3.5 ? 2 : fraction < 7.5 ? 5 : 10) * power;
  }
  positive(step);
  const count = Math.floor((hi - lo) / step + 1e-10);
  requireValue(count <= 64, 'Demasiadas marcas para este dominio.');
  return Array.from({ length: count + 1 }, (_, i) => finite(Math.min(hi, lo + i * step)));
}

function axisX(values, x, y) {
  return values.flatMap(v => [line(x(v), y - 4, x(v), y + 4), label(x(v), y + 20, display(v))]);
}

export function numberLine(data) {
  const bounds = domain(data.domain);
  const x = scale(bounds, left, right);
  const values = ticks(bounds, data.step);
  const marks = list(data.points ?? [], 0, 64, 'puntos').map(p => ({
    value: inside(p?.value, bounds), label: string(p?.label), x: x(p.value),
  }));
  const y = 72;
  const elements = [line(left, y, right, y), ...axisX(values, x, y)];
  for (const p of marks) elements.push(dot(p.x, y), label(p.x, y - 14, p.label));
  return asset('numberLine', data, 'Recta numérica', `Dominio de ${display(bounds[0])} a ${display(bounds[1])}. ` +
    marks.map(p => `${p.label} en ${display(p.value)}`).join('. '), elements,
    { points: marks, ticks: values.map(value => ({ value, x: x(value) })) }, W, 125);
}

// Preserve one scale for both axes, including non-square domains.
function frame(xs, ys) {
  const dx = positive(xs[1] - xs[0]), dy = positive(ys[1] - ys[0]);
  const unit = positive(Math.min((right - left) / dx, (bottom - top) / dy));
  const x0 = (left + right - dx * unit) / 2, y0 = (bottom + top + dy * unit) / 2;
  return { x: scale(xs, x0, x0 + dx * unit), y: scale(ys, y0, y0 - dy * unit) };
}

function graph(data, xName = 'x', yName = 'y') {
  const xs = domain(data.xDomain), ys = domain(data.yDomain);
  // Different physical quantities use independent axis scales.
  const separateScales = xName !== 'x' && yName !== 'y' && data.xUnit !== data.yUnit;
  const width = separateScales ? 360 : W;
  const { x, y } = separateScales
    ? { x: scale(xs, left, width - 38), y: scale(ys, bottom, top) }
    : frame(xs, ys);
  const axisY = y(Math.min(ys[1], Math.max(ys[0], 0)));
  const axisXpos = x(Math.min(xs[1], Math.max(xs[0], 0)));
  const elements = [line(x(xs[0]), axisY, x(xs[1]), axisY), line(axisXpos, y(ys[0]), axisXpos, y(ys[1])),
    xName === 'x' ? label(x(xs[1]) + 13, axisY + 4, xName) : label((x(xs[0]) + x(xs[1])) / 2, H - 6, xName),
    yName === 'y' ? label(axisXpos, y(ys[1]) - 12, yName) : label(left, top - 12, yName, 'start')];
  elements.push(...axisX(ticks(xs, data.xStep), x, axisY));
  for (const v of ticks(ys, data.yStep)) {
    elements.push(line(axisXpos - 4, y(v), axisXpos + 4, y(v)));
    if (y(v) !== axisY) elements.push(label(axisXpos - 8, y(v) + 4, display(v), 'end'));
  }
  return { xs, ys, x, y, elements, width };
}

function drawPoints(rawPoints, { xs, ys, x, y, elements }, min = 0) {
  return list(rawPoints, min, 2000, 'puntos').map(p => {
    const [px, py] = pair(p);
    const screen = [x(inside(px, xs)), y(inside(py, ys))];
    elements.push(dot(...screen));
    return { value: [px, py], screen };
  });
}

function pointGraph(kind, data) {
  const plot = graph(data);
  const { xs, ys, elements } = plot;
  const points = drawPoints(data.points ?? [], plot, kind === 'scatterPlot' ? 1 : 0);
  const title = kind === 'scatterPlot' ? 'Diagrama de dispersión' : 'Plano cartesiano';
  return asset(kind, data, title, `Eje x de ${xs.map(display).join(' a ')}. Eje y de ${ys.map(display).join(' a ')}. ` +
    points.map(p => '(' + p.value.map(display).join('; ') + ')').join(', '), elements, { points });
}

export const coordinatePlane = data => pointGraph('coordinatePlane', data);
export const scatterPlot = data => pointGraph('scatterPlot', data);

// Coefficients are highest degree first. Intersect each sampled segment with
// the visible y interval to avoid connecting branches across an invisible gap.
export function functionPlot(data) {
  const xName = data.xUnit === undefined ? 'x' : 'x (' + string(data.xUnit) + ')';
  const yName = data.yUnit === undefined ? 'y' : 'y (' + string(data.yUnit) + ')';
  const plot = graph(data, xName, yName);
  const { xs, ys, x, y, elements } = plot;
  const coefficients = list(data.coefficients, 1, 9, 'coeficientes').map(finite);
  const sample = px => [px, coefficients.reduce((v, c) => finite(v * px + c), 0)];
  const segments = [];
  let run, a = sample(xs[0]);
  for (let i = 1; i <= 256; i++) {
    const b = sample(xs[0] + (xs[1] - xs[0]) * (i / 256));
    if (Math.max(a[1], b[1]) < ys[0] || Math.min(a[1], b[1]) > ys[1]) {
      run = undefined;
    } else {
      const clip = p => {
        const py = Math.max(ys[0], Math.min(ys[1], p[1]));
        return py === p[1] ? p : [a[0] + (b[0] - a[0]) * ((py - a[1]) / finite(b[1] - a[1])), py];
      };
      if (!run) { run = [clip(a)]; segments.push(run); }
      run.push(clip(b));
      if (b[1] < ys[0] || b[1] > ys[1]) run = undefined;
    }
    a = b;
  }
  requireValue(segments.length, 'Función fuera del área visible.');
  for (const s of segments) elements.push(shape('polyline', s.map(([px, py]) => [x(px), y(py)])));
  const points = drawPoints(data.points === undefined ? [] : data.points, plot);
  for (const { value: [px, py] } of points) {
    const [, expected] = sample(px);
    // Horner evaluation can lose relative precision near a root through cancellation.
    const magnitude = coefficients.reduce((sum, c) => finite(sum * Math.abs(px) + Math.abs(c)), 0);
    const tolerance = 2 * coefficients.length * Number.EPSILON * magnitude;
    requireValue(Math.abs(expected - py) <= tolerance, 'La marca debe pertenecer a la función.');
  }
  const marks = points.map(p => '(' + p.value.map(display).join('; ') + ')').join(', ');
  const description = `Polinomio de coeficientes ${coefficients.map(display).join('; ')} en orden decreciente. ` +
    `${xName} de ${xs.map(display).join(' a ')}. ${yName} de ${ys.map(display).join(' a ')}.` +
    (marks ? ' Puntos marcados: ' + marks + '.' : '');
  return asset('functionPlot', data, 'Gráfica de función', description, elements, { coefficients, segments, points }, plot.width);
}

export function barChart(data) {
  const bars = list(data.bars, 1, 40, 'barras').map(b => ({ label: string(b?.label), value: finite(b?.value) }));
  const lo = Math.min(0, ...bars.map(b => b.value)), hi = Math.max(0, ...bars.map(b => b.value));
  const bounds = domain([lo, hi === lo ? 1 : hi]);
  const y = scale(bounds, bottom, top), baseline = y(0);
  const slot = Math.max(55, ...bars.map(b => b.label.length * 9 + 14));
  const width = Math.max(W, left + bars.length * slot + 36);
  const step = (width - 36 - left) / bars.length;
  const elements = [line(left, top, left, bottom), line(left, baseline, width - 36, baseline)];
  for (const v of ticks(bounds)) elements.push(label(left - 8, y(v) + 4, display(v), 'end'));
  const marks = bars.map((b, i) => {
    const x = left + (i + 0.5) * step;
    const height = Math.abs(y(b.value) - baseline);
    elements.push(rect(x - step * 0.3, Math.min(baseline, y(b.value)), step * 0.6, height, '#444'),
      label(x, bottom + 28, b.label), label(x, y(b.value) + (b.value < 0 ? 16 : -8), display(b.value)));
    return { ...b, x, y: y(b.value), height };
  });
  return asset('barChart', data, 'Gráfico de barras', bars.map(b => b.label + ' ' + display(b.value)).join('; '),
    elements, { baseline, bars: marks }, width);
}

export function boxPlot(data) {
  const values = list(data.summary, 5, 5, 'resumen de cinco números').map(finite);
  requireValue(values.every((v, i) => !i || v >= values[i - 1]), 'Resumen desordenado.');
  const bounds = domain(data.domain ?? (values[0] === values[4] ? [values[0] - 1, values[4] + 1] : [values[0], values[4]]));
  const x = scale(bounds, left, right), positions = values.map(v => x(inside(v, bounds)));
  const [min, q1, median, q3, max] = positions;
  const elements = [line(min, 65, q1, 65), line(q3, 65, max, 65), line(min, 52, min, 78), line(max, 52, max, 78),
    rect(q1, 44, q3 - q1, 42, 'white'), line(median, 44, median, 86, 'stroke-width="3"'),
    line(left, 110, right, 110), ...axisX(ticks(bounds, data.step), x, 110)];
  return asset('boxPlot', data, 'Diagrama de cajón', 'Mínimo, primer cuartil, mediana, tercer cuartil y máximo: ' +
    values.map(display).join('; '), elements, { summary: values, positions }, W, 150);
}

function cross(a, b, c) {
  return finite((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
}

function edgesIntersect(a, b, c, d) {
  const inBox = (p, q, v) => v.every((n, i) => n >= Math.min(p[i], q[i]) && n <= Math.max(p[i], q[i]));
  const [u, v, w, z] = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)].map(Math.sign);
  return (u * v < 0 && w * z < 0) || (!u && inBox(a, b, c)) || (!v && inBox(a, b, d)) ||
    (!w && inBox(c, d, a)) || (!z && inBox(c, d, b));
}

function measure(v, unit) {
  return display(v) + (unit === undefined ? '' : ' ' + string(unit));
}

function polygonAsset(kind, data) {
  const vertices = list(data.vertices, 3, kind === 'triangle' ? 3 : 26, 'vértices').map(pair);
  const n = vertices.length;
  const labels = data.labels === undefined ? vertices.map((_, i) => String.fromCharCode(65 + i))
    : list(data.labels, n, n, 'etiquetas').map(string);
  requireValue(data.showMeasures === undefined || typeof data.showMeasures === 'boolean', 'showMeasures requiere un booleano.');
  const sideLengths = vertices.map((a, i) => {
    const b = vertices[(i + 1) % n];
    requireValue(cross(a, b, vertices[(i + 2) % n]) !== 0, 'Vértices consecutivos colineales.');
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      requireValue(!edgesIntersect(a, b, vertices[j], vertices[(j + 1) % n]), 'Polígono con autointersección.');
    }
    return positive(Math.hypot(b[0] - a[0], b[1] - a[1]));
  });
  const signedArea = finite(vertices.reduce((sum, b, i) => sum + cross(vertices[0], b, vertices[(i + 1) % n]) / 2, 0));
  const area = positive(Math.abs(signedArea));
  const xs = vertices.map(p => p[0]), ys = vertices.map(p => p[1]);
  const { x, y } = frame([Math.min(...xs), Math.max(...xs)], [Math.min(...ys), Math.max(...ys)]);
  const screen = vertices.map(p => [x(p[0]), y(p[1])]);
  const elements = [shape('polygon', screen)];
  const normals = screen.map((a, i) => {
    const b = screen[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
    const scale = Math.sign(signedArea) / Math.hypot(dx, dy);
    return [-dy * scale, dx * scale];
  });
  const descriptions = [];
  screen.forEach(([ax, ay], i) => {
    const [bx, by] = screen[(i + 1) % n], normal = normals[i], prev = normals[(i + n - 1) % n];
    // Leave room for the two side measurements in the notch of a concave corner.
    const turn = cross(vertices[(i + n - 1) % n], vertices[i], vertices[(i + 1) % n]);
    const gap = Math.sign(turn) === Math.sign(signedArea) ? 11 : -11;
    elements.push(label(ax + gap * (normal[0] + prev[0]), ay + 5 + gap * (normal[1] + prev[1]), labels[i]));
    if (data.showMeasures !== false) {
      const exact = sideLengths[i];
      const rounded = Number(exact.toPrecision(4));
      const approximate = Math.abs(exact - rounded) > 4 * Number.EPSILON * exact;
      const length = (approximate ? '≈ ' : '') + measure(rounded, data.unit);
      const gap = 9 + Math.abs(normal[0]) * length.length * 3.8;
      const labelX = (ax + bx) / 2 + gap * normal[0];
      const halfText = length.length * 3.8;
      elements.push(label(Math.max(halfText, Math.min(W - halfText, labelX)),
        (ay + by) / 2 + 4 + 16 * normal[1], length));
      descriptions.push(labels[i] + labels[(i + 1) % n] + ' ' + length);
    }
  });
  return asset(kind, data, kind === 'triangle' ? 'Triángulo' : 'Polígono',
    `Vértices ${labels.join(', ')}. ${descriptions.join('; ')}`, elements, { vertices, screen, sideLengths, area });
}

export const triangle = data => polygonAsset('triangle', data);
export const polygon = data => polygonAsset('polygon', data);

function circleAsset(kind, data) {
  const radius = positive(data.radius), half = 99, cx = W / 2, cy = H / 2;
  const elements = [dot(cx, cy, half, 'white'), line(cx, cy, cx, cy + half, 'stroke-dasharray="5 3"'),
    dot(cx, cy, 3), label(cx + 7, cy + half / 2, measure(radius, data.unit), 'start')];
  const verification = { radius, center: [cx, cy], screenRadius: half };
  let desc = 'Centro O y radio ' + measure(radius, data.unit) + '.';
  elements.push(label(cx - 9, cy + 15, 'O'));
  if (data.chordAngles !== undefined || kind === 'chord') {
    const angles = pair(data.chordAngles).map(deg => ((deg % 360) + 360) % 360);
    requireValue(angles[0] !== angles[1], 'La cuerda necesita dos extremos distintos.');
    const unitPoints = angles.map(deg => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)]);
    const screen = unitPoints.map(([u, v]) => [cx + u * half, cy - v * half]);
    const endpoints = unitPoints.map(p => p.map(value => value * radius));
    verification.endpoints = endpoints;
    verification.chordLength = positive(Math.hypot(endpoints[0][0] - endpoints[1][0], endpoints[0][1] - endpoints[1][1]));
    elements.push(line(...screen[0], ...screen[1], 'stroke-width="2.4"'));
    screen.forEach(([px, py], i) => elements.push(dot(px, py, 3),
      label(px + unitPoints[i][0] * 14, py - unitPoints[i][1] * 14 + 4, i === 0 ? 'A' : 'B')));
    desc += ` Cuerda AB con extremos a ${angles.map(display).join(' y ')} grados desde la horizontal positiva.`;
  }
  return asset(kind, data, kind === 'chord' ? 'Cuerda de una circunferencia' : 'Circunferencia', desc, elements, verification);
}

export const circle = data => circleAsset('circle', data);
export const chord = data => circleAsset('chord', data);

export function rectangularPrism(data) {
  const length = positive(data.length), width = positive(data.width), height = positive(data.height);
  const volume = positive(length * width * height), surfaceArea = positive(2 * (length * width + length * height + width * height));
  // Cabinet projection. Depth recedes at 45° with half the physical scale.
  const depth = width / (2 * Math.sqrt(2));
  const { x, y } = frame([0, length + depth], [0, height + depth]);
  const front = [[0, 0], [length, 0], [length, height], [0, height]];
  const corners = [...front, ...front.map(([a, b]) => [a + depth, b + depth])].map(([a, b]) => [x(a), y(b)]);
  const edges = [[4, 5], [4, 7], [0, 4], [0, 1], [1, 2], [2, 3], [3, 0], [5, 6], [6, 7], [1, 5], [2, 6], [3, 7]];
  const elements = edges.map(([a, b], i) => line(...corners[a], ...corners[b], i < 3 ? 'stroke-dasharray="5 4"' : ''));
  elements.push(label(x(length / 2), y(0) + 20, measure(length, data.unit)),
    label(x(0) - 10, y(height / 2) + 4, measure(height, data.unit), 'end'),
    label(x(length + depth / 2) + 10, y(depth / 2) + 11, measure(width, data.unit), 'start'));
  return asset('rectangularPrism', data, 'Prisma rectangular',
    'Largo, ancho y alto: ' + [length, width, height].map(v => measure(v, data.unit)).join('; ') + '. Aristas ocultas en línea discontinua.',
    elements, { length, width, height, corners, volume, surfaceArea });
}

export function probabilityTree(data) {
  const nodes = [], edges = [], leaves = [], active = new Set();
  const columns = [], gaps = [];
  function visit(node, path, probability, depth) {
    requireValue(node && typeof node === 'object' && !active.has(node) && depth <= 24 && nodes.length < 500, 'Árbol inválido o demasiado grande.');
    const name = string(node.label);
    const current = { name, depth };
    columns[depth] = Math.max(columns[depth] ?? 0, name.length * 10 + 14);
    nodes.push(current);
    const nextPath = [...path, name];
    if (node.children === undefined) {
      requireValue(depth > 0, 'La raíz necesita ramas.');
      current.row = leaves.length;
      leaves.push({ path: nextPath, probability });
      return current;
    }
    const children = list(node.children, 1, 64, 'ramas');
    const probabilities = children.map(c => inside(c?.probability, [0, 1]));
    requireValue(Math.abs(probabilities.reduce((a, b) => a + b, 0) - 1) <= 1e-12, 'Las probabilidades de cada nodo deben sumar 1.');
    for (const probability of probabilities) {
      gaps[depth] = Math.max(gaps[depth] ?? 0, display(probability).length * 8 + 20);
    }
    active.add(node);
    const rows = children.map((child, i) => {
      const end = visit(child, nextPath, probability * probabilities[i], depth + 1);
      edges.push({ start: current, end, chance: probabilities[i] });
      return end.row;
    });
    active.delete(node);
    current.row = (rows[0] + rows.at(-1)) / 2;
    return current;
  }
  visit(data.root, [], 1, 0);
  const centers = [];
  let width = 8;
  for (const [depth, column] of columns.entries()) {
    centers.push(width + column / 2);
    width += column + (gaps[depth] ?? 0);
  }
  width += 8;
  const rowY = node => 34 + node.row * 58;
  const elements = [];
  for (const { start, end, chance } of edges) {
    const ax = centers[start.depth] + start.name.length * 5 + 7;
    const bx = centers[end.depth] - end.name.length * 5 - 7;
    elements.push(line(ax, rowY(start), bx, rowY(end)));
    // Keep the label outside the branch, including descending branches.
    const offset = end.row > start.row ? 16 : -8;
    elements.push(label(bx - 5, rowY(end) + offset, display(chance), 'end'));
  }
  for (const node of nodes) elements.push(label(centers[node.depth], rowY(node) + 4, node.name));
  return asset('probabilityTree', data, 'Árbol de probabilidades',
    edges.map(e => e.start.name + ' → ' + e.end.name + ' (' + display(e.chance) + ')').join('; '),
    elements, { leaves }, width, Math.max(80, 68 + (leaves.length - 1) * 58));
}

const generators = { numberLine, coordinatePlane, functionPlot, barChart, boxPlot, scatterPlot, triangle, polygon,
  circle, chord, rectangularPrism, probabilityTree };

export function renderSvgAsset(kind, data) {
  requireValue(Object.hasOwn(generators, kind), 'Tipo de figura desconocido.');
  requireValue(data && typeof data === 'object' && !Array.isArray(data), 'Se requiere un objeto de datos.');
  return generators[kind](data);
}

function contactSheet() {
  const plane = { xDomain: [-4, 4], yDomain: [-2, 4] };
  const examples = {
    numberLine: { domain: [-4, 8], step: 2, points: [{ label: 'P', value: 3 }] },
    coordinatePlane: { ...plane, points: [[2, 3]] }, functionPlot: { ...plane, coefficients: [0.5, 0, -1] },
    barChart: { bars: [{ label: 'Lunes', value: 5 }, { label: 'Martes', value: 8 }, { label: 'Miércoles', value: 6 }] },
    boxPlot: { summary: [2, 4, 5, 8, 10] },
    scatterPlot: { ...plane, points: [[-3, -1], [-1, 0], [0, 2], [1, 1], [3, 3]] },
    triangle: { vertices: [[0, 0], [4, 0], [0, 3]], unit: 'cm' },
    polygon: { vertices: [[0, 0], [6, 0], [4, 2], [1, 2]], unit: 'm' },
    circle: { radius: 4, unit: 'cm' }, chord: { radius: 5, chordAngles: [20, 140], unit: 'cm' },
    rectangularPrism: { length: 6, width: 3, height: 4, unit: 'cm' },
    probabilityTree: { root: { label: 'Inicio', children: [
      { label: 'A', probability: 0.4, children: [{ label: 'Sí', probability: 0.5 }, { label: 'No', probability: 0.5 }] },
      { label: 'B', probability: 0.6 },
    ] } },
  };
  const figures = Object.entries(examples).map(([kind, data]) =>
    `<figure><figcaption>${kind}</figcaption>${renderSvgAsset(kind, data).svg}</figure>`);
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Recursos visuales PAES</title><style>body{margin:2rem;font:1rem system-ui}main{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr))}figure{margin:0;border:1px solid #aaa;padding:1rem}svg{display:block;max-width:100%;height:auto;margin:auto}figcaption{font-weight:bold}</style>' +
    '<h1>Recursos visuales PAES</h1><main>' + figures.join('') + '</main></html>';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length === 3 && process.argv[2] === '--demo') process.stdout.write(contactSheet() + '\n');
  else { process.stderr.write('Uso: node scripts/paes-svg-assets.mjs --demo\n'); process.exitCode = 1; }
}
