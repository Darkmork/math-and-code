import { describe, expect, it } from 'vitest';
import { calculateGuideScore, parseGuideAnswerInput, parseQuestionCount, sanitizeGuideQuestion } from './guide-practice.js';
import * as guidePractice from './guide-practice.js';

describe('guide practice contracts', () => {
  it('never exposes raw or legacy media URLs in an exam snapshot', () => {
    const sanitizeExam = (guidePractice as unknown as {
      sanitizeExamQuestion?: (id: string, value: Record<string, unknown>) => Record<string, unknown>;
    }).sanitizeExamQuestion;
    const result = sanitizeExam?.('EXAM-001', {
      text: 'Pregunta', options: { A: '1', B: '2' },
      imageUrl: 'https://example.com/raw.png',
      images: [{ url: '/question-images/M1-01/guide.png' }],
      optionImages: { A: { url: 'https://example.com/a.png' } },
      imageStoragePaths: [{ path: 'protected-exam-images/EXAM-001/figure.png' }],
    });
    expect(result).toMatchObject({
      imageUrl: null,
      images: [{ url: '/api/question-media?questionId=EXAM-001&kind=question&index=0' }],
      optionImages: {},
    });
  });

  it('removes private answer fields from questions sent to students', () => {
    const result = sanitizeGuideQuestion('M1-01-P001', {
      chapterId: 'M1-01', chapterTitle: 'Enteros', number: 1, level: 'M1',
      topic: 'Números', skill: 'Resolver problemas', type: 'Aplicación',
      difficulty: 'básica', text: '¿Cuánto es 2+2?', options: { A: '3', B: '4' },
      correctKey: 'B', resolution: '2+2=4', distractors: 'A confunde la operación',
    });
    expect(result).toMatchObject({ id: 'M1-01-P001', chapterId: 'M1-01', options: { A: '3', B: '4' } });
    expect(result).not.toHaveProperty('correctKey');
    expect(result).not.toHaveProperty('resolution');
    expect(result).not.toHaveProperty('distractors');
  });

  it('accepts only well-formed guide answers', () => {
    const attemptId = '123e4567-e89b-12d3-a456-426614174000';
    expect(parseGuideAnswerInput({ attemptId, chapterId: 'M2-I4', questionId: 'M2-I4-P001', selectedKey: 'E' }))
      .toEqual({ attemptId, chapterId: 'M2-I4', questionId: 'M2-I4-P001', selectedKey: 'E' });
    expect(parseGuideAnswerInput({ attemptId, chapterId: '../admin', questionId: 'x', selectedKey: 'A' })).toBeNull();
    expect(parseGuideAnswerInput({ attemptId, chapterId: 'M1-01', questionId: 'M1-01-P001', selectedKey: 'Z' })).toBeNull();
    expect(parseGuideAnswerInput({ chapterId: 'M1-01', questionId: 'M1-01-P001', selectedKey: 'A' })).toBeNull();
  });

  it('limits guide practice sessions to sixty questions', () => {
    expect(parseQuestionCount('10')).toBe(10);
    expect(parseQuestionCount(60)).toBe(60);
    expect(parseQuestionCount(0)).toBeNull();
    expect(parseQuestionCount(61)).toBeNull();
  });

  it('calculates an integer score and rejects impossible totals', () => {
    expect(calculateGuideScore(7, 10)).toBe(70);
    expect(() => calculateGuideScore(11, 10)).toThrow('invalid-guide-score');
  });
});
