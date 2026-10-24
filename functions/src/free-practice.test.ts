import { describe, expect, it } from 'vitest';
import {
  checkFreePracticeAnswer,
  createAttemptToken,
  getLocalDateKey,
  selectDailyQuestionIds,
  serializePublicQuestion,
} from './free-practice.js';

const catalog = {
  m1: Array.from({ length: 20 }, (_, index) => `FREE-M1-${String(index + 1).padStart(3, '0')}`),
  m2: Array.from({ length: 8 }, (_, index) => `FREE-M2-${String(index + 1).padStart(3, '0')}`),
};

describe('selectDailyQuestionIds', () => {
  it('returns three M1 and two M2 IDs only from the fixed catalog', () => {
    const ids = selectDailyQuestionIds(new Date('2026-10-24T12:00:00Z'), catalog);
    expect(ids).toHaveLength(5);
    expect(new Set(ids)).toHaveLength(5);
    expect(ids.filter((id) => id.startsWith('FREE-M1-'))).toHaveLength(3);
    expect(ids.filter((id) => id.startsWith('FREE-M2-'))).toHaveLength(2);
    expect(ids.every((id) => [...catalog.m1, ...catalog.m2].includes(id))).toBe(true);
  });

  it('is stable during one Santiago day and rotates on the next day', () => {
    const morning = selectDailyQuestionIds(new Date('2026-10-24T10:00:00Z'), catalog);
    const evening = selectDailyQuestionIds(new Date('2026-10-25T01:00:00Z'), catalog);
    const nextDay = selectDailyQuestionIds(new Date('2026-10-25T10:00:00Z'), catalog);
    expect(evening).toEqual(morning);
    expect(nextDay).not.toEqual(morning);
  });

  it('uses Santiago midnight correctly in summer and winter offsets', () => {
    expect(getLocalDateKey(new Date('2026-01-15T02:59:00Z'))).toBe('2026-01-14');
    expect(getLocalDateKey(new Date('2026-01-15T03:01:00Z'))).toBe('2026-01-15');
    expect(getLocalDateKey(new Date('2026-06-15T03:59:00Z'))).toBe('2026-06-14');
    expect(getLocalDateKey(new Date('2026-06-15T04:01:00Z'))).toBe('2026-06-15');
  });

  it('covers the complete fixed catalog during the rotation', () => {
    const seen = new Set<string>();
    for (let day = 0; day < 20; day += 1) {
      selectDailyQuestionIds(new Date(Date.UTC(2026, 0, 1 + day, 12)), catalog)
        .forEach((id) => seen.add(id));
    }
    expect(seen).toEqual(new Set([...catalog.m1, ...catalog.m2]));
  });
});

const privateQuestion = {
  id: 'FREE-M1-001',
  exam: 'M1' as const,
  axis: 'Números',
  number: 1,
  text: '¿Cuánto es 2 + 2?',
  options: { A: '3', B: '4', C: '5', D: '6' },
  correctKey: 'B' as const,
  imageUrl: null,
  imageWidth: null,
  resolution: '2 + 2 = 4',
  distractors: { A: 'Error de suma' },
};

describe('public serialization', () => {
  it('returns only the explicitly allowed public fields', () => {
    const result = serializePublicQuestion(privateQuestion, 'opaque-token');
    expect(Object.keys(result).sort()).toEqual([
      'attemptToken', 'axis', 'exam', 'id', 'imageUrl', 'imageWidth',
      'number', 'options', 'text',
    ]);
    expect(JSON.stringify(result)).not.toMatch(/correctKey|resolution|distractors/i);
  });
});

describe('checkFreePracticeAnswer', () => {
  const dateKey = '2026-10-24';
  const sessionId = 'browser-session-123456';
  const secret = 'test-secret-that-is-long-enough';
  const token = createAttemptToken({
    questionId: privateQuestion.id,
    dateKey,
    sessionId,
  }, secret);

  function dependencies() {
    let consumed = false;
    return {
      getQuestion: async (id: string) => id === privateQuestion.id ? privateQuestion : null,
      consumeAttempt: async () => {
        if (consumed) return false;
        consumed = true;
        return true;
      },
    };
  }

  it('returns only whether the selected answer is correct', async () => {
    const result = await checkFreePracticeAnswer({
      questionId: privateQuestion.id,
      selectedKey: 'B',
      attemptToken: token,
      sessionId,
      dateKey,
    }, { secret, dailyIds: [privateQuestion.id], ...dependencies() });
    expect(result).toEqual({ correct: true });
    expect(Object.keys(result)).toEqual(['correct']);
  });

  it.each([
    ['unknown ID', { questionId: 'FREE-M1-999' }],
    ['invalid key', { selectedKey: 'E' }],
    ['question outside today', { questionId: 'FREE-M1-002' }],
    ['mismatched token', { sessionId: 'another-browser-session' }],
  ])('rejects %s', async (_label, override) => {
    await expect(checkFreePracticeAnswer({
      questionId: privateQuestion.id,
      selectedKey: 'B',
      attemptToken: token,
      sessionId,
      dateKey,
      ...override,
    }, { secret, dailyIds: [privateQuestion.id], ...dependencies() })).rejects.toMatchObject({
      code: 'invalid-request',
    });
  });

  it('rejects a reused attempt token', async () => {
    const deps = { secret, dailyIds: [privateQuestion.id], ...dependencies() };
    const input = {
      questionId: privateQuestion.id,
      selectedKey: 'A',
      attemptToken: token,
      sessionId,
      dateKey,
    };
    await checkFreePracticeAnswer(input, deps);
    await expect(checkFreePracticeAnswer(input, deps)).rejects.toMatchObject({ code: 'already-used' });
  });
});
