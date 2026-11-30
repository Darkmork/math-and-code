import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { submitExamTransaction } from './exam-submit.js';
import { saveExamAnswerTransaction } from './exam-attempt.js';

const host = process.env.FIRESTORE_EMULATOR_HOST;
const projectId = 'exam-submit-transaction-test';
const app = host ? initializeApp({ projectId }, `exam-submit-${Date.now()}`) : null;
const db = app ? getFirestore(app) : null;

async function clearEmulator() {
  if (!host) return;
  await fetch(`http://${host}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
}

async function seedAttempt(attemptId: string) {
  if (!db) throw new Error('emulator-required');
  await Promise.all([
    db.collection('exams').doc('exam-1').set({
      questionSnapshot: [
        { id: 'Q1', axis: 'numeros', difficultyBand: 'easy' },
        { id: 'Q2', axis: 'algebra', difficultyBand: 'intermediate' },
      ],
    }),
    db.collection('examAnswerSnapshots').doc('exam-1').set({
      answers: { Q1: { correctKey: 'A' }, Q2: { correctKey: 'B' } },
    }),
    db.collection('examAttempts').doc(attemptId).set({
      examId: 'exam-1', examVersion: 1, studentId: 'student-1', questionIds: ['Q1', 'Q2'],
      answers: {}, markedForReview: [], status: 'active', startedAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
    }),
  ]);
}

describe.skipIf(!host)('exam submission Firestore transactions', () => {
  beforeAll(clearEmulator);
  beforeEach(clearEmulator);
  afterAll(async () => { if (app) await deleteApp(app); });

  it('returns the single persisted result to concurrent submitters', async () => {
    const attemptId = 'a'.repeat(64);
    await seedAttempt(attemptId);
    const [first, second] = await Promise.all([
      submitExamTransaction(db!, { attemptId, studentId: 'student-1', submittedAnswers: { Q1: 'A' } }),
      submitExamTransaction(db!, { attemptId, studentId: 'student-1', submittedAnswers: { Q1: 'B', Q2: 'B' } }),
    ]);
    expect(second.score).toBe(first.score);
    expect(second.outcomes).toEqual(first.outcomes);
    expect((await db!.collection('results').get()).size).toBe(1);
  });

  it('does not lose a save that commits before a concurrent submit', async () => {
    const attemptId = 'b'.repeat(64);
    await seedAttempt(attemptId);
    const attemptRef = db!.collection('examAttempts').doc(attemptId);
    const save = db!.runTransaction(async transaction => {
      const snapshot = await transaction.get(attemptRef);
      if (snapshot.data()?.status !== 'active') throw new Error('already-submitted');
      transaction.update(attemptRef, { answers: { Q1: 'A' }, updatedAt: FieldValue.serverTimestamp() });
    });
    const submit = submitExamTransaction(db!, {
      attemptId, studentId: 'student-1', submittedAnswers: { Q2: 'B' },
    });
    const [saveResult, submitResult] = await Promise.allSettled([save, submit]);
    expect(submitResult.status).toBe('fulfilled');
    const persistedAttempt = (await attemptRef.get()).data()!;
    const persistedResult = (await db!.collection('results').doc(attemptId).get()).data()!;
    expect(persistedAttempt.status).toBe('submitted');
    if (saveResult.status === 'fulfilled') {
      expect(persistedAttempt.answers).toEqual({ Q1: 'A', Q2: 'B' });
      expect(persistedResult.correctCount).toBe(2);
    } else {
      expect(persistedResult.correctCount).toBe(1);
    }
  });

  it('keeps the newest answer when saves finish out of order', async () => {
    const attemptId = 'c'.repeat(64);
    await seedAttempt(attemptId);
    await saveExamAnswerTransaction(db!, {
      attemptId, studentId: 'student-1', questionId: 'Q1', selectedKey: 'B', markedForReview: false, revision: 2,
    });
    const stale = await saveExamAnswerTransaction(db!, {
      attemptId, studentId: 'student-1', questionId: 'Q1', selectedKey: 'A', markedForReview: false, revision: 1,
    });
    expect(stale).toEqual({ saved: false, stale: true });
    expect((await db!.collection('examAttempts').doc(attemptId).get()).data()?.answers.Q1).toBe('B');
  });
});
