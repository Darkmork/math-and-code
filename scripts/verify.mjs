import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();

async function verify() {
  // Check chapter
  const chapterSnap = await db.collection('chapters').doc('M1-01').get();
  if (chapterSnap.exists) {
    const d = chapterSnap.data();
    console.log('Chapter M1-01:', d.title, '| Questions:', d.questionsCount, '| Axis:', d.axis);
  } else {
    console.log('Chapter M1-01: NOT FOUND');
  }

  // Check question count
  const qSnap = await db.collection('questions').where('chapterId', '==', 'M1-01').get();
  console.log('Questions in M1-01:', qSnap.size);

  // Sample a few
  const samples = qSnap.docs.slice(0, 3);
  for (const s of samples) {
    const q = s.data();
    const letters = ['A', 'B', 'C', 'D'];
    console.log(`  Q${q.number}: [${letters[q.correctIndex]}] ${q.text.slice(0, 60)}... | ${q.difficulty} | ${q.skill}`);
  }

  // Difficulty breakdown
  const easy = qSnap.docs.filter(d => d.data().difficulty === 'easy').length;
  const medium = qSnap.docs.filter(d => d.data().difficulty === 'medium').length;
  const hard = qSnap.docs.filter(d => d.data().difficulty === 'hard').length;
  console.log(`Difficulty: easy=${easy}, medium=${medium}, hard=${hard}`);
}

verify().catch(console.error);
