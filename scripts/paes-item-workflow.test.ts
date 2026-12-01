import { describe, expect, it } from 'vitest';
import sourceRegistry from '../paes-agents/sources/registry.json';
import { invalidateReviews, markLegacyForReapproval, transitionItem, validateItem } from './paes-item-workflow.mjs';

const transition = {
  actor: 'coordinator-1',
  reason: 'Cierre de la etapa editorial.',
  at: '2026-11-30T17:20:00.000Z',
};

function entry(from: string, to: string) {
  return { ...transition, from, to, version: 1 };
}

function legacyEntry({ from, to, actor, reason, at }: ReturnType<typeof entry>) {
  return { from, to, actor, reason, at };
}

const briefHistory = [entry('NEED', 'BRIEF')];
const draftHistory = [...briefHistory, entry('BRIEF', 'DRAFT')];
const parallelHistory = [...draftHistory, entry('DRAFT', 'PARALLEL_REVIEW')];
const provisionalHistory = [...parallelHistory, entry('PARALLEL_REVIEW', 'PROVISIONALLY_CALIBRATED')];

const draft = {
  itemId: 'M1-ALG-000001',
  version: 1,
  status: 'DRAFT',
  prueba: 'M1',
  curriculumVersion: 'admision-2027',
  eje: 'algebra_y_funciones',
  habilidad: 'modelar',
  unit: 'Álgebra',
  content: 'Función lineal y afín',
  cognitiveDemand: 'Traducir una condición a una expresión algebraica.',
  dificultad: {
    nivel: 3,
    etiqueta: 'intermedia',
    tipo: 'editorial_provisional',
    justificacion: 'Requiere conectar dos representaciones.',
    confianza: 0.8,
  },
  format: { type: 'standard', optionCount: 4 },
  author: 'author-1',
  stem: '¿Cuál es la expresión para el costo total?',
  data: 'El precio fijo es 10 y cada unidad cuesta 2.',
  options: [
    { key: 'A', text: '$10+2x$' },
    { key: 'B', text: '$2+10x$' },
    { key: 'C', text: '$12x$' },
    { key: 'D', text: '$10-2x$' },
  ],
  correctKey: 'A',
  resolution: 'Se suma el costo fijo al producto de $2$ y $x$.',
  distractors: [
    { key: 'B', rationale: 'Intercambia las tasas.' },
    { key: 'C', rationale: 'Multiplica los dos costos por la cantidad.' },
    { key: 'D', rationale: 'Resta el costo variable.' },
  ],
  representations: ['symbolic'],
  assets: [],
  estimatedTimeSeconds: 90,
  sources: [sourceRegistry.sources[0]],
  transformationNote: 'Ítem original creado a partir del objetivo curricular documentado.',
  reviews: {},
  history: draftHistory,
};

const reviews = {
  math: { reviewer: 'math-1', verdict: 'pass', evidence: 'Se obtuvo A de manera independiente.' },
  language: { reviewer: 'language-1', verdict: 'pass', evidence: 'El lenguaje es claro.' },
  rights: { reviewer: 'rights-1', verdict: 'pass', evidence: 'Sólo se usó el objetivo curricular.' },
  duplicates: { reviewer: 'rights-1', verdict: 'pass', evidence: 'No se detectó coincidencia estructural.' },
};

const approval = entry('PROVISIONALLY_CALIBRATED', 'APPROVED');
const parallel = { ...draft, status: 'PARALLEL_REVIEW', reviews, history: parallelHistory };
const calibrated = { ...draft, status: 'PROVISIONALLY_CALIBRATED', reviews, history: provisionalHistory };
const approved = { ...calibrated, status: 'APPROVED', history: [...provisionalHistory, approval] };
const piloted = {
  ...approved,
  status: 'PILOTED',
  history: [...approved.history, entry('APPROVED', 'AVAILABLE_FOR_EXAM'), entry('AVAILABLE_FOR_EXAM', 'PILOTED')],
};
const pilotMetrics = { sampleSize: 120, difficulty: 0.63, discrimination: 0.32 };

