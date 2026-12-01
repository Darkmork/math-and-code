import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { auditFastBatch } from './paes-fast-batch.mjs';
import { createPlan, generateSlot, verifyCoverage, verifyGeneratedSlot } from './paes-generator.mjs';
import { findDuplicates } from './paes-item-validation.mjs';
import { exportPortableItem, renderItemNote, verifyPortableExport } from './paes-obsidian-item.mjs';

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const itemDir = (root, form, slot) => join(root, form.id, slot.itemId);
const bundlePath = (root, form, slot) => join(itemDir(root, form, slot), slot.itemId + '.json');

const targetSeconds = 1800;

function verifyTiming({ elapsedSeconds, stages, targetSeconds: reportedTarget, targetMet }) {
  const stageNames = ['preparationSeconds', 'generationExportSeconds', 'auditSeconds'];
  const durations = stageNames.map(name => stages?.[name]);
  if (reportedTarget !== targetSeconds || targetMet !== (elapsedSeconds < targetSeconds)
    || ![elapsedSeconds, ...durations].every(value => Number.isFinite(value) && value >= 0)
    || !isDeepStrictEqual(Object.keys(stages).sort(), stageNames.toSorted())) {
    throw new Error('Benchmark inconsistente: meta o tiempos inválidos.');
  }
  // The three shared clock boundaries partition elapsed time, up to floating-point roundoff.
  const stageTotal = durations.reduce((total, seconds) => total + seconds, 0);
  if (Math.abs(stageTotal - elapsedSeconds) > Math.max(1e-9, elapsedSeconds * Number.EPSILON * 4)) {
    throw new Error('Benchmark inconsistente: duración total y etapas.');
  }
}

function readCorpus(root, inputs) {
  const portable = [], reference = [];
  for (const entry of inputs) {
    const bytes = readFileSync(resolve(root, entry.path));
    if (digest(bytes) !== entry.sha256) throw new Error('Cambió el corpus: ' + entry.path);
    const value = JSON.parse(bytes);
    if (entry.kind === 'bundle') {
      const verified = verifyPortableExport(value);
      portable.push({ bundle: value, item: verified.item, path: entry.path });
    } else if (entry.kind === 'references' && Array.isArray(value)) {
      for (const item of value) {
        if (typeof item.itemId !== 'string' || !item.itemId.trim() || !Number.isSafeInteger(item.version) || item.version < 1
          || typeof item.stem !== 'string' || !item.stem.trim() || (item.data !== undefined && typeof item.data !== 'string')) {
          throw new Error('Referencia externa inválida en ' + entry.path);
        }
        reference.push(item);
      }
    } else throw new Error('Formato de corpus desconocido: ' + entry.path);
  }
  return { portable, reference };
}

function manifestFor(root, form, plan, corpus) {
  const dir = join(root, form.id);
  return {
    workflowVersion: 1, batchId: form.batchId, slotIds: form.slots.map(s => s.slotId), blueprint: 'blueprint.json',
    entries: form.slots.map(slot => ({ bundle: relative(dir, bundlePath(root, form, slot)), flags: [] })),
    corpus: [
      ...corpus.portable.map(entry => relative(dir, resolve(root, entry.path))),
      ...plan.forms.filter(other => other.id !== form.id).flatMap(other =>
        other.slots.map(slot => relative(dir, bundlePath(root, other, slot)))),
    ],
  };
}

function openForm(root, form, plan, corpus) {
  const dir = join(root, form.id);
  const manifest = readJson(join(dir, 'manifest.json'));
  const blueprint = readJson(join(dir, 'blueprint.json'));
  if (!isDeepStrictEqual(manifest, manifestFor(root, form, plan, corpus))
    || !isDeepStrictEqual(blueprint, { id: form.batchId, version: 1, slots: form.slots })) {
    throw new Error('Manifiesto o blueprint incompleto en ' + form.id);
  }
  return {
    ...manifest, blueprint,
    corpus: manifest.corpus.map(path => readJson(resolve(dir, path))),
    entries: manifest.entries.map(entry => ({ ...entry, bundle: readJson(resolve(dir, entry.bundle)) })),
  };
}

