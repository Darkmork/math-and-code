import { describe, expect, it } from 'vitest';
import { examSourceIntegrityHash, publicationUsageIsStale, validatePublishableQuestion } from './exam-publish.js';

describe('exam publication validation', () => {
  it('accepts a complete question whose key exists', () => {
    expect(validatePublishableQuestion({
      id: 'Q1', text: 'Pregunta', options: { A: '1', B: '2', C: '3', D: '4' }, images: [],
      bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
    }, 'B')).toEqual([]);
  });

  it('rejects official material pending permission even when structurally valid', () => {
    expect(validatePublishableQuestion({
      id: 'Q2', text: 'Pregunta', options: { A: '1', B: '2', C: '3', D: '4' }, images: [],
      bankScope: 'exam', origin: 'official-demre', publicationStatus: 'blocked-pending-permission',
    }, 'A')).toContain('Q2: origen o estado editorial no publicable.');
  });

  it('rejects missing alternatives, invalid key and blocked editorial state', () => {
    expect(validatePublishableQuestion({ id: 'Q1', text: '', options: { A: '1', B: '2', C: '3', D: '4' }, publicationStatus: 'blocked' }, 'E')).toHaveLength(3);
  });

  it('invalidates a new-only draft as soon as another publication uses a question', () => {
    expect(publicationUsageIsStale([{ count: 0, lastUsedAtMs: null }], { reuseMode: 'new_only' }, 10_000)).toBe(false);
    expect(publicationUsageIsStale([{ count: 1, lastUsedAtMs: 9_000 }], { reuseMode: 'new_only' }, 10_000)).toBe(true);
  });

  it('enforces mixed percentage, usage ceiling and cooldown at publication time', () => {
    expect(publicationUsageIsStale([
      { count: 0, lastUsedAtMs: null }, { count: 1, lastUsedAtMs: 0 },
    ], { reuseMode: 'mixed', targetNewPercent: 50, maxUsageCount: 2 }, 100_000)).toBe(false);
    expect(publicationUsageIsStale([
      { count: 0, lastUsedAtMs: null }, { count: 2, lastUsedAtMs: 99_000 },
    ], { reuseMode: 'mixed', targetNewPercent: 50, maxUsageCount: 2 }, 100_000)).toBe(true);
    expect(publicationUsageIsStale([
      { count: 0, lastUsedAtMs: null }, { count: 1, lastUsedAtMs: 99_000 },
    ], { reuseMode: 'mixed', targetNewPercent: 50, cooldownDays: 1 }, 100_000)).toBe(true);
  });
});

describe('examSourceIntegrityHash', () => {
  it('is stable across object key order and changes with private content', () => {
    const left = examSourceIntegrityHash([{ id: 'Q1', correctKey: 'A', media: { path: 'one.png', width: 50 } }]);
    const reordered = examSourceIntegrityHash([{ media: { width: 50, path: 'one.png' }, correctKey: 'A', id: 'Q1' }]);
    const changed = examSourceIntegrityHash([{ id: 'Q1', correctKey: 'B', media: { path: 'one.png', width: 50 } }]);
    expect(left).toBe(reordered);
    expect(left).not.toBe(changed);
  });
});
