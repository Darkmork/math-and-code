import { deepStrictEqual, ok } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';
import blueprint from '../paes-agents/blueprints/m1-exam-65-visual.json' with { type: 'json' };
import catalog from '../paes-agents/visual-items/m1-visual-specs.json' with { type: 'json' };
import blueprintSchema from '../paes-agents/schemas/m1-exam-65-visual.schema.json' with { type: 'json' };
import catalogSchema from '../paes-agents/schemas/m1-visual-specs.schema.json' with { type: 'json' };
import itemSchema from '../paes-agents/schemas/item.schema.json' with { type: 'json' };
import sourceSchema from '../paes-agents/schemas/source.schema.json' with { type: 'json' };
import registry from '../paes-agents/sources/registry.json' with { type: 'json' };
import { loadCurriculum } from './paes-curriculum.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import { validateAnswerUniqueness } from './paes-item-validation.mjs';
import { exportPortableItem, renderItemNote, verifyPortableExport } from './paes-obsidian-item.mjs';
import { renderSvgAsset } from './paes-svg-assets.mjs';
import { solveVisualSpec } from './paes-visual-solvers.mjs';

const ajv = new Ajv2020({ strictTypes: false, validateFormats: false });
ajv.addSchema(sourceSchema, 'source.schema.json');
const checkBlueprint = ajv.compile(blueprintSchema), checkCatalog = ajv.compile(catalogSchema), checkItem = ajv.compile(itemSchema);
const curriculum = loadCurriculum(blueprint.prueba, blueprint.curriculumVersion);
const source = registry.sources.find(s => s.id === curriculum.officialSourceId);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const author = 'generador-visual-paes';
const keys = [...'ABCD'];
const graphUnits = {
  'm1-visual-03': { xUnit: 'min', yUnit: 'vueltas' },
  'm1-visual-04': { xUnit: 'min', yUnit: 'L' },
  'm1-visual-05': { xUnit: 'h', yUnit: '°C' },
};

function assignments() {
  ok(checkBlueprint(blueprint), ajv.errorsText(checkBlueprint.errors));
  ok(checkCatalog(catalog), ajv.errorsText(checkCatalog.errors));
  const slots = blueprint.slots.filter(slot => slot.requiereFigura);
  deepStrictEqual([slots.length, new Set(slots.map(s => s.slotId)).size, new Set(slots.map(s => s.specId)).size], [18, 18, 18]);
  return slots.map(slot => {
    const spec = catalog.specs.find(s => s.id === slot.specId);
    ok(spec, 'Falta ficha visual de ' + slot.slotId);
    deepStrictEqual([spec.slotId, spec.visualType, spec.task, spec.eje, spec.contenido, spec.habilidad, spec.dificultad],
      [slot.slotId, slot.tipoFigura, slot.objetivo, slot.eje, slot.contenido, slot.habilidad, slot.dificultad]);
    return { slot, spec };
  });
}

function makeDraft({ slot, spec }, at) {
  const itemId = spec.id;
  const data = { ...spec.example.assetData, ...graphUnits[spec.id] };
  const { svg, verification } = renderSvgAsset(spec.visualType, data);
  const proof = solveVisualSpec(spec, verification);
  const [, width, height] = /<svg\b[^>]*?\bwidth="(\d+)" height="(\d+)"/u.exec(svg);
  const asset = { path: 'assets/' + itemId + '.svg', width: Number(width), height: Number(height),
    alt: data.desc, provenance: 'Figura original generada desde la ficha ' + spec.id + '.', sha256: digest(svg) };
  const wrongKeys = keys.filter(key => key !== slot.claveObjetivo);
  const [answer, ...wrongAnswers] = spec.example.justifications ?? proof.choices;
  const options = keys.map(key => ({ key, text: key === slot.claveObjetivo ? answer : wrongAnswers[wrongKeys.indexOf(key)] }));
  const distractors = wrongKeys.map((key, i) => ({ key, rationale: spec.distractors[i] }));
  const record = { itemId, version: 1, familyId: spec.id, slotId: slot.slotId, status: 'NEED', prueba: blueprint.prueba,
    curriculumVersion: curriculum.version, eje: slot.eje, habilidad: slot.habilidad,
    dificultad: { nivel: slot.dificultad, etiqueta: itemSchema.properties.dificultad.properties.etiqueta.enum[slot.dificultad - 1],
      tipo: 'editorial_provisional', justificacion: slot.objetivo, confianza: 0.5 },
    unit: slot.contenido, content: slot.contenido, cognitiveDemand: slot.objetivo, representations: [slot.representacion],
    format: { type: 'standard', optionCount: 4 }, author, stem: spec.example.stem,
    data: '![' + asset.alt + '](' + asset.path + ')', options, correctKey: slot.claveObjetivo, resolution: proof.resolution,
    distractors, estimatedTimeSeconds: 75 + 15 * slot.dificultad, assets: [asset], sources: [source],
    transformationNote: 'Enunciado y figura originales del ejemplo de ' + spec.id + '. El temario fundamenta su clasificación curricular.',
    reviews: {}, history: [] };
  const brief = transitionItem(record, { to: 'BRIEF', actor: author, at, reason: 'Cupo visual asignado en el blueprint M1.' });
  const item = transitionItem(brief, { to: 'DRAFT', actor: author, at, reason: 'Solución y alternativas verificadas con la figura.' });
  ok(checkItem(item), ajv.errorsText(checkItem.errors));
  const unique = validateAnswerUniqueness(item);
  ok(unique.valid, unique.errors.join(' '));
  const trace = { itemId, slotId: slot.slotId, specId: spec.id, visualType: spec.visualType,
    params: proof.params, assetData: data, verification, solver: spec.solver, resolution: proof.resolution,
    answer, correctKey: item.correctKey, distractorValues: wrongAnswers, svgChecks: spec.svgChecks,
    ...(spec.example.justifications ? { computedValues: proof.choices } : {}) };
  return { item, svg, trace };
}