function expectInvalid(item: unknown, error: RegExp) {
  const result = validateItem(item);
  expect(result.valid).toBe(false);
  expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(error)]));
}

describe('validateItem', () => {
  it('binds pilot slot and family lineage into the reviewed content digest', () => {
    const ready = transitionItem({ ...parallel, slotId: 'M1-01', familyId: 'linear-context-01' }, { ...transition, to: 'PROVISIONALLY_CALIBRATED' });
    const accepted = transitionItem(ready, { ...transition, to: 'APPROVED' });
    expect(validateItem({ ...accepted, familyId: 'changed-after-review' }, { requireReviewedDigest: true }))
      .toMatchObject({ valid: false, errors: expect.arrayContaining([expect.stringMatching(/review digest|differs/i)]) });
    expect(validateItem({ ...accepted, slotId: 'M1-99' }, { requireReviewedDigest: true }))
      .toMatchObject({ valid: false, errors: expect.arrayContaining([expect.stringMatching(/review digest|differs/i)]) });
  });
  it('accepts complete draft and approved item records', () => {
    expect(validateItem(draft)).toEqual({ valid: true, errors: [] });
    expect(validateItem(approved)).toEqual({ valid: true, errors: [] });
  });

  it.each([
    ['prueba', undefined], ['prueba', 'M3'], ['eje', undefined], ['eje', 'Algebra'], ['eje', 'constructor'],
    ['habilidad', undefined], ['habilidad', 'memorizar'],
    ['dificultad', undefined], ['content', 'matemática financiera'],
  ])('rejects a missing or invalid %s value %j', (field, value) => {
    expectInvalid({ ...draft, [field]: value }, new RegExp(field));
  });

  it.each([
    ['nivel', undefined], ['nivel', 0], ['nivel', 6], ['nivel', 1.5],
    ['etiqueta', undefined], ['etiqueta', 'alta'],
    ['justificacion', undefined], ['justificacion', '  '],
    ['confianza', undefined], ['confianza', -0.1], ['confianza', 1.1], ['confianza', 'alta'],
    ['tipo', 'empirica'],
  ])('rejects invalid provisional difficulty %s value %j', (field, value) => {
    expectInvalid({ ...draft, dificultad: { ...draft.dificultad, [field]: value } }, new RegExp(field));
  });

  it('allows M2 extensions on their registered axis', () => {
    const m2 = { ...draft, prueba: 'M2', content: 'funciones seno y coseno' };
    expect(validateItem(m2).valid).toBe(true);
    expectInvalid({ ...m2, eje: 'numeros' }, /content/);
  });

  it.each([undefined, 'admision-2026', 'admision-2028'])('rejects unverified M2 version %j', (curriculumVersion) => {
    expectInvalid({ ...approved, prueba: 'M2', curriculumVersion }, /verified curriculum/);
  });

  it.each([3, 5])('rejects a standard item with %s alternatives', (length) => {
    const options = [...draft.options, { key: 'E', text: '$10x-2$' }].slice(0, length);
    expectInvalid({ ...draft, prueba: 'M2', options }, /exactly 4 options/);
  });

  it.each([3, 5])('rejects %s alternatives supplied without an explicit format', (length) => {
    const options = [...draft.options, { key: 'E', text: '$10x-2$' }].slice(0, length);
    const distractors = [...draft.distractors, { key: 'E', rationale: 'Intercambia el costo y la cantidad.' }].slice(0, length - 1);
    expectInvalid({ ...draft, prueba: 'M2', status: 'BRIEF', history: briefHistory, format: undefined, options, distractors }, /exactly 4 options/);
  });

  it('defaults to four options when an authored item omits format', () => {
    expect(validateItem({ ...draft, format: undefined }).valid).toBe(true);
  });

  it.each([4, 5])('accepts explicitly declared M2 Data Sufficiency with %s alternatives', (count) => {
    const extraOptions = count === 5 ? [{ key: 'E', text: 'Se requiere información adicional.' }] : [];
    const extraDistractors = count === 5 ? [{ key: 'E', rationale: 'Ignora una condición suficiente.' }] : [];
    const item = {
      ...draft,
      prueba: 'M2',
      format: { type: 'data_sufficiency', optionCount: count },
      options: [...draft.options, ...extraOptions],
      distractors: [...draft.distractors, ...extraDistractors],
    };
    expect(validateItem(item).valid).toBe(true);
    expectInvalid({ ...item, prueba: 'M1' }, /Data Sufficiency.*M2/);
    expectInvalid({ ...item, format: { type: 'data_sufficiency' } }, /optionCount/);
  });

  it('rejects duplicate option keys and a correct key without a matching option', () => {
    expectInvalid({ ...draft, options: [draft.options[0], ...draft.options.slice(0, 3)] }, /option keys/);
    expectInvalid({ ...draft, correctKey: 'E' }, /correctKey/);
  });

  it('requires a rationale for each distractor and only for distractors', () => {
    expectInvalid({ ...draft, distractors: draft.distractors.slice(1) }, /distractors/);
    expectInvalid({ ...draft, distractors: [{ key: 'A', rationale: 'Incorrecta' }, ...draft.distractors] }, /distractors/);
  });

  it('rejects an essential figure without provenance or alternative text', () => {
    expectInvalid({ ...draft, assets: [{ path: 'assets/costo.svg', width: 160, height: 90 }] }, /assets\[0\].*alt/);
    expectInvalid({ ...draft, assets: [{ path: 'assets/costo.svg', alt: 'Costo', width: 160, height: 90 }] }, /assets\[0\].*provenance/);
  });

  it('rejects a free source URL with absent license evidence', () => {
    const source = { ...sourceRegistry.sources[0], license: 'unknown', licenseEvidence: undefined };
    expectInvalid({ ...approved, sources: [source] }, /sources\[0\].*licenseEvidence/);
    expectInvalid({ ...approved, sources: [source] }, /sources\[0\].*license/);
  });

  it('requires an independent reviewer even when approved status was set directly', () => {
    expectInvalid({ ...approved, reviews: { ...reviews, math: { ...reviews.math, reviewer: draft.author } } }, /author.*review/i);
  });

  it('requires an approval history entry when approving an item directly', () => {
    expectInvalid({ ...approved, history: [] }, /approval.*history/i);
    expectInvalid({ ...approved, history: [...provisionalHistory, { ...approval, from: 'DRAFT' }] }, /approval.*history/i);
    expectInvalid({ ...approved, history: [...provisionalHistory, { ...approval, actor: draft.author }] }, /author.*approve/i);
  });

  it('rejects disconnected approval history and an incoherent current status', () => {
    const history = [{ ...transition, from: 'NEED', to: 'BRIEF', version: 1 }, approval];
    expectInvalid({ ...approved, history }, /history.*continuous/i);
    const retired = { ...transition, from: 'APPROVED', to: 'RETIRED', version: 1 };
    expectInvalid({ ...approved, history: [...approved.history, retired] }, /history.*status/i);
  });

  it('requires approval for the current record version', () => {
    expectInvalid({ ...approved, version: 2 }, /approval.*version/i);
  });

  it('reports invalid approval when both item version and history are missing', () => {
    expectInvalid({ ...approved, version: undefined, history: [] }, /approval.*version/i);
  });

  it('accepts an unversioned legacy approval only for the initial version', () => {
    const legacy = { ...approved, history: approved.history.map(legacyEntry) };
    expect(validateItem(legacy).valid).toBe(true);
    expectInvalid({ ...legacy, version: 2 }, /approval.*version/i);
    expect(() => transitionItem({ ...legacy, version: 2 }, { ...transition, to: 'AVAILABLE_FOR_EXAM' }))
      .toThrow(/approval.*version/i);
  });

  it('does not carry a stale legacy approval forward through a metadata edit', () => {
    const stale = { ...approved, version: 2, history: approved.history.map(legacyEntry) };
    const edited = invalidateReviews(stale, { ...stale, version: 3, unit: 'Álgebra y funciones' });
    expectInvalid(edited, /approval.*version/i);
  });

  it('requires explicit versions after versioned events begin', () => {
    const unversioned = legacyEntry(entry('APPROVED', 'AVAILABLE_FOR_EXAM'));
    expectInvalid({ ...approved, status: 'AVAILABLE_FOR_EXAM', history: [...approved.history, unversioned] },
      /version.*history/i);
  });

  it('rejects an attempted return to approval after retirement', () => {
    const retired = { ...transition, from: 'APPROVED', to: 'RETIRED', version: 1 };
    const fabricated = { ...transition, from: 'RETIRED', to: 'APPROVED', version: 1 };
    expectInvalid({ ...approved, history: [...approved.history, retired, fabricated] }, /history.*transition/i);
  });

  it.each(['math', 'language', 'rights', 'duplicates'])('blocks approval without a passing %s review', (role) => {
    expectInvalid({ ...approved, reviews: { ...reviews, [role]: undefined } }, new RegExp(role));
  });
});

