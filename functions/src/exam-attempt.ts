import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';

export interface ScorableExamQuestion {
  id: string;
  axis?: string;
  difficultyBand?: string;
}

export interface ExamAnswerKey {
  correctKey: string;
  resolution?: string;
}

export function answersAtDeadline(
  stored: Record<string, string>,
  submitted: Record<string, string>,
  expiresAtMs: number,
  nowMs: number,
) {
  return nowMs >= expiresAtMs ? { ...stored } : { ...stored, ...submitted };
}

export async function saveExamAnswerTransaction(db: Firestore, input: {
  attemptId: string;
  studentId: string;
  questionId: string;
  selectedKey: string;
  markedForReview: boolean;
  revision: number;
  nowMs?: number;
}) {
  const attemptRef = db.collection('examAttempts').doc(input.attemptId);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(attemptRef);
    const attempt = snapshot.data();
    if (!snapshot.exists || attempt?.studentId !== input.studentId || attempt.status !== 'active' ||
        !Array.isArray(attempt.questionIds) || !attempt.questionIds.includes(input.questionId) ||
        (attempt.expiresAt instanceof Timestamp && attempt.expiresAt.toMillis() < (input.nowMs ?? Date.now()))) {
      throw new Error('invalid-attempt');
    }
    const revisions = { ...(attempt.answerRevisions ?? {}) } as Record<string, number>;
    if (Number(revisions[input.questionId] ?? -1) >= input.revision) return { saved: false, stale: true };
    const answers = { ...(attempt.answers ?? {}), [input.questionId]: input.selectedKey };
    const marked = new Set(Array.isArray(attempt.markedForReview) ? attempt.markedForReview : []);
    if (input.markedForReview) marked.add(input.questionId); else marked.delete(input.questionId);
    revisions[input.questionId] = input.revision;
    transaction.update(attemptRef, {
      answers,
      answerRevisions: revisions,
      markedForReview: [...marked],
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { saved: true, stale: false };
  });
}

export function scoreExamAttempt(
  questions: ScorableExamQuestion[],
  answers: Record<string, string>,
  answerKey: Record<string, ExamAnswerKey>,
) {
  let correctCount = 0;
  let wrongCount = 0;
  let omittedCount = 0;
  const byAxis: Record<string, { correct: number; total: number }> = {};
  const byDifficulty: Record<string, { correct: number; total: number }> = {};
  const outcomes = questions.map(question => {
    const selectedKey = answers[question.id];
    const expected = answerKey[question.id];
    if (!expected || !/^[A-E]$/.test(expected.correctKey)) throw new Error(`missing-answer:${question.id}`);
    const omitted = !selectedKey;
    const correct = !omitted && selectedKey === expected.correctKey;
    if (correct) correctCount += 1;
    else if (omitted) omittedCount += 1;
    else wrongCount += 1;
    const axis = question.axis || 'sin-eje';
    const difficulty = question.difficultyBand || 'intermediate';
    byAxis[axis] ??= { correct: 0, total: 0 };
    byDifficulty[difficulty] ??= { correct: 0, total: 0 };
    byAxis[axis].total += 1;
    byDifficulty[difficulty].total += 1;
    if (correct) {
      byAxis[axis].correct += 1;
      byDifficulty[difficulty].correct += 1;
    }
    return { questionId: question.id, selectedKey: selectedKey ?? null, correct, omitted, resolution: expected.resolution ?? '' };
  });
  return {
    score: questions.length ? Math.round(correctCount * 100 / questions.length) : 0,
    correctCount,
    wrongCount,
    omittedCount,
    byAxis,
    byDifficulty,
    outcomes,
  };
}
