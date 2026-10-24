import { describe, expect, it } from 'vitest';
import {
  createPracticeState,
  freePracticeReducer,
  restorePracticeState,
  validateDailyPractice,
} from './free-practice-logic';

const question = (id: string, exam: 'M1' | 'M2') => ({
  id,
  exam,
  axis: 'Números',
  number: 1,
  text: 'Enunciado',
  options: { A: 'Uno', B: 'Dos', C: 'Tres', D: 'Cuatro' },
  imageUrl: null,
  imageWidth: null,
  attemptToken: `token-${id}`,
  ignoredPrivateField: 'never keep me',
});

const payload = {
  date: '2026-10-24',
  nextRotationAt: '2026-10-25T03:00:00.000Z',
  questions: [
    question('FREE-M1-001', 'M1'),
    question('FREE-M1-002', 'M1'),
    question('FREE-M1-003', 'M1'),
    question('FREE-M2-001', 'M2'),
    question('FREE-M2-002', 'M2'),
  ],
};

describe('validateDailyPractice', () => {
  it('accepts exactly five valid questions and discards unexpected fields', () => {
    const result = validateDailyPractice(payload);
    expect(result.questions).toHaveLength(5);
    expect(result.questions.filter((item) => item.exam === 'M1')).toHaveLength(3);
    expect(result.questions.filter((item) => item.exam === 'M2')).toHaveLength(2);
    expect(result.questions[0]).not.toHaveProperty('ignoredPrivateField');
  });

  it('rejects malformed or incorrectly distributed payloads', () => {
    expect(() => validateDailyPractice({ ...payload, questions: payload.questions.slice(0, 4) })).toThrow();
    expect(() => validateDailyPractice({ ...payload, questions: payload.questions.map((item) => ({ ...item, exam: 'M1' })) })).toThrow();
  });
});

describe('practice state', () => {
  it('selects once, submits and records only correct/incorrect feedback', () => {
    let state = createPracticeState(payload.date);
    state = freePracticeReducer(state, { type: 'select', questionId: 'FREE-M1-001', selectedKey: 'B' });
    expect(state.answers['FREE-M1-001']).toMatchObject({ selectedKey: 'B', status: 'idle' });
    state = freePracticeReducer(state, { type: 'submit', questionId: 'FREE-M1-001' });
    expect(state.answers['FREE-M1-001'].status).toBe('submitting');
    state = freePracticeReducer(state, { type: 'result', questionId: 'FREE-M1-001', correct: false });
    expect(state.answers['FREE-M1-001'].status).toBe('incorrect');
    const unchanged = freePracticeReducer(state, { type: 'select', questionId: 'FREE-M1-001', selectedKey: 'A' });
    expect(unchanged).toEqual(state);
  });

  it('prevents duplicate correction while submitting or after a result', () => {
    let state = createPracticeState(payload.date);
    state = freePracticeReducer(state, { type: 'select', questionId: 'FREE-M1-001', selectedKey: 'A' });
    state = freePracticeReducer(state, { type: 'submit', questionId: 'FREE-M1-001' });
    expect(freePracticeReducer(state, { type: 'submit', questionId: 'FREE-M1-001' })).toEqual(state);
    state = freePracticeReducer(state, { type: 'result', questionId: 'FREE-M1-001', correct: true });
    expect(freePracticeReducer(state, { type: 'submit', questionId: 'FREE-M1-001' })).toEqual(state);
  });

  it('restores only progress saved for the server-provided date', () => {
    const saved = JSON.stringify({ date: payload.date, answers: { 'FREE-M1-001': { selectedKey: 'A', status: 'correct' } } });
    expect(restorePracticeState(saved, payload.date).answers['FREE-M1-001'].status).toBe('correct');
    expect(restorePracticeState(saved, '2026-10-25')).toEqual(createPracticeState('2026-10-25'));
    expect(restorePracticeState('{bad json', payload.date)).toEqual(createPracticeState(payload.date));
  });
});
