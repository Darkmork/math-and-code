import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import itemSchema from '../paes-agents/schemas/item.schema.json' with { type: 'json' };
import { loadCurriculum, validateSource } from './paes-curriculum.mjs';

const editorialStatuses = itemSchema.properties.status.enum;
const difficultyLabels = itemSchema.properties.dificultad.properties.etiqueta.enum;
const reviewRoles = Object.keys(itemSchema.properties.reviews.properties);
const verdicts = itemSchema.$defs.review.properties.verdict.enum;
const optionKeys = itemSchema.$defs.key.enum;
const completeItemStatuses = itemSchema.$defs.completeItemStatus.enum;
const approvedStatuses = itemSchema.$defs.approvedStatus.enum;
const reviewedStatuses = ['PROVISIONALLY_CALIBRATED', ...approvedStatuses];

const allowedTransitions = {
  NEED: ['BRIEF', 'BLOCKED'],
  BRIEF: ['DRAFT', 'BLOCKED'],
  DRAFT: ['PARALLEL_REVIEW', 'BLOCKED'],
  PARALLEL_REVIEW: ['REVISION', 'PROVISIONALLY_CALIBRATED', 'BLOCKED'],
  REVISION: ['REVALIDATION', 'BLOCKED'],
  REVALIDATION: ['REVISION', 'PROVISIONALLY_CALIBRATED', 'BLOCKED'],
  PROVISIONALLY_CALIBRATED: ['REVISION', 'APPROVED', 'BLOCKED'],
  APPROVED: ['AVAILABLE_FOR_EXAM', 'BLOCKED', 'RETIRED'],
  AVAILABLE_FOR_EXAM: ['PILOTED', 'BLOCKED', 'RETIRED'],
  PILOTED: ['EMPIRICALLY_CALIBRATED', 'BLOCKED', 'RETIRED'],
  EMPIRICALLY_CALIBRATED: ['BLOCKED', 'RETIRED'],
  BLOCKED: ['BRIEF', 'RETIRED'],
  RETIRED: [],
};

const itemContentFields = [
  'author', 'prueba', 'curriculumVersion', 'eje', 'habilidad', 'content', 'format',
  'stem', 'data', 'options', 'correctKey', 'assets', 'representations',
];
const solutionFields = ['resolution', 'distractors'];
const rightsFields = ['sources', 'transformationNote'];

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasNumberInRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function validateDifficulty(difficulty, errors) {
  if (!isRecord(difficulty)) {
    errors.push('Provide dificultad as a provisional difficulty record.');
    return;
  }
  const { nivel, etiqueta, tipo, justificacion, confianza } = difficulty;
  const validLevel = Number.isInteger(nivel) && hasNumberInRange(nivel, 1, 5);
  if (!validLevel) errors.push('Use dificultad.nivel between 1 and 5.');
  if (!difficultyLabels.includes(etiqueta) || (validLevel && etiqueta !== difficultyLabels[nivel - 1])) {
    errors.push('Match dificultad.etiqueta to the normalized label for dificultad.nivel.');
  }
  if (tipo !== 'editorial_provisional') errors.push('Use editorial_provisional for dificultad.tipo.');
  if (!hasText(justificacion)) errors.push('Explain the rating in dificultad.justificacion.');
  if (!hasNumberInRange(confianza, 0, 1)) errors.push('Use dificultad.confianza between 0 and 1.');
}

function validateCurriculum(item, errors) {
  for (const field of ['prueba', 'eje', 'habilidad', 'curriculumVersion']) {
    if (!hasText(item[field])) errors.push(`Provide ${field} for the item.`);
  }
  if (!itemSchema.properties.prueba.enum.includes(item.prueba)) {
    errors.push('Use M1 or M2 for prueba.');
    return;
  }

  let curriculum;
  try {
    curriculum = loadCurriculum(item.prueba, item.curriculumVersion);
  } catch (error) {
    errors.push(error.message);
    return;
  }

  const hasAxis = curriculum.axes.includes(item.eje);
  if (!hasAxis) errors.push('Use an eje ID from the verified curriculum.');
  if (!curriculum.skills.includes(item.habilidad)) errors.push('Use a habilidad ID from the verified curriculum.');
  return curriculum;
}

