import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();
const [questions, answers, guideQuestions] = await Promise.all([
  db.collection('examQuestions').get(),
  db.collection('examQuestionAnswers').get(),
  db.collection('questions').get(),
]);
const answerIds = new Set(answers.docs.map(document => document.id));
const guideIds = new Set(guideQuestions.docs.map(document => document.id));
const publicLeaks = questions.docs.filter(document => {
  const data = document.data();
  return data.correctKey !== undefined || data.resolution !== undefined || data.distractors !== undefined;
});
const invalid = questions.docs.filter(document => {
  const data = document.data();
  return data.bankScope !== 'exam' || data.origin !== 'original' || data.publicationStatus !== 'approved';
});
const missingAnswers = questions.docs.filter(document => !answerIds.has(document.id));
const invalidAnswers = answers.docs.filter(document => !/^[A-E]$/.test(String(document.data().correctKey ?? '')));
const overlap = questions.docs.filter(document => guideIds.has(document.id));
const result = {
  examQuestions: questions.size,
  examAnswers: answers.size,
  guideQuestionsUntouched: guideQuestions.size,
  publicLeaks: publicLeaks.length,
  invalid: invalid.length,
  missingAnswers: missingAnswers.length,
  invalidAnswers: invalidAnswers.length,
  guideIdOverlap: overlap.length,
};
console.log(JSON.stringify(result));
if (questions.size !== 185 || answers.size !== 185 || Object.entries(result)
  .some(([key, value]) => !['examQuestions', 'examAnswers', 'guideQuestionsUntouched'].includes(key) && value !== 0)) process.exitCode = 1;
