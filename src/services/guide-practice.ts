import { auth } from './firebase';
import type { Question } from '../models/question.model';

interface GuidePracticePayload {
  attemptId: string;
  chapterId: string;
  questions: Question[];
}

export interface GuideAnswerResult {
  correct: boolean;
  resolution: string | null;
}

async function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Debes iniciar sesión para practicar.');
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${await currentUser.getIdToken()}`);
  return fetch(input, { ...init, headers });
}

async function responsePayload<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok) throw new Error(payload?.error ?? 'No fue posible completar la solicitud.');
  if (!payload) throw new Error('El servidor entregó una respuesta inválida.');
  return payload;
}

export async function startGuidePractice(chapterId: string, count: number): Promise<GuidePracticePayload> {
  const search = new URLSearchParams({ chapterId, count: String(count) });
  const response = await authenticatedFetch(`/api/guide-practice/questions?${search}`);
  return responsePayload<GuidePracticePayload>(response);
}

export async function answerGuideQuestion(
  attemptId: string,
  chapterId: string,
  questionId: string,
  selectedKey: string,
): Promise<GuideAnswerResult> {
  const response = await authenticatedFetch('/api/guide-practice/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attemptId, chapterId, questionId, selectedKey }),
  });
  return responsePayload<GuideAnswerResult>(response);
}
