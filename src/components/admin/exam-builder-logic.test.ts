import { describe, expect, it } from 'vitest';
import { difficultyCounts, distributeTotal } from './exam-builder-logic';
import * as examBuilderLogic from './exam-builder-logic';

describe('exam builder distributions', () => {
  it('uses the official M1 and M2 question totals with 90 seconds per question', () => {
    const defaults = (examBuilderLogic as unknown as {
      getExamLevelDefaults?: (level: string) => unknown;
    }).getExamLevelDefaults;
    expect(defaults?.('M1')).toEqual({ total: 65, durationMinutes: 98 });
    expect(defaults?.('M2')).toEqual({ total: 55, durationMinutes: 83 });
  });

  it('blocks a complete exam when the isolated bank is below the official total', () => {
    const canGenerate = (examBuilderLogic as unknown as {
      canGenerateCompleteExam?: (level: 'M1' | 'M2', available: number) => boolean;
    }).canGenerateCompleteExam;
    expect(canGenerate?.('M2', 40)).toBe(false);
    expect(canGenerate?.('M2', 55)).toBe(true);
    expect(canGenerate?.('M1', 65)).toBe(true);
  });

  it('distributes axis totals without losing questions', () => {
    expect(distributeTotal(65, ['a', 'b', 'c', 'd'])).toEqual({ a: 17, b: 16, c: 16, d: 16 });
  });

  it('creates the standard 30/50/20 profile exactly', () => {
    expect(difficultyCounts(60, 'standard')).toEqual({ easy: 18, intermediate: 30, hard: 12 });
  });

  it('rounds profiles while preserving the requested total', () => {
    expect(Object.values(difficultyCounts(65, 'leveling')).reduce((sum, value) => sum + value, 0)).toBe(65);
  });
});
