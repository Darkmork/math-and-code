import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();
const [questions, answers] = await Promise.all([
  db.collection('questions').get(), db.collection('questionAnswers').get(),
]);
const publicLeaks = questions.docs.filter(document => {
  const data = document.data();
  return data.correctKey !== undefined || data.resolution !== undefined || data.distractors !== undefined;
});
const invalidAnswers = answers.docs.filter(document => !/^[A-E]$/.test(String(document.data().correctKey ?? '')));
const answerIds = new Set(answers.docs.map(document => document.id));
const missingAnswers = questions.docs.filter(document => !answerIds.has(document.id));

console.log(JSON.stringify({
  questions: questions.size,
  privateAnswers: answers.size,
  publicLeaks: publicLeaks.length,
  invalidAnswers: invalidAnswers.length,
  missingAnswers: missingAnswers.length,
}));
if (publicLeaks.length || invalidAnswers.length || missingAnswers.length || questions.size !== answers.size) process.exitCode = 1;
