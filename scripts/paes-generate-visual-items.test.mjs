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
    expect(item.options.find(o => o.key === item.correctKey).text).toBe(spec.example.answer);
    const wrong = item.options.filter(o => o.key !== item.correctKey);
    expect(wrong.map(o => o.text)).toEqual(spec.example.distractorValues);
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
