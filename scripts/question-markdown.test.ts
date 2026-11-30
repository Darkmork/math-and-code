import { describe, expect, it } from 'vitest';
import { extractPandocImages, parseObsidianImageReference, parseQuestionContent } from './question-markdown.mjs';

describe('parseQuestionContent', () => {
  it('keeps a multiline prompt and extracts an Obsidian image reference', () => {
    const parsed = parseQuestionContent(`## Enunciado
El gráfico muestra las temperaturas.

![[m1-01_ex_1.png|434]]

## Alternativas
A) 2
B) 3
C) 4
D) 5
`);

    expect(parsed).toEqual({
      text: 'El gráfico muestra las temperaturas.',
      imageFile: 'm1-01_ex_1.png',
      imageWidth: 434,
    });
  });

  it('preserves all prompt lines when there is no image', () => {
    const parsed = parseQuestionContent(`## Enunciado
Primera línea.
Segunda línea.

## Alternativas
A) Sí
B) No
`);

    expect(parsed).toEqual({
      text: 'Primera línea.\nSegunda línea.',
      imageFile: undefined,
      imageWidth: undefined,
    });
  });

  it('extracts a standard Markdown image and decodes its filename', () => {
    const parsed = parseQuestionContent(`## Enunciado
En la figura, los ángulos están sobre una recta.

![fig|294](../../04_Ruta_M1/3_Geometria/M1-13%20Angulos/img/m1-13ang_ex_1.png)

¿Cuál es el valor de $x$?

## Alternativas
A) 10
B) 20
C) 30
D) 40
`);

    expect(parsed).toEqual({
      text: 'En la figura, los ángulos están sobre una recta.\n\n¿Cuál es el valor de $x$?',
      imageFile: 'm1-13ang_ex_1.png',
      imageWidth: 294,
    });
  });
});

describe('parseObsidianImageReference', () => {
  it('extracts an image used as a question alternative', () => {
    expect(parseObsidianImageReference('![[m1-12_ej_fx_s.png|182]]')).toEqual({
      imageFile: 'm1-12_ej_fx_s.png',
      imageWidth: 182,
    });
  });

  it('extracts a standard Markdown image used as an alternative', () => {
    expect(parseObsidianImageReference('![fig|182](../img/m1-12_fx_s.png)')).toEqual({
      imageFile: 'm1-12_fx_s.png',
      imageWidth: 182,
    });
  });
});

describe('extractPandocImages', () => {
  it('extracts every image, preserves percentage widths, and removes Pandoc markup from text', () => {
    expect(extractPandocImages('Antes\n\n![](img/uno.png){width=46%}\n\n![](img/dos.png){width=320px}\n\nDespués')).toEqual({
      text: 'Antes\n\nDespués',
      images: [
        { file: 'uno.png', widthPercent: 46 },
        { file: 'dos.png' },
      ],
    });
  });
});
