import { describe, expect, it } from 'vitest';
import {
  canSkipRejectedQuestion,
  classifyChallengeSource,
  parseChallengeQuestionMarkdown,
  normalizeChallengeDifficulty,
  assignRelativeDifficulty,
} from './daily-challenge-import.mjs';

describe('classifyChallengeSource', () => {
  it('allows original PAES-style material without attributing it to DEMRE', () => {
    expect(classifyChallengeSource(
      'Creación propia (Claude), 2026-10-22, según la tabla de especificaciones del Ensayo 29 (temario M1 2027 DEMRE)',
    )).toEqual({
      origin: 'original',
      publicationStatus: 'eligible',
      rightsHolder: 'Jorge Gangale',
      displayNotice: 'Creación propia estilo PAES, alineada al temario DEMRE.',
      copyrightNotice: '© 2027 Jorge Gangale. Material de elaboración propia.',
    });
  });

  it('keeps official DEMRE material private and attributes its actual owner', () => {
    expect(classifyChallengeSource('DEMRE, Universidad de Chile')).toEqual({
      origin: 'official-demre',
      publicationStatus: 'blocked-pending-permission',
      rightsHolder: 'DEMRE de la Universidad de Chile',
      displayNotice: 'Fuente: ensayo DEMRE de la Universidad de Chile.',
      copyrightNotice: '© DEMRE de la Universidad de Chile. Uso sujeto a autorización del titular.',
    });
  });

  it('rejects editorial and unapproved sources', () => {
    expect(classifyChallengeSource('Editorial Moraleja')).toBeNull();
  });
});

describe('canSkipRejectedQuestion', () => {
  it('may quarantine an invalid official item but never an invalid original item', () => {
    expect(canSkipRejectedQuestion({ origin: 'official-demre' })).toBe(true);
    expect(canSkipRejectedQuestion({ origin: 'original' })).toBe(false);
  });
});

describe('parseChallengeQuestionMarkdown', () => {
  it('extracts metadata, alternatives and the answer without exposing navigation text', () => {
    const markdown = `---
ensayo: 23
pregunta: 1
tipo: M1
eje: Números
contenido: Enteros
habilidad: Resolver problemas
fuente: "DEMRE, Universidad de Chile"
anio: 2024
tiene_figura: false
---

# Ensayo 23 – Pregunta 1

¿Cuál es el resultado de $3 - (-1)(-1-5)$?

- A) $-1$
- B) $-3$
- C) $-12$
- D) $-24$

> [!success]- Clave
> B

Ensayo: [[Ensayo 23]] · Siguiente: [[E23-P02]]`;

    expect(parseChallengeQuestionMarkdown(markdown, 'E23-P01.md')).toMatchObject({
      sourceId: 'M1-E23-P01',
      exam: 'M1',
      axis: 'Números',
      topic: 'Enteros',
      skill: 'Resolver problemas',
      year: 2024,
      text: '¿Cuál es el resultado de $3 - (-1)(-1-5)$?',
      options: { A: '$-1$', B: '$-3$', C: '$-12$', D: '$-24$' },
      correctKey: 'B',
      images: [],
    });
  });

  it('extracts embedded data images instead of keeping base64 in Firestore text', () => {
    const markdown = `---
ensayo: 29
pregunta: 2
tipo: M1
eje: Geometría
contenido: Triángulos
habilidad: Representar
fuente: "Creación propia (Claude), 2026-10-22, según temario DEMRE"
anio: 2026
tiene_figura: true
---
# Pregunta
Observa la figura. ![](data:image/png;base64,aGVsbG8=)

- A) 1
- B) 2
- C) 3
- D) 4

> [!success]- Clave
> C`;

    const parsed = parseChallengeQuestionMarkdown(markdown, 'E29-P02.md');
    expect(parsed.text).toBe('Observa la figura.');
    expect(parsed.images).toEqual([{ mimeType: 'image/png', data: 'aGVsbG8=' }]);
  });

  it('accepts legacy official questions with five alternatives', () => {
    const markdown = `---
ensayo: 17
pregunta: 5
tipo: M2
eje: Números
contenido: Potencias
habilidad: Resolver problemas
fuente: "Universidad de Chile / DEMRE — Modelo de Prueba Matemática, Proceso de Admisión 2020 (reconstruido como ensayo M2 de 55 preguntas, ver observaciones)"
anio: 2020
tiene_figura: false
---
# Pregunta
¿Cuál expresión es correcta?

- A) 1
- B) 2
- C) 3
- D) 4
- E) 5

> [!success]- Clave
> E`;

    expect(parseChallengeQuestionMarkdown(markdown, 'E17-P05 M2.md')).toMatchObject({
      options: { A: '1', B: '2', C: '3', D: '4', E: '5' },
      correctKey: 'E',
    });
  });

  it('accepts image-based alternatives when the official figure contains their content', () => {
    const markdown = `---
ensayo: 31
pregunta: 6
tipo: M2
eje: Números
contenido: Números reales
habilidad: Representar
fuente: "DEMRE — Registro Propiedad Intelectual Nº 2024-A-4622"
anio: 2024
tiene_figura: true
---
# Pregunta
¿En cuál recta se representa la suma?
![](data:image/png;base64,aGVsbG8=)

- A)
- B)
- C)
- D)

> [!success]- Clave
> B`;

    expect(parseChallengeQuestionMarkdown(markdown, 'E31-P06 M2.md')).toMatchObject({
      options: { A: '', B: '', C: '', D: '' },
      correctKey: 'B',
    });
  });
});

describe('challenge difficulty', () => {
  it('normalizes the labels used by the question bank', () => {
    expect(normalizeChallengeDifficulty('sencilla')).toBe('easy');
    expect(normalizeChallengeDifficulty('media')).toBe('medium');
    expect(normalizeChallengeDifficulty('media-alta')).toBe('hard');
  });

  it('creates relative M2 bands when the source labels every item media-alta', () => {
    const questions = Array.from({ length: 10 }, (_, index) => ({
      sourceId: `M2-${index}`, text: 'x'.repeat(40 + index * 30),
      options: { A: '1', B: '2', C: '3', D: '4' }, images: [], skill: 'Resolver problemas',
    }));
    const bands = [...assignRelativeDifficulty(questions).values()];
    expect(bands.filter(value => value === 'easy')).toHaveLength(3);
    expect(bands.filter(value => value === 'medium')).toHaveLength(5);
    expect(bands.filter(value => value === 'hard')).toHaveLength(2);
  });
});
