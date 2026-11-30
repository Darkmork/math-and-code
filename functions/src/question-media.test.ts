import { describe, expect, it } from 'vitest';
import { addExamAttemptToMediaUrls, resolveQuestionMedia } from './question-media.js';

describe('protected question media resolver', () => {
  const question = {
    imageStoragePaths: [{ path: 'protected-question-images/M1-01/figure.png' }],
    optionImageStoragePaths: { A: { path: 'protected-question-images/M1-01/option-a.png' } },
  };

  it('resolves declared question and option media only', () => {
    expect(resolveQuestionMedia(question, { kind: 'question', index: '0' })?.path).toContain('figure.png');
    expect(resolveQuestionMedia(question, { kind: 'option', key: 'A' })?.path).toContain('option-a.png');
    expect(resolveQuestionMedia(question, { kind: 'option', key: 'B' })).toBeNull();
  });

  it('rejects traversal and undeclared indexes', () => {
    expect(resolveQuestionMedia({ imageStoragePaths: [{ path: '../secret' }] }, { kind: 'question', index: '0' })).toBeNull();
    expect(resolveQuestionMedia(question, { kind: 'question', index: '99' })).toBeNull();
  });

  it('resolves media copied into the isolated exam bank', () => {
    const examQuestion = {
      imageStoragePaths: [{ path: 'protected-exam-images/M1-E22-P01/figure.png' }],
    };
    expect(resolveQuestionMedia(examQuestion, { kind: 'question', index: '0' }, 'exam')?.path)
      .toBe('protected-exam-images/M1-E22-P01/figure.png');
  });

  it('never crosses the guide and exam media namespaces', () => {
    expect(resolveQuestionMedia(question, { kind: 'question', index: '0' }, 'exam')).toBeNull();
    expect(resolveQuestionMedia({
      imageStoragePaths: [{ path: 'protected-exam-images/M1-E22-P01/figure.png' }],
    }, { kind: 'question', index: '0' }, 'guide')).toBeNull();
  });
});

describe('addExamAttemptToMediaUrls', () => {
  it('adds the attempt only to protected question and option media', () => {
    const question = {
      images: [{ url: '/api/question-media?questionId=Q1&kind=question&index=0' }, { url: 'https://example.com/x.png' }],
      optionImages: { A: { url: '/api/question-media?questionId=Q1&kind=option&key=A' } },
    };
    expect(addExamAttemptToMediaUrls(question, 'abc')).toEqual({
      images: [{ url: '/api/question-media?questionId=Q1&kind=question&index=0&attemptId=abc' }, { url: 'https://example.com/x.png' }],
      optionImages: { A: { url: '/api/question-media?questionId=Q1&kind=option&key=A&attemptId=abc' } },
    });
  });
});
