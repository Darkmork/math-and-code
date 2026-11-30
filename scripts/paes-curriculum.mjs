import m1 from '../paes-agents/curriculum/m1-admision-2027.json' with { type: 'json' };
import m2 from '../paes-agents/curriculum/m2-admision-2027.json' with { type: 'json' };
import sourceSchema from '../paes-agents/schemas/source.schema.json' with { type: 'json' };

const verifiedVersion = 'admision-2027';
const curricula = [m1, m2];
const compatibleLicenses = sourceSchema.properties.license.enum;
const supportedUses = sourceSchema.properties.allowedUses.items.enum;

/**
 * @typedef {Omit<typeof m1, 'contents'> & {
 *   contents: Record<string, string[]>,
 *   extensions?: Record<string, string[]>,
 *   baseCurriculumVersion?: string
 * }} CurriculumRules
 */

/**
 * @param {'M1' | 'M2'} test
 * @param {string} version
 * @returns {CurriculumRules}
 */
export function loadCurriculum(test, version) {
  const record = curricula.find((curriculum) => curriculum.test === test && curriculum.version === version);
  if (version !== verifiedVersion || record?.verified !== true) {
    throw new Error(`No verified curriculum for ${test} (${version || 'missing version'}). Use M1 or M2 with ${verifiedVersion}.`);
  }

  const rules = structuredClone(record);
  if ('extensions' in rules) {
    const base = loadCurriculum('M1', rules.baseCurriculumVersion);
    const contents = Object.fromEntries(
      Object.entries(rules.extensions).map(([axis, topics]) => [axis, [...base.contents[axis], ...topics]]),
    );
    return { ...rules, contents };
  }
  return rules;
}

/** @param {unknown} value */
function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** @param {unknown} value */
function isWebUrl(value) {
  return typeof value === 'string' && /^https?:\/\//.test(value) && URL.canParse(value);
}

/** @param {unknown} value */
function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

/**
 * @param {unknown} source
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateSource(source) {
  if (source === null || typeof source !== 'object' || Array.isArray(source)) {
    return { valid: false, errors: ['Provide a source record with rights and attribution details.'] };
  }

  const record = /** @type {Record<string, unknown>} */ (source);
  const errors = [];
  for (const field of ['id', 'title', 'holder', 'attribution']) {
    if (!hasText(record[field])) errors.push(`Provide ${field} for the source.`);
  }
  if (!isWebUrl(record.url)) errors.push('Provide the source url as an absolute HTTP or HTTPS URL.');
  if (!hasText(record.licenseEvidence)) {
    errors.push('Provide licenseEvidence pointing to the rights holder’s published terms or written permission.');
  }
  if (typeof record.license !== 'string' || !compatibleLicenses.includes(record.license)) {
    errors.push(`Record a compatible license with evidence. Supported licenses: ${compatibleLicenses.join(', ')}.`);
  }

  const { allowedUses } = record;
  if (!Array.isArray(allowedUses) || allowedUses.length === 0 || new Set(allowedUses).size !== allowedUses.length
    || !Array.from(allowedUses).every((use) => supportedUses.includes(use))) {
    errors.push(`Provide distinct allowedUses supported by the license: ${supportedUses.join(', ')}.`);
  } else if (record.license === 'DEMRE-REFERENCE-ONLY' && allowedUses.includes('conceptual_reference')) {
    errors.push('For DEMRE-REFERENCE-ONLY, allowedUses must be limited to curriculum_reference.');
  }

  if (!isCalendarDate(record.accessedOn)) errors.push('Provide a valid accessedOn date in YYYY-MM-DD format.');
  if (!Array.isArray(record.restrictions) || !Array.from(record.restrictions).every(hasText)) {
    errors.push('Provide restrictions as an array of nonblank notes. Use an empty list if the license has no restrictions.');
  }
  return { valid: errors.length === 0, errors };
}
