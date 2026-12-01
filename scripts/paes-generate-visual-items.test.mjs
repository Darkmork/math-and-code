import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import blueprint from '../paes-agents/blueprints/m1-exam-65-visual.json' with { type: 'json' };
import catalog from '../paes-agents/visual-items/m1-visual-specs.json' with { type: 'json' };
import { generateVisualItems, verifyVisualRun } from './paes-generate-visual-items.mjs';
import { verifyPortableExport } from './paes-obsidian-item.mjs';
import { renderSvgAsset } from './paes-svg-assets.mjs';
import { solveVisualSpec } from './paes-visual-solvers.mjs';

const script = fileURLToPath(new URL('./paes-generate-visual-items.mjs', import.meta.url));
const read = file => readFileSync(file, 'utf8');
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const slots = blueprint.slots.filter(slot => slot.requiereFigura);
const cli = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

describe('generación de los cupos visuales M1', () => {
  let parent, root, manifest;
  beforeAll(() => {
    parent = mkdtempSync(join(tmpdir(), 'paes-visual-'));
    const original = join(parent, 'cli');
    const run = cli('--run-id', 'cli', '--out', parent);
    expect(run.status, run.stderr).toBe(0);
    expect(JSON.parse(run.stdout)).toMatchObject({ count: 18, status: 'DRAFT' });
    root = join(parent, 'copia movida');
    cpSync(original, root, { recursive: true });
    rmSync(original, { recursive: true });
    manifest = verifyVisualRun(root);
  });
  afterAll(() => rmSync(parent, { recursive: true, force: true }));

  it('conserva la cobertura, el orden y la hoja de contacto al mover la carpeta', () => {
    expect(manifest.entries.map(e => e.slotId)).toEqual(slots.map(s => s.slotId));
    expect(manifest.count).toBe(18);
    const sheet = read(join(root, manifest.contactSheet));
    expect(sheet.match(/<img /gu)).toHaveLength(18);
    expect(hash(join(root, manifest.contactSheet))).toBe(manifest.contactSheetSha256);
    for (const e of manifest.entries) {
      expect(sheet).toContain('<h2>' + e.slotId + '</h2>');
      expect(sheet).toContain('src="' + e.asset + '"');
      expect(sheet).toContain('href="' + e.bundle + '"');
    }
  });

  it.each(slots)('$slotId respeta la clave, las magnitudes y los archivos portables', slot => {
    const spec = catalog.specs.find(s => s.id === slot.specId);
    const entry = manifest.entries.find(e => e.slotId === slot.slotId);
    const bundle = JSON.parse(read(join(root, entry.bundle)));
    const { item } = verifyPortableExport(bundle);
    expect(item).toMatchObject({ status: 'DRAFT', prueba: 'M1', slotId: slot.slotId, correctKey: slot.claveObjetivo,
      eje: slot.eje, habilidad: slot.habilidad, dificultad: { nivel: slot.dificultad }, content: slot.contenido, reviews: {} });
    expect(item.options.map(o => o.key)).toEqual([...'ABCD']);
    const values = [spec.example.answer, ...spec.example.distractorValues];
    const [answer, ...distractors] = values.map((v, i) => spec.example.justifications
      ? v + ' cm, porque ' + spec.example.justifications[i] : v);
    expect(item.options.find(o => o.key === item.correctKey).text).toBe(answer);
    const wrong = item.options.filter(o => o.key !== item.correctKey);
    expect(wrong.map(o => o.text)).toEqual(distractors);
    expect(item.distractors.map(d => d.key)).toEqual(wrong.map(o => o.key));
    expect(item.resolution).toContain(spec.example.answer);
    expect(item.history.map(event => event.to)).toEqual(['BRIEF', 'DRAFT']);
    expect(item.assets).toHaveLength(1);
    expect(item.assets[0].path).toBe('assets/' + item.itemId + '.svg');
    expect(join(dirname(entry.note), item.assets[0].path)).toBe(entry.asset);
    expect(bundle.note.markdown).toBe(read(join(root, entry.note)));
    expect(bundle.note.markdown).toContain('](' + item.assets[0].path + ')');
    const trace = JSON.parse(read(join(root, entry.trace)));
    expect(trace.params).toEqual(spec.example.values);
    const { svg, verification } = renderSvgAsset(slot.tipoFigura, trace.assetData);
    expect(read(join(root, entry.asset))).toBe(svg);
    expect(trace.verification).toEqual(verification);
    expect(hash(join(root, entry.asset))).toBe(item.assets[0].sha256);
    for (const [path, sha] of [['note', 'noteSha256'], ['asset', 'assetSha256'], ['bundle', 'exportSha256'], ['trace', 'traceSha256']]) {
      expect(hash(join(root, entry[path]))).toBe(entry[sha]);
    }
    expect(entry.bundleSha256).toBe(bundle.sha256);
    if (spec.visualType === 'functionPlot') {
      expect(svg).toContain('x (' + trace.assetData.xUnit + ')');
      expect(svg).toContain('y (' + trace.assetData.yUnit + ')');
    }
  });

  it.each(['note', 'asset', 'trace', 'bundle', 'contactSheet', 'manifest'])('rechaza alteraciones del archivo %s', field => {
    const file = join(root, manifest.entries[0][field] ?? manifest[field] ?? 'manifest.json');
    const original = readFileSync(file);
    try {
      writeFileSync(file, Buffer.concat([original, Buffer.from(' ')]));
      expect(() => verifyVisualRun(root)).toThrow();
    } finally {
      writeFileSync(file, original);
    }
  });

  it('especifica la traslación en P49 y pide justificar el exceso calculado desde la figura en P51', () => {
    const get = n => manifest.entries.find(e => e.numero === n);
    expect(get(49).stem).toMatch(/traslación que lleva la marca inferior a la superior/u);
    const { item } = JSON.parse(read(join(root, get(51).bundle)));
    const trace = JSON.parse(read(join(root, get(51).trace)));
    expect(item.habilidad).toBe('argumentar');
    expect(item.stem).toContain('¿En cuánto se excede y por qué?');
    expect(item.stem).not.toMatch(/\d|centímetros|veinte|diez/iu);
    expect(item.correctKey).toBe('A');
    const [ab, bc, cd] = trace.verification.sideLengths;
    expect([ab, bc, cd]).toEqual([20, 10, 12]);
    expect(trace.computedValues).toEqual([2 * bc, bc, 2 * cd, ab].map(String));
    const [a, b, c, d] = item.options.map(o => o.text);
    expect(a).toMatch(/^20 cm, porque cada perímetro incluye el lado BC.*quedan en el interior/u);
    expect(b).toMatch(/^10 cm, porque .*descontar una copia/u);
    expect(c).toBe(a.replace('20 cm', '24 cm'));
    expect(d).toMatch(/^20 cm, porque la base AB/u);
    expect(trace.answer).toBe(a);
    expect(item.resolution).toContain('2 × 10 cm = 20 cm');
    const spec = structuredClone(catalog.specs.find(s => s.slotId === 'M1-51'));
    spec.example.answer = '24';
    expect(() => solveVisualSpec(spec, trace.verification)).toThrow(/alternativas difieren/u);
  });

  it.each([37, 63])('mantiene legibles las escalas de P%i al ajustar su figura a 301 px', numero => {
    const entry = manifest.entries.find(e => e.numero === numero);
    const svg = read(join(root, entry.asset));
    const { item } = JSON.parse(read(join(root, entry.bundle)));
    const { width } = item.assets[0];
    const scale = Math.min(1, 301 / width);
    expect(Number(/font-size="(\d+)"/u.exec(svg)[1]) * scale).toBeGreaterThanOrEqual(10);
    if (numero === 37) {
      const { verification: { points } } = JSON.parse(read(join(root, entry.trace)));
      expect((points[1].screen[0] - points[0].screen[0]) * scale).toBeGreaterThan(100);
    }
  });

  it('rechaza claves, datos visuales y cantidades del enunciado que contradicen la solución', () => {
    for (const mutate of [
      spec => { spec.example.answer = '26'; }, spec => { spec.example.distractorValues[1] = '20'; },
      spec => { spec.example.stem = spec.example.stem.replace('minuto 7', 'minuto 6'); },
      spec => { spec.example.values.m = 7; }, spec => {
        spec.example.assetData.points = [[1, 6], [3, 12]];
        spec.example.assetData.coefficients[2] = 3;
      },
    ]) {
      const spec = structuredClone(catalog.specs[3]);
      mutate(spec);
      expect(() => solveVisualSpec(spec, renderSvgAsset(spec.visualType, spec.example.assetData).verification)).toThrow();
    }
  });

  it('preserva corridas existentes y rechaza rutas como identificador de corrida', () => {
    const first = readFileSync(join(root, 'manifest.json'));
    expect(() => generateVisualItems({ out: parent, runId: '../escape' })).toThrow(/run-id/u);
    const existing = generateVisualItems({ out: parent, runId: 'existing' });
    expect(() => generateVisualItems({ out: parent, runId: 'existing' })).toThrow(/Ya existe/u);
    expect(verifyVisualRun(join(parent, 'existing'))).toEqual(existing);
    expect(readFileSync(join(root, 'manifest.json'))).toEqual(first);
  });
});
