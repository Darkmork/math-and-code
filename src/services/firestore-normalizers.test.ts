import { describe, expect, it } from 'vitest';
import { compareChapters, normalizeChapter } from './firestore-normalizers';

describe('normalizeChapter', () => {
  it('accepts imported chapters that use questionCount and omit optional arrays', () => {
    expect(normalizeChapter('M1-03', {
      title: 'Porcentaje',
      number: '03',
      level: 'M1',
      axis: 'numeros',
      questionCount: 50,
    })).toMatchObject({
      id: 'M1-03',
      title: 'Porcentaje',
      questionsCount: 50,
      topics: [],
      skills: [],
      officialUnit: '',
    });
  });

  it('preserves chapters already stored in the canonical format', () => {
    expect(normalizeChapter('M1-01', {
      title: 'Números enteros', number: '1', level: 'M1', axis: 'numeros',
      questionsCount: 50, topics: ['Enteros'], skills: ['Modelar'], officialUnit: 'Números',
    })).toMatchObject({ questionsCount: 50, topics: ['Enteros'], skills: ['Modelar'], officialUnit: 'Números' });
  });

  it('normalizes the displayed algebra axis to the code used by admin filters', () => {
    const chapter = normalizeChapter('M1-06', {
      title: 'Expresiones algebraicas',
      number: '6',
      axis: 'Álgebra y funciones',
      level: 'M1',
      questionCount: 50,
    });

    expect(chapter.axis).toBe('algebra');
  });
});

describe('compareChapters', () => {
  it('sorts chapter numbers numerically even when some have leading zeroes', () => {
    const chapters = [
      normalizeChapter('M1-03', { level: 'M1', number: '03' }),
      normalizeChapter('M1-01', { level: 'M1', number: '1' }),
      normalizeChapter('M1-02', { level: 'M1', number: '2' }),
    ];
    expect(chapters.sort(compareChapters).map(chapter => chapter.id)).toEqual(['M1-01', 'M1-02', 'M1-03']);
  });

  it('sorts integrative guides after every regular guide in their level', () => {
    const chapters = [
      normalizeChapter('M2-I1', { level: 'M2', number: 'I1', kind: 'integrative' }),
      normalizeChapter('M2-34', { level: 'M2', number: '34', kind: 'regular' }),
      normalizeChapter('M2-01', { level: 'M2', number: '1', kind: 'regular' }),
    ];
    expect(chapters.sort(compareChapters).map(chapter => chapter.id)).toEqual(['M2-01', 'M2-34', 'M2-I1']);
  });
});