describe('transitionItem', () => {
  it('advances a valid legacy brief while preserving its original history', () => {
    const oldEntry = legacyEntry(briefHistory[0]);
    const brief = { ...draft, status: 'BRIEF', version: 2, history: [oldEntry] };
    expect(validateItem(brief).valid).toBe(true);

    const advanced = transitionItem(brief, { ...transition, to: 'DRAFT' });
    expect(advanced.history).toEqual([oldEntry, { ...entry('BRIEF', 'DRAFT'), version: 2 }]);
    expect(brief.history).toEqual([oldEntry]);
    expect(validateItem(advanced).valid).toBe(true);
  });

  it('follows the editorial and post-pilot sequence and appends an immutable history entry', () => {
    const need = {
      itemId: draft.itemId, version: draft.version, status: 'NEED', prueba: draft.prueba,
      curriculumVersion: draft.curriculumVersion, eje: draft.eje, habilidad: draft.habilidad,
      dificultad: draft.dificultad, history: [],
    };
    const brief = transitionItem(need, { ...transition, to: 'BRIEF' });
    const started = transitionItem({ ...draft, ...brief }, { ...transition, to: 'DRAFT' });
    const submitted = transitionItem(started, { ...transition, to: 'PARALLEL_REVIEW' });
    const revision = transitionItem(submitted, { ...transition, to: 'REVISION' });
    const revalidation = transitionItem(revision, { ...transition, to: 'REVALIDATION' });
    const calibrated = transitionItem({ ...revalidation, reviews }, { ...transition, to: 'PROVISIONALLY_CALIBRATED' });
    const accepted = transitionItem(calibrated, { ...transition, to: 'APPROVED' });
    const available = transitionItem(accepted, { ...transition, to: 'AVAILABLE_FOR_EXAM' });
    const piloted = transitionItem(available, { ...transition, to: 'PILOTED' });
    const measured = transitionItem({ ...piloted, empirical: pilotMetrics }, { ...transition, to: 'EMPIRICALLY_CALIBRATED' });
    const retired = transitionItem(measured, { ...transition, to: 'RETIRED' });

    expect(retired.status).toBe('RETIRED');
    expect(retired.history).toHaveLength(11);
    expect(retired.history[0]).toEqual({ ...transition, from: 'NEED', to: 'BRIEF', version: 1 });
    expect(need.history).toEqual([]);
    expect(() => transitionItem(retired, { ...transition, to: 'BRIEF' })).toThrow(/RETIRED/);
  });

  it('blocks jumping from a draft straight to approval', () => {
    expect(() => transitionItem({ ...draft, reviews }, { ...transition, to: 'APPROVED' })).toThrow(/DRAFT.*APPROVED/);
  });

  it('allows a passing parallel review to proceed without a revision', () => {
    expect(transitionItem(parallel, { ...transition, to: 'PROVISIONALLY_CALIBRATED' }).status).toBe('PROVISIONALLY_CALIBRATED');
  });

  it('rejects author self-approval even when every review is independent', () => {
    expect(() => transitionItem(calibrated, { ...transition, to: 'APPROVED', actor: draft.author })).toThrow(/author.*approve/i);
  });

  it('rejects a stale M2 record even when every editorial review passes', () => {
    const item = { ...calibrated, prueba: 'M2', curriculumVersion: 'admision-2026' };
    expect(() => transitionItem(item, { ...transition, to: 'APPROVED' })).toThrow(/verified curriculum/);
  });

  it('records a blocked license and requires restarting from the brief', () => {
    const item = { ...draft, sources: [{ ...draft.sources[0], license: 'unknown' }], reviews };
    const blocked = transitionItem(item, { ...transition, reason: 'Licencia incierta.', to: 'BLOCKED' });

    expect(blocked.history.at(-1)).toMatchObject({ to: 'BLOCKED', reason: 'Licencia incierta.' });
    expect(() => transitionItem(blocked, { ...transition, to: 'DRAFT' })).toThrow(/BLOCKED.*DRAFT/);
    const brief = transitionItem({ ...blocked, sources: draft.sources }, { ...transition, to: 'BRIEF' });
    expect(brief.status).toBe('BRIEF');
    expect(brief.reviews).toEqual({});
  });

  it('requires identity and verified curriculum when quarantining defective content', () => {
    const item = { ...draft, stem: '', content: 'fuera del temario', sources: [{ ...draft.sources[0], license: 'unknown' }] };
    expect(transitionItem(item, { ...transition, to: 'BLOCKED' }).status).toBe('BLOCKED');
    expect(() => transitionItem({ ...item, itemId: '' }, { ...transition, to: 'BLOCKED' })).toThrow(/itemId/);
    const staleM2 = { ...item, prueba: 'M2', curriculumVersion: 'admision-2026' };
    expect(() => transitionItem(staleM2, { ...transition, to: 'BLOCKED' })).toThrow(/verified curriculum/);
  });

  it('requires curricular metadata when retiring an item with defective content', () => {
    const item = { ...approved, stem: '' };
    expect(transitionItem(item, { ...transition, to: 'RETIRED' }).status).toBe('RETIRED');
    expect(() => transitionItem({ ...item, habilidad: '' }, { ...transition, to: 'RETIRED' })).toThrow(/habilidad/);
  });

  it('routes a blocked rights review through the brief instead of routine revision', () => {
    const item = {
      ...parallel,
      reviews: { ...reviews, rights: { ...reviews.rights, verdict: 'blocked' } },
    };
    expect(() => transitionItem(item, { ...transition, to: 'REVISION' })).toThrow(/rights.*BLOCKED/i);
    expect(transitionItem(item, { ...transition, to: 'BLOCKED' }).status).toBe('BLOCKED');
  });

  it('rejects empirical calibration without separate pilot measurements', () => {
    expect(() => transitionItem(piloted, { ...transition, to: 'EMPIRICALLY_CALIBRATED' })).toThrow(/empirical/);
  });
});