function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function contactSheet(entries) {
  const cards = entries.map(entry => {
    const { slotId, specId, asset, bundle, trace, note, alt, eje, habilidad, dificultad, correctKey, stem, visualType } = entry;
    return `<article><h2>${escapeHtml(slotId)}</h2><p>${escapeHtml(stem)}</p>
<img src="${escapeHtml(asset)}" alt="${escapeHtml(alt)}">
<p>${escapeHtml(eje.replaceAll('_', ' '))} · ${escapeHtml(habilidad.replaceAll('_', ' '))} · Dificultad ${dificultad} · Clave ${correctKey}</p>
<p>${escapeHtml(specId)} · ${escapeHtml(visualType)}</p><a href="${escapeHtml(note)}">Nota</a> · <a href="${escapeHtml(bundle)}">Export JSON</a> · <a href="${escapeHtml(trace)}">Traza</a></article>`;
  });
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ítems visuales M1</title><style>
*{box-sizing:border-box}body{font:1rem/1.5 system-ui,sans-serif;color:#152938;margin:2rem auto;padding:0 1rem;max-width:85rem}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,30rem),1fr));gap:1rem}
article{padding:1.25rem;border:1px solid #aab9c2;border-radius:.4rem;break-inside:avoid}h2{margin:0}img{display:block;max-width:100%;height:auto;margin:auto}
a{color:#124e78}@media print{main{display:block}article{margin-bottom:1rem}}</style>
<h1>Ítems visuales M1</h1><p>${entries.length} borradores · Admisión 2027</p><main>${cards.join('\n')}</main></html>\n`;
}

function pathsFor(id) {
  const dir = 'items/' + id;
  return { note: dir + '/' + id + '.md', asset: dir + '/assets/' + id + '.svg', bundle: dir + '/' + id + '.json', trace: dir + '/trace.json' };
}

// Read mode reconstructs the same expected file set from the input contracts.
// No manifest path is used to locate an item or a file.
function processRun(root, runId, generatedAt, writing) {
  const file = (path, bytes) => {
    if (writing) writeFileSync(join(root, path), bytes);
    else ok(readFileSync(join(root, path)).equals(Buffer.from(bytes)), 'Contenido o hash inconsistente: ' + path);
    return digest(bytes);
  };
  const entries = assignments().map(assignment => {
    const { item, svg, trace } = makeDraft(assignment, generatedAt);
    const paths = pathsFor(item.itemId);
    const dir = join(root, 'items', item.itemId);
    if (writing) mkdirSync(join(dir, 'assets'), { recursive: true });
    const assetSha256 = file(paths.asset, svg);
    const noteSha256 = file(paths.note, renderItemNote(item));
    const portable = exportPortableItem(dir);
    deepStrictEqual(portable.item, item);
    verifyPortableExport(portable);
    const exportSha256 = file(paths.bundle, json(portable)), bundleSha256 = portable.sha256;
    const traceSha256 = file(paths.trace, json({ ...trace, assetSha256, noteSha256, bundleSha256, exportSha256 }));
    return { itemId: item.itemId, slotId: item.slotId, specId: trace.specId, numero: assignment.slot.numero,
      visualType: trace.visualType, eje: item.eje, habilidad: item.habilidad, dificultad: item.dificultad.nivel,
      correctKey: item.correctKey, stem: item.stem, alt: item.assets[0].alt, ...paths,
      assetSha256, noteSha256, exportSha256, bundleSha256, traceSha256 };
  });
  const sheet = 'contact-sheet.html';
  const contactSheetSha256 = file(sheet, contactSheet(entries));
  const manifest = { version: 1, runId, generatedAt, status: 'DRAFT', prueba: blueprint.prueba, curriculumVersion: curriculum.version,
    blueprintId: blueprint.id, blueprintVersion: blueprint.version, catalogVersion: catalog.version, count: entries.length,
    contactSheet: sheet, contactSheetSha256, entries };
  file('manifest.json', json(manifest));
  return manifest;
}

function validRunId(id) {
  ok(typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/u.test(id), 'Se requiere un --run-id válido.');
}

export function verifyVisualRun(root) {
  const { runId, generatedAt } = readJson(join(root, 'manifest.json'));
  validRunId(runId);
  return processRun(root, runId, generatedAt, false);
}

export function generateVisualItems({ out, runId }) {
  validRunId(runId);
  ok(typeof out === 'string' && out.trim(), 'Se requiere --out.');
  const parent = resolve(out), destination = join(parent, runId);
  mkdirSync(parent, { recursive: true });
  ok(!existsSync(destination), 'Ya existe la corrida ' + runId);
  const lock = destination + '.lock';
  mkdirSync(lock);
  let stage;
  try {
    ok(!existsSync(destination), 'Ya existe la corrida ' + runId);
    stage = mkdtempSync(join(parent, '.' + runId + '-'));
    processRun(stage, runId, new Date().toISOString(), true);
    const manifest = verifyVisualRun(stage);
    renameSync(stage, destination);
    stage = undefined;
    return manifest;
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true });
    rmSync(lock, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { out: { type: 'string' }, 'run-id': { type: 'string' } } });
    const result = generateVisualItems({ out: values.out, runId: values['run-id'] });
    console.log(json({ runId: result.runId, count: result.count, status: result.status,
      manifest: resolve(values.out, result.runId, 'manifest.json') }).trim());
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
