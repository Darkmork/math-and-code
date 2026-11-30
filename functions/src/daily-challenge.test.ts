import { describe, expect, it } from 'vitest';
import { getSantiagoDateKey, scoreAttempt, selectDailyChallenge } from './daily-challenge.js';

const candidates = Array.from({ length: 12 }, (_, index) => ({
  id: `Q-${index}`,
  exam: 'M1' as const,
  axis: ['Números', 'Álgebra', 'Geometría', 'Probabilidad'][index % 4],
  publicationStatus: index === 11 ? 'blocked-pending-permission' : 'eligible',
  challengeDifficulty: (index < 4 ? 'easy' : index < 8 ? 'medium' : 'hard') as 'easy' | 'medium' | 'hard',
}));

describe('daily challenge domain', () => {
  it('uses the Santiago calendar day', () => {
    expect(getSantiagoDateKey(new Date('2026-11-08T02:30:00Z'))).toBe('2026-11-07');
  });

  it('selects the same five eligible questions for a date and level', () => {
    const first = selectDailyChallenge(candidates, '2026-11-07', 'M1');
    const second = selectDailyChallenge([...candidates].reverse(), '2026-11-07', 'M1');
    expect(first).toEqual(second);
    expect(first).toHaveLength(5);
    expect(first).not.toContain('Q-11');
  });

  it('changes the selection on another day', () => {
    expect(selectDailyChallenge(candidates, '2026-11-07', 'M1'))
      .not.toEqual(selectDailyChallenge(candidates, '2026-11-08', 'M1'));
  });

  it('orders two accessible, two intermediate and one challenging question', () => {
    const ids = selectDailyChallenge(candidates, '2026-11-07', 'M1');
    const levels = ids.map(id => candidates.find(item => item.id === id)?.challengeDifficulty);
    expect(levels).toEqual(['easy', 'easy', 'medium', 'medium', 'hard']);
  });

  it('scores correctness first and time as tie-break data', () => {
    expect(scoreAttempt([
      { correct: true, elapsedMs: 900 },
      { correct: false, elapsedMs: 800 },
      { correct: true, elapsedMs: 1_100 },
    ])).toEqual({ correctCount: 2, totalTimeMs: 2_800 });
  });
});
