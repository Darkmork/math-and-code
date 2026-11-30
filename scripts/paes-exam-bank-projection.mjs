import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import schema from '../paes-agents/schemas/item.schema.json' with { type: 'json' };
import { optionDisplay } from './paes-exam-option-display.mjs';
import { verifyPortableExport } from './paes-obsidian-item.mjs';
import { runItemValidation, validateAnswerUniqueness } from './paes-item-validation.mjs';

const approvedStatuses = new Set(schema.$defs.approvedStatus.enum);

/** Paths contain only a protected namespace, stable lineage ID and immutable content digest. */
export function protectedAssetPath(id, asset) {
  return 'protected-exam-images/' + id + '/' + asset.sha256 + extname(asset.path).toLowerCase();
}

// CommonMark removes container prefixes before parsing an inline span and unescapes pipes in
// table cells. Map its character offsets back to the authored lines before applying media edits.
function sourceLine(line, table) {
  if (!table || !line.includes('\\|')) return { text: line, column: index => index };
  let text = '';
  const columns = [];
  for (let index = 0; index < line.length; index++) {
    if (line.startsWith('\\|', index)) {
      columns.push(index);
      index++;
    } else columns.push(index);
    text += line[index];
  }
  columns.push(line.length);
  return { text, column: index => columns[index] };
}