function sourceFiles() {
  const base = fileURLToPath(new URL('../', import.meta.url));
  const packDir = join(base, 'paes-agents/families');
  const paths = [
    ...readdirSync(packDir, { recursive: true }).filter(name => name.endsWith('.mjs')).map(name => join('paes-agents/families', name)),
    ...['generator', 'generate-100', 'fast-batch', 'item-workflow', 'item-validation', 'obsidian-item', 'curriculum']
      .map(name => 'scripts/paes-' + name + '.mjs'),
    ...['m1', 'm2'].map(test => 'paes-agents/curriculum/' + test + '-admision-2027.json'),
    'paes-agents/sources/registry.json', 'paes-agents/schemas/item.schema.json', 'paes-agents/schemas/source.schema.json', 'package-lock.json',
  ];
  return Object.fromEntries(paths.sort().map(path => [path, digest(readFileSync(join(base, path)))]));
}

function crossCheck(root, plan, families, corpus) {
  const reports = [];
  const results = [];
  const traces = readJson(join(root, 'traces.json'));
  verifyCoverage(plan, traces);
  const byId = new Map(traces.map(trace => [trace.itemId, trace]));
  for (const form of plan.forms) {
    const manifest = openForm(root, form, plan, corpus);
    for (const [index, { bundle }] of manifest.entries.entries()) {
      const slot = form.slots[index];
      const disk = exportPortableItem(itemDir(root, form, slot));
      const trace = byId.get(slot.itemId);
      if (disk.sha256 !== bundle.sha256 || disk.sha256 !== trace.bundleSha256 || digest(disk.note.markdown) !== trace.noteSha256
        || disk.item.status !== 'DRAFT' || disk.note.path !== slot.itemId + '.md') {
        throw new Error('Discrepancia entre nota, export y traza: ' + slot.itemId);
      }
      const family = families.find(f => f.familyId === slot.familyId);
      const record = disk.item;
      verifyGeneratedSlot(slot, family, plan.seed, trace, record);
      if (corpus.reference.some(r => r.itemId === record.itemId) || findDuplicates(record, corpus.reference).length) {
        throw new Error('Coincidencia con el corpus de referencia en ' + slot.itemId);
      }
      results.push(record);
    }
    const report = auditFastBatch(manifest, { preflight: true });
    if (report.status !== 'READY_FOR_REVIEW') throw new Error(form.id + ': ' + report.errors.join(' '));
    reports.push({ form: form.id, ...report });
  }
  verifyCoverage(plan, results);
  return reports;
}

function summarize(corpus, reports) {
  const corpusCount = corpus.reference.length + corpus.portable.length;
  return {
    status: 'READY_FOR_REVIEW', generatedCount: reports.reduce((count, report) => count + report.items.length, 0),
    corpusCount, corpusEmpty: corpusCount === 0, portableCorpusCount: corpus.portable.length,
    referenceCorpusCount: corpus.reference.length,
    forms: reports.map(report => ({
      form: report.form, status: report.status, items: report.items.length, sample: report.sample,
      fullReviewCount: report.items.filter(item => item.fullReviewReasons.length).length,
      uncheckedOptionCount: report.items.flatMap(item => item.uncheckedOptionKeys).length,
    })),
  };
}

export function verifyRun(root, families, hashes = {}) {
  const plan = readJson(join(root, 'plan.json'));
  const { runId, corpusInputs, implementationSha256, ...saved } = plan;
  if (!isDeepStrictEqual(saved, createPlan(families, plan.seed)) || !isDeepStrictEqual(implementationSha256, hashes)) {
    throw new Error('El plan difiere de las familias, fuentes o semilla.');
  }
  const benchmark = readJson(join(root, 'benchmark.json'));
  verifyTiming(benchmark);
  const corpus = readCorpus(root, corpusInputs);
  const reports = crossCheck(root, plan, families, corpus);
  for (const report of reports) {
    if (!isDeepStrictEqual(report, readJson(join(root, report.form, 'preflight.json')))) {
      throw new Error('El preflight guardado difiere del comprobado en ' + report.form);
    }
  }
  for (const [key, value] of Object.entries({ runId, seed: plan.seed, ...summarize(corpus, reports) })) {
    if (!isDeepStrictEqual(value, benchmark[key])) throw new Error('Benchmark inconsistente: ' + key);
  }
  return { runId, status: 'READY_FOR_REVIEW', generatedCount: benchmark.generatedCount, reports };
}

