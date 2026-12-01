import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import itemSchema from '../paes-agents/schemas/item.schema.json' with { type: 'json' };
import sourceSchema from '../paes-agents/schemas/source.schema.json' with { type: 'json' };
import { runItemValidation } from './paes-item-validation.mjs';
import { auditPilot, validatePilotBlueprint } from './paes-pilot-audit.mjs';
import pilotBlueprint from '../paes-agents/blueprints/pilot-20.json' with { type: 'json' };
import { verifyPortableExport } from './paes-obsidian-item.mjs';

const ajv = new Ajv2020({ allErrors: true, strictTypes: false, validateFormats: false });
ajv.addSchema(sourceSchema, 'source.schema.json');
const checkSchema = ajv.compile(itemSchema);
const specialistRoles = ['math', 'language', 'originality', 'difficulty'];
const reviewRoles = Object.keys(itemSchema.properties.reviews.properties);
const text = value => typeof value === 'string' && value.trim().length > 0;

export const fastWorkflow = Object.freeze({
  version: 1,
  targetItemsPerMinutePerAgent: 1,
  deepAuditPercent: 10,
  highM2Level: 4,
});

// Rank planned slots so later edits, delivery order and review outcomes cannot change the sample.
export function selectDeepAuditSlots(batchId, slotIds) {
  const ranked = slotIds.map(slotId => ({
    slotId,
    rank: createHash('sha256').update(JSON.stringify([fastWorkflow.version, batchId, slotId])).digest('hex'),
  }));
  ranked.sort((left, right) => left.rank.localeCompare(right.rank, 'en'));
  return ranked.slice(0, Math.ceil(ranked.length * fastWorkflow.deepAuditPercent / 100)).map(entry => entry.slotId);
}

function passingIndependent(review, excluded) {
  return review?.verdict === 'pass' && text(review.evidence) && text(review.reviewer)
    && !excluded.includes(review.reviewer.trim());
}

function screenItem(entry, item, corpus, errors) {
  if (!checkSchema(item)) errors.push(ajv.errorsText(checkSchema.errors));
  if (!itemSchema.$defs.completeItemStatus.enum.includes(item.status)) errors.push('Se requiere un borrador completo.');
  if (reviewRoles.some(role => ['blocked', 'revise'].includes(item.reviews?.[role]?.verdict))) {
    errors.push('Resolver el fallo registrado en la revisión canónica.');
  }

  const screening = runItemValidation(item, corpus);
  errors.push(...screening.errors);
  const reasons = new Set();
  if (!Array.isArray(entry.flags) || entry.flags.some(flag => !['ambiguity', 'failed_gate', 'special_case'].includes(flag))) {
    errors.push('Declare flags como lista de motivos editoriales reconocidos.');
  } else {
    for (const flag of entry.flags) reasons.add(flag);
  }
  if (item.prueba === 'M2' && item.dificultad.nivel >= fastWorkflow.highM2Level) reasons.add('high_m2');
  if (item.format?.type === 'data_sufficiency') reasons.add('data_sufficiency');
  if (item.history.some(event => ['REVISION', 'REVALIDATION', 'BLOCKED'].includes(event.to))) reasons.add('failed_gate');
  for (const match of screening.duplicateMatches) {
    reasons.add('duplicate_match');
    const adjudicated = item.reviews?.duplicates?.comparedItems?.some(peer =>
      peer.itemId === match.itemId && peer.version === match.version);
    if (!adjudicated || match.reasons.includes('exact_text')) {
      errors.push('Posible duplicado con ' + match.itemId + ' v' + match.version + ': ' + match.reasons.join(', '));
    }
  }
  if (corpus.some(other => other !== item && other.itemId === item.itemId)) errors.push('itemId repetido: ' + item.itemId);
  if (errors.length) reasons.add('failed_gate');
  return { reasons, uncheckedOptionKeys: screening.uncheckedOptionKeys };
}

function checkEditorialEvidence(entry, item, reasons, sampled, errors) {
  const { bundle } = entry;

  if (!['APPROVED', 'AVAILABLE_FOR_EXAM'].includes(item.status)) errors.push('Se requiere aprobación editorial vigente.');
  const integral = entry.integralReview;
  const reviewer = text(integral?.reviewer) ? integral.reviewer.trim() : '';
  if (!reviewer || reviewer === item.author?.trim() || integral.noteSha256 !== bundle.sha256) {
    errors.push('Falta el acta integral independiente para el export vigente.');
  }
  if (integral?.verdict !== undefined && integral.verdict !== 'pass') errors.push('Resolver el fallo de la revisión integral.');
  if (integral?.derivedKey !== item.correctKey) errors.push('La clave independiente debe coincidir con correctKey.');
  if (reviewRoles.some(role => item.reviews?.[role]?.reviewer?.trim() !== reviewer && !text(integral?.checks?.[role]))) {
    errors.push('Falta evidencia del revisor integral en las cuatro áreas.');
  }
  const excluded = [reviewer, item.author?.trim()];
  if (errors.length) reasons.add('failed_gate');
  if (entry.deepAudit && entry.deepAudit.verdict !== 'pass') {
    errors.push('Resolver el fallo de auditoría profunda.');
    reasons.add('failed_gate');
  }
  if (reasons.size || entry.fullReview) {
    const full = entry.fullReview;
    for (const role of specialistRoles) {
      if (full?.noteSha256 !== bundle.sha256 || !passingIndependent(full?.[role], excluded)) {
        errors.push('Se requiere revisión completa vigente e independiente en ' + role + '.');
        if (full?.[role] && full[role].verdict !== 'pass') reasons.add('failed_gate');
      }
    }
  }
  if (sampled && (entry.deepAudit?.noteSha256 !== bundle.sha256 || !passingIndependent(entry.deepAudit, excluded))) {
    errors.push('Se requiere auditoría profunda independiente aprobada sobre el export vigente.');
  }
}