function studentField(value, { parseField, inlineMediaEdits }, assets, id) {
  const paths = [];
  const source = value.replace(/\r\n?/gu, '\n');
  const lines = source.split('\n');
  const starts = [0];
  for (const line of lines) starts.push(starts.at(-1) + line.length + 1);
  const edits = [];
  let row;
  function figureLabel(target, label) {
    if (target.startsWith('#')) return label || '';
    const name = decodeURIComponent(target).split('#')[0].replace(/^\.\//u, '');
    const asset = assets.get(name);
    if (!asset) throw new Error('Missing student figure: ' + name);
    if (asset.byteLength > 5_000_000) throw new Error('Exam figure exceeds 5,000,000 bytes: ' + name);
    const path = protectedAssetPath(id, asset);
    if (!paths.includes(path)) paths.push(path);
    return label || asset.alt;
  }

  for (const token of parseField(source)) {
    if (token.type === 'reference_definition') {
      for (const [start, end] of token.meta.sourceRanges) edits.push({ start, end, text: '' });
    }
    if (token.type === 'tr_open') {
      row = { line: token.map[0], nextColumn: token.meta.offset - starts[token.map[0]], remaining: token.meta.columns };
    }
    if (token.type === 'tr_close') {
      if (row.remaining !== 0) throw new Error('Each authored table row must have the declared number of columns.');
      row = undefined;
    }
    if (token.type !== 'inline') continue;
    if (row) row.remaining--;
    const changes = inlineMediaEdits(token.content, figureLabel);
    if (!row && !changes.length) continue;
    const offsets = [];
    const firstLine = row?.line ?? token.map[0];
    for (const [index, content] of token.content.split('\n').entries()) {
      const lineNumber = firstLine + index;
      const line = sourceLine(lines[lineNumber], !!row);
      // getLines can replace a partly consumed indentation tab with spaces. All editable
      // inline syntax starts after that padding; keep the authored tab and container prefix.
      const body = row ? content : content.trimStart();
      const padding = content.length - body.length;
      const column = row ? line.text.indexOf(body, row.nextColumn) : line.text.lastIndexOf(body);
      if (column < 0) throw new Error('Cannot locate the original Markdown span for the exam field.');
      if (row) row.nextColumn = column + content.length;
      for (let i = 0; i <= content.length; i++) {
        offsets.push(starts[lineNumber] + line.column(column + Math.max(0, i - padding)));
      }
    }
    for (const change of changes) {
      // A logical newline can span a physical quote/list prefix. Edit each line's
      // content separately; the removed syntax never owns the container or newline.
      let begin = change.start;
      for (const part of token.content.slice(begin, change.end).split('\n')) {
        edits.push({ start: offsets[begin], end: offsets[begin + part.length], text: begin === change.start ? change.text : '' });
        begin += part.length + 1;
      }
    }
  }
  let text = source;
  for (const edit of edits.sort((left, right) => right.start - left.start)) {
    text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  }
  return { text, images: paths.map(path => ({ path })) };
}

function studentContent(record, id) {
  const { item } = record;
  const sizes = new Map(record.assets.map(asset => [asset.path, Buffer.byteLength(asset.base64, 'base64')]));
  const assets = new Map(item.assets.map(asset => [asset.path, { ...asset, byteLength: sizes.get(asset.path) }]));
  const project = value => studentField(value, record, assets, id);
  const question = [item.stem, item.data].filter(Boolean).map(project);
  const imageStoragePaths = question.flatMap(field => field.images);
  if (imageStoragePaths.length > 21) throw new Error(item.itemId + ': exam media supports 21 question figures.');
  const options = {};
  const optionImageStoragePaths = {};
  for (const option of item.options) {
    const { text, images } = project(option.text);
    if (images.length > 1) throw new Error(item.itemId + ': exam media supports one figure per option.');
    options[option.key] = text;
    if (images.length) optionImageStoragePaths[option.key] = images[0];
  }
  const seen = new Map();
  const paintEvidence = new Map();
  const displayed = item.options.map(({ key }) => {
    const view = optionDisplay(options[key]);
    const path = optionImageStoragePaths[key]?.path;
    if (view.text === '' && !path) throw new Error(item.itemId + ': empty displayed option ' + key);
    const signature = JSON.stringify([view.text, view.structure, path]);
    if (seen.has(signature)) throw new Error(item.itemId + ': displayed options ' + seen.get(signature) + ' and ' + key + ' are identical.');
    seen.set(signature, key);
    const evidence = JSON.stringify([view.evidence, path]);
    if (paintEvidence.has(evidence)) {
      throw new Error(item.itemId + ': independent visual review required for options ' + paintEvidence.get(evidence) + ' and ' + key + '.');
    }
    paintEvidence.set(evidence, key);
    return { key, text: view.text || options[key] };
  });
  const figurePaths = Object.fromEntries(Object.entries(optionImageStoragePaths).map(([key, entry]) => [key, entry.path]));
  const validation = validateAnswerUniqueness({ ...item, options: displayed }, figurePaths);
  if (!validation.valid) throw new Error(item.itemId + ': ' + validation.errors.join(' '));
  return { text: question.map(field => field.text).filter(Boolean).join('\n\n'), options, imageStoragePaths, optionImageStoragePaths };
}

/** Project Task 4 portable exports. Document IDs identify a lineage across revisions. */
export function projectExamRecords(bundles) {
  const publicRecords = [];
  const privateRecords = [];
  const verified = bundles.map(verifyPortableExport);
  const corpus = verified.map(record => record.item);
  if (new Set(corpus.map(item => item.itemId)).size !== corpus.length) {
    throw new Error('Duplicate PAES lineage: supply one current canonical note per itemId.');
  }
  for (const [index, record] of verified.entries()) {
    const { item } = record;
    const sha256 = bundles[index].sha256;
    if (!approvedStatuses.has(item.status)) continue;
    const screening = runItemValidation(item, corpus);
    if (screening.errors.length) throw new Error(item.itemId + ': ' + screening.errors.join(' '));
    // The note parser checked the bound independent math verdict for symbolic alternatives.
    // Record each adjudicated peer revision in the independent duplicate review.
    for (const match of screening.duplicateMatches) {
      const comparisons = item.reviews.duplicates.comparedItems;
      if (!Array.isArray(comparisons) || !comparisons.some(peer =>
        peer?.itemId === match.itemId && peer.version === match.version)) {
        throw new Error(item.itemId + ': unresolved duplicate review for ' + match.itemId + ' v' + match.version);
      }
    }
    const id = 'PAES-' + createHash('sha256').update(item.itemId).digest('hex');
    const identity = { id, sourceId: item.itemId, version: item.version, noteSha256: sha256 };
    publicRecords.push({
      ...identity, bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
      level: item.prueba, axis: item.eje, topic: item.content, skill: item.habilidad,
      difficultyBand: ['easy', 'easy', 'intermediate', 'hard', 'hard'][item.dificultad.nivel - 1],
      difficultyLevel: item.dificultad.nivel, difficultySource: 'editorial',
      difficultyConfidence: item.dificultad.confianza, estimatedSeconds: item.estimatedTimeSeconds,
      hasSuficienciaDatos: item.format?.type === 'data_sufficiency',
      ...studentContent(record, id),
    });
    privateRecords.push({
      ...identity, correctKey: item.correctKey, resolution: item.resolution,
      distractors: Object.fromEntries(item.distractors.map(({ key, rationale }) => [key, rationale])),
      history: item.history, reviews: item.reviews, verificationStatus: 'approved',
    });
  }
  return { publicRecords, privateRecords };
}
