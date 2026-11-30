import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { composeExam, normalizeDifficultyBand } from '../functions/lib/exam-composer.js';

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();
const [questionsSnapshot, statsSnapshot] = await Promise.all([
  db.collection('examQuestions').get(), db.collection('questionStats').get(),
]);
const stats = new Map(statsSnapshot.docs.map(document => [document.id, document.data()]));
const normalizeAxis = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z]+/g, ' ').trim().replace(/^numeros.*$/, 'numeros').replace(/^algebra.*$/, 'algebra')
  .replace(/^geometria.*$/, 'geometria').replace(/^probabilidad.*$/, 'probabilidad');
const candidates = questionsSnapshot.docs.map(document => {
  const question = document.data();
  const usage = stats.get(document.id) ?? {};
  return {
    id: document.id,
    bankScope: String(question.bankScope ?? ''),
    origin: String(question.origin ?? ''),
    publicationStatus: String(question.publicationStatus ?? ''),
    chapterId: String(question.chapterId ?? question.topic ?? ''),
    level: String(question.level) === 'M2' ? 'M2' : 'M1',
    axis: normalizeAxis(question.axis),
    topic: String(question.topic ?? ''),
    skill: String(question.skill ?? ''),
    difficultyBand: normalizeDifficultyBand(question.difficultyBand ?? question.difficulty),
    publishedExamCount: Number(usage.publishedExamCount ?? 0),
    lastUsedAtMs: usage.lastUsedAt?.toMillis?.() ?? null,
  };
});

for (const level of ['M1', 'M2']) {
  const totalQuestions = level === 'M1' ? 65 : 55;
  const axisCounts = level === 'M1'
    ? { numeros: 17, algebra: 16, geometria: 16, probabilidad: 16 }
    : { numeros: 14, algebra: 14, geometria: 14, probabilidad: 13 };
  const difficultyCounts = level === 'M1'
    ? { easy: 20, intermediate: 32, hard: 13 }
    : { easy: 17, intermediate: 27, hard: 11 };
  const inventory = candidates.filter(candidate => candidate.level === level).reduce((result, candidate) => {
    const key = `${candidate.axis}|${candidate.difficultyBand}`;
    result[key] = (result[key] ?? 0) + 1;
    return result;
  }, {});
  try {
    const result = composeExam(candidates, {
      level, totalQuestions, axisCounts, difficultyCounts,
      reuseMode: 'new_only', seed: `audit-${level}`,
    });
    console.log(level, JSON.stringify({ feasible: true, total: result.questionIds.length, new: result.newQuestionCount, matrix: result.matrix, inventory }));
  } catch (error) {
    console.log(level, JSON.stringify({
      feasible: false,
      requested: { totalQuestions, axisCounts, difficultyCounts },
      available: candidates.filter(candidate => candidate.level === level).length,
      inventory,
      issue: error instanceof Error ? error.message : String(error),
    }));
  }
}