function matchSlot(item, slot) {
  if (!slot) return ['Ítem fuera de los cupos planificados.'];
  const expected = {
    familyId: slot.familyId, prueba: slot.prueba, curriculumVersion: slot.curriculumVersion,
    eje: slot.eje, habilidad: slot.habilidad, correctKey: slot.claveObjetivo,
    estimatedTimeSeconds: slot.tiempoObjetivoSegundos,
  };
  const errors = Object.entries(expected).filter(([key, value]) => value === undefined || item[key] !== value)
    .map(([key]) => 'No coincide con el cupo en ' + key + '.');
  if (item.dificultad?.nivel !== slot.dificultad) errors.push('La dificultad difiere del cupo.');
  return errors;
}

export function auditFastBatch(batch, { preflight = false } = {}) {
  const errors = [];
  if (batch?.workflowVersion !== fastWorkflow.version) errors.push('Versión de flujo rápido desconocida.');
  if (!text(batch?.batchId)) errors.push('Falta batchId.');
  if (!Array.isArray(batch?.slotIds) || !batch.slotIds.length || !batch.slotIds.every(text)
    || new Set(batch.slotIds).size !== batch.slotIds.length) errors.push('Declare los cupos únicos previstos en slotIds.');
  if (!Array.isArray(batch?.entries) || !Array.isArray(batch?.corpus)) errors.push('Declare entries y corpus como listas explícitas.');
  const blueprint = batch?.blueprint;
  if (!text(blueprint?.id) || !Number.isInteger(blueprint.version) || blueprint.version < 1 || !Array.isArray(blueprint.slots)
    || blueprint.slots.some(slot => !text(slot?.slotId)) || new Set(blueprint.slots.map(slot => slot.slotId)).size !== blueprint.slots.length) {
    errors.push('Se requiere un blueprint versionado con cupos únicos.');
  }
  if (errors.length) return { status: 'BLOCKED', errors, sample: [], items: [] };
  const isPilot = blueprint.id === pilotBlueprint.id;
  if (isPilot) errors.push(...validatePilotBlueprint(blueprint).errors);
  const planned = new Map(batch.slotIds.map(id => [id, blueprint.slots.find(slot => slot.slotId === id)]));
  for (const [id, slot] of planned) if (!slot) errors.push('Cupo ausente del blueprint: ' + id);
  const sample = selectDeepAuditSlots(batch.batchId, batch.slotIds);
  const corpus = [];
  const items = [];
  for (const bundle of batch.corpus) {
    try { corpus.push(verifyPortableExport(bundle).item); }
    catch (error) { errors.push('Corpus inválido: ' + error.message); }
  }
  const verified = [];
  for (const entry of batch.entries) {
    try {
      // Re-read the note, validate its canonical workflow/digest, render math and verify every asset.
      const { item } = verifyPortableExport(entry.bundle);
      verified.push({ entry, item });
      corpus.push(item);
    } catch (error) {
      items.push({ itemId: entry?.bundle?.item?.itemId, errors: [error.message], fullReviewReasons: ['failed_gate'] });
    }
  }
  const occupied = new Set();
  const families = new Set();
  for (const { entry, item } of verified) {
    const slotErrors = matchSlot(item, planned.get(item.slotId));
    if (occupied.has(item.slotId)) slotErrors.push('Cupo repetido: ' + item.slotId);
    if (!text(item.familyId) || families.has(item.familyId)) slotErrors.push('Falta familyId único en el lote.');
    occupied.add(item.slotId);
    families.add(item.familyId);
    const { reasons, uncheckedOptionKeys } = screenItem(entry, item, corpus, slotErrors);
    if (!preflight) checkEditorialEvidence(entry, item, reasons, sample.includes(item.slotId), slotErrors);
    items.push({ itemId: item.itemId, slotId: item.slotId, fullReviewReasons: [...reasons], uncheckedOptionKeys, errors: slotErrors });
  }
  if (preflight && !batch.entries.length) errors.push('Falta al menos un borrador para comprobar.');
  if (!preflight) {
    for (const id of planned.keys()) if (!occupied.has(id)) errors.push('Falta el cupo ' + id + '.');
  }
  if (!preflight && isPilot && planned.size === blueprint.slots.length && verified.length === batch.entries.length) {
    errors.push(...auditPilot(verified.map(record => record.entry.bundle), blueprint).errors);
  }
  errors.push(...items.flatMap(report => report.errors.map(error => report.itemId + ': ' + error)));
  const successStatus = preflight ? 'READY_FOR_REVIEW' : 'PASS';
  return { status: errors.length ? 'BLOCKED' : successStatus, sample, items, errors };
}

function readManifest(path) {
  const readJson = filename => JSON.parse(readFileSync(resolve(dirname(path), filename), 'utf8'));
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  return {
    ...manifest,
    blueprint: readJson(manifest.blueprint),
    corpus: manifest.corpus.map(readJson),
    entries: manifest.entries.map(entry => ({ ...entry, bundle: readJson(entry.bundle) })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let report;
  try {
    const args = process.argv.slice(2);
    const preflight = args[0] === '--preflight';
    if (args.length !== (preflight ? 2 : 1)) throw new Error('Uso: node scripts/paes-fast-batch.mjs [--preflight] <manifiesto.json>');
    report = auditFastBatch(readManifest(args.at(-1)), { preflight });
  } catch (error) {
    report = { status: 'BLOCKED', errors: [error.message] };
  }
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.status === 'BLOCKED' ? 1 : 0;
}
