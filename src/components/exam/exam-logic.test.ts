import { describe, expect, it } from 'vitest';
import { getDefaultPracticeQuestionCount, getQuestionBlockSize, paginateQuestions } from './exam-logic';

describe('getQuestionBlockSize', () => {
  it('uses groups of 13 for a 65-question M1 exam', () => {
    expect(getQuestionBlockSize(65, 'M1')).toBe(13);
  });

  it('uses groups of 11 for a 55-question M2 exam', () => {
    expect(getQuestionBlockSize(55, 'M2')).toBe(11);
  });

  it('uses groups of 10 for ordinary practice', () => {
    expect(getQuestionBlockSize(30, 'M1')).toBe(10);
    expect(getQuestionBlockSize(7, 'M2')).toBe(10);
  });
});

describe('paginateQuestions', () => {
  it('returns the requested block without renumbering the source collection', () => {
    const questions = Array.from({ length: 23 }, (_, index) => ({ id: String(index + 1) }));
    expect(paginateQuestions(questions, 1, 10).map((question) => question.id)).toEqual([
      '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
    ]);
  });
});

describe('getDefaultPracticeQuestionCount', () => {
  it('starts a 50-question guide with all 50 questions so navigation has five blocks', () => {
    expect(getDefaultPracticeQuestionCount(50)).toBe(50);
  });

  it('starts a 60-question guide with all 60 questions so navigation has six blocks', () => {
    expect(getDefaultPracticeQuestionCount(60)).toBe(60);
  });
});
