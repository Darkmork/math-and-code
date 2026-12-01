import { deepStrictEqual, ok } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';
import blueprint from '../paes-agents/blueprints/m1-exam-65-visual.json' with { type: 'json' };
import blueprintSchema from '../paes-agents/schemas/m1-exam-65-visual.schema.json' with { type: 'json' };
import itemSchema from '../paes-agents/schemas/item.schema.json' with { type: 'json' };
import sourceSchema from '../paes-agents/schemas/source.schema.json' with { type: 'json' };
import registry from '../paes-agents/sources/registry.json' with { type: 'json' };
import { checkDestination } from './paes-assemble-65.mjs';
import { loadCurriculum } from './paes-curriculum.mjs';
import { verifyVisualRun } from './paes-generate-visual-items.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import { findDuplicates, validateAnswerUniqueness, validateDistractors } from './paes-item-validation.mjs';
import { exportPortableItem, renderItemNote, verifyPortableExport } from './paes-obsidian-item.mjs';

const keys = [...'ABCD'];
const defaultCatalogs = ['na', 'gp'].map(id =>
  fileURLToPath(new URL('../paes-agents/text-items/m1-text-specs-' + id + '.json', import.meta.url)));
const ajv = new Ajv2020({ strictTypes: false, validateFormats: false });
ajv.addSchema(sourceSchema, 'source.schema.json');
const checkBlueprint = ajv.compile(blueprintSchema);
const checkItem = ajv.compile(itemSchema);
const curriculum = loadCurriculum(blueprint.prueba, blueprint.curriculumVersion);
const source = registry.sources.find(s => s.id === curriculum.officialSourceId);
const hasText = value => typeof value === 'string' && Boolean(value.trim());
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/u.test(value);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

function checkSpec(slot, spec) {
  const message = 'Ficha textual inválida para ' + slot.slotId;
  deepStrictEqual([spec.eje, spec.contenido, spec.habilidad, spec.dificultad],
    [slot.eje, slot.contenido, slot.habilidad, slot.dificultad], message);
  ok(safeId(spec.id) && [spec.familyId, spec.mode, spec.stem, spec.answer, spec.resolution, spec.structure].every(hasText)
    && (spec.data === undefined || spec.data === '' || hasText(spec.data)), message);
  const proof = spec.solverCertificate;
  ok(proof && hasText(proof.method) && hasText(proof.evidence), message + ' · certificado');
  if (Object.hasOwn(proof, 'computedAnswer')) deepStrictEqual(proof.computedAnswer, spec.answer, message + ' · respuesta del certificado');
  ok(Array.isArray(spec.distractors) && spec.distractors.length === 3
    && spec.distractors.every(d => [d?.text, d?.errorId, d?.rationale].every(hasText))
    && new Set(spec.distractors.map(d => d.errorId)).size === 3, message + ' · distractores');
}

function readAssignments(textPaths, visualRun) {
  ok(checkBlueprint(blueprint), ajv.errorsText(checkBlueprint.errors));
  const visual = verifyVisualRun(visualRun);
  const specs = textPaths.flatMap(path => {
    const catalog = readJson(path);
    deepStrictEqual([catalog.version, catalog.prueba, catalog.curriculumVersion], [1, blueprint.prueba, curriculum.version]);
    ok(Array.isArray(catalog.specs), 'Faltan las fichas textuales.');
    return catalog.specs;
  });
  const byText = new Map(specs.map(spec => [spec.slotId, spec]));
  const byVisual = new Map(visual.entries.map(entry => [entry.slotId, entry]));
  ok(specs.length === 47 && byText.size === 47 && byVisual.size === 18, 'Se requieren 47 cupos textuales y 18 visuales únicos.');
  const ids = new Set();
  const assignments = blueprint.slots.map((slot, index) => {
    deepStrictEqual([slot.numero, slot.slotId], [index + 1, 'M1-' + String(index + 1).padStart(2, '0')]);
    ok(curriculum.contents[slot.eje]?.includes(slot.contenido) && curriculum.skills.includes(slot.habilidad), 'Fuera del temario: ' + slot.slotId);
    const entry = byVisual.get(slot.slotId), spec = byText.get(slot.slotId);
    ok(slot.requiereFigura ? entry && !spec && entry.itemId === slot.specId : spec && !entry, 'Asignación incorrecta: ' + slot.slotId);
    if (spec) checkSpec(slot, spec);
    const itemId = entry?.itemId ?? spec.id;
    ok(!ids.has(itemId.toLowerCase()), 'ID repetido: ' + itemId);
    ids.add(itemId.toLowerCase());
    return { slot, itemId, spec, entry };
  });
  return { visual, assignments };
}

