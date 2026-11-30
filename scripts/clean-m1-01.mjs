import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();

async function clean() {
  const snap = await db.collection('questions').where('chapterId', '==', 'M1-01').get();
  console.log(`Found ${snap.size} questions in M1-01`);

  // Delete questions with old schema (has correctIndex as number = old format)
  // Keep questions with correctKey (new format)
  let deleted = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    if (typeof data.correctIndex === 'number') {
      await doc.ref.delete();
      deleted++;
    }
  }
  console.log(`Deleted ${deleted} old-format questions`);

  // Verify remaining
  const remaining = await db.collection('questions').where('chapterId', '==', 'M1-01').get();
  console.log(`Remaining: ${remaining.size} questions`);
  if (remaining.docs.length > 0) {
    const q = remaining.docs[0].data();
    console.log(`Sample options type: ${typeof q.options}, keys: ${Object.keys(q.options).join(',')}`);
    console.log(`Sample text: ${q.text?.slice(0, 60)}`);
  }
}

clean().catch(console.error);
