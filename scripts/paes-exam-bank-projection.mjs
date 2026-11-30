import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import schema from '../paes-agents/schemas/item.schema.json' with { type: 'json' };
import { verifyPortableExport } from './paes-obsidian-item.mjs';
import { runItemValidation } from './paes-item-validation.mjs';

const approvedStatuses = new Set(schema.$defs.approvedStatus.enum);

/** Paths contain only a protected namespace, stable lineage ID and immutable content digest. */
export function protectedAssetPath(id, asset) {
  return 'protected-exam-images/' + id + '/' + asset.sha256 + extname(asset.path).toLowerCase();
}

function studentField(value, { parseField, replaceInlineMedia }, assets, id) {
  const paths = [];
  const lines = value.split('\n');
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

  for (const token of parseField(value)) {
    if (token.type === 'reference_definition') edits.push({ range: token.map, lines: [] });
    if (token.type === 'tr_open') row = { range: token.map, cells: [], changed: false };
    if (token.type === 'inline') {
      const changed = token.children.some(child => ['image', 'link_open', 'obsidian_target'].includes(child.type));
      const text = changed ? replaceInlineMedia(token.content, figureLabel) : token.content;
      if (row) {
        row.cells.push(text);
        row.changed ||= changed;
      } else if (changed) {
        const [start, end] = token.map;
        const original = lines.slice(start, end).join('\n');
        // Keep the list marker or quote prefix outside the inline Markdown span.
        const offset = original.indexOf(token.content);
        const replacement = offset < 0 ? text : original.slice(0, offset) + text + original.slice(offset + token.content.length);
        edits.push({ range: token.map, lines: replacement.split('\n') });
      }
    }
    if (token.type === 'tr_close') {
      if (row.changed) edits.push({ range: row.range, lines: ['| ' + row.cells.join(' | ') + ' |'] });
      row = undefined;
    }
  }
  for (const { range: [start, end], lines: replacement } of edits.reverse()) {
    lines.splice(start, end - start, ...replacement);
  }
  return { text: lines.join('\n'), images: paths.map(path => ({ path })) };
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
