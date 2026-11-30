import { describe, expect, it } from 'vitest';
import { composeExam, ExamCompositionError, normalizeDifficultyBand, type ExamCandidate } from './exam-composer.js';
import * as examComposer from './exam-composer.js';

function candidates(count = 120): ExamCandidate[] {
  const axes = ['numeros', 'algebra', 'geometria', 'probabilidad'];
  const difficulties = ['easy', 'intermediate', 'hard'] as const;
  return Array.from({ length: count }, (_, index) => ({
    id: `Q${String(index + 1).padStart(3, '0')}`,
    bankScope: 'exam' as const,
    origin: 'original' as const,
    publicationStatus: 'approved' as const,
    chapterId: `M1-${String((index % 21) + 1).padStart(2, '0')}`,
    level: 'M1' as const,
    axis: axes[index % axes.length],
    topic: 'tema', skill: 'habilidad',
    difficultyBand: difficulties[Math.floor(index / axes.length) % difficulties.length],
    publishedExamCount: index < 24 ? 1 : 0,
  }));
}

const standardRules = {
  level: 'M1' as const,
  totalQuestions: 60,
  axisCounts: { numeros: 15, algebra: 15, geometria: 15, probabilidad: 15 },
  difficultyCounts: { easy: 18, intermediate: 30, hard: 12 },
  reuseMode: 'allow_repeat' as const,
  seed: 'ensayo-001',
};

describe('exam composer', () => {
  it('summarizes only the isolated exam inventory by level, axis and difficulty', () => {
    const summarize = (examComposer as unknown as {
      summarizeExamInventory?: (items: ExamCandidate[]) => unknown;
    }).summarizeExamInventory;
    const pool = [
      { ...candidates(1)[0], id: 'E1', bankScope: 'exam', publishedExamCount: 0 },
      { ...candidates(1)[0], id: 'E2', bankScope: 'exam', difficultyBand: 'hard', publishedExamCount: 2 },
      { ...candidates(1)[0], id: 'G1', bankScope: 'guide', publishedExamCount: 0 },
    ] as ExamCandidate[];
    expect(summarize?.(pool)).toEqual({
      total: 2,
      unused: 1,
      used: 1,
      byLevel: { M1: 2, M2: 0 },
      byDifficulty: { easy: 1, intermediate: 0, hard: 1 },
      byAxis: { numeros: 2 },
    });
  });

  it('never selects guide-bank questions for an exam', () => {
    const examBank = candidates().map(item => ({ ...item, id: `EXAM-${item.id}`, bankScope: 'exam' }));
    const guideBank = candidates().map(item => ({ ...item, id: `GUIDE-${item.id}`, bankScope: 'guide' }));
    const result = composeExam([...examBank, ...guideBank] as ExamCandidate[], standardRules);
    expect(result.questionIds.every(id => id.startsWith('EXAM-'))).toBe(true);
  });

  it('selects only approved original questions from the exam bank', () => {
    const approved = candidates().map(item => ({
      ...item, id: `ORIGINAL-${item.id}`, origin: 'original', publicationStatus: 'approved',
    }));
    const blocked = candidates().map(item => ({
      ...item, id: `DEMRE-${item.id}`, origin: 'official-demre', publicationStatus: 'blocked-pending-permission',
    }));
    const result = composeExam([...approved, ...blocked] as ExamCandidate[], standardRules);
    expect(result.questionIds.every(id => id.startsWith('ORIGINAL-'))).toBe(true);
  });

  it('meets exact axis and difficulty totals without duplicates', () => {
    const result = composeExam(candidates(), standardRules);
    expect(result.questionIds).toHaveLength(60);
    expect(new Set(result.questionIds)).toHaveLength(60);
    expect(result.byAxis).toEqual(standardRules.axisCounts);
    expect(result.byDifficulty).toEqual(standardRules.difficultyCounts);
  });

  it('is reproducible from the same seed', () => {
    expect(composeExam(candidates(), standardRules).questionIds)
      .toEqual(composeExam(candidates(), standardRules).questionIds);
  });

  it('generates an exact mixed percentage of new questions', () => {
    const result = composeExam(candidates(), { ...standardRules, reuseMode: 'mixed', targetNewPercent: 80 });
    expect(result.newQuestionCount).toBe(48);
    expect(result.repeatedQuestionCount).toBe(12);
  });

  it('blocks new-only generation when inventory is insufficient', () => {
    const mostlyUsed = candidates().map((item, index) => ({ ...item, publishedExamCount: index < 100 ? 2 : 0 }));
    expect(() => composeExam(mostlyUsed, { ...standardRules, reuseMode: 'new_only' }))
      .toThrow(ExamCompositionError);
  });

  it('finds a feasible new-only matrix instead of fixing the total matrix first', () => {
    const small: ExamCandidate[] = [
      { id: 'AR', bankScope: 'exam', origin: 'original', publicationStatus: 'approved', chapterId: 'a', level: 'M1', axis: 'a', topic: '', skill: '', difficultyBand: 'easy', publishedExamCount: 1 },
      { id: 'AN', bankScope: 'exam', origin: 'original', publicationStatus: 'approved', chapterId: 'a', level: 'M1', axis: 'a', topic: '', skill: '', difficultyBand: 'hard', publishedExamCount: 0 },
      { id: 'BN', bankScope: 'exam', origin: 'original', publicationStatus: 'approved', chapterId: 'b', level: 'M1', axis: 'b', topic: '', skill: '', difficultyBand: 'easy', publishedExamCount: 0 },
      { id: 'BR', bankScope: 'exam', origin: 'original', publicationStatus: 'approved', chapterId: 'b', level: 'M1', axis: 'b', topic: '', skill: '', difficultyBand: 'hard', publishedExamCount: 1 },
    ];
    const result = composeExam(small, {
      level: 'M1', totalQuestions: 2, axisCounts: { a: 1, b: 1 },
      difficultyCounts: { easy: 1, intermediate: 0, hard: 1 }, reuseMode: 'new_only', seed: 'policy-aware',
    });
    expect(result.questionIds.sort()).toEqual(['AN', 'BN']);
  });

  it('balances difficulty across axes when inventory permits it', () => {
    const pool: ExamCandidate[] = [];
    for (const axis of ['a', 'b', 'c', 'd']) for (const difficultyBand of ['easy', 'intermediate', 'hard'] as const) {
      for (let index = 0; index < 20; index += 1) pool.push({
        id: `${axis}-${difficultyBand}-${index}`, chapterId: axis, level: 'M1', axis,
        bankScope: 'exam', origin: 'original', publicationStatus: 'approved', topic: '', skill: '', difficultyBand, publishedExamCount: 0,
      });
    }
    const result = composeExam(pool, {
      level: 'M1', totalQuestions: 60, axisCounts: { a: 15, b: 15, c: 15, d: 15 },
      difficultyCounts: { easy: 18, intermediate: 30, hard: 12 }, reuseMode: 'new_only', seed: 'balanced',
    });
    for (const row of Object.values(result.matrix)) {
      expect(row.easy).toBeGreaterThanOrEqual(4);
      expect(row.intermediate).toBeGreaterThanOrEqual(7);
      expect(row.hard).toBeGreaterThanOrEqual(3);
    }
  });

  it('normalizes the current editorial labels', () => {
    expect(normalizeDifficultyBand('básica')).toBe('easy');
    expect(normalizeDifficultyBand('intermedia')).toBe('intermediate');
    expect(normalizeDifficultyBand('alta')).toBe('hard');
  });
});