function generateInDirectory(root, plan, families, corpus) {
  const traces = [];
  const compared = [...corpus.portable.map(entry => entry.item), ...corpus.reference];
  const externalIds = new Set(compared.map(record => record.itemId));
  const structures = new Map(families.map(family => [family.familyId, new Set()]));
  for (const form of plan.forms) {
    const dir = join(root, form.id);
    mkdirSync(dir);
    writeJson(join(dir, 'blueprint.json'), { id: form.batchId, version: 1, slots: form.slots });
    writeJson(join(dir, 'manifest.json'), manifestFor(root, form, plan, corpus));
    for (const slot of form.slots) {
      if (externalIds.has(slot.itemId)) throw new Error('Identidad presente en el corpus: ' + slot.itemId);
      const family = families.find(f => f.familyId === slot.familyId);
      const used = structures.get(family.familyId);
      const { record, trace } = generateSlot(slot, family, plan.seed, { corpus: compared, structures: used });
      const itemRoot = itemDir(root, form, slot);
      mkdirSync(itemRoot);
      const markdown = renderItemNote(record);
      writeFileSync(join(itemRoot, slot.itemId + '.md'), markdown);
      const bundle = exportPortableItem(itemRoot);
      verifyPortableExport(bundle);
      writeJson(bundlePath(root, form, slot), bundle);
      traces.push({ ...trace, noteSha256: digest(markdown), bundleSha256: bundle.sha256 });
      compared.push(record);
      used.add(trace.structure);
    }
  }
  writeJson(join(root, 'traces.json'), traces);
}

export function runGeneration({ families, seed, runId, out = 'paes-generated', corpusPaths = [], referencePaths = [], hashes = {} }) {
  const start = performance.now();
  if (typeof runId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/u.test(runId)) throw new Error('runId inválido.');
  const finalDir = resolve(out, runId);
  mkdirSync(dirname(finalDir), { recursive: true });
  if (existsSync(finalDir)) throw new Error('Ya existe la corrida ' + runId);
  const lock = finalDir + '.lock';
  mkdirSync(lock);
  let stage;
  try {
    if (existsSync(finalDir)) throw new Error('Ya existe la corrida ' + runId);
    stage = mkdtempSync(join(dirname(finalDir), '.' + runId + '-'));
    const plan = createPlan(families, seed);
    const corpusInputs = [];
    const copyDir = join(stage, 'corpus');
    mkdirSync(copyDir);
    for (const [i, path] of corpusPaths.entries()) {
      const bytes = readFileSync(path);
      const local = 'corpus/bundle-' + (i + 1) + '.json';
      writeFileSync(join(stage, local), bytes);
      corpusInputs.push({ kind: 'bundle', path: local, sha256: digest(bytes) });
    }
    for (const path of referencePaths) {
      const absolute = resolve(path);
      corpusInputs.push({ kind: 'references', path: absolute, sha256: digest(readFileSync(absolute)) });
    }
    const corpus = readCorpus(stage, corpusInputs);
    writeJson(join(stage, 'plan.json'), { ...plan, runId, corpusInputs, implementationSha256: hashes });
    const genStart = performance.now();
    const preparationSeconds = (genStart - start) / 1000;
    generateInDirectory(stage, plan, families, corpus);
    const auditStart = performance.now();
    const generationExportSeconds = (auditStart - genStart) / 1000;
    const reports = crossCheck(stage, plan, families, corpus);
    for (const report of reports) writeJson(join(stage, report.form, 'preflight.json'), report);
    const end = performance.now();
    const auditSeconds = (end - auditStart) / 1000;
    const elapsedSeconds = (end - start) / 1000;
    const benchmark = {
      runId, seed: plan.seed, ...summarize(corpus, reports), elapsedSeconds, targetSeconds, targetMet: elapsedSeconds < targetSeconds,
      stages: { preparationSeconds, generationExportSeconds, auditSeconds }, nodeVersion: process.version,
    };
    writeJson(join(stage, 'benchmark.json'), benchmark);
    renameSync(stage, finalDir);
    stage = undefined;
    return benchmark;
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true });
    rmSync(lock, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: {
      seed: { type: 'string' }, 'run-id': { type: 'string' }, out: { type: 'string' }, verify: { type: 'string' },
      corpus: { type: 'string', multiple: true }, 'reference-corpus': { type: 'string', multiple: true },
    } });
    const [{ families: m1 }, { families: m2 }] = await Promise.all([
      import('../paes-agents/families/m1.mjs'), import('../paes-agents/families/m2.mjs'),
    ]);
    const families = [...m1, ...m2];
    const hashes = sourceFiles();
    const report = values.verify ? verifyRun(resolve(values.verify), families, hashes)
      : runGeneration({ families, seed: values.seed, runId: values['run-id'], out: values.out,
        corpusPaths: values.corpus, referencePaths: values['reference-corpus'], hashes });
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ status: 'BLOCKED', error: error.message }, null, 2));
    process.exitCode = 1;
  }
}
