import { describe, expect, it } from 'vitest';
import { difficultyCounts, distributeTotal } from './exam-builder-logic';

describe('exam builder distributions', () => {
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
