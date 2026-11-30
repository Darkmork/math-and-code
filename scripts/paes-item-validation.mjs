import { createHash } from 'node:crypto';

// Parse only complete arithmetic expressions. Exact integer ratios avoid rounding
// both long decimal literals and ordinary calculations such as 0,1 + 0,2.
function arithmeticValue(text) {
  let source = text.trim();
  if (!source || source.length > 256) return;
  const delimiter = source.startsWith('$$') ? '$$' : '$';
  if (source.startsWith(delimiter) && source.endsWith(delimiter)) source = source.slice(delimiter.length, -delimiter.length).trim();
  // A comma directly inside parentheses may separate coordinates. Braces in
  // a TeX decimal or fraction argument give the comma a different scope.
  const groups = [];
  for (const char of source) {
    if (char === '(' || char === '{') groups.push(char);
    if (char === ')' || char === '}') groups.pop();
    if (char === ',' && groups.at(-1) === '(') return;
  }
  source = source.replaceAll('{,}', ',').replaceAll('−', '-').replace(/\\times|\\cdot|×/gu, '*')
    .replace(/\\div|÷/gu, '/').replaceAll('\\%', '%')
    .replace(/\\(?:d?frac|tfrac)\s*\{([+-]?\d+(?:[.,]\d+)?)\}\s*\{([+-]?\d+(?:[.,]\d+)?)\}/gu, '($1/$2)');
  const token = /\s*(\d+(?:[.,]\d+)?|[.,]\d+|[-+*/()%])/yu;
  const tokens = [];
  while (token.lastIndex < source.length) {
    const match = token.exec(source);
    if (!match) return;
    tokens.push(match[1]);
  }
  let cursor = 0;
  function factor() {
    const sign = tokens[cursor];
    if (sign === '-' || sign === '+') cursor++;
    const value = tokens[cursor++];
    let result;
    if (value === '(') {
      result = sum();
      if (!result || tokens[cursor++] !== ')') return;
    } else {
      if (!value || !/[0-9]/u.test(value)) return;
      // In Chile, 1.000 commonly denotes one thousand. Its intended scale depends on context.
      if (/^[1-9]\d{0,2}\.\d{3}$/u.test(value)) return;
      const [whole, fraction = ''] = value.split(/[.,]/u);
      result = [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
    }
    if (sign === '-') result[0] = -result[0];
    if (tokens[cursor] === '%') {
      cursor++;
      result[1] *= 100n;
    }
    return result;
  }
  function product() {
    let left = factor();
    while (left && ['*', '/'].includes(tokens[cursor])) {
      const operator = tokens[cursor++];
      const right = factor();
      if (!right || (operator === '/' && right[0] === 0n)) return;
      left = operator === '*' ? [left[0] * right[0], left[1] * right[1]] : [left[0] * right[1], left[1] * right[0]];
    }
    return left;
  }
  function sum() {
    let left = product();
    while (left && ['+', '-'].includes(tokens[cursor])) {
      const operator = tokens[cursor++];
      const right = product();
      if (!right) return;
      const addend = right[0] * left[1];
      left = [left[0] * right[1] + (operator === '+' ? addend : -addend), left[1] * right[1]];
    }
    return left;
  }
  const result = sum();
  if (cursor === tokens.length) return result;
}

/** Shared with the editorial workflow, including drafts that may still have duplicate alternatives. */
export function validateOptionFields(item, optionCount = item?.format?.optionCount ?? 4) {
  const options = Array.isArray(item?.options) ? Array.from(item.options) : [];
  const errors = [];
  if (![4, 5].includes(optionCount) || options.length !== optionCount) errors.push(`Provide exactly ${optionCount} options for the declared format.`);
  const keys = options.map(option => option?.key);
  const allowed = [...'ABCDE'].slice(0, optionCount);
  if (new Set(keys).size !== keys.length || keys.some(key => !allowed.includes(key))) {
    errors.push('Use distinct option keys A through D, or A through E for a five-option item.');
  }
  if (options.some(option => typeof option?.text !== 'string' || !option.text.trim())) errors.push('Provide nonblank text for each option.');
  if (!allowed.includes(item?.correctKey) || !keys.includes(item.correctKey)) errors.push('Set correctKey to one of the option keys.');
  return errors;
}

export function validateAnswerUniqueness(item, figurePaths = {}) {
  const errors = validateOptionFields(item);
  const uncheckedOptionKeys = [];
  if (!errors.length) {
    const seen = [];
    for (const { key, text } of item.options) {
      const normalized = text.normalize('NFC').trim().replace(/\s+/gu, ' ');
      const value = arithmeticValue(text);
      if (!value) uncheckedOptionKeys.push(key);
      for (const previous of seen) {
        if (figurePaths[previous.key] !== figurePaths[key]) continue;
        if (normalized === previous.normalized || (value && previous.value && value[0] * previous.value[1] === previous.value[0] * value[1])) {
          errors.push(`Options ${previous.key} and ${key} are identical or mathematically equivalent.`);
        }
      }
      seen.push({ key, normalized, value });
    }
  }
  return { valid: !errors.length, errors, uncheckedOptionKeys };
}

export function validateDistractors(item) {
  const options = Array.isArray(item?.options) ? item.options : [];
  const incorrectKeys = new Set(options.filter(option => option?.key !== item?.correctKey).map(option => option?.key));
  const entries = Array.isArray(item?.distractors) ? Array.from(item.distractors) : [];
  const keys = entries.map(entry => entry?.key);
  const valid = options.length > 0 && options.some(option => option?.key === item.correctKey) && Array.isArray(item.distractors)
    && keys.length === incorrectKeys.size && new Set(keys).size === keys.length
    && entries.every(entry => incorrectKeys.has(entry?.key) && typeof entry?.rationale === 'string' && entry.rationale.trim());
  return { valid, errors: valid ? [] : ['Provide distractors with one rationale per incorrect option and no rationale for correctKey.'] };
}

const stopWords = new Set('que cual cuales cuanto cuantos cuanta cuantas como las los del una uno unos unas por para con desde hasta tiene son sus entre cada determine determina representa siguiente siguientes'.split(' '));
const numberPattern = /\d+(?:[.,]\d+)?/gu;

function promptFingerprint(item) {
  if (typeof item?.stem !== 'string' || !item.stem.trim()) return;
  const fields = [item.stem, item.data ?? ''].map(part => part.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[¿?¡!]/gu, '').trim().replace(/\s+/gu, ' '));
  const digest = createHash('sha256').update(JSON.stringify(fields)).digest('hex');
  const prompt = fields.join('\n');
  const words = prompt.match(/\p{L}+|\d+(?:[.,]\d+)?|\S/gu) ?? [];
  const bigrams = new Set(words.slice(1).map((word, index) => `${words[index]} ${word}`));
  const numbers = Array.from(prompt.matchAll(numberPattern), match => match[0].replace(',', '.')).sort();
  const context = new Set(words.filter(word => /^[a-zñ]{3,}$/u.test(word) && !stopWords.has(word)));
  return { digest, bigrams, numbers, context, template: prompt.replace(numberPattern, '#') };
}

