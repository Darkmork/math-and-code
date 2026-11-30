import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../functions/src/index.ts', import.meta.url), 'utf8');
const createDraftBlock = source.slice(
  source.indexOf('export const createExamDraft'),
  source.indexOf('export const publishExamDraft'),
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
});
