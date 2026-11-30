import { describe, expect, it } from 'vitest';
import { answersAtDeadline, scoreExamAttempt } from './exam-attempt.js';

describe('exam attempt scoring', () => {
  it('scores correct, wrong and omitted answers by axis and difficulty', () => {
    const result = scoreExamAttempt([
      { id: 'Q1', axis: 'numeros', difficultyBand: 'easy' },
      { id: 'Q2', axis: 'algebra', difficultyBand: 'hard' },
      { id: 'Q3', axis: 'algebra', difficultyBand: 'hard' },
    ], { Q1: 'A', Q2: 'A' }, {
      Q1: { correctKey: 'A', resolution: 'uno' },
      Q2: { correctKey: 'B' },
      Q3: { correctKey: 'C' },
    });
    expect(result).toMatchObject({ score: 33, correctCount: 1, wrongCount: 1, omittedCount: 1 });
    expect(result.byAxis.algebra).toEqual({ correct: 0, total: 2 });
    expect(result.outcomes[0]).not.toHaveProperty('correctKey');
  });

  it('rejects a missing private answer', () => {
    expect(() => scoreExamAttempt([{ id: 'Q1' }], {}, {})).toThrow('missing-answer:Q1');
  });

  it('ignores answers submitted after server expiry', () => {
    expect(answersAtDeadline({ Q1: 'A' }, { Q2: 'B' }, 1_000, 1_001)).toEqual({ Q1: 'A' });
    expect(answersAtDeadline({ Q1: 'A' }, { Q2: 'B' }, 1_000, 999)).toEqual({ Q1: 'A', Q2: 'B' });
  });
});
