import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { composeExam, ExamCompositionError, type ExamCandidate } from '../functions/src/exam-composer.js';

const source = readFileSync(new URL('../functions/src/index.ts', import.meta.url), 'utf8');
const createDraftBlock = source.slice(
  source.indexOf('export const createExamDraft'),
  source.indexOf('export const examInventory'),
);
const publishDraftBlock = source.slice(
  source.indexOf('export const publishExamDraft'),
  source.indexOf('export const listPublishedExams'),
);

describe('exam bank architecture boundary', () => {
  it('creates and publishes exams only from the isolated exam bank', () => {
    expect(createDraftBlock).toContain("db.collection('examQuestions')");
    expect(createDraftBlock).toContain("db.collection('examQuestionAnswers')");
    expect(publishDraftBlock).toContain("db.collection('examQuestions')");
    expect(publishDraftBlock).toContain("db.collection('examQuestionAnswers')");
    expect(createDraftBlock).not.toContain("db.collection('questions')");
    expect(publishDraftBlock).not.toContain("db.collection('questions')");
  });

  it('fails a short composition even when guide and unapproved items could fill the missing slot', () => {
    const candidate: ExamCandidate = {
      id: 'approved', bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
      chapterId: '', level: 'M1', axis: 'numeros', topic: '', skill: '', difficultyBand: 'easy', publishedExamCount: 0,
    };
    const pool = [candidate, { ...candidate, id: 'guide', bankScope: 'guide' },
      { ...candidate, id: 'editorial-draft', publicationStatus: 'draft' },
      { ...candidate, id: 'other-bank', bankScope: 'draft' }];
    const rules = { level: 'M1' as const, totalQuestions: 2, axisCounts: { numeros: 2 },
      difficultyCounts: { easy: 2, intermediate: 0, hard: 0 }, reuseMode: 'new_only' as const, seed: 'isolation' };
    expect(() => composeExam(pool, rules)).toThrow(ExamCompositionError);
  });

  it('restricts the collection dependencies of creation and publication to exam records and usage statistics', () => {
    const collections = (block: string) => [...new Set([...block.matchAll(/db\.collection\(['"]([^'"]+)['"]\)/g)]
      .map(match => match[1]))].sort();
    expect(collections(createDraftBlock)).toEqual(['examDrafts', 'examQuestionAnswers', 'examQuestions', 'questionStats']);
    expect(collections(publishDraftBlock)).toEqual(['examAnswerSnapshots', 'examDrafts', 'examMediaSnapshots',
      'examQuestionAnswers', 'examQuestionUsage', 'examQuestions', 'exams', 'questionStats']);
  });
});
