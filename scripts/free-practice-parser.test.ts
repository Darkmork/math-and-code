import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseFreePracticeMarkdown,
  validateFreePracticeCatalog,
} from './free-practice-parser.mjs';

const SOURCE_PATH = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG/Ejercicios_gratuitos/Ejercicios gratuitos PAES M1 y M2.md';

const fixture = `# Parte 1 · PAES M1 (nivel intermedio)

## Geometría

**11.** Primera línea del enunciado.

![fig|182](img/gratis_ex_1.png)

Segunda línea con $x^2$.

A) $4{,}8$ m
B) $3{,}6$ m
C) $5{,}2$ m
D) $4{,}5$ m

# Respuestas

| N.° | Clave | Prueba | Eje |
|:--:|:--:|:--:|:--|
| 11 | A | M1 | Geometría |

# Solucionario
`;

describe('parseFreePracticeMarkdown', () => {
  it('preserves multiline LaTeX prompts, extracts an image, and associates the answer row', () => {
    expect(parseFreePracticeMarkdown(fixture)).toEqual([{
      id: 'FREE-M1-011',
      exam: 'M1',
      axis: 'Geometría',
      number: 11,
      text: 'Primera línea del enunciado.\n\nSegunda línea con $x^2$.',
      options: { A: '$4{,}8$ m', B: '$3{,}6$ m', C: '$5{,}2$ m', D: '$4{,}5$ m' },
      correctKey: 'A',
      imageFile: 'gratis_ex_1.png',
      imageWidth: 182,
    }]);
  });

  it('parses the authoritative source into the fixed 20 M1 and 8 M2 catalog', () => {
    const questions = parseFreePracticeMarkdown(readFileSync(SOURCE_PATH, 'utf8'));
    expect(questions).toHaveLength(28);
    expect(questions.filter((question) => question.exam === 'M1')).toHaveLength(20);
    expect(questions.filter((question) => question.exam === 'M2')).toHaveLength(8);
    expect(Object.fromEntries(['Números', 'Álgebra y funciones', 'Geometría', 'Probabilidad y estadística'].map((axis) => [
      axis,
      questions.filter((question) => question.exam === 'M1' && question.axis === axis).length,
    ]))).toEqual({ 'Números': 5, 'Álgebra y funciones': 5, 'Geometría': 5, 'Probabilidad y estadística': 5 });
    expect(Object.fromEntries(['Números', 'Álgebra y funciones', 'Geometría', 'Probabilidad y estadística'].map((axis) => [
      axis,
      questions.filter((question) => question.exam === 'M2' && question.axis === axis).length,
    ]))).toEqual({ 'Números': 2, 'Álgebra y funciones': 2, 'Geometría': 2, 'Probabilidad y estadística': 2 });
    expect(new Set(questions.map((question) => question.imageFile).filter(Boolean))).toEqual(new Set([
      'gratis_ex_1.png', 'gratis_ex_2.png', 'gratis_ex_3.png',
      'gratis_ex_4.png', 'gratis_ex_5.png', 'gratis_ex_6.png',
    ]));
  });
});

describe('validateFreePracticeCatalog', () => {
  it('accepts the real catalog and resolves every referenced image beside the source', () => {
    const questions = parseFreePracticeMarkdown(readFileSync(SOURCE_PATH, 'utf8'));
    expect(() => validateFreePracticeCatalog(questions, join(dirname(SOURCE_PATH), 'img'))).not.toThrow();
  });

  it('rejects a catalog with a duplicate ID before it can be imported', () => {
    const questions = parseFreePracticeMarkdown(readFileSync(SOURCE_PATH, 'utf8'));
    expect(() => validateFreePracticeCatalog([...questions, questions[0]], join(dirname(SOURCE_PATH), 'img')))
      .toThrow(/28 ejercicios|duplicado/i);
  });
});
