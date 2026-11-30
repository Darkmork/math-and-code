import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'jgangaleclases';
const shouldCommit = process.argv.includes('--commit');

if (!getApps().length) {
  initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
}

const db = getFirestore();
const questionsSnapshot = await db.collection('questions').get();
const candidates = [];
const invalid = [];

for (const document of questionsSnapshot.docs) {
  const data = document.data();
  const hasPrivateFields = 'correctKey' in data || 'resolution' in data || 'distractors' in data;
  if (!hasPrivateFields) continue;
  if (typeof data.correctKey !== 'string' || !/^[A-E]$/.test(data.correctKey)) {
    invalid.push(document.id);
    continue;
  }
  candidates.push({ id: document.id, data });
}

console.log(`Banco: ${questionsSnapshot.size} preguntas.`);
console.log(`Para migrar: ${candidates.length}.`);
console.log(`Con clave inválida: ${invalid.length}.`);
if (invalid.length) console.log(`IDs inválidos: ${invalid.slice(0, 20).join(', ')}`);
if (invalid.length) throw new Error('La migración se detuvo porque existen claves inválidas.');

if (!shouldCommit) {
  console.log('Simulación terminada. Usa --commit para mover las respuestas privadas.');
  process.exit(0);
}

for (let offset = 0; offset < candidates.length; offset += 200) {
  const batch = db.batch();
  for (const { id, data } of candidates.slice(offset, offset + 200)) {
    batch.set(db.collection('questionAnswers').doc(id), {
      questionId: id,
      chapterId: data.chapterId,
      correctKey: data.correctKey,
      resolution: typeof data.resolution === 'string' ? data.resolution : '',
      distractors: typeof data.distractors === 'string' ? data.distractors : '',
      migratedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.update(db.collection('questions').doc(id), {
      correctKey: FieldValue.delete(),
      resolution: FieldValue.delete(),
      distractors: FieldValue.delete(),
    });
  }
  await batch.commit();
  console.log(`Migradas ${Math.min(offset + 200, candidates.length)}/${candidates.length}.`);
}

console.log('Migración completada: las respuestas quedaron en questionAnswers.');
