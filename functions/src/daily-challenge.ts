import { createHash } from 'node:crypto';

export type ChallengeLevel = 'M1' | 'M2';

export interface ChallengeCandidate {
  id: string;
  exam: ChallengeLevel;
  axis: string;
  publicationStatus: string;
  challengeDifficulty?: 'easy' | 'medium' | 'hard';
}

export interface AttemptResponse {
  correct: boolean;
  elapsedMs: number;
}

export function getSantiagoDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function rank(seed: string, id: string): string {
  return createHash('sha256').update(`${seed}:${id}`).digest('hex');
}

export function selectDailyChallenge(
  candidates: ChallengeCandidate[], dateKey: string, level: ChallengeLevel,
): string[] {
  const eligible = candidates
    .filter(item => item.exam === level && item.publicationStatus === 'eligible')
    .sort((left, right) => left.id.localeCompare(right.id));
  if (eligible.length < 5) throw new Error(`Se requieren al menos 5 preguntas elegibles para ${level}.`);
  const take = (difficulty: ChallengeCandidate['challengeDifficulty'], count: number) => eligible
    .filter(item => item.challengeDifficulty === difficulty)
    .map(item => ({ ...item, dailyRank: rank(`${dateKey}:${level}:${difficulty}`, item.id) }))
    .sort((left, right) => left.dailyRank.localeCompare(right.dailyRank))
    .slice(0, count);
  const graduated = [...take('easy', 2), ...take('medium', 2), ...take('hard', 1)];
  if (graduated.length === 5) return graduated.map(item => item.id);
  return eligible.map(item => ({ ...item, dailyRank: rank(`${dateKey}:${level}`, item.id) }))
    .sort((left, right) => left.dailyRank.localeCompare(right.dailyRank)).slice(0, 5).map(item => item.id);
}

export function scoreAttempt(responses: AttemptResponse[]) {
  return {
    correctCount: responses.filter(response => response.correct).length,
    totalTimeMs: responses.reduce((total, response) => total + Math.max(0, response.elapsedMs), 0),
  };
}

export function sanitizeAlias(value: unknown): string {
  if (typeof value !== 'string') return 'Jugador';
  const clean = value.trim().replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 24);
  return clean || 'Jugador';
}
