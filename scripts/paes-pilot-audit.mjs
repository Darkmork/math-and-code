import { validateSource } from './paes-curriculum.mjs';

const REQUIRED_AXES = ['numeros', 'algebra_y_funciones', 'geometria', 'probabilidad_y_estadistica'];
const REQUIRED_SKILLS = ['resolver_problemas', 'modelar', 'representar', 'argumentar'];
const REVIEW_ROLES = ['math', 'language', 'rights', 'duplicates'];

const countBy = (values) => values.reduce((counts, value) => {
  counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}, {});

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

export function validatePilotBlueprint(blueprint) {
  const errors = [];
  const slots = Array.isArray(blueprint?.slots) ? blueprint.slots : [];
  if (!Number.isInteger(blueprint?.version) || blueprint.version < 1) errors.push('El blueprint debe tener una versión entera positiva.');
  if (blueprint?.curriculumVersion !== 'admision-2027') errors.push('El blueprint debe usar el currículo verificado admision-2027.');
  if (slots.length !== 20) errors.push('El blueprint debe definir exactamente 20 cupos.');

  const split = countBy(slots.map((slot) => slot?.prueba));
  if (split.M1 !== 10 || split.M2 !== 10) errors.push('El blueprint debe distribuir exactamente 10 cupos M1 y 10 cupos M2.');
  const ids = slots.map((slot) => slot?.slotId);
  if (ids.some((id) => !nonEmpty(id)) || new Set(ids).size !== ids.length) errors.push('Cada cupo debe tener un slotId único y no vacío.');

  for (const slot of slots) {
    const label = nonEmpty(slot?.slotId) ? slot.slotId : '(sin slotId)';
    if (slot?.curriculumVersion !== 'admision-2027') {
      errors.push(`${label}: M1 y M2 requieren el currículo verificado admision-2027.`);
    }
    if (!REQUIRED_AXES.includes(slot?.eje)) errors.push(`${label}: eje inválido.`);
    if (!REQUIRED_SKILLS.includes(slot?.habilidad)) errors.push(`${label}: habilidad inválida.`);
    if (!Number.isInteger(slot?.dificultad) || slot.dificultad < 1 || slot.dificultad > 5) errors.push(`${label}: dificultad debe estar entre 1 y 5.`);
    if (!['A', 'B', 'C', 'D'].includes(slot?.claveObjetivo)) errors.push(`${label}: clave objetivo inválida.`);
    if (!Number.isFinite(slot?.tiempoObjetivoSegundos) || slot.tiempoObjetivoSegundos <= 0) errors.push(`${label}: tiempo objetivo inválido.`);
  }

  for (const prueba of ['M1', 'M2']) {
    const testSlots = slots.filter((slot) => slot?.prueba === prueba);
    const axes = new Set(testSlots.map((slot) => slot.eje));
    const skills = new Set(testSlots.map((slot) => slot.habilidad));
    for (const axis of REQUIRED_AXES) if (!axes.has(axis)) errors.push(`${prueba}: falta cobertura del eje ${axis}.`);
    for (const skill of REQUIRED_SKILLS) if (!skills.has(skill)) errors.push(`${prueba}: falta cobertura de la habilidad ${skill}.`);
  }
  return { valid: errors.length === 0, errors };
}
export function auditPilot(items, blueprint) {
  const records = Array.isArray(items) ? items : [];
  const slots = Array.isArray(blueprint?.slots) ? blueprint.slots : [];
  const errors = [...validatePilotBlueprint(blueprint).errors];
  const bySlot = new Map(slots.map((slot) => [slot.slotId, slot]));
  const occupied = new Set();
  const seenFamilies = new Map();

  const split = countBy(records.map((item) => item?.prueba));
  if (records.length < 20) errors.push(`Faltan ${20 - records.length} ítems para completar los 20 cupos del piloto.`);
  if (records.length > 20) errors.push(`Sobran ${records.length - 20} ítems respecto de los 20 cupos del piloto.`);
  if (split.M1 !== 10 || split.M2 !== 10) errors.push('El piloto debe contener exactamente 10 M1 y 10 M2.');

  for (const item of records) {
    const label = nonEmpty(item?.itemId) ? item.itemId : '(ítem sin ID)';
    const slot = bySlot.get(item?.slotId);
    if (!slot) {
      errors.push(`${label}: no corresponde a un cupo del blueprint.`);
      continue;
    }
    if (occupied.has(item.slotId)) errors.push(`${label}: el cupo ${item.slotId} está ocupado más de una vez.`);
    occupied.add(item.slotId);
    for (const field of ['prueba', 'curriculumVersion', 'eje', 'habilidad']) {
      if (item?.[field] !== slot[field]) errors.push(`${label}: el cupo ${slot.slotId} no coincide en ${field}.`);
    }
    if (item?.dificultad?.nivel !== slot.dificultad) errors.push(`${label}: la dificultad no coincide con el cupo ${slot.slotId}.`);
    if (item?.correctKey !== slot.claveObjetivo) errors.push(`${label}: la clave no coincide con el cupo ${slot.slotId}.`);
    if (!Number.isInteger(item?.dificultad?.nivel) || item.dificultad.nivel < 1 || item.dificultad.nivel > 5) errors.push(`${label}: dificultad fuera de la escala 1–5.`);
    if (item?.curriculumVersion !== 'admision-2027') errors.push(`${label}: currículo no verificado para el piloto.`);
    if (item?.status !== 'APPROVED' && item?.status !== 'AVAILABLE_FOR_EXAM') errors.push(`${label}: el estado no está aprobado para el piloto.`);

    for (const role of REVIEW_ROLES) {
      const review = item?.reviews?.[role];
      if (review?.verdict !== 'pass' || !nonEmpty(review?.reviewer)) errors.push(`${label}: falta revisión ${role} aprobada.`);
      if (review?.reviewer === item?.author) errors.push(`${label}: autoaprobación detectada en la revisión ${role}.`);
    }

    if (!Array.isArray(item?.sources) || item.sources.length === 0) errors.push(`${label}: falta trazabilidad de fuentes.`);
    for (const source of item?.sources ?? []) {
      const sourceResult = validateSource(source);
      if (!sourceResult.valid) errors.push(`${label}: registro de fuente o licencia inválido (${sourceResult.errors.join(' ')}).`);
    }

    if (!nonEmpty(item?.familyId)) errors.push(`${label}: falta familyId para controlar duplicados.`);
    else if (seenFamilies.has(item.familyId)) errors.push(`${label}: familia repetida con ${seenFamilies.get(item.familyId)}.`);
    else seenFamilies.set(item.familyId, label);

    const bundle = item?.portableBundle;
    if (bundle?.valid !== true || !nonEmpty(bundle?.canonicalHash) || !nonEmpty(bundle?.noteHash)) errors.push(`${label}: bundle portable incompleto o inválido.`);
    else if (bundle.canonicalHash !== bundle.noteHash) errors.push(`${label}: el hash de la nota no coincide con el hash canónico exportado.`);

    if (!Number.isFinite(item?.estimatedTimeSeconds) || item.estimatedTimeSeconds <= 0) errors.push(`${label}: tiempo estimado inválido.`);
  }

  const keyCounts = countBy(records.map((item) => item?.correctKey).filter((key) => ['A', 'B', 'C', 'D'].includes(key)));
  const keyValues = ['A', 'B', 'C', 'D'].map((key) => keyCounts[key] ?? 0);
  if (records.length > 0 && Math.max(...keyValues) - Math.min(...keyValues) > 1) errors.push('El balance de claves A–D excede una pregunta de diferencia.');
  const totalSeconds = records.reduce((sum, item) => sum + (Number.isFinite(item?.estimatedTimeSeconds) ? item.estimatedTimeSeconds : 0), 0);
  const maxSeconds = blueprint?.constraints?.maxTotalSeconds;
  if (Number.isFinite(maxSeconds) && totalSeconds > maxSeconds) errors.push(`El tiempo total ${totalSeconds}s excede el máximo ${maxSeconds}s.`);

  const missingSlots = slots.filter((slot) => !occupied.has(slot.slotId)).map((slot) => slot.slotId);
  return {
    status: errors.length === 0 ? 'PASS' : 'BLOCKED',
    errors,
    missingSlots,
    summary: { expected: 20, received: records.length, m1: split.M1 ?? 0, m2: split.M2 ?? 0, totalSeconds },
    coverage: {
      axes: [...new Set(records.map((item) => item?.eje).filter(Boolean))].sort(),
      skills: [...new Set(records.map((item) => item?.habilidad).filter(Boolean))].sort(),
      difficulties: countBy(records.map((item) => item?.dificultad?.nivel).filter(Number.isInteger)),
      keys: Object.fromEntries(['A', 'B', 'C', 'D'].map((key) => [key, keyCounts[key] ?? 0])),
    },
  };
}