function makeTextDraft(slot, spec, at) {
  const wrongKeys = keys.filter(key => key !== slot.claveObjetivo);
  const distractors = spec.distractors.map(({ rationale, errorId }, i) => ({ key: wrongKeys[i], errorId, rationale }));
  const options = keys.map(key => ({ key, text: key === slot.claveObjetivo ? spec.answer : spec.distractors[wrongKeys.indexOf(key)].text }));
  const author = 'equipo-editorial-m1';
  const record = {
    itemId: spec.id, version: 1, slotId: slot.slotId, familyId: spec.familyId, status: 'NEED',
    prueba: blueprint.prueba, curriculumVersion: curriculum.version, eje: slot.eje, habilidad: slot.habilidad,
    dificultad: { nivel: slot.dificultad, etiqueta: itemSchema.properties.dificultad.properties.etiqueta.enum[slot.dificultad - 1],
      tipo: 'editorial_provisional', justificacion: slot.objetivo, confianza: 0.5 },
    unit: slot.contenido, content: slot.contenido, cognitiveDemand: slot.objetivo, representations: [slot.representacion],
    format: { type: 'standard', optionCount: 4 }, author, stem: spec.stem, ...(spec.data ? { data: spec.data } : {}),
    options, correctKey: slot.claveObjetivo, resolution: spec.resolution, distractors, estimatedTimeSeconds: 75 + 15 * slot.dificultad,
    assets: [], sources: [source], transformationNote: 'Redacción original de la ficha ' + spec.id + '. El temario fundamenta la clasificación curricular.',
    reviews: {}, history: [],
  };
  const brief = transitionItem(record, { to: 'BRIEF', actor: author, reason: 'Asignación del cupo textual.', at });
  return transitionItem(brief, { to: 'DRAFT', actor: author, reason: 'Incorporación de alternativas, solución y certificado de la ficha.', at });
}

function readCorpus(path) {
  const bytes = readFileSync(path), references = JSON.parse(bytes);
  ok(Array.isArray(references) && references.length > 0 && references.every(r => hasText(r?.itemId) && hasText(r.stem)
    && Number.isSafeInteger(r.version) && r.version > 0 && (r.data === undefined || hasText(r.data))), 'Corpus de referencia vacío o inválido.');
  return { references, sha256: sha(bytes) };
}

