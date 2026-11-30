import type { ChallengeLevel, DailyChallengeData, RankingEntry } from '../models/daily-challenge.model';

const SESSION_KEY = 'profesor-gangale-daily-session';

function sessionId() {
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) return saved;
  const value = crypto.randomUUID().replaceAll('-', '');
  localStorage.setItem(SESSION_KEY, value);
  return value;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-Daily-Challenge-Session': sessionId(), ...init?.headers },
  });
  const body = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok || !body) throw new Error(body?.error || 'No fue posible conectar con el reto.');
  return body;
}

export function loadDailyChallenge(level: ChallengeLevel, signal?: AbortSignal) {
  return request<DailyChallengeData>(`/api/daily-challenge?level=${level}`, { signal });
}

export function answerDailyChallenge(attemptId: string, questionId: string, selectedKey: string) {
  return request<{ correct: boolean; completed: boolean; answeredCount: number; correctCount?: number; totalTimeMs?: number }>('/api/daily-challenge/answer', {
    method: 'POST', body: JSON.stringify({ attemptId, questionId, selectedKey }),
  });
}

export function loadRanking(level: ChallengeLevel, signal?: AbortSignal) {
  return request<{ ranking: RankingEntry[] }>(`/api/daily-challenge/ranking?level=${level}`, { signal });
}

export function saveRankingAlias(level: ChallengeLevel, attemptId: string, alias: string) {
  return request<{ ranking: RankingEntry[] }>('/api/daily-challenge/ranking', {
    method: 'POST', body: JSON.stringify({ level, attemptId, alias }),
  });
}
