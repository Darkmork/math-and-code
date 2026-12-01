import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { loadCurriculum } from './paes-curriculum.mjs';
import { findDuplicates } from './paes-item-validation.mjs';
import { verifyPortableExport } from './paes-obsidian-item.mjs';

const size = 65;
const curriculum = loadCurriculum('M1', 'admision-2027');
const keys = [...'ABCD'];
const domains = { eje: curriculum.axes, habilidad: curriculum.skills, dificultad: [...'12345'], clave: keys };
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const digest = value => createHash('sha256').update(value).digest('hex');
const sameKeys = (object, names) => object && isDeepStrictEqual(Object.keys(object).sort(), names.toSorted());
const tuple = (...parts) => JSON.stringify(parts);
const safeId = id => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u.test(id);
const withoutDates = item => ({ ...item, history: item.history.map(({ at: _at, ...event }) => event) });

function validateMatrix(matrix) {
  if (!sameKeys(matrix, ['version', 'examSize', 'prueba', 'quotas', 'constraints'])
    || matrix.version !== 1 || matrix.examSize !== size || matrix.prueba !== 'M1'
    || !sameKeys(matrix.quotas, Object.keys(domains))
    || !sameKeys(matrix.constraints, ['maxPerFamily', 'requireUniqueFamilyModeEdition'])
    || matrix.constraints.requireUniqueFamilyModeEdition !== true
    || !Number.isSafeInteger(matrix.constraints.maxPerFamily) || matrix.constraints.maxPerFamily < 1) {
    throw new Error('Matriz M1 v1 inválida.');
  }
  for (const [field, values] of Object.entries(domains)) {
    const quotas = matrix.quotas[field];
    if (!sameKeys(quotas, values) || !Object.values(quotas).every(n => Number.isSafeInteger(n) && n >= 0)
      || Object.values(quotas).reduce((a, b) => a + b, 0) !== size) throw new Error('Cuotas inválidas en la matriz: ' + field);
  }
}

