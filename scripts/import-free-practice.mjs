import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeCatalog, toPrivateQuestionDocument } from './import-free-practice-logic.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const generated = JSON.parse(readFileSync(join(scriptDirectory, 'generated', 'free-practice-private.json'), 'utf8'));
const summary = summarizeCatalog(generated.questions);
if (summary.total !== 28 || summary.m1 !== 20 || summary.m2 !== 8) {
  throw new Error(`Catálogo inválido: ${JSON.stringify(summary)}`);
}

console.log(`Validación correcta: ${summary.total} ejercicios (${summary.m1} M1, ${summary.m2} M2).`);
if (!process.argv.includes('--commit')) {
  console.log('Simulación terminada. Usa --commit para escribir en Firestore.');
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(readFileSync(join(scriptDirectory, 'service-account.json'), 'utf8'))) });
const db = getFirestore();
const existing = await db.collection('freePracticeQuestions').get();
const desiredIds = new Set(generated.questions.map((question) => question.id));
const batch = db.batch();

for (const document of existing.docs) {
  if (!desiredIds.has(document.id)) batch.delete(document.ref);
}
for (const source of generated.questions) {
  batch.set(db.collection('freePracticeQuestions').doc(source.id), {
    ...toPrivateQuestionDocument(source),
    updatedAt: FieldValue.serverTimestamp(),
  });
}
batch.set(db.collection('freePracticeConfig').doc('catalog'), {
  ...summary,
  version: generated.version,
  updatedAt: FieldValue.serverTimestamp(),
});
await batch.commit();
console.log(`Importación completada: ${summary.total} ejercicios privados de muestra.`);
process.exit(0);
