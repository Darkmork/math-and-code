import { describe, expect, it } from 'vitest';

import { renderLatex } from './latex';

describe('renderLatex', () => {
  it('renders LaTeX multiplication commands as KaTeX symbols', () => {
    const html = renderLatex('$3\\cdot(-4) - 2\\cdot(-5)$');

    expect(html).toContain('<span class="katex">');
    expect(html).toContain('<mo>⋅</mo>');
  });

  it('renders a Markdown table embedded between prose with all body rows', () => {
    const input = [
      'La tabla muestra la temperatura $T$ según las horas $h$:',
      '',
      '| $h$ | $0$ | $1$ | $2$ | $3$ |',
      '|:---:|:---:|:---:|:---:|:---:|',
      '| $T$ (°C) | $6$ | $2$ | $-2$ | $-6$ |',
      '',
      '¿Qué expresión representa la relación?',
    ].join('\n');

    const html = renderLatex(input);

    expect(html).toContain('La tabla muestra la temperatura');
    expect(html).toContain('<table');
    expect(html).toContain('<thead>');
    expect(html).toContain('<tbody><tr>');
    expect(html).toContain('¿Qué expresión representa la relación?');
    expect(html).not.toContain('|:---:|');
    expect(html).not.toContain('| $T$ (°C) |');
  });

  it('distinguishes escaped currency symbols from math delimiters inside a table', () => {
    const input = [
      'Una cuenta comienza con $\\$12.000$ y registra los movimientos de la tabla.',
      '',
      '| Orden | 1.° | 2.° | 3.° |',
      '|:---|:---:|:---:|:---:|',
      '| Movimiento | Compra | Depósito | Compra |',
      '| Monto (\\$) | $-15.000$ | $+4.000$ | $-6.000$ |',
      '',
      '¿Cuál fue el saldo más bajo alcanzado?',
    ].join('\n');

    const html = renderLatex(input);

    expect(html).toContain('<tbody><tr>');
    expect(html).toContain('Monto ($)');
    expect(html).toContain('12.000');
    expect(html).toContain('¿Cuál fue el saldo más bajo alcanzado?');
    expect(html).not.toContain('katex-error');
    expect(html).not.toContain('Monto (\\)');
  });

  it('renders signed currency alternatives without exposing backslashes', () => {
    const html = renderLatex('$-\\$9.000$');

    expect(html).toContain('<span class="katex">');
    expect(html).toContain('9.000');
    expect(html).not.toContain('katex-error');
    expect(html).not.toContain('>\\<');
  });

  it('escapes source HTML while preserving generated KaTeX markup', () => {
    const html = renderLatex('Primera línea.\n<svg><path d="M95,702\nc-2.7,0" /></svg>\n$x \\leq 2$');

    expect(html).toContain('Primera línea.<br>');
    expect(html).toContain('&lt;svg&gt;');
    expect(html).not.toContain('<svg>');
    expect(html).toContain('<span class="katex">');
  });

  it('neutralizes stored script and event-handler markup', () => {
    const html = renderLatex('<img src=x onerror="alert(1)"><script>alert(2)</script>');

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img');
  });
});
