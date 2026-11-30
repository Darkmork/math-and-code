import { describe, expect, it } from 'vitest';
import {
  buildChapterData,
  getStaleQuestionIds,
  parseRequestedGuideIds,
  validateGuide,
} from './import-guides-logic.mjs';

describe('buildChapterData', () => {
  it('persists the official guide version and catalog metadata', () => {
    expect(buildChapterData(
      { guia: 'M1-13', tema: 'Ángulos y triángulos', prueba: 'M1', version: '2.1', preguntas: makeGuide(60).preguntas },
      { axis: 'geometria', officialUnit: 'Geometría' },
    )).toMatchObject({
      id: 'M1-13',
      title: 'Ángulos y triángulos',
      version: '2.1',
      axis: 'geometria',
      officialUnit: 'Geometría',
      questionCount: 60,
    });
  });
});

function makeGuide(questionCount: number) {
  return {
    guia: 'M1-01',
    tema: 'Números enteros',
    preguntas: Array.from({ length: questionCount }, (_, index) => ({
      id: `M1-01-P${String(index + 1).padStart(3, '0')}`,
      guia: 'M1-01',
      numero_en_guia: index + 1,
      enunciado: `Pregunta ${index + 1}`,
      alternativas: { A: '1', B: '2', C: '3', D: '4' },
      clave: 'A',
    })),
  };
}

describe('validateGuide', () => {
  it('accepts a complete 60-question guide', () => {
    expect(() => validateGuide('M1-01', makeGuide(60), 60)).not.toThrow();
  });

  it('accepts M2 sufficiency questions with alternatives A through E', () => {
    const guide = makeGuide(40);
    guide.guia = 'M2-01';
    guide.preguntas = guide.preguntas.map((question, index) => ({
      ...question,
      id: `M2-01-P${String(index + 1).padStart(3, '0')}`,
      guia: 'M2-01',
      alternativas: { ...question.alternativas, E: '5' },
      clave: 'E',
    }));
    expect(() => validateGuide('M2-01', guide, 40)).not.toThrow();
  });
});

describe('parseRequestedGuideIds', () => {
  it('imports only the guide IDs requested on the command line', () => {
    expect(parseRequestedGuideIds(['--commit', 'M1-01', 'M1-02'], ['M1-06'])).toEqual([
      'M1-01',
      'M1-02',
    ]);
  });
});

describe('getStaleQuestionIds', () => {
  it('marks old random documents for deletion but preserves desired deterministic IDs', () => {
    expect(getStaleQuestionIds(
      ['random-old-id', 'M1-01-P001', 'M1-01-P002'],
      ['M1-01-P001', 'M1-01-P002'],
    )).toEqual(['random-old-id']);
  });
});