function validateFormat(format, curriculum, test, errors) {
  if (format === undefined) return 4;
  if (!isRecord(format) || !itemSchema.properties.format.properties.type.enum.includes(format.type)) {
    errors.push('Declare format.type as standard or data_sufficiency.');
    return 4;
  }
  if (format.type === 'standard') {
    if (format.optionCount !== 4) errors.push('Declare format.optionCount as 4 for a standard item.');
    return 4;
  }
  if (test !== 'M2' || (curriculum && !curriculum.supportsDataSufficiency)) {
    errors.push('Data Sufficiency requires a verified M2 curriculum that supports the format.');
  }
  if (!(curriculum?.optionCounts ?? [4, 5]).includes(format.optionCount)) {
    errors.push('Declare format.optionCount as 4 or 5 for M2 Data Sufficiency.');
    return 4;
  }
  return format.optionCount;
}

function validateAnswers(item, optionCount, errors) {
  const { options, correctKey, distractors } = item;
  if (!Array.isArray(options) || options.length !== optionCount) {
    errors.push(`Provide exactly ${optionCount} options for the declared format.`);
  }
  const keys = Array.isArray(options) ? Array.from(options, (option) => option?.key) : [];
  if (new Set(keys).size !== keys.length || keys.some((key) => !optionKeys.slice(0, optionCount).includes(key))) {
    errors.push('Use distinct option keys A through D, or A through E for a five-option item.');
  }
  if (Array.isArray(options) && !Array.from(options).every((option) => isRecord(option) && hasText(option.text))) {
    errors.push('Provide nonblank text for each option.');
  }
  if (!optionKeys.includes(correctKey) || !keys.includes(correctKey)) {
    errors.push('Set correctKey to one of the option keys.');
  }

  const incorrectKeys = new Set(keys.filter((key) => key !== correctKey));
  const distractorKeys = Array.isArray(distractors) ? Array.from(distractors, (entry) => entry?.key) : [];
  if (!Array.isArray(distractors) || !Array.from(distractors).every((entry) => isRecord(entry) && hasText(entry.rationale))
    || new Set(distractorKeys).size !== distractorKeys.length || distractorKeys.length !== incorrectKeys.size
    || !distractorKeys.every((key) => incorrectKeys.has(key))) {
    errors.push('Provide distractors with one rationale per incorrect option and no rationale for correctKey.');
  }
}

function validateAssets(assets, errors) {
  if (!Array.isArray(assets)) {
    errors.push('Provide assets as an array, empty when no assets are needed.');
    return;
  }
  Array.from(assets).forEach((asset, index) => {
    const location = `assets[${index}]`;
    for (const field of ['path', 'alt', 'provenance']) {
      if (!hasText(asset?.[field])) errors.push(`Provide ${location}.${field}.`);
    }
    if (!Number.isInteger(asset?.width) || asset.width < 1 || !Number.isInteger(asset?.height) || asset.height < 1) {
      errors.push(`Provide positive integer width and height for ${location}.`);
    }
    if (asset?.sha256 !== undefined && (typeof asset.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(asset.sha256))) {
      errors.push(`Provide a lowercase SHA-256 digest for ${location}.sha256.`);
    }
  });
}

function validateSources(sources, required, errors) {
  if (!Array.isArray(sources) || (required && sources.length === 0)) {
    errors.push('Provide at least one licensed source in sources for the item lineage.');
    return;
  }
  Array.from(sources).forEach((source, index) => {
    errors.push(...validateSource(source).errors.map((error) => `sources[${index}]: ${error}`));
  });
}