describe('markLegacyForReapproval', () => {
  it('archives an original unversioned version 2 approval and requires fresh review', () => {
    const history = [legacyEntry(approval)];
    const legacy = { ...approved, version: 2, history };
    expect(validateItem(legacy).valid).toBe(false);

    const migrated = markLegacyForReapproval(legacy);
    expect(migrated.status).toBe('REVALIDATION');
    expect(migrated.reviews).toEqual({});
    expect(migrated.history[0]).toMatchObject({ kind: 'legacy_reapproval', legacyStatus: 'APPROVED', legacyHistory: history });
    expect(migrated.history[0].legacyHistory).not.toBe(history);
    expect(legacy.history).toBe(history);
    expect(validateItem(migrated).valid).toBe(true);
    expect(() => transitionItem(migrated, { ...transition, to: 'PROVISIONALLY_CALIBRATED' })).toThrow(/math/);

    const ready = transitionItem({ ...migrated, reviews }, { ...transition, to: 'PROVISIONALLY_CALIBRATED' });
    const accepted = transitionItem(ready, { ...transition, at: '2026-12-01T17:20:00Z', to: 'APPROVED' });
    expect(accepted.history.at(-1)).toMatchObject({ to: 'APPROVED', version: 2 });
    expect(validateItem(accepted).valid).toBe(true);
  });

  it('preserves legacy history containing an implicit return to revalidation', () => {
    const archive = [...approved.history, entry('REVALIDATION', 'PROVISIONALLY_CALIBRATED'), approval].map(legacyEntry);
    const legacy = { ...approved, version: 2, history: archive };
    expectInvalid(legacy, /history.*continuous/i);
    const migrated = markLegacyForReapproval(legacy);

    expect(migrated.history[0].legacyHistory).toEqual(archive);
    expect(validateItem(migrated).valid).toBe(true);
  });

  it('restarts review for a legacy revision after an implicit revalidation', () => {
    const history = [...approved.history, entry('REVALIDATION', 'REVISION')].map(legacyEntry);
    const legacy = { ...approved, version: 2, status: 'REVISION', history };
    const migrated = markLegacyForReapproval(legacy);

    expect(migrated.status).toBe('REVALIDATION');
    expect(migrated.history[0]).toMatchObject({ legacyStatus: 'REVISION', legacyHistory: history });
    expect(migrated.reviews).toEqual({});
    expect(() => transitionItem(migrated, { ...transition, to: 'PROVISIONALLY_CALIBRATED' })).toThrow(/math/);
    const ready = transitionItem({ ...migrated, reviews }, { ...transition, to: 'PROVISIONALLY_CALIBRATED' });
    expect(validateItem(transitionItem(ready, { ...transition, to: 'APPROVED' })).valid).toBe(true);
  });

  it('keeps a legacy quarantine in force until an explicit brief restart', () => {
    const history = [...approved.history, entry('REVALIDATION', 'BLOCKED')].map(legacyEntry);
    const rights = { ...reviews.rights, verdict: 'blocked' };
    const legacy = {
      ...approved, version: 2, status: 'BLOCKED', history, reviews: { ...reviews, rights },
      sources: [{ ...draft.sources[0], license: 'unknown' }],
    };
    const migrated = markLegacyForReapproval(legacy);

    expect(migrated.status).toBe('BLOCKED');
    expect(migrated.history[0]).toMatchObject({ legacyStatus: 'BLOCKED', legacyHistory: history });
    expect(migrated.reviews.rights).toEqual(rights);
    expect(() => transitionItem(migrated, { ...transition, to: 'REVALIDATION' })).toThrow(/BLOCKED.*REVALIDATION/);
    const bypass = { ...migrated.history[0], to: 'REVALIDATION' };
    expectInvalid({ ...migrated, status: 'REVALIDATION', history: [bypass] }, /legacy history/i);

    const brief = transitionItem({ ...migrated, sources: draft.sources }, { ...transition, to: 'BRIEF' });
    expect(brief.history.at(-1)).toEqual({ ...entry('BLOCKED', 'BRIEF'), version: 2 });
    expect(brief.reviews).toEqual({});
    expect(validateItem(brief).valid).toBe(true);
  });

  it('preserves the editorial stage when the legacy quarantine was already restarted', () => {
    const history = [
      ...approved.history, entry('REVALIDATION', 'BLOCKED'), entry('BLOCKED', 'BRIEF'), entry('BRIEF', 'DRAFT'),
    ].map(legacyEntry);
    const migrated = markLegacyForReapproval({ ...draft, version: 2, history });

    expect(migrated.status).toBe('DRAFT');
    expect(migrated.history[0]).toMatchObject({ legacyStatus: 'DRAFT', legacyHistory: history });
    const reviewed = transitionItem(migrated, { ...transition, to: 'PARALLEL_REVIEW' });
    expect(validateItem(reviewed).valid).toBe(true);
  });

  it('rejects migration when the legacy history records retirement', () => {
    const history = [...approved.history, entry('APPROVED', 'RETIRED')].map(legacyEntry);
    expect(() => markLegacyForReapproval({ ...approved, version: 2, history })).toThrow(/legacy.*history/i);
  });
});

