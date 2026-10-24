import { validateDailyPractice } from '../components/free-practice/free-practice-logic';
import type { DailyFreePractice, FreePracticeKey } from '../models/free-practice.model';

const SESSION_KEY = 'paesjg-free-practice-session';

function getSessionId(): string {
  const existing = localStorage.getItem(SESSION_KEY);
  if (existing) return existing;
  const session = crypto.randomUUID().replaceAll('-', '');
  localStorage.setItem(SESSION_KEY, session);
  return session;
}

async function parseResponse(response: Response): Promise<unknown> {
  const value = await response.json().catch(() => null);
  if (!response.ok) {
    const message = value && typeof value === 'object' && 'error' in value ? String(value.error) : 'No fue posible conectar con la práctica.';
    throw new Error(message);
  }
  return value;
}

export async function getDailyFreePractice(signal?: AbortSignal): Promise<DailyFreePractice> {
  const response = await fetch('/api/free-practice/daily', {
    signal,
    headers: { 'X-Free-Practice-Session': getSessionId() },
  });
  return validateDailyPractice(await parseResponse(response));
}

export async function checkFreePracticeAnswer(
  questionId: string,
  selectedKey: FreePracticeKey,
  attemptToken: string,
): Promise<{ correct: boolean }> {
  const response = await fetch('/api/free-practice/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Free-Practice-Session': getSessionId(),
    },
    body: JSON.stringify({ questionId, selectedKey, attemptToken }),
  });
  const value = await parseResponse(response);
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 1 ||
      !('correct' in value) || typeof value.correct !== 'boolean') {
    throw new Error('Respuesta de corrección inválida.');
  }
  return { correct: value.correct };
}