function auditDuplicates(items, corpus) {
  const seen = new Set(corpus.references.map(r => r.itemId));
  for (const [i, item] of items.entries()) {
    ok(!seen.has(item.itemId), 'El ID ya existe en el corpus o en el ensayo: ' + item.itemId);
    seen.add(item.itemId);
    const matches = findDuplicates(item, items.slice(0, i)).concat(findDuplicates(item, corpus.references));
    ok(!matches.length, item.slotId + ' coincide con ' + matches.map(m => m.itemId + ' (' + m.reasons.join(', ') + ')').join(', '));
  }
  return { internalPairs: items.length * (items.length - 1) / 2, referenceCount: corpus.references.length,
    referencePairs: items.length * corpus.references.length, corpusSha256: corpus.sha256, matches: 0 };
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function contactSheet(entries) {
  const cards = entries.map(e => `<article><h2>Pregunta ${e.numero}</h2><p>${escapeHtml(e.objetivo)}</p>
${e.asset ? '<img src="' + e.asset + '" alt="' + escapeHtml(e.alt) + '">' : ''}
<p>${escapeHtml(e.contenido)} · Clave ${e.clave}</p><a href="${e.note}">Ficha</a> · <a href="${e.bundle}">Bundle</a> · <a href="${e.trace}">Traza</a></article>`);
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Índice del ensayo M1</title><style>body{font:1rem/1.5 system-ui,sans-serif;color:#192e38;max-width:80rem;margin:auto;padding:1rem}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1rem}article{padding:1rem;border:1px solid #aebdc3;break-inside:avoid}
h2{margin:0}img{max-width:100%;height:auto}a{color:#185270}</style><h1>Índice del ensayo M1</h1>
<p>65 borradores para revisión editorial · 18 figuras</p><p><a href="Ensayo.md">Ensayo</a> · <a href="Claves.md">Claves</a></p><main>${cards.join('\n')}</main></html>\n`;
}

// All paths come from the checked assignments, including when reading an existing exam.
function processExam({ root, examId, generatedAt, visualRun, visual, assignments, corpus, writing }) {
  const expectedFiles = [];
  const file = (path, expected) => {
    expectedFiles.push(path);
    const destination = join(root, path);
    if (writing) {
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, expected, { flag: 'wx' });
    }
    ok(readFileSync(destination).equals(Buffer.from(expected)), 'Contenido inconsistente: ' + path);
    return sha(expected);
  };
  const items = [], entries = [];
  const exam = ['# Ensayo de Competencia Matemática 1', '', 'Selecciona una alternativa por pregunta.', ''];
  const keySheet = ['# Claves del ensayo M1', '', '| Pregunta | Clave | Ficha |', '| ---: | :---: | --- |'];
  for (const { slot, itemId, spec, entry } of assignments) {
    const dir = 'items/' + itemId, note = dir + '/' + itemId + '.md', bundle = dir + '/' + itemId + '.json', trace = dir + '/trace.json';
    const asset = entry?.asset;
    let assetSha256, noteSha256, exportSha256, traceSha256;
    if (entry) {
      const copy = (path, expectedHash) => {
        const bytes = readFileSync(join(visualRun, path));
        ok(sha(bytes) === expectedHash, 'Cambió el archivo de origen: ' + path);
        return file(path, bytes);
      };
      assetSha256 = copy(asset, entry.assetSha256);
      noteSha256 = copy(note, entry.noteSha256);
      exportSha256 = copy(bundle, entry.exportSha256);
      traceSha256 = copy(trace, entry.traceSha256);
    } else {
      const draft = makeTextDraft(slot, spec, generatedAt);
      noteSha256 = file(note, renderItemNote(draft));
      const portable = exportPortableItem(join(root, dir));
      deepStrictEqual(portable.item, draft);
      exportSha256 = file(bundle, json(portable));
      traceSha256 = file(trace, json({ slotId: slot.slotId, itemId, familyId: spec.familyId, mode: spec.mode, structure: spec.structure,
        answer: spec.answer, correctKey: slot.claveObjetivo, solverCertificate: spec.solverCertificate, distractors: draft.distractors,
        noteSha256, bundleSha256: portable.sha256, exportSha256 }));
    }
    const portable = readJson(join(root, bundle));
    const { item } = verifyPortableExport(portable);
    deepStrictEqual(portable, exportPortableItem(join(root, dir)), 'Nota o figura distinta del bundle: ' + slot.slotId);
    ok(checkItem(item), slot.slotId + ' · ' + ajv.errorsText(checkItem.errors));
    deepStrictEqual([item.status, item.itemId, item.slotId, item.prueba, item.curriculumVersion, item.eje, item.content,
      item.habilidad, item.dificultad.nivel, item.representations, item.cognitiveDemand, item.correctKey, item.options.map(o => o.key), item.assets.length],
    ['DRAFT', itemId, slot.slotId, blueprint.prueba, curriculum.version, slot.eje, slot.contenido, slot.habilidad, slot.dificultad,
      [slot.representacion], slot.objetivo, slot.claveObjetivo, keys, Number(slot.requiereFigura)]);
    const errors = [...validateAnswerUniqueness(item).errors, ...validateDistractors(item).errors];
    ok(!errors.length, slot.slotId + ' · ' + errors.join(' '));
    const answer = spec?.answer ?? readJson(join(root, trace)).answer;
    deepStrictEqual(item.options.filter(o => o.text === answer).map(o => o.key), [slot.claveObjetivo]);
    items.push(item);
    exam.push('## ' + slot.numero, '', item.stem, '');
    if (entry) {
      deepStrictEqual(item.data, '![' + entry.alt + '](' + item.assets[0].path + ')');
      exam.push('![' + entry.alt + '](' + asset + ')', '');
    } else if (item.data) exam.push(item.data, '');
    for (const option of item.options) exam.push(option.key + ') ' + option.text, '');
    keySheet.push('| ' + slot.numero + ' | ' + item.correctKey + ' | [Ficha ' + slot.numero + '](' + note + ') |');
    entries.push({ ...slot, itemId, familyId: item.familyId, clave: item.correctKey, note, noteSha256,
      bundle, bundleSha256: portable.sha256, exportSha256, trace, traceSha256, ...(entry ? { asset, assetSha256, alt: entry.alt } : { mode: spec.mode }) });
  }
  const duplicates = auditDuplicates(items, corpus);
  const files = { exam: 'Ensayo.md', keys: 'Claves.md', index: 'contact-sheet.html' };
  const manifest = { version: 1, examId, generatedAt, status: 'DRAFT', prueba: blueprint.prueba, curriculumVersion: curriculum.version,
    blueprintId: blueprint.id, blueprintVersion: blueprint.version, visualRunId: visual.runId, count: items.length,
    visualCount: visual.entries.length, textCount: items.length - visual.entries.length, duplicates, files,
    examSha256: file(files.exam, exam.join('\n')), keysSha256: file(files.keys, keySheet.join('\n') + '\n'),
    indexSha256: file(files.index, contactSheet(entries)), items: entries };
  file('manifest.json', json(manifest));
  const filesOnDisk = readdirSync(resolve(root), { recursive: true, withFileTypes: true }).filter(entry => !entry.isDirectory());
  deepStrictEqual(filesOnDisk.map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')).sort(), expectedFiles.sort(),
    'El directorio contiene archivos ajenos al ensayo.');
  ok(filesOnDisk.every(entry => entry.isFile()), 'El ensayo contiene enlaces no portables.');
  return manifest;
}

function inputs({ visualRun, referencesPath, textPaths = defaultCatalogs }) {
  ok(hasText(visualRun) && hasText(referencesPath), 'Se requieren --visual-run y --references.');
  return { visualRun, ...readAssignments(textPaths, visualRun), corpus: readCorpus(referencesPath) };
}

export function verifyVisualExam(root, options) {
  const { examId, generatedAt } = readJson(join(root, 'manifest.json'));
  ok(safeId(examId) && hasText(generatedAt) && new Date(generatedAt).toISOString() === generatedAt, 'Metadatos de ensayo inválidos.');
  return processExam({ root, examId, generatedAt, ...inputs(options), writing: false });
}

export function buildVisualExam({ out, examId, ...options }) {
  ok(safeId(examId) && hasText(out), 'Se requieren --exam-id seguro y --out.');
  checkDestination(out);
  const destination = resolve(out, examId);
  ok(!existsSync(destination), 'Ya existe el ensayo ' + examId);
  const sources = inputs(options);
  mkdirSync(dirname(destination), { recursive: true });
  const lock = destination + '.lock';
  mkdirSync(lock);
  let stage;
  try {
    ok(!existsSync(destination), 'Ya existe el ensayo ' + examId);
    stage = mkdtempSync(join(dirname(destination), '.' + examId + '-'));
    const manifest = processExam({ root: stage, examId, generatedAt: new Date().toISOString(), ...sources, writing: true });
    renameSync(stage, destination);
    stage = undefined;
    return manifest;
  } finally {
    if (stage) rmSync(stage, { force: true, recursive: true });
    rmSync(lock, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({ options: { 'visual-run': { type: 'string' }, references: { type: 'string' },
      verify: { type: 'string' }, out: { type: 'string' }, 'exam-id': { type: 'string' } } });
    const options = { visualRun: values['visual-run'], referencesPath: values.references };
    const result = values.verify ? verifyVisualExam(values.verify, options)
      : buildVisualExam({ ...options, out: values.out, examId: values['exam-id'] });
    console.log(json({ examId: result.examId, count: result.count, status: result.status, duplicates: result.duplicates }).trim());
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
