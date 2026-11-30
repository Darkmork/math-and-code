import { SaxesParser } from 'saxes';
import { renderLatex } from '../src/utils/latex.ts';

const structures = new Set(['mfrac', 'msqrt', 'mroot', 'msup', 'msub', 'msubsup', 'mover', 'munder', 'munderover',
  'menclose', 'mtable', 'mtr', 'mtd', 'table', 'tr', 'th', 'td']);

function presentation(name, attributes) {
  if (structures.has(name)) return [name, attributes.linethickness ?? '', attributes.notation ?? ''];
  if (name === 'mspace' && attributes.mathbackground && parseFloat(attributes.width) > 0 && parseFloat(attributes.height) > 0) {
    return ['rule', attributes.width, attributes.height, attributes.mathbackground];
  }
  if (attributes.mathvariant && !['normal', 'italic'].includes(attributes.mathvariant)) return ['variant', attributes.mathvariant];
  if (attributes.mathcolor || attributes.mathbackground) return ['color', attributes.mathcolor ?? '', attributes.mathbackground ?? ''];
}

// Use the exam UI's currency and math rendering. KaTeX emits both a visual layer and MathML
// with TeX source annotations. Read its MathML presentation once, retaining argument boundaries
// for fractions, scripts, roots and tables; their concatenated letters alone are ambiguous.
export function optionDisplay(text) {
  const clean = text.replace(/\p{Default_Ignorable_Code_Point}|(?![\t\n\r])\p{Cc}/gu, '');
  const root = { children: [] };
  const stack = [root];
  const parser = new SaxesParser();
  parser.ENTITIES.nbsp = '\u00a0';
  parser.on('opentag', ({ name, attributes }) => {
    const hidden = stack.at(-1).hidden || attributes['aria-hidden'] === 'true' || name === 'annotation'
      || name === 'mphantom' || attributes.mathcolor === 'transparent';
    stack.push({ hidden, structure: presentation(name, attributes), children: name === 'br' ? [[' ']] : [] });
  });
  parser.on('text', value => {
    if (!stack.at(-1).hidden) stack.at(-1).children.push([value]);
  });
  parser.on('closetag', () => {
    const { hidden, structure, children } = stack.pop();
    if (hidden) return;
    const parts = [];
    for (const child of children) {
      for (const part of child) {
        if (typeof part === 'string' && typeof parts.at(-1) === 'string') parts[parts.length - 1] += part;
        else parts.push(part);
      }
    }
    stack.at(-1).children.push(structure ? [[structure, children]] : parts);
  });
  parser.write('<root>' + renderLatex(clean).replaceAll('<br>', '<br/>') + '</root>').close();
  const parts = root.children[0];
  const normalize = value => value.normalize('NFC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').replace(/\s+/gu, ' ').trim();
  if (parts.every(part => typeof part === 'string')) return { text: normalize(parts.join('')) };
  return { structure: JSON.stringify(parts, (_key, value) => typeof value === 'string' ? normalize(value) : value) };
}
