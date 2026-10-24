import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

export const SANTIAGO_TIME_ZONE = 'America/Santiago';

export interface FreePracticeCatalog {
  m1: string[];
  m2: string[];
}

export function getLocalDateKey(
  date: Date,
  timeZone = SANTIAGO_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function dayNumber(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function takeRotating(items: string[], count: number, offset: number): string[] {
  if (items.length < count) {
    throw new Error(`El catálogo requiere al menos ${count} ejercicios.`);
  }
  return Array.from({ length: count }, (_, index) => items[(offset + index) % items.length]);
}

export function selectDailyQuestionIds(
  now: Date,
  catalog: FreePracticeCatalog,
): string[] {
  const day = dayNumber(getLocalDateKey(now));
  return [
    ...takeRotating(catalog.m1, 3, (day * 3) % catalog.m1.length),
    ...takeRotating(catalog.m2, 2, (day * 2) % catalog.m2.length),
  ];
}

export type AnswerKey = 'A' | 'B' | 'C' | 'D';

export interface PrivateFreeQuestion {
  id: string;
  exam: 'M1' | 'M2';
  axis: string;
  number: number;
  text: string;
  options: Record<AnswerKey, string>;
  correctKey: AnswerKey;
  imageUrl: string | null;
  imageWidth: number | null;
}

export interface PublicFreeQuestion extends Omit<PrivateFreeQuestion, 'correctKey'> {
  attemptToken: string;
}

export function serializePublicQuestion(
  question: PrivateFreeQuestion,
  attemptToken: string,
): PublicFreeQuestion {
  return {
    id: question.id,
    exam: question.exam,
    axis: question.axis,
    number: question.number,
    text: question.text,
    options: {
      A: question.options.A,
      B: question.options.B,
      C: question.options.C,
      D: question.options.D,
    },
    imageUrl: question.imageUrl,
    imageWidth: question.imageWidth,
    attemptToken,
  };
}

interface AttemptClaims {
  questionId: string;
  dateKey: string;
  sessionId: string;
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createAttemptToken(claims: AttemptClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

function verifyAttemptToken(token: string, secret: string): AttemptClaims | null {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;
  const expected = sign(payload, secret);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<AttemptClaims>;
    if (typeof claims.questionId !== 'string' || typeof claims.dateKey !== 'string' ||
        typeof claims.sessionId !== 'string') return null;
    return claims as AttemptClaims;
  } catch {
    return null;
  }
}

export function hashAttemptToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class FreePracticeError extends Error {
  constructor(public readonly code: 'invalid-request' | 'already-used') {
    super(code);
  }
}

interface CheckInput {
  questionId: string;
  selectedKey: string;
  attemptToken: string;
  sessionId: string;
  dateKey: string;
}

interface CheckDependencies {
  secret: string;
  dailyIds: string[];
  getQuestion(id: string): Promise<PrivateFreeQuestion | null>;
  consumeAttempt(tokenHash: string, questionId: string): Promise<boolean>;
}

export async function checkFreePracticeAnswer(
  input: CheckInput,
  dependencies: CheckDependencies,
): Promise<{ correct: boolean }> {
  if (!/^FREE-M[12]-\d{3}$/.test(input.questionId) ||
      !['A', 'B', 'C', 'D'].includes(input.selectedKey) ||
      !dependencies.dailyIds.includes(input.questionId)) {
    throw new FreePracticeError('invalid-request');
  }
  const claims = verifyAttemptToken(input.attemptToken, dependencies.secret);
  if (!claims || claims.questionId !== input.questionId || claims.dateKey !== input.dateKey ||
      claims.sessionId !== input.sessionId) {
    throw new FreePracticeError('invalid-request');
  }
  const question = await dependencies.getQuestion(input.questionId);
  if (!question) throw new FreePracticeError('invalid-request');
  const consumed = await dependencies.consumeAttempt(hashAttemptToken(input.attemptToken), input.questionId);
  if (!consumed) throw new FreePracticeError('already-used');
  return { correct: question.correctKey === input.selectedKey };
}
