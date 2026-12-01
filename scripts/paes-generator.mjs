import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { loadCurriculum } from './paes-curriculum.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import { findDuplicates, validateAnswerUniqueness } from './paes-item-validation.mjs';
import registry from '../paes-agents/sources/registry.json' with { type: 'json' };

const version = 2;
const curriculumVersion = 'admision-2027';
const difficultyLabels = ['muy_baja', 'baja', 'intermedia', 'alta', 'muy_alta'];
const keys = [...'ABCD'];
const maxAttempts = 32;
const hasText = value => typeof value === 'string' && value.trim().length > 0;

export function createRng(...context) {
  const prefix = [version, ...context.map(value => typeof value === 'string' ? value.normalize('NFC') : value)];
  let counter = 0;
  return {
    int(min, max) {
      const width = max - min + 1;
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || width < 1 || width > 2 ** 32) {
        throw new Error('Rango entero inválido.');
      }
      const limit = Math.floor(2 ** 32 / width) * width;
      let word;
      do {
        word = createHash('sha256').update(JSON.stringify([...prefix, counter++])).digest().readUInt32BE(0);
      } while (word >= limit);
      return min + word % width;
    },
  };
}

function shuffle(values, rng) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

// A pack exports families with these curriculum fields, five distinct modes and two methods.
// generate(mode, rng) supplies params, stem/data, answer, resolution, three {text,errorId,rationale}
// distractors, and a structure description (or {rejected: reason} for an inadmissible draw).
// verifyVisible({stem,data?,options}) independently returns {decision,derivedKeys,evidence}.
function validateFamily(family) {
  const { familyId, prueba, eje, habilidad, content, dificultad, modes, representations } = family;
  const rules = loadCurriculum(prueba, curriculumVersion);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u.test(familyId) || !hasText(familyId)
    || !Number.isSafeInteger(family.version) || family.version < 1
    || !rules.contents[eje]?.includes(content) || !rules.skills.includes(habilidad)
    || !Number.isInteger(dificultad) || dificultad < 1 || dificultad > 5
    || !Array.isArray(modes) || modes.length !== 5 || !modes.every(hasText) || new Set(modes).size !== 5
    || !Array.isArray(representations) || !representations.length || !representations.every(hasText)
    || !hasText(family.unit) || !hasText(family.cognitiveDemand)
    || typeof family.generate !== 'function' || typeof family.verifyVisible !== 'function') {
    throw new Error('Contrato de familia inválido: ' + familyId);
  }
}

export function createPlan(families, seed) {
  if (!hasText(seed)) throw new Error('Falta la semilla.');
  if (families.length !== 20 || new Set(families.map(f => f.familyId)).size !== 20
    || ['M1', 'M2'].some(test => families.filter(f => f.prueba === test).length !== 10)) {
    throw new Error('Se requieren veinte familias distintas, diez M1 y diez M2.');
  }
  families.forEach(validateFamily);
  const normalizedSeed = seed.normalize('NFC');
  const bankId = createHash('sha256').update(normalizedSeed).digest('hex').slice(0, 16);
  const ordered = families.toSorted((a, b) => a.prueba.localeCompare(b.prueba, 'en') || a.familyId.localeCompare(b.familyId, 'en'));
  const forms = Array.from({ length: 5 }, (_, i) => {
    const id = 'forma-' + (i + 1);
    const batchId = 'paes-' + bankId + '-' + id;
    const answerKeys = shuffle(keys.flatMap(key => Array(5).fill(key)), createRng(normalizedSeed, id, 'answer-keys'));
    const slots = ordered.map((family, position) => {
      const { familyId, prueba, eje, habilidad, dificultad } = family;
      const slotId = `${batchId}-${prueba}-${String(position % 10 + 1).padStart(2, '0')}`;
      return {
        batchId, slotId, itemId: `${batchId}-${familyId}-v${family.version}`, familyId,
        familyVersion: family.version, mode: family.modes[i], prueba, eje, habilidad, dificultad, curriculumVersion,
        claveObjetivo: answerKeys[position], tiempoObjetivoSegundos: 75 + 15 * dificultad + (prueba === 'M2' ? 15 : 0),
      };
    });
    return { id, batchId, slots };
  });
  return { algorithmVersion: version, seed: normalizedSeed, maxAttemptsPerSlot: maxAttempts, forms };
}

