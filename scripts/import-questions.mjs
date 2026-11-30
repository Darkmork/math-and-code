import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();

// Load questions
const data = JSON.parse(
  readFileSync(join(__dirname, 'M1-01-questions-firestore.json'), 'utf-8')
);

const questions = data.documents;
console.log(`Importing ${questions.length} questions...`);

const batch = db.batch();
let count = 0;

for (const doc of questions) {
  const ref = db.collection('questions').doc();
  batch.set(ref, {
    chapterId: doc.fields.chapterId.stringValue,
    chapterTitle: doc.fields.chapterTitle.stringValue,
    number: doc.fields.number.integerValue,
    level: doc.fields.level.stringValue,
    topic: doc.fields.topic.stringValue,
    skill: doc.fields.skill.stringValue,
    type: doc.fields.type.stringValue,
    difficulty: doc.fields.difficulty.stringValue,
    text: doc.fields.text.stringValue,
    options: doc.fields.options.arrayValue.values.map(v => v.stringValue),
    correctIndex: doc.fields.correctIndex.integerValue,
    hasSuficienciaDatos: doc.fields.hasSuficienciaDatos.booleanValue,
    createdAt: FieldValue.serverTimestamp(),
  });
  count++;

  // Firestore batch limit is 500, we have 50 so one batch is fine
}

await batch.commit();
console.log(`✓ ${count} questions imported to Firestore!`);

const byDiff = { easy: 0, medium: 0, hard: 0 };
for (const q of questions) {
  byDiff[q.fields.difficulty.stringValue]++;
}
console.log('Difficulty:', byDiff);