describe('invalidateReviews', () => {
  it('preserves a blocked rights verdict until an explicit brief restart', () => {
    const rights = { ...reviews.rights, verdict: 'blocked' };
    const item = { ...parallel, reviews: { ...reviews, rights } };
    const revised = invalidateReviews(item, { ...item, stem: 'Enunciado nuevo.', reviews });
    expect(revised.reviews.rights).toEqual(rights);
    expect(() => transitionItem(revised, { ...transition, to: 'REVISION' })).toThrow(/rights.*BLOCKED/i);
    const blocked = transitionItem(revised, { ...transition, to: 'BLOCKED' });
    const tampered = invalidateReviews(blocked, { ...blocked, status: 'BRIEF', reviews: {} });
    expect(tampered.status).toBe('BLOCKED');
    expect(tampered.reviews.rights).toEqual(rights);
    expect(transitionItem(tampered, { ...transition, to: 'BRIEF' }).reviews).toEqual({});
  });

  it('requires a fresh approval after a substantive edit and revalidation', () => {
    const edited = invalidateReviews(approved, { ...approved, stem: '¿Cuál expresión da el precio de la compra?' });
    const calibrated = transitionItem({ ...edited, reviews }, { ...transition, to: 'PROVISIONALLY_CALIBRATED' });
    expectInvalid({ ...calibrated, status: 'APPROVED' }, /approval|current status/i);
    expect(validateItem(transitionItem(calibrated, { ...transition, to: 'APPROVED' })).valid).toBe(true);
  });

  it('lets a former approver author a new version with a fresh independent approval', () => {
    const edited = invalidateReviews(approved, { ...approved, version: 2, author: approval.actor });
    expect(validateItem(edited).valid).toBe(true);
    const ready = transitionItem({ ...edited, reviews }, { ...transition, to: 'PROVISIONALLY_CALIBRATED' });
    expect(() => transitionItem(ready, { ...transition, to: 'APPROVED' })).toThrow(/author.*approve/i);
    const accepted = transitionItem(ready, { ...transition, to: 'APPROVED', actor: 'coordinator-2' });

    expect(validateItem(accepted).valid).toBe(true);
    expect(accepted.history[approved.history.length - 1]).toEqual(approval);
    expect(accepted.history.at(-1)).toMatchObject({ to: 'APPROVED', actor: 'coordinator-2', version: 2 });
  });

  it.each([
    ['stem', '¿Cuál es la expresión para el costo medio?'],
    ['data', 'El precio fijo es 12 y cada unidad cuesta 2.'],
    ['options', draft.options.toReversed()],
    ['correctKey', 'B'],
    ['assets', [{ path: 'assets/costo.svg', alt: 'Costo', width: 160, height: 90, provenance: 'Original' }]],
  ])('invalidates mathematical approval after a change to %s', (field, value) => {
    const changed = { ...approved, version: 2, [field]: value };
    const invalidated = invalidateReviews(approved, changed);

    expect(invalidated.status).toBe('REVALIDATION');
    expect(invalidated.reviews.math).toBeUndefined();
    expect(changed.reviews.math).toEqual(reviews.math);
    expect(() => transitionItem(invalidated, { ...transition, to: 'PROVISIONALLY_CALIBRATED' })).toThrow(/math/);
  });

  it('keeps mathematical review after a spelling-only metadata correction', () => {
    const next = { ...structuredClone(approved), version: 2, unit: 'Álgebra y funciones' };
    const edited = invalidateReviews(approved, next);
    expect(edited).toMatchObject({ status: 'APPROVED', unit: next.unit, reviews });
    expect(edited.history.at(-1)).toEqual({ kind: 'metadata_edit', from: 'APPROVED', to: 'APPROVED', version: 2 });
    expect(validateItem(edited).valid).toBe(true);
  });

  it('keeps a valid approval when a blank unit is repaired in a new version', () => {
    const incomplete = { ...approved, unit: '' };
    expectInvalid(incomplete, /unit/);
    const edited = invalidateReviews(incomplete, { ...incomplete, unit: 'Álgebra', version: 2 });
    expect(edited.reviews).toEqual(reviews);
    expect(validateItem(edited).valid).toBe(true);
  });

  it.each([
    ['', 'M1-ALG-000002', 2],
    ['   ', '   ', 2],
    [approved.itemId, 'M1-ALG-000002', 2],
    [approved.itemId, 'M1-ALG-000002', 1],
  ])('rejects copying history from itemId %j to %j at version %i', (previousId, nextId, version) => {
    const previous = { ...approved, itemId: previousId };
    const next = { ...previous, itemId: nextId, version, unit: 'Álgebra y funciones' };
    expect(() => invalidateReviews(previous, next)).toThrow(/itemId/);
  });

  it('does not extend approval when old review evidence is missing during a metadata repair', () => {
    const incomplete = { ...approved, unit: '', reviews: { ...reviews, math: undefined } };
    const edited = invalidateReviews(incomplete, { ...incomplete, unit: 'Álgebra', version: 2, reviews });
    expectInvalid(edited, /approval.*version/i);
    const blocked = transitionItem(edited, { ...transition, to: 'BLOCKED' });
    const restarted = transitionItem(blocked, { ...transition, to: 'BRIEF' });
    expect(restarted.reviews).toEqual({});
    expect(validateItem(restarted).valid).toBe(true);
  });

  it('invalidates mathematical review when a figure digest changes at the same path', () => {
    const asset = { path: 'assets/costo.svg', alt: 'Costo', width: 160, height: 90, provenance: 'Original' };
    const previous = { ...approved, assets: [{ ...asset, sha256: 'a'.repeat(64) }] };
    const next = { ...previous, assets: [{ ...asset, sha256: 'b'.repeat(64) }] };
    expect(invalidateReviews(previous, next).reviews.math).toBeUndefined();
  });

  it('invalidates rights approval when the source lineage changes', () => {
    const next = { ...approved, transformationNote: 'Se usó también el concepto de costo marginal.' };
    const invalidated = invalidateReviews(approved, next);
    expect(invalidated.status).toBe('REVALIDATION');
    expect(invalidated.reviews.rights).toBeUndefined();
    expect(invalidated.reviews.math).toEqual(reviews.math);
  });

  it('removes pilot measurements when the assessed item changes', () => {
    const empirical = {
      ...piloted,
      status: 'EMPIRICALLY_CALIBRATED',
      empirical: pilotMetrics,
      history: [...piloted.history, entry('PILOTED', 'EMPIRICALLY_CALIBRATED')],
    };
    const edited = invalidateReviews(empirical, { ...empirical, stem: '¿Cuál es el costo por unidad?' });
    expect(edited.status).toBe('REVALIDATION');
    expect(edited.empirical).toBeUndefined();
  });
});
