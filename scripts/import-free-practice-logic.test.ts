import { describe, expect, it } from 'vitest';
import { summarizeCatalog, toPrivateQuestionDocument } from './import-free-practice-logic.mjs';

const source = {
  id: 'FREE-M1-011',
  exam: 'M1',
  axis: 'Geometría',
  number: 11,
  text: '¿Cuánto mide?',
  options: { A: '1', B: '2', C: '3', D: '4' },
  correctKey: 'C',
  imageFile: 'gratis_ex_1.png',
  imageWidth: 182,
  resolution: 'No debe importarse',
};

describe('toPrivateQuestionDocument', () => {
  it('keeps the server-side key and maps only the public image path', () => {
    expect(toPrivateQuestionDocument(source)).toEqual({
      id: 'FREE-M1-011',
      exam: 'M1',
      axis: 'Geometría',
      number: 11,
      text: '¿Cuánto mide?',
      options: { A: '1', B: '2', C: '3', D: '4' },
      correctKey: 'C',
      imageUrl: '/free-practice-images/gratis_ex_1.png',
      imageWidth: 182,
    });
  });
});

describe('summarizeCatalog', () => {
  it('reports the exact fixed catalog counts', () => {
    const questions = [
      ...Array.from({ length: 20 }, (_, index) => ({ ...source, id: `FREE-M1-${index + 1}`, exam: 'M1' })),
      ...Array.from({ length: 8 }, (_, index) => ({ ...source, id: `FREE-M2-${index + 1}`, exam: 'M2' })),
    ];
    expect(summarizeCatalog(questions)).toEqual({ total: 28, m1: 20, m2: 8 });
  });
});