function readPool(runs, seed) {
  const byId = new Map();
  for (const root of new Set(runs.map(run => realpathSync(run)))) {
    const { forms, runId } = readJson(join(root, 'plan.json'));
    const traces = readJson(join(root, 'traces.json'));
    const byTrace = new Map(traces.map(t => [t.itemId, t]));
    if (byTrace.size !== traces.length) throw new Error('Trazas repetidas en ' + runId);
    for (const form of forms) {
      if (!safeId(form.id)) throw new Error('Forma inválida en ' + runId);
      for (const slot of form.slots.filter(s => s.prueba === 'M1')) {
        const { itemId } = slot;
        if (!safeId(itemId)) throw new Error('itemId inválido en ' + runId);
        const dir = join(root, form.id, itemId);
        const bundle = readJson(join(dir, itemId + '.json'));
        const { item } = verifyPortableExport(bundle);
        if (bundle.note.path !== itemId + '.md' || readFileSync(join(dir, itemId + '.md'), 'utf8') !== bundle.note.markdown) {
          throw new Error('La nota fuente difiere del bundle: ' + itemId);
        }
        const trace = byTrace.get(itemId);
        const edition = trace?.params?.edition;
        if (!Number.isSafeInteger(edition) || edition < 1 || typeof slot.mode !== 'string' || !slot.mode.trim()
          || trace.mode !== slot.mode || trace.familyVersion !== slot.familyVersion
          || trace.bundleSha256 !== bundle.sha256 || trace.noteSha256 !== digest(bundle.note.markdown)
          || ['itemId', 'slotId', 'familyId'].some(k => item[k] !== slot[k] || trace[k] !== slot[k])
          || ['prueba', 'eje', 'habilidad', 'curriculumVersion'].some(k => item[k] !== slot[k])
          || item.dificultad.nivel !== slot.dificultad || item.correctKey !== slot.claveObjetivo) {
          throw new Error('Discrepancia entre traza, cupo y bundle: ' + itemId);
        }
        if (item.status !== 'DRAFT' || bundle.assets.length) continue;
        const structure = tuple(item.familyId, slot.mode, edition);
        const previous = byId.get(itemId);
        if (previous && (previous.structure !== structure || !isDeepStrictEqual(withoutDates(previous.item), withoutDates(item)))) {
          throw new Error('Dos registros distintos comparten itemId: ' + itemId);
        }
        if (!previous) byId.set(itemId, { item, bundle, runId, formId: form.id, mode: slot.mode, edition, structure,
          rank: digest(tuple(seed, itemId)) });
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.rank.localeCompare(b.rank, 'en'));
}

// Solve bounded integer sums. Tighten each variable against the other variables' current
// bounds until stable. Branching partitions the remaining integer interval exhaustively.
function solve(rows, bounds) {
  let changed;
  do {
    changed = false;
    for (const { terms, min, max } of rows) {
      let low = 0, high = 0;
      for (const [i, sign] of terms) {
        const [lo, hi] = bounds[i];
        low += sign === 1 ? lo : -hi;
        high += sign === 1 ? hi : -lo;
      }
      if (low > max || high < min) return;
      for (const [i, sign] of terms) {
        const [lo, hi] = bounds[i];
        const lower = Math.max(lo, sign === 1 ? min - high + hi : low + hi - max);
        const upper = Math.min(hi, sign === 1 ? max - low + lo : high + lo - min);
        if (lower > upper) return;
        if (lower !== lo || upper !== hi) {
          bounds[i] = [lower, upper];
          changed = true;
        }
      }
    }
  } while (changed);

  const i = bounds.findIndex(([lo, hi]) => lo !== hi);
  if (i < 0) return bounds.map(([lo]) => lo);
  const [lo, hi] = bounds[i];
  const mid = Math.ceil((lo + hi) / 2);
  for (const range of [[mid, hi], [lo, mid - 1]]) {
    const child = bounds.slice();
    child[i] = range;
    const answer = solve(rows, child);
    if (answer) return answer;
  }
}

function select(pool, matrix) {
  // Count interchangeable candidates together. Candidates involved in any duplicate
  // relation get their own binary variable so that only the conflicting pairs are excluded.
  const structures = Map.groupBy(pool, p => p.structure);
  const conflicts = [...structures.values()].filter(group => group.length > 1);
  const byId = new Map(pool.map(p => [p.item.itemId, p]));
  for (const [index, candidate] of pool.entries()) {
    const matches = findDuplicates(candidate.item, pool.slice(0, index).map(p => p.item));
    for (const match of matches) conflicts.push([candidate, byId.get(match.itemId)]);
  }
  const distinct = new Set(conflicts.flat());
  const profiles = [...Map.groupBy(pool, ({ item: i }) => tuple(i.familyId, i.eje, i.habilidad, i.dificultad.nivel)).values()];
  const bounds = profiles.map(group => [0, Math.min(group.length, matrix.constraints.maxPerFamily)]);
  const rows = [];
  function limit(variables, min, max = min, subtract = []) {
    rows.push({ terms: [...variables.map(i => [i, 1]), ...subtract.map(i => [i, -1])], min, max });
  }
  const cells = [];
  const indices = new Map();
  for (const [profile, candidates] of profiles.entries()) {
    const groups = Map.groupBy(candidates, p => distinct.has(p) ? p : p.item.correctKey);
    const members = [];
    for (const group of groups.values()) {
      const variable = bounds.length;
      bounds.push([0, group.length]);
      cells.push({ group, variable });
      members.push(variable);
      for (const p of group) indices.set(p, variable);
    }
    limit(members, 0, 0, [profile]);
  }
  for (const group of conflicts) limit(group.map(p => indices.get(p)), 0, 1);
  const heads = profiles.map(([{ item }], i) => ({ i, family: item.familyId, eje: item.eje,
    habilidad: item.habilidad, dificultad: String(item.dificultad.nivel) }));
  for (const family of Map.groupBy(heads, p => p.family).values()) limit(family.map(p => p.i), 0, matrix.constraints.maxPerFamily);
  for (const [field, quotas] of Object.entries(matrix.quotas)) {
    for (const [value, quota] of Object.entries(quotas)) {
      const vars = field === 'clave' ? cells.filter(c => c.group[0].item.correctKey === value).map(c => c.variable)
        : heads.filter(p => p[field] === value).map(p => p.i);
      limit(vars, quota);
    }
  }
  const answer = solve(rows, bounds);
  if (!answer) throw new Error('Matriz inviable para las corridas: sin selección de 65 ítems únicos que cumpla todas las cuotas.');
  const chosen = new Set(cells.flatMap(({ group, variable }) => group.slice(0, answer[variable])));
  return pool.filter(p => chosen.has(p));
}

export function checkDestination(out) {
  let current = resolve(out);
  while (!existsSync(current)) current = dirname(current);
  current = realpathSync(current);
  while (true) {
    if (basename(current).toLowerCase() === 'obsidian' || existsSync(join(current, '.obsidian'))) {
      throw new Error('El destino debe estar fuera de Obsidian.');
    }
    if (current === dirname(current)) break;
    current = dirname(current);
  }
}

function writeExam(dir, selected, matrix, examId, seed) {
  const exam = ['# Ensayo M1', '', 'Borrador para revisión editorial.', ''];
  const keySheet = ['# Claves del ensayo M1', '', '| Pregunta | Clave | Ficha |', '| ---: | :---: | --- |'];
  const items = selected.map(({ item, bundle, runId, formId, mode, edition }, index) => {
    const number = index + 1;
    const note = 'items/' + String(number).padStart(2, '0') + '/ficha.md';
    mkdirSync(dirname(join(dir, note)), { recursive: true });
    writeFileSync(join(dir, note), bundle.note.markdown);
    exam.push('## ' + number, '', item.stem, '');
    if (item.data) exam.push(item.data, '');
    for (const option of item.options) exam.push(option.key + ') ' + option.text, '');
    keySheet.push('| ' + number + ' | ' + item.correctKey + ' | [Ficha ' + number + '](' + note + ') |');
    return { number, itemId: item.itemId, version: item.version, familyId: item.familyId, mode, edition, sourceRun: runId,
      sourceForm: formId, eje: item.eje, habilidad: item.habilidad, dificultad: item.dificultad.nivel, clave: item.correctKey,
      note, bundleSha256: bundle.sha256 };
  });
  const manifest = { version: 1, examId, status: 'DRAFT', prueba: 'M1', seed, matrix, items };
  writeFileSync(join(dir, 'Ensayo.md'), exam.join('\n'));
  writeFileSync(join(dir, 'Claves.md'), keySheet.join('\n') + '\n');
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

export function assembleExam({ runs, matrixPath, out, examId, seed }) {
  if (!safeId(examId) || examId.length > 96 || !runs?.length || !matrixPath || !out || !seed?.trim()) {
    throw new Error('Se requieren --run, --matrix, --out, --exam-id seguro y --seed.');
  }
  checkDestination(out);
  const dest = resolve(out, examId);
  if (existsSync(dest)) throw new Error('Ya existe el ensayo ' + examId);
  const matrix = readJson(matrixPath);
  validateMatrix(matrix);
  const chosen = select(readPool(runs, seed), matrix);
  mkdirSync(dirname(dest), { recursive: true });
  const lock = dest + '.lock';
  mkdirSync(lock);
  let stage;
  try {
    if (existsSync(dest)) throw new Error('Ya existe el ensayo ' + examId);
    stage = mkdtempSync(join(dirname(dest), '.' + examId + '-'));
    writeExam(stage, chosen, matrix, examId, seed);
    renameSync(stage, dest);
    stage = undefined;
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true });
    rmSync(lock, { recursive: true, force: true });
  }
  return { examId, status: 'DRAFT', count: chosen.length, directory: dest };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({ options: { run: { type: 'string', multiple: true }, matrix: { type: 'string' },
      out: { type: 'string' }, 'exam-id': { type: 'string' }, seed: { type: 'string' } } });
    console.log(JSON.stringify(assembleExam({ runs: values.run, matrixPath: values.matrix, out: values.out,
      examId: values['exam-id'], seed: values.seed }), null, 2));
  } catch (error) {
    console.error(JSON.stringify({ status: 'BLOCKED', error: error.message }));
    process.exitCode = 1;
  }
}
