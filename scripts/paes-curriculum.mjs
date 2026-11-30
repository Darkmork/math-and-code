import { isIPv4 } from 'node:net';
import m1 from '../paes-agents/curriculum/m1-admision-2027.json' with { type: 'json' };
import m2 from '../paes-agents/curriculum/m2-admision-2027.json' with { type: 'json' };
import sourceSchema from '../paes-agents/schemas/source.schema.json' with { type: 'json' };
import sourceRegistry from '../paes-agents/sources/registry.json' with { type: 'json' };

const verifiedVersion = 'admision-2027';
const curricula = [m1, m2];
const compatibleLicenses = sourceSchema.properties.license.enum;
const supportedUses = sourceSchema.properties.allowedUses.items.enum;
const webUrlShape = new RegExp(sourceSchema.$defs.webUrl.pattern, 'u');
const uriAuthority = /^(?:[\w.~!$&'()*+,;=:%-]*@)?(?<host>\[[\da-fA-F:.]+\]|[\w.%-]+)(?::(?<port>\d+))?$/u;
const dnsName = /^(?:[\w-]+\.)*[a-z_][\w-]*\.?$/i;
const uriResource = /^(?:[/?][\w.~!$&'()*+,;=:@/%?-]*)?(?:#[\w.~!$&'()*+,;=:@/%?-]*)?$/u;
const demreLicense = 'DEMRE-REFERENCE-ONLY';
const registeredDemreSources = structuredClone(sourceRegistry.sources.filter((source) => source.license === demreLicense));
const registeredDemreByUrl = new Map(registeredDemreSources.map((source) => [documentKey(new URL(source.url)), source]));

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
function parseWebUrl(value) {
  if (typeof value !== 'string' || /%(?![\da-f]{2})/i.test(value)) return null;
  const parts = webUrlShape.exec(value);
  if (!parts) return null;
  const [, rawAuthority, resource = ''] = parts;
  if (!uriResource.test(resource)) return null;

  const authority = uriAuthority.exec(rawAuthority)?.groups;
  if (!authority) return null;
  const { host, port } = authority;
  // Unescaped IPv4 literals in this registry use four decimal octets.
  if (!host.startsWith('[') && !host.includes('%')
    && !dnsName.test(host) && !isIPv4(host.replace(/\.$/, ''))) return null;

  const url = URL.parse(value);
  // URL.port omits protocol defaults even when the input explicitly names one.
  return url ? { url, hasExplicitPort: port !== undefined } : null;
}

/** @param {URL} url */
function documentKey(url) {
  // Match the PDF across web aliases, page anchors and escaped path characters.
  const host = url.hostname.replace(/^www\./, '').replace(/\.$/, '');
  const path = url.pathname.replace(/%([0-9a-f]{2})/gi, (escape, hex) => {
    const character = String.fromCharCode(Number.parseInt(hex, 16));
    return /[a-z0-9._~-]/i.test(character) ? character : escape;
  });
  return `${host}${path}`;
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
  const sourceUrl = parseWebUrl(record.url);
  if (!sourceUrl) errors.push('Provide the source url as an absolute HTTP or HTTPS URL.');
  if (!parseWebUrl(record.licenseEvidence)) {
    errors.push('Provide licenseEvidence as an HTTP or HTTPS URL for published terms or documented permission.');
  }
  if (typeof record.license !== 'string' || !compatibleLicenses.includes(record.license)) {
    errors.push(`Record a compatible license with evidence. Supported licenses: ${compatibleLicenses.join(', ')}.`);
  }

  const registeredById = registeredDemreSources.find((source) => source.id === record.id);
  const registeredByUrl = sourceUrl ? registeredDemreByUrl.get(documentKey(sourceUrl.url)) : undefined;
  const registered = registeredById ?? registeredByUrl;
  if (registeredByUrl && sourceUrl?.hasExplicitPort) {
    errors.push(`Use the registered DEMRE url without an explicit port for ${registeredByUrl.id}.`);
  }
  if (registeredById && registeredById !== registeredByUrl) {
    errors.push(`Use the url recorded for registered DEMRE source ${registeredById.id}.`);
  }
  if (registered && record.license !== registered.license) {
    errors.push(`Use the registered license ${registered.license} for ${registered.id}.`);
  } else if (!registered && record.license === demreLicense) {
    errors.push(`Reserve license ${demreLicense} for registered DEMRE publications.`);
  }
  if (registered && record.licenseEvidence !== registered.licenseEvidence) {
    errors.push(`Use the licenseEvidence URL recorded for registered DEMRE source ${registered.id}.`);
  }

  const { allowedUses } = record;
  if (!Array.isArray(allowedUses) || allowedUses.length === 0 || new Set(allowedUses).size !== allowedUses.length
    || !Array.from(allowedUses).every((use) => supportedUses.includes(use))) {
    errors.push(`Provide distinct allowedUses supported by the license: ${supportedUses.join(', ')}.`);
  } else if (registered && !allowedUses.every((use) => registered.allowedUses.includes(use))) {
    errors.push(`Limit allowedUses for ${registered.id} to ${registered.allowedUses.join(', ')}.`);
  }

  if (!isCalendarDate(record.accessedOn)) errors.push('Provide a valid accessedOn date in YYYY-MM-DD format.');
  if (!Array.isArray(record.restrictions) || !Array.from(record.restrictions).every(hasText)) {
    errors.push('Provide restrictions as an array of nonblank notes. Use an empty list if the license has no restrictions.');
  }
  return { valid: errors.length === 0, errors };
}
