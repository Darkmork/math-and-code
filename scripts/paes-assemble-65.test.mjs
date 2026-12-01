import { afterAll, beforeAll, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { families as m1 } from '../paes-agents/families/m1.mjs';
import { families as m2 } from '../paes-agents/families/m2.mjs';
import { createPlan, generateSlot } from './paes-generator.mjs';
import { exportPortableItem, renderItemNote } from './paes-obsidian-item.mjs';

const root = mkdtempSync(join(tmpdir(), 'ensayo-m1-'));
const matrix = {
  version: 1, examSize: 65, prueba: 'M1',
  quotas: {
    eje: { numeros: 65, algebra_y_funciones: 0, geometria: 0, probabilidad_y_estadistica: 0 },
    habilidad: { resolver_problemas: 65, modelar: 0, argumentar: 0, representar: 0 },
    dificultad: { 1: 0, 2: 65, 3: 0, 4: 0, 5: 0 }, clave: { A: 17, B: 16, C: 16, D: 16 },
  },
  constraints: { maxPerFamily: 65, requireUniqueFamilyModeEdition: true },
};
const writeJson = (path, obj) => writeFileSync(path, JSON.stringify(obj));
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const ids = Array.from({ length: 65 }, (_, index) => String.fromCharCode(97 + Math.floor(index / 26), 97 + index % 26));

function makeRun(name, rows) {
  const run = join(root, name);
  const form = { id: 'forma-1', slots: [] };
  const traces = [];
  const seed = 'prueba-ensayo';
  const formSlots = createPlan([...m1, ...m2], seed).forms[0].slots;
  for (const { id, prompt = id, mode = id, key, edition = 1, familyId = 'm1-niveles' } of rows) {
    const family = m1.find(f => f.familyId === familyId);
    const slot = formSlots.find(s => s.familyId === familyId);
    const itemId = name + '-' + id;
    const entry = { ...slot, slotId: itemId, itemId, claveObjetivo: key };
    const { record, trace } = generateSlot(entry, family, seed);
    record.stem = prompt;
    const dir = join(run, form.id, itemId);
    mkdirSync(dir, { recursive: true });
    const markdown = renderItemNote(record);
    writeFileSync(join(dir, itemId + '.md'), markdown);
    const bundle = exportPortableItem(dir);
    writeJson(join(dir, itemId + '.json'), bundle);
    form.slots.push({ ...entry, mode });
    traces.push({ ...trace, mode, params: { ...trace.params, edition }, noteSha256: sha(markdown), bundleSha256: bundle.sha256 });
  }
  writeJson(join(run, 'plan.json'), { runId: name, seed, forms: [form] });
  writeJson(join(run, 'traces.json'), traces);
  return run;
}

function cli({ exam = 'prueba', out = join(root, 'salida'), runs = ['primera', 'segunda'], matrixPath = 'matriz.json', seed = 'ensayo' } = {}) {
  return spawnSync(process.execPath, ['scripts/paes-assemble-65.mjs', '--exam-id', exam, '--seed', seed,
    '--matrix', join(root, matrixPath), '--out', out, ...runs.flatMap(run => ['--run', join(root, run)])], { encoding: 'utf8' });
}

beforeAll(() => {
  writeJson(join(root, 'matriz.json'), matrix);
  const rows = ids.map((id, i) => ({ id, key: 'ABCD'[i % 4] }));
  makeRun('primera', rows.slice(0, 33));
  makeRun('segunda', rows.slice(33));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('ensambla por CLI 65 preguntas con sus claves y copias canónicas portables en el orden reproducible de la semilla', () => {
  const result = cli({ runs: ['primera', 'primera', 'segunda'] });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  const dest = join(root, 'salida/prueba');
  const manifest = readJson(join(dest, 'manifest.json'));
  const exam = readFileSync(join(dest, 'Ensayo.md'), 'utf8');
  const keys = readFileSync(join(dest, 'Claves.md'), 'utf8');
  expect(manifest.status).toBe('DRAFT');
  expect(manifest.items).toHaveLength(65);
  expect(new Set(manifest.items.map(i => i.itemId)).size).toBe(65);
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  for (const [index, entry] of manifest.items.entries()) {
    expect(entry.number).toBe(index + 1);
    const bundle = exportPortableItem(join(dest, entry.note));
    expect(bundle.sha256).toBe(entry.bundleSha256);
    expect(bundle.item.itemId).toBe(entry.itemId);
    expect(bundle.item.status).toBe('DRAFT');
    counts[bundle.item.correctKey]++;
    expect(exam).toContain('## ' + entry.number + '\n\n' + bundle.item.stem);
    for (const { key, text } of bundle.item.options) expect(exam).toContain(key + ') ' + text);
    expect(keys).toContain('| ' + entry.number + ' | ' + bundle.item.correctKey + ' |');
    expect(exam).not.toContain(bundle.item.resolution);
  }
  expect(counts).toEqual(matrix.quotas.clave);
  for (const [id, seed] of [['igual', 'ensayo'], ['distinto', 'nuevo']]) {
    expect(cli({ exam: id, seed }).status).toBe(0);
    const order = readJson(join(root, 'salida', id, 'manifest.json')).items.map(i => i.itemId);
    expect(JSON.stringify(order) === JSON.stringify(manifest.items.map(i => i.itemId))).toBe(id === 'igual');
  }
  expect(cli().status).toBe(1);
});

it('bloquea una selección forzada con texto o estructura repetida entre corridas', () => {
  for (const [name, row] of [
    ['texto', { id: 'extra', prompt: ids[0], key: 'D' }],
    ['modo', { id: 'extra', mode: ids[0], key: 'D' }],
  ]) {
    makeRun(name, [row]);
    const quota = structuredClone(matrix);
    quota.quotas.clave.D++;
    quota.quotas.clave.B--;
    writeJson(join(root, 'forzada.json'), quota);
    const result = cli({ exam: name, runs: ['primera', 'segunda', name], matrixPath: 'forzada.json' });
    expect(result.stderr).toMatch(/sin selecci[oó]n|inviable/iu);
    expect(result.status).toBe(1);
    expect(existsSync(join(root, 'salida', name))).toBe(false);
  }
});

it('rechaza déficits, límites de familia y matrices inválidas sin dejar artefactos', () => {
  for (const [id, change, runs] of [
    ['deficit', () => {}, ['primera']],
    ['familia', m => { m.constraints.maxPerFamily = 64; }],
    ['totales', m => { m.quotas.dificultad[1] = 1; }],
    ['tipo', m => { m.quotas.clave.A = '17'; }],
    ['eje', m => { m.quotas.eje = { ...m.quotas.eje, extra: 0 }; }],
    ['repetir', m => { m.constraints.requireUniqueFamilyModeEdition = false; }],
  ]) {
    const custom = structuredClone(matrix);
    change(custom);
    writeJson(join(root, id + '.json'), custom);
    const result = cli({ exam: id, matrixPath: id + '.json', runs });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/matriz|inviable|sin selección/iu);
    expect(existsSync(join(root, 'salida', id))).toBe(false);
  }
});

it('rechaza una salida dentro de un vault incluso a través de un enlace y protege el directorio destino', () => {
  const vault = join(root, 'vault');
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  symlinkSync(vault, join(root, 'alias'));
  const result = cli({ out: join(root, 'alias/nuevo') });
  expect(result.stderr).toMatch(/Obsidian/iu);
  expect(readdirSync(vault)).toEqual(['.obsidian']);
  expect(cli({ exam: '../fuera' }).status).toBe(1);
  expect(existsSync(join(root, 'fuera'))).toBe(false);
});

it('elige alternativas compatibles con todas las cuotas cuando hay candidatos repetidos de otra corrida', () => {
  makeRun('opciones', [
    { id: 'texto', prompt: ids[0], familyId: 'm1-prismas', key: 'B' },
    { id: 'compatible', familyId: 'm1-prismas', key: 'D' },
    { id: 'copia', mode: ids[0], key: 'C' },
  ]);
  const mixed = structuredClone(matrix);
  mixed.constraints.maxPerFamily = 64;
  mixed.quotas.eje.numeros = mixed.quotas.habilidad.resolver_problemas = mixed.quotas.dificultad[2] = 64;
  mixed.quotas.eje.geometria = mixed.quotas.habilidad.modelar = mixed.quotas.dificultad[3] = 1;
  writeJson(join(root, 'mixta.json'), mixed);
  const result = cli({ exam: 'mixta', runs: ['primera', 'segunda', 'opciones'], matrixPath: 'mixta.json' });
  expect(result.status).toBe(0);
  const { items } = readJson(join(root, 'salida/mixta/manifest.json'));
  const prism = items.filter(i => i.familyId === 'm1-prismas');
  expect(prism).toHaveLength(1);
  expect(prism[0]).toMatchObject({ eje: 'geometria', habilidad: 'modelar', dificultad: 3 });
  const texts = items.map(i => exportPortableItem(join(root, 'salida/mixta', i.note)).item.stem);
  expect(new Set(texts).size).toBe(65);
  expect(new Set(items.map(i => JSON.stringify([i.familyId, i.mode, i.edition]))).size).toBe(65);
});

it('detecta notas fuente editadas después de exportar el bundle y conserva el destino limpio', () => {
  const run = makeRun('alterado', [{ id: 'tardio', key: 'A' }]);
  writeFileSync(join(run, 'forma-1/alterado-tardio/alterado-tardio.md'), 'Editado después de exportar.');
  const result = cli({ exam: 'alterado', runs: ['primera', 'segunda', 'alterado'] });
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/nota|discrepancia/iu);
  expect(existsSync(join(root, 'salida/alterado'))).toBe(false);
});

it('admite el mismo ítem regenerado con idéntico contenido y nuevas fechas de historial', () => {
  const original = 'primera-' + ids[0];
  const run = join(root, 'regenerada');
  const firstRun = join(root, 'primera');
  const plan = readJson(join(firstRun, 'plan.json'));
  plan.forms[0].slots = plan.forms[0].slots.slice(0, 1);
  plan.runId = 'regenerada';
  const [trace] = readJson(join(firstRun, 'traces.json'));
  const dir = join(run, 'forma-1', original);
  mkdirSync(dir, { recursive: true });
  const { item } = exportPortableItem(join(firstRun, 'forma-1', original));
  for (const event of item.history) event.at = '2027-01-01T00:00:00.000Z';
  const markdown = renderItemNote(item);
  writeFileSync(join(dir, original + '.md'), markdown);
  const bundle = exportPortableItem(dir);
  writeJson(join(dir, original + '.json'), bundle);
  writeJson(join(run, 'plan.json'), plan);
  writeJson(join(run, 'traces.json'), [{ ...trace, noteSha256: sha(markdown), bundleSha256: bundle.sha256 }]);
  const result = cli({ exam: 'regenerada', runs: ['primera', 'segunda', 'regenerada'] });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  const { items } = readJson(join(root, 'salida/regenerada/manifest.json'));
  expect(items.filter(i => i.itemId === original)).toHaveLength(1);
});