function isAuthor(actor, author) {
  return hasText(actor) && hasText(author) && actor.trim() === author.trim();
}

function validateReviews(item, errors) {
  const { reviews, author, status } = item;
  if (!isRecord(reviews)) {
    errors.push('Provide reviews as an object keyed by review role.');
    return;
  }
  for (const [role, review] of Object.entries(reviews)) {
    if (!reviewRoles.includes(role)) {
      errors.push(`Use a declared role in reviews.${role}.`);
    } else if (!isRecord(review) || !hasText(review.reviewer) || !verdicts.includes(review.verdict) || !hasText(review.evidence)) {
      errors.push(`Record reviewer, verdict and evidence for reviews.${role}.`);
    } else if (isAuthor(review.reviewer, author)) {
      errors.push(`The author cannot review their own item in reviews.${role}.`);
    }
  }
  if (reviewedStatuses.includes(status)) {
    for (const role of reviewRoles) {
      if (reviews[role]?.verdict !== 'pass') errors.push(`A passing reviews.${role} verdict is required for ${status}.`);
    }
  }
}

function isTimestamp(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && Number.isFinite(Date.parse(value))
    && new Date(`${value.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) === value.slice(0, 10);
}

function followsLegacyStatus(previousStatus, status) {
  // Legacy edits could enter REVALIDATION without writing a transition.
  return previousStatus === status || (reviewedStatuses.includes(previousStatus) && status === 'REVALIDATION');
}

function legacyRecoveryStatus(status) {
  return reviewedStatuses.includes(status) || status === 'REVISION' ? 'REVALIDATION' : status;
}

function legacyHistoryEnd(history, status) {
  if (!Array.isArray(history) || history.length === 0 || status === 'RETIRED') return;

  let previousStatus = history[0]?.from;
  let previousTime = -Infinity;
  for (const entry of history) {
    if (!editorialStatuses.includes(entry?.from) || !allowedTransitions[entry.from].includes(entry.to)
      || entry.version !== undefined || entry.kind !== undefined || !followsLegacyStatus(previousStatus, entry.from)
      || !hasText(entry.actor) || !hasText(entry.reason) || !isTimestamp(entry.at)) return;
    const time = Date.parse(entry.at);
    if (time < previousTime) return;
    previousStatus = entry.to;
    previousTime = time;
  }
  if (followsLegacyStatus(previousStatus, status)) return previousTime;
}

function validateHistory({ history, author, status, version }, errors) {
  if (!Array.isArray(history)) {
    errors.push('Provide history as an array of editorial transitions.');
    return;
  }
  let previousStatus = 'NEED';
  let previousVersion = 0;
  let previousTime = -Infinity;
  let hasVersionedHistory = false;
  let approval;
  Array.from(history).forEach((entry, index) => {
    const location = `history[${index}]`;
    const recordedVersion = entry?.version;
    // Legacy operator events can predate version fields, but cannot attest to a later version.
    const entryVersion = recordedVersion === undefined && !hasVersionedHistory && entry?.kind === undefined
      ? 1
      : recordedVersion;
    if (recordedVersion !== undefined) hasVersionedHistory = true;
    if (!editorialStatuses.includes(entry?.from) || !editorialStatuses.includes(entry?.to)
      || !Number.isInteger(entryVersion) || entryVersion < 1 || entryVersion > version) {
      errors.push(`Record valid from and to statuses and an item version on ${location}.`);
      return;
    }
    if (entry.from !== previousStatus || entryVersion < previousVersion) {
      errors.push(`${location} must be continuous from NEED and follow item version order.`);
    }

    if (entry.kind === 'legacy_reapproval') {
      const legacyEnd = legacyHistoryEnd(entry.legacyHistory, entry.legacyStatus);
      if (index !== 0 || entry.from !== 'NEED' || entry.to !== legacyRecoveryStatus(entry.legacyStatus) || legacyEnd === undefined) {
        errors.push(`Preserve the original legacy history when starting reapproval in ${location}.`);
      } else {
        previousTime = legacyEnd;
      }
    } else if (entry.kind === 'review_invalidation') {
      if (!reviewedStatuses.includes(entry.from) || entry.to !== 'REVALIDATION') {
        errors.push(`${location} must return a reviewed item to REVALIDATION after an edit.`);
      }
    } else if (entry.kind === 'metadata_edit') {
      if (entry.from === entry.to && approvedStatuses.includes(entry.from)
        && approval?.version === previousVersion && entryVersion > previousVersion) {
        approval.version = entryVersion;
      } else {
        errors.push(`${location} must carry the current approval forward to a newer metadata version in the same status.`);
      }
    } else if (entry.kind !== undefined || !allowedTransitions[entry.from].includes(entry.to)) {
      errors.push(`${location} records an illegal transition from ${entry.from} to ${entry.to}.`);
    } else if (!hasText(entry.actor) || !hasText(entry.reason) || !isTimestamp(entry.at)
      || Date.parse(entry.at) < previousTime) {
      errors.push(`Record an actor, reason and timestamp in chronological order on ${location}.`);
    } else {
      previousTime = Date.parse(entry.at);
      if (entry.to === 'APPROVED') {
        approval = { actor: entry.actor, version: entryVersion, location };
      }
    }

    if (!approvedStatuses.includes(entry.to)) approval = undefined;
    else if (approval?.version !== entryVersion) errors.push(`${location} requires approval for item version ${entryVersion}.`);
    previousStatus = entry.to;
    previousVersion = entryVersion;
  });
  if (previousStatus !== status) errors.push('The current status in item history must match the recorded status.');
  if (approvedStatuses.includes(status)) {
    if (!approval || approval.version !== version) errors.push('Record approval for the current version and review cycle in item history.');
    else if (isAuthor(approval.actor, author)) errors.push(`The author cannot approve their own item in ${approval.location}.`);
  }
}

function validateEmpirical(empirical, errors) {
  if (!isRecord(empirical) || !Number.isInteger(empirical.sampleSize) || empirical.sampleSize < 1
    || !hasNumberInRange(empirical.difficulty, 0, 1) || !hasNumberInRange(empirical.discrimination, -1, 1)) {
    errors.push('Provide empirical sampleSize, difficulty between 0 and 1, and discrimination between -1 and 1.');
  }
}

function validateContent(item, curriculum, required, errors) {
  for (const field of ['author', 'stem', 'unit', 'content', 'cognitiveDemand', 'resolution', 'transformationNote']) {
    if ((required || item[field] !== undefined) && !hasText(item[field])) errors.push(`Provide ${field} for the item.`);
  }
  if (item.content !== undefined && curriculum
    && (!curriculum.axes.includes(item.eje) || !curriculum.contents[item.eje].includes(item.content))) {
    errors.push('Use content registered under eje in the verified curriculum.');
  }
  if (item.data !== undefined && !hasText(item.data)) errors.push('Use nonblank text for data.');
  const optionCount = validateFormat(item.format, curriculum, item.prueba, errors);
  if (required || item.options !== undefined || item.correctKey !== undefined || item.distractors !== undefined) {
    validateAnswers(item, optionCount, errors);
  }
  if (required || item.representations !== undefined) {
    const values = item.representations;
    if (!Array.isArray(values) || values.length === 0 || new Set(values).size !== values.length
      || !Array.from(values).every(hasText)) {
      errors.push('Provide distinct nonblank representations for the item.');
    }
  }
  if (required || item.assets !== undefined) validateAssets(item.assets, errors);
  if ((required || item.estimatedTimeSeconds !== undefined)
    && (!Number.isFinite(item.estimatedTimeSeconds) || item.estimatedTimeSeconds <= 0)) {
    errors.push('Provide estimatedTimeSeconds as a positive duration.');
  }
  if (required || item.sources !== undefined) validateSources(item.sources, required, errors);
  if (required || item.reviews !== undefined) validateReviews(item, errors);
}

function reviewedContentDigest(item) {
  if (item.assets.some(asset => !/^[a-f0-9]{64}$/u.test(asset?.sha256))) {
    throw new Error('Record the SHA-256 digest of each reviewed asset before calibration or approval.');
  }
  const fields = ['itemId', ...itemContentFields, ...solutionFields, ...rightsFields, 'reviews'];
  const content = Object.fromEntries(fields.map(field => [field, item[field]]));
  // YAML property order and platform line endings do not change the reviewed content.
  const canonical = JSON.stringify(content, (_key, value) => {
    if (typeof value === 'string') return value.replaceAll('\r\n', '\n');
    if (isRecord(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
    return value;
  });
  return createHash('sha256').update(canonical).digest('hex');
}

function checkReviewBinding(item, required) {
  if (!reviewedStatuses.includes(item.status)) return;
  const checkpoint = approvedStatuses.includes(item.status) ? 'APPROVED' : 'PROVISIONALLY_CALIBRATED';
  const event = Array.isArray(item.history) && item.history.findLast(entry => entry?.to === checkpoint && !entry.kind);
  if (!event || event.reviewedContentSha256 === undefined) {
    if (required) throw new Error('Missing reviewed content digest. Obtain a fresh independent review before portable export.');
    return;
  }
  if (event.reviewedContentSha256 !== reviewedContentDigest(item)) {
    throw new Error('Reviewed content differs from the review digest. Revalidate the edited item through the editorial workflow.');
  }
}

function validateItemRecord(item, allowDefectiveContent, requireReviewedDigest = false) {
  const errors = [];
  if (!isRecord(item)) return { valid: false, errors: ['Provide an item record.'] };

  if (!hasText(item.itemId)) errors.push('Provide itemId for the item.');
  if (!Number.isInteger(item.version) || item.version < 1) errors.push('Use a positive integer item version.');
  if (!editorialStatuses.includes(item.status)) errors.push('Use a declared editorial status.');
  const curriculum = validateCurriculum(item, errors);
  validateDifficulty(item.dificultad, errors);
  validateHistory(item, errors);
  if (!allowDefectiveContent) {
    validateContent(item, curriculum, completeItemStatuses.includes(item.status), errors);
    if (!errors.length) {
      try { checkReviewBinding(item, requireReviewedDigest); }
      catch (error) { errors.push(error.message); }
    }
    if (item.status === 'EMPIRICALLY_CALIBRATED' || item.empirical !== undefined) validateEmpirical(item.empirical, errors);
  }
  return { valid: errors.length === 0, errors };
}

/** @param {unknown} item @param {{ requireReviewedDigest?: boolean }} [options] */
export function validateItem(item, { requireReviewedDigest = false } = {}) {
  return validateItemRecord(item, false, requireReviewedDigest);
}

/**
 * Archive unversioned history. Reviewed items restart review and blocked items await a brief restart.
 * @param {Record<string, any>} item
 */
export function markLegacyForReapproval(item) {
  const status = legacyRecoveryStatus(item?.status);
  const migrated = {
    ...item,
    status,
    reviews: item?.reviews?.rights?.verdict === 'blocked' ? { rights: item.reviews.rights } : {},
    history: [{
      kind: 'legacy_reapproval',
      from: 'NEED',
      to: status,
      version: item?.version,
      legacyStatus: item?.status,
      legacyHistory: item?.history,
    }],
  };
  delete migrated.empirical;
  const result = validateItemRecord(migrated, status === 'BLOCKED');
  if (!result.valid) throw new Error(`Cannot migrate PAES legacy history for reapproval: ${result.errors.join(' ')}`);
  return { ...migrated, history: structuredClone(migrated.history) };
}

/**
 * @param {Record<string, any>} item
 * @param {{ to: string, actor: string, reason: string, at: string }} request
 */
export function transitionItem(item, request) {
  const from = item?.status;
  const { to, actor, reason, at } = request ?? {};
  if (!editorialStatuses.includes(from) || !allowedTransitions[from].includes(to)) {
    throw new Error(`Cannot transition PAES item from ${from} to ${to}.`);
  }
  if (!hasText(actor) || !hasText(reason) || !isTimestamp(at) || !Array.isArray(item.history)) {
    throw new Error('Record actor, reason, a timestamp and existing history for each transition.');
  }
  if (to === 'APPROVED' && isAuthor(actor, item.author)) throw new Error('The author cannot approve their own item.');

  const next = {
    ...item,
    status: to,
    history: [...item.history, { from, to, actor, reason, at, version: item.version }],
  };
  if (from === 'BLOCKED' && to === 'BRIEF') {
    next.reviews = {};
    delete next.empirical;
  }
  const allowDefectiveContent = to === 'BLOCKED' || to === 'RETIRED';
  if (!allowDefectiveContent && next.reviews?.rights?.verdict === 'blocked') {
    throw new Error('A blocked rights review requires moving the item to BLOCKED and restarting from BRIEF.');
  }
  if (from === 'PROVISIONALLY_CALIBRATED' && to === 'REVISION') next.reviews = {};
  const result = validateItemRecord(next, allowDefectiveContent);
  if (!result.valid) throw new Error(`Cannot transition PAES item to ${to}: ${result.errors.join(' ')}`);
  if (to === 'APPROVED' || to === 'PROVISIONALLY_CALIBRATED') {
    // An explicit editorial transition attests to content. Rendering a note never attests to it.
    checkReviewBinding(item, to === 'APPROVED');
    next.history.at(-1).reviewedContentSha256 = reviewedContentDigest(next);
  }
  return next;
}

function hasCurrentApproval(item) {
  const errors = [];
  validateHistory(item, errors);
  validateReviews(item, errors);
  return errors.length === 0;
}

/**
 * @param {Record<string, any>} previous
 * @param {Record<string, any>} next
 */
export function invalidateReviews(previous, next) {
  if (!hasText(previous?.itemId) || previous.itemId !== next?.itemId) {
    throw new Error('Editing an item requires the same nonblank itemId on both records.');
  }
  const changed = (fields) => fields.some((field) => !isDeepStrictEqual(previous[field], next[field]));
  const contentChanged = changed(itemContentFields);
  const solutionChanged = changed(solutionFields);
  const rightsChanged = changed(rightsFields);
  const reviewInvalidated = contentChanged || solutionChanged || rightsChanged;
  const blockedRights = previous.reviews?.rights?.verdict === 'blocked' ? previous.reviews.rights : undefined;
  const result = { ...next, status: previous.status, history: previous.history };

  if (reviewInvalidated || blockedRights) {
    const remainingReviews = { ...next.reviews };
    if (contentChanged || solutionChanged) delete remainingReviews.math;
    if (contentChanged) delete remainingReviews.language;
    if (contentChanged || rightsChanged) {
      delete remainingReviews.rights;
      delete remainingReviews.duplicates;
    }
    if (blockedRights) remainingReviews.rights = blockedRights;
    result.reviews = remainingReviews;
  }

  if (reviewInvalidated && reviewedStatuses.includes(previous.status)) {
    result.status = 'REVALIDATION';
    result.history = [...previous.history, {
      kind: 'review_invalidation', from: previous.status, to: result.status, version: next.version,
    }];
  } else if (!reviewInvalidated && next.version > previous.version
    && approvedStatuses.includes(previous.status) && hasCurrentApproval(previous)) {
    result.history = [...previous.history, {
      kind: 'metadata_edit', from: previous.status, to: previous.status, version: next.version,
    }];
  }
  if (contentChanged) delete result.empirical;
  return result;
}
