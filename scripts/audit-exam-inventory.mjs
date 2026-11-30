import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { composeExam, normalizeDifficultyBand } from '../functions/lib/exam-composer.js';

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();
const [questionsSnapshot, chaptersSnapshot, statsSnapshot] = await Promise.all([
  db.collection('questions').get(), db.collection('chapters').get(), db.collection('questionStats').get(),
]);
const chapters = new Map(chaptersSnapshot.docs.map(document => [document.id, document.data()]));
const stats = new Map(statsSnapshot.docs.map(document => [document.id, document.data()]));
const normalizeAxis = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z]+/g, ' ').trim().replace(/^numeros.*$/, 'numeros').replace(/^algebra.*$/, 'algebra')
  .replace(/^geometria.*$/, 'geometria').replace(/^probabilidad.*$/, 'probabilidad');
const candidates = questionsSnapshot.docs.map(document => {
  const question = document.data();
  const chapter = chapters.get(String(question.chapterId)) ?? {};
  const usage = stats.get(document.id) ?? {};
  return {
    id: document.id,
    chapterId: String(question.chapterId ?? ''),
    level: String(question.level ?? chapter.level) === 'M2' ? 'M2' : 'M1',
    axis: normalizeAxis(question.axis ?? chapter.axis),
    topic: String(question.topic ?? ''),
    skill: String(question.skill ?? ''),
    difficultyBand: normalizeDifficultyBand(question.difficultyBand ?? question.difficulty),
    publishedExamCount: Number(usage.publishedExamCount ?? 0),
    lastUsedAtMs: usage.lastUsedAt?.toMillis?.() ?? null,
  };
});

for (const level of ['M1', 'M2']) {
  const result = composeExam(candidates, {
    level,
    totalQuestions: 60,
    axisCounts: { numeros: 15, algebra: 15, geometria: 15, probabilidad: 15 },
    difficultyCounts: { easy: 18, intermediate: 30, hard: 12 },
    reuseMode: 'new_only',
    seed: `audit-${level}`,
  });
  console.log(level, JSON.stringify({ total: result.questionIds.length, new: result.newQuestionCount, matrix: result.matrix }));
}