function overlap(left, right) {
  let count = 0;
  for (const word of left) if (right.has(word)) count++;
  return count;
}

/** Report prompt similarities with their evidence. Editorial reviewers assess meaning, assets and rights. */
export function findDuplicates(item, corpus) {
  const target = promptFingerprint(item);
  const matches = [];
  if (!target) return matches;
  for (const other of corpus) {
    if (other?.itemId === item.itemId) continue;
    const candidate = promptFingerprint(other);
    if (!candidate) continue;
    const reasons = [];
    const shared = overlap(target.bigrams, candidate.bigrams);
    const union = target.bigrams.size + candidate.bigrams.size - shared;
    const similarity = union ? shared / union : 0;
    if (target.digest === candidate.digest) reasons.push('exact_text');
    else {
      if (shared >= 4 && similarity >= 0.65) reasons.push('near_text');
      if (target.numbers.length > 0 && target.numbers.length === candidate.numbers.length
          && target.template === candidate.template) reasons.push('numeric_template');
      if (target.numbers.length >= 2) {
        const commonWords = overlap(target.context, candidate.context);
        if (commonWords >= 2 && commonWords >= 0.4 * Math.min(target.context.size, candidate.context.size)
            && target.numbers.join('|') === candidate.numbers.join('|')) reasons.push('numeric_context');
      }
    }
    if (reasons.length) matches.push({ itemId: other.itemId, version: other.version, reasons, similarity });
  }
  return matches;
}

/**
 * @typedef {{status: 'blocked'|'needs_review'|'clear', errors: string[], uncheckedOptionKeys: string[], duplicateMatches: ReturnType<typeof findDuplicates>}} ValidationReport
 * @returns {ValidationReport} Deterministic checks only. The independent solution and originality reviews remain required.
 */
export function runItemValidation(item, corpus) {
  const answers = validateAnswerUniqueness(item);
  const errors = [...answers.errors, ...validateDistractors(item).errors];
  const duplicateMatches = findDuplicates(item, corpus);
  const { uncheckedOptionKeys } = answers;
  const status = errors.length ? 'blocked' : duplicateMatches.length || uncheckedOptionKeys.length ? 'needs_review' : 'clear';
  return { status, errors, uncheckedOptionKeys, duplicateMatches };
}
