import { auth } from './firebase';
import type { Question } from '../models/question.model';
import type { Exam } from '../models/exam.model';

interface ExamAttemptStart {
  attemptId: string;
  exam: {
    id: string;
    title: string;
    level: string;
    examType: string;
    durationMinutes: number;
    questions: Question[];
  };
  answers: Record<string, string>;
  answerRevisions: Record<string, number>;
  markedForReview: string[];
  startedAt: string | null;
  expiresAt: string | null;
}

export interface ExamOutcome {
  questionId: string;
  selectedKey: string | null;
  correct: boolean;
  omitted: boolean;
  resolution: string;
}

export interface ExamSubmission {
  resultId: string;
  score: number;
  correctCount: number;
  wrongCount: number;
  omittedCount: number;
  byAxis: Record<string, { correct: number; total: number }>;
  byDifficulty: Record<string, { correct: number; total: number }>;
  outcomes: ExamOutcome[];
}

async function request<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Debes iniciar sesión.');
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await currentUser.getIdToken()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok) throw new Error(payload?.error ?? 'No fue posible completar la solicitud.');
  if (!payload) throw new Error('El servidor entregó una respuesta inválida.');
  return payload;
}

export function startExam(examId: string) {
  return request<ExamAttemptStart>('/api/exam-attempts/start', { examId });
}

export async function listExams() {
  const result = await request<{ exams: Exam[] }>('/api/exams/list', {});
  return result.exams;
}

export function saveExamResponse(attemptId: string, questionId: string, selectedKey: string, revision: number, markedForReview = false) {
  return request<{ saved: boolean }>('/api/exam-attempts/answer', { attemptId, questionId, selectedKey, revision, markedForReview });
}

export function submitExam(attemptId: string, answers: Record<string, string>) {
  return request<ExamSubmission>('/api/exam-attempts/submit', { attemptId, answers });
}
