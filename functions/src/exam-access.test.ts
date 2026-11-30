import { describe, expect, it } from 'vitest';
import { canAccessPublishedExam } from './exam-access.js';

describe('published exam access', () => {
  it('applies M1 and M2 plans symmetrically', () => {
    expect(canAccessPublishedExam({ guidePlan: 'M1' }, 'M1')).toBe(true);
    expect(canAccessPublishedExam({ guidePlan: 'M1' }, 'M2')).toBe(false);
    expect(canAccessPublishedExam({ guidePlan: 'M2' }, 'M2')).toBe(true);
    expect(canAccessPublishedExam({ guidePlan: 'M2' }, 'M1')).toBe(false);
    expect(canAccessPublishedExam({ guidePlan: 'M1M2' }, 'M1')).toBe(true);
    expect(canAccessPublishedExam({ guidePlan: 'M1M2' }, 'M2')).toBe(true);
  });

  it('defaults legacy accounts to M1 only', () => {
    expect(canAccessPublishedExam({}, 'M1')).toBe(true);
    expect(canAccessPublishedExam({}, 'M2')).toBe(false);
  });
});