function buildCandidate(slot, family, seed, attempt) {
  const context = [seed, slot.batchId, slot.slotId, family.familyId, family.version, slot.mode, attempt];
  const draw = family.generate(slot.mode, createRng(...context, 'params'));
  if (hasText(draw?.rejected)) return draw;
  if (draw?.rejected === true && hasText(draw.reason)) return { rejected: draw.reason };
  const { params, structure, stem, data, resolution, answer, distractors } = draw;
  if (!params || typeof params !== 'object' || Array.isArray(params)
    || ![structure, stem, resolution, answer].every(hasText) || (data !== undefined && !hasText(data))
    || !Array.isArray(distractors) || distractors.length !== 3
    || !distractors.every(d => [d.text, d.errorId, d.rationale].every(hasText))
    || new Set(distractors.map(d => d.errorId)).size !== 3) {
    throw new Error('Resultado de familia incompleto: ' + slot.familyId + '/' + slot.mode);
  }
  const wrong = shuffle([...distractors], createRng(...context, 'options'));
  const options = [];
  const explanations = [];
  const optionErrorIds = {};
  for (const key of keys) {
    if (key === slot.claveObjetivo) {
      options.push({ key, text: answer });
    } else {
      const distractor = wrong.pop();
      options.push({ key, text: distractor.text });
      explanations.push({ key, rationale: distractor.rationale });
      optionErrorIds[key] = distractor.errorId;
    }
  }
  const unique = validateAnswerUniqueness({ options, correctKey: slot.claveObjetivo });
  if (!unique.valid) return { rejected: unique.errors.join(' ') };
  const visible = { stem, ...(data === undefined ? {} : { data }), options };
  const proof = family.verifyVisible(structuredClone(visible));
  if (proof?.decision !== 'proved' || !hasText(proof.evidence) || !Array.isArray(proof.derivedKeys)
    || proof.derivedKeys.length !== 1 || proof.derivedKeys[0] !== slot.claveObjetivo) {
    return { rejected: 'Falló la verificación visible: ' + (proof?.evidence ?? 'sin evidencia') };
  }
  const author = 'generador-parametrico-paes';
  const curriculum = loadCurriculum(family.prueba, curriculumVersion);
  let record = {
    itemId: slot.itemId, version: 1, slotId: slot.slotId, familyId: family.familyId, status: 'NEED',
    prueba: slot.prueba, curriculumVersion, eje: slot.eje, habilidad: slot.habilidad,
    dificultad: { nivel: slot.dificultad, etiqueta: difficultyLabels[slot.dificultad-1], tipo: 'editorial_provisional',
      justificacion: family.cognitiveDemand + '. Tarea: ' + structure, confianza: 0.5 },
    unit: family.unit, content: family.content, cognitiveDemand: family.cognitiveDemand, representations: family.representations,
    format: { type: 'standard', optionCount: 4 }, author, ...visible, resolution, correctKey: slot.claveObjetivo,
    distractors: explanations, estimatedTimeSeconds: slot.tiempoObjetivoSegundos, assets: [],
    sources: [registry.sources.find(source => source.id === curriculum.officialSourceId)],
    transformationNote: 'Redacción, datos y alternativas generados por la familia original ' + family.familyId
      + ' (' + slot.mode + '). El temario DEMRE aporta la referencia curricular.',
    reviews: {}, history: [],
  };
  for (const [to, reason] of [['BRIEF', 'Asignación de cupo y familia.'], ['DRAFT', 'Generación y verificación de la clave visible.']]) {
    record = transitionItem(record, { to, actor: author, reason, at: new Date().toISOString() });
  }
  const trace = { itemId: slot.itemId, slotId: slot.slotId, familyId: family.familyId, familyVersion: family.version,
    mode: slot.mode, params, attempt, structure, optionErrorIds, visibleProof: proof };
  return { record, trace };
}

export function generateSlot(slot, family, seed, { corpus = [], structures = new Set() } = {}) {
  const rejected = new Set();
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = buildCandidate(slot, family, seed, attempt);
    if (candidate.rejected) {
      rejected.add(candidate.rejected);
      continue;
    }
    if (structures.has(candidate.trace.structure)) {
      rejected.add('Estructura repetida dentro de la familia: ' + candidate.trace.structure);
      continue;
    }
    const duplicates = findDuplicates(candidate.record, corpus);
    if (!duplicates.length) return candidate;
    for (const match of duplicates) rejected.add(match.itemId + ': ' + match.reasons.join(', '));
  }
  throw new Error(`${slot.slotId} agotó ${maxAttempts} intentos: ${[...rejected].join(' | ')}`);
}

// Replay substantive fields, including the shuffled options. Workflow dates belong to the original run.
export function verifyGeneratedSlot(slot, family, seed, { noteSha256: _noteSha256, bundleSha256: _bundleSha256, ...trace }, record) {
  if (!Number.isInteger(trace.attempt) || trace.attempt < 0 || trace.attempt >= maxAttempts) {
    throw new Error('Intento inválido en la traza de ' + slot.itemId);
  }
  const replay = buildCandidate(slot, family, seed, trace.attempt);
  if (replay.rejected || !isDeepStrictEqual(replay.trace, trace)) throw new Error('No se reproduce la traza de ' + slot.itemId);
  const withoutDates = item => ({ ...item, history: item.history.map(({ at: _at, ...event }) => event) });
  if (!isDeepStrictEqual(withoutDates(replay.record), withoutDates(record))) {
    throw new Error('El contenido exportado difiere del reconstruido: ' + slot.itemId);
  }
}

export function verifyCoverage(plan, items) {
  const expected = new Map(plan.forms.flatMap(form => form.slots.map(slot => [slot.slotId, slot])));
  const occupied = new Set();
  const identities = new Set();
  if (expected.size !== 100 || items.length !== 100) throw new Error('Se requieren los 100 cupos y resultados.');
  for (const { slotId, itemId, familyId } of items) {
    const slot = expected.get(slotId);
    if (!slot || slot.itemId !== itemId || slot.familyId !== familyId || occupied.has(slotId) || identities.has(itemId)) {
      throw new Error('Identidad o cobertura inválida en ' + slotId);
    }
    occupied.add(slotId);
    identities.add(itemId);
  }
}
