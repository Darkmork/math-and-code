import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  canSkipRejectedQuestion,
  assignRelativeDifficulty,
  classifyChallengeSource,
  normalizeChallengeDifficulty,
  parseChallengeQuestionMarkdown,
  toChallengeDocument,
} from './daily-challenge-import.mjs';

const VAULT = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAES/M1/PAES M1';
const COLLECTION = 'dailyChallengeQuestions';
const shouldCommit = process.argv.includes('--commit');

function markdownFiles(directory, collected = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) markdownFiles(path, collected);
    else if (entry.isFile() && entry.name.endsWith('.md') && basename(dirname(path)) === 'Preguntas') collected.push(path);
  }
  return collected;
}

const accepted = [];
const rejected = [];
for (const path of markdownFiles(VAULT)) {
  const markdown = readFileSync(path, 'utf8');
  const source = markdown.match(/^fuente:\s*(.*)$/m)?.[1]?.trim().replace(/^"|"$/g, '') ?? '';
  const classification = classifyChallengeSource(source);
  if (!classification) continue;
  try {
    const question = parseChallengeQuestionMarkdown(markdown, basename(path));
    accepted.push({ question, classification });
  } catch (error) {
    rejected.push({ path, classification, error: error instanceof Error ? error.message : String(error) });
  }
}

const ids = new Set(accepted.map(({ question }) => question.sourceId));
if (ids.size !== accepted.length) throw new Error('La selección contiene IDs duplicados.');
const summary = accepted.reduce((result, { classification }) => {
  result.total += 1;
  result[classification.origin] += 1;
  return result;
}, { total: 0, original: 0, 'official-demre': 0 });

const relativeM2 = assignRelativeDifficulty(accepted
  .filter(({ question, classification }) => question.exam === 'M2' && classification.origin === 'original')
  .map(({ question }) => question));
for (const item of accepted) {
  item.question.challengeDifficulty = item.question.exam === 'M2' && item.classification.origin === 'original'
    ? relativeM2.get(item.question.sourceId)
    : normalizeChallengeDifficulty(item.question.rawDifficulty);
}

console.log(`Validación: ${summary.total} aceptadas (${summary.original} propias, ${summary['official-demre']} DEMRE).`);
console.log(`Rechazadas por formato: ${rejected.length}.`);
for (const item of rejected.slice(0, 20)) console.log(`  - ${basename(item.path)}: ${item.error}`);
const blockingRejected = rejected.filter(({ classification }) => !canSkipRejectedQuestion(classification));
if (blockingRejected.length) throw new Error('Hay preguntas propias inválidas; corrígelas antes de importar.');
if (!shouldCommit) {
  console.log('Simulación terminada. Usa --commit para escribir en Firebase.');
  process.exit(0);
}

initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases', storageBucket: 'jgangaleclases.firebasestorage.app' });
const db = getFirestore();
const bucket = getStorage().bucket();
const writer = db.bulkWriter();

for (const { question, classification } of accepted) {
  const imagePaths = [];
  for (const [index, image] of question.images.entries()) {
    const extension = image.mimeType === 'image/jpeg' ? 'jpg' : image.mimeType.split('/')[1].replace('svg+xml', 'svg');
    const storagePath = `daily-challenge-images/${question.sourceId}/${index + 1}.${extension}`;
    await bucket.file(storagePath).save(Buffer.from(image.data, 'base64'), {
      resumable: false,
      metadata: { contentType: image.mimeType, cacheControl: 'private, max-age=86400' },
    });
    imagePaths.push(storagePath);
  }
  writer.set(db.collection(COLLECTION).doc(question.sourceId), {
    ...toChallengeDocument(question, classification, imagePaths),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

writer.set(db.collection('dailyChallengeConfig').doc('catalog'), {
  ...summary,
  eligible: summary.original,
  blockedPendingPermission: summary['official-demre'],
  updatedAt: FieldValue.serverTimestamp(),
});
await writer.close();
console.log(`Importación completada en ${COLLECTION}.`);
