import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { basename } from 'node:path';
import { normalizeDifficultyBand } from '../functions/lib/exam-composer.js';

const projectId = 'jgangaleclases';
const commit = process.argv.includes('--commit');
if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();
const bucket = getStorage().bucket('jgangaleclases.firebasestorage.app');
const sourceSnapshot = await db.collection('dailyChallengeQuestions').get();
const eligible = sourceSnapshot.docs.filter(document => {
  const data = document.data();
  return data.origin === 'original' && data.publicationStatus === 'eligible';
});

const records = [];
for (const document of eligible) {
  const source = document.data();
  const sourceImages = Array.isArray(source.imageStoragePaths) ? source.imageStoragePaths : [];
  const imageStoragePaths = sourceImages.map((entry, index) => {
    const sourcePath = typeof entry === 'string' ? entry : entry?.path;
    if (typeof sourcePath !== 'string' || !sourcePath.startsWith('daily-challenge-images/')) {
      throw new Error(`${document.id}: ruta de imagen inválida`);
    }
    const fileName = basename(sourcePath) || `${index + 1}.png`;
    return { sourcePath, path: `protected-exam-images/${document.id}/${fileName}` };
  });
  records.push({
    id: document.id,
    publicData: {
      bankScope: 'exam',
      sourceId: document.id,
      level: source.exam === 'M2' ? 'M2' : 'M1',
      axis: source.axis,
      topic: source.topic ?? '',
      skill: source.skill ?? '',
      text: source.text,
      options: source.options,
      difficultyBand: normalizeDifficultyBand(source.challengeDifficulty),
      difficultyLevel: source.challengeDifficulty === 'easy' ? 2 : source.challengeDifficulty === 'hard' ? 4 : 3,
      difficultySource: 'editorial',
      difficultyConfidence: 0.7,
      estimatedSeconds: 90,
      origin: 'original',
      publicationStatus: 'approved',
      imageStoragePaths: imageStoragePaths.map(({ path }) => ({ path })),
      optionImageStoragePaths: {},
      copyrightNotice: source.copyrightNotice ?? 'Material original Profesor Gangale',
      createdFrom: 'dailyChallengeQuestions',
      updatedAt: FieldValue.serverTimestamp(),
    },
    privateData: {
      correctKey: source.correctKey,
      resolution: source.resolution ?? '',
      distractors: source.distractors ?? {},
      verificationStatus: 'imported',
      sourceId: document.id,
      updatedAt: FieldValue.serverTimestamp(),
    },
    images: imageStoragePaths,
  });
}

const summary = records.reduce((result, record) => {
  const key = `${record.publicData.level}|${record.publicData.axis}|${record.publicData.difficultyBand}`;
  result[key] = (result[key] ?? 0) + 1;
  return result;
}, {});
console.log(JSON.stringify({ commit, source: sourceSnapshot.size, eligible: records.length, excluded: sourceSnapshot.size - records.length, summary }, null, 2));

if (records.some(record => !/^[A-E]$/.test(String(record.privateData.correctKey ?? '')))) {
  throw new Error('El banco elegible contiene claves inválidas.');
}
if (!commit) process.exit(0);

for (const record of records) {
  for (const image of record.images) {
    const sourceFile = bucket.file(image.sourcePath);
    const destinationFile = bucket.file(image.path);
    const [exists] = await sourceFile.exists();
    if (!exists) throw new Error(`${record.id}: no existe ${image.sourcePath}`);
    const [destinationExists] = await destinationFile.exists();
    if (!destinationExists) await sourceFile.copy(destinationFile);
  }
}

const writer = db.bulkWriter();
for (const record of records) {
  writer.set(db.collection('examQuestions').doc(record.id), record.publicData);
  writer.set(db.collection('examQuestionAnswers').doc(record.id), record.privateData);
}
await writer.close();
console.log(`Migración completada: ${records.length} preguntas originales en el banco exclusivo de ensayos.`);
