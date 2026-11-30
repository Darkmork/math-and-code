import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { answersAtDeadline, scoreExamAttempt } from './exam-attempt.js';
export async function submitExamTransaction(db, input) {
    const attemptRef = db.collection('examAttempts').doc(input.attemptId);
    const resultRef = db.collection('results').doc(input.attemptId);
    const nowMs = input.nowMs ?? Date.now();
    return db.runTransaction(async (transaction) => {
        const current = await transaction.get(attemptRef);
        const attempt = current.data();
        if (!current.exists || attempt?.studentId !== input.studentId)
            throw new Error('attempt-not-found');
        if (attempt.status === 'submitted') {
            const persisted = await transaction.get(resultRef);
            if (!persisted.exists)
                throw new Error('result-not-found');
            return { resultId: resultRef.id, ...persisted.data() };
        }
        if (attempt.status !== 'active')
            throw new Error('attempt-not-active');
        const validQuestionIds = new Set(Array.isArray(attempt.questionIds) ? attempt.questionIds : []);
        if (Object.entries(input.submittedAnswers).some(([id, key]) => !validQuestionIds.has(id) || typeof key !== 'string' || !/^[A-E]$/.test(key)))
            throw new Error('invalid-answers');
        const examRef = db.collection('exams').doc(String(attempt.examId));
        const answerRef = db.collection('examAnswerSnapshots').doc(String(attempt.examId));
        const [exam, answerSnapshot] = await Promise.all([transaction.get(examRef), transaction.get(answerRef)]);
        if (!exam.exists || !answerSnapshot.exists)
            throw new Error('uncorrectable-exam');
        const expiresAtMs = attempt.expiresAt instanceof Timestamp ? attempt.expiresAt.toMillis() : 0;
        const finalAnswers = answersAtDeadline(attempt.answers ?? {}, input.submittedAnswers, expiresAtMs, nowMs);
        const questions = (exam.data()?.questionSnapshot ?? []);
        const result = scoreExamAttempt(questions, finalAnswers, answerSnapshot.data()?.answers ?? {});
        transaction.create(resultRef, {
            examId: attempt.examId,
            examVersion: attempt.examVersion,
            studentId: input.studentId,
            attemptId: input.attemptId,
            score: result.score,
            correctCount: result.correctCount,
            wrongCount: result.wrongCount,
            omittedCount: result.omittedCount,
            byAxis: result.byAxis,
            byDifficulty: result.byDifficulty,
            outcomes: result.outcomes,
            completedAt: FieldValue.serverTimestamp(),
        });
        transaction.update(attemptRef, {
            answers: finalAnswers,
            status: 'submitted',
            submittedAt: FieldValue.serverTimestamp(),
            resultId: resultRef.id,
            purgeAt: Timestamp.fromMillis(nowMs + 90 * 86_400_000),
        });
        return { resultId: resultRef.id, ...result };
    });
}
