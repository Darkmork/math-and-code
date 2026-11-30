import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import colors from 'color-name';
import { SaxesParser } from 'saxes';
import { renderLatex } from '../src/utils/latex.ts';

const neutralClasses = new Set('katex katex-display katex-html katex-base mord mopen mclose mbin mrel mpunct minner text'.split(' '));

// Resolve equivalent font class names against the exact stylesheet that ships with the renderer.
const fontRules = new Map();
const katexCss = new URL(import.meta.resolve('katex/dist/katex.css'));
postcss.parse(readFileSync(katexCss, 'utf8')).walkRules(rule => {
  const font = {};
  rule.walkDecls(/^font-(family|style|weight)$/u, ({ prop, value }) => { font[prop] = value; });
  if (!Object.keys(font).length) return;
  for (const selector of rule.selectors) {
    const cls = /^\.katex \.([\w-]+)$/u.exec(selector)?.[1];
    if (cls) fontRules.set(cls, { ...fontRules.get(cls), ...font });
  }
});
const roman = { 'font-family': 'KaTeX_Main', 'font-style': 'normal', 'font-weight': 'normal' };

function paint(value, inherited) {
  if (!value || /^(currentcolor|inherit|unset)$/iu.test(value)) return inherited;
  const name = value.toLowerCase();
  if (name === 'transparent') return 'transparent';
  let hex;
  if (Object.hasOwn(colors, name)) hex = colors[name].map(channel => channel.toString(16).padStart(2, '0')).join('');
  else if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/u.test(name)) {
    hex = name.slice(1);
    if (hex.length <= 4) hex = [...hex].map(char => char + char).join('');
  } else throw new Error('Independent visual review required for CSS color ' + value + '.');
  if (hex.length === 8 && hex.endsWith('00')) return 'transparent';
  return '#' + (hex.length === 8 && hex.endsWith('ff') ? hex.slice(0, 6) : hex);
}

function append(parts, value) {
  const last = parts.at(-1);
  if (typeof value === 'string' && typeof last === 'string') parts[parts.length - 1] += value;
  else if (last?.[0] === 'glyph' && value[0] === 'glyph' && last[1] === value[1] && last[2] === value[2]) last[3] += value[3];
  else parts.push(value);
}

function styleMap(source) {
  return Object.fromEntries((source ?? '').split(';').filter(Boolean).map(declaration => {
    const colon = declaration.indexOf(':');
    return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()];
  }));
}

function visualNode(name, attributes, parent) {
  const classes = (attributes.class ?? '').split(/\s+/u).filter(Boolean);
  const hidden = parent.hidden || classes.includes('katex-mathml') || name === 'math';
  const node = { hidden, color: parent.color, font: parent.font, parts: [], ink: false, uncertain: false, layout: [] };
  if (hidden) return node;
  const style = styleMap(attributes.style);
  node.color = paint(style.color, parent.color);
  delete style.color;
  node.inScript = parent.inScript || classes.includes('msupsub');
  node.scriptOffset = node.inScript ? style.top ?? parent.scriptOffset ?? 'script' : '';
  const border = paint(style['border-color'], node.color);
  const background = paint(style['background-color'], 'transparent');
  delete style['border-color'];
  delete style['background-color'];
  node.font = { ...(classes.includes('katex') ? roman : parent.font) };
  for (const cls of classes) Object.assign(node.font, fontRules.get(cls));
  const layout = classes.filter(cls => !neutralClasses.has(cls) && !fontRules.has(cls));
  if (name === 'svg') layout.push(attributes);
  if (name !== 'root' && name !== 'span') layout.push(name);
  if (Object.keys(style).length) layout.push(style);
  node.layout = layout;
  if (name === 'br') {
    node.layout = [];
    node.parts.push(' ');
  }
  const rule = classes.includes('katex-rule');
  const line = classes.some(cls => ['frac-line', 'overline-line', 'underline-line', 'katex-hline', 'katex-hdashline'].includes(cls));
  const hasBorder = rule ? parseFloat(style['border-right-width']) > 0 && parseFloat(style['border-top-width']) > 0
    : line ? parseFloat(style['border-bottom-width']) > 0 : parseFloat(style['border-width']) > 0;
  if (hasBorder && border !== 'transparent') {
    node.parts.push(['border', border]);
    // A bar sized to 100% only paints if the surrounding fraction or accent has width.
    node.relativeLine = line;
    node.ink = !line;
  }
  if (background !== 'transparent') {
    node.parts.push(['background', background]);
    // KaTeX color boxes have CSS padding and an explicit height. Other background-only
    // elements may have zero area and require a layout measurement.
    if (classes.includes('colorbox') && parseFloat(style.height) > 0) node.ink = true;
    else node.uncertain = true;
  }
  if (['path', 'line'].includes(name) && node.color !== 'transparent') {
    node.parts.push(['drawing', node.color, attributes]);
    node.ink = true;
  }
  if (classes.includes('mspace') && parseFloat(style['margin-right'])) node.parts.push(['space']);
  return node;
}

// Read the visual KaTeX HTML used by the exam. Neutral grouping spans and the parallel
// accessibility tree have no ink. Font classes, explicit glue, script positioning and drawn
// marks all contribute to the signature of a visible choice.
export function optionDisplay(text) {
  const clean = text.replace(/\p{Default_Ignorable_Code_Point}|(?![\t\n\r])\p{Cc}/gu, '');
  const root = { parts: [], color: 'foreground', font: {}, ink: false, uncertain: false };
  const stack = [root];
  // A different DOM wrapper does not by itself establish a discernible distinction.
  // Record the glyphs, their effective paint and font, explicit gaps and drawn geometry.
  const marks = [];
  const parser = new SaxesParser();
  parser.ENTITIES.nbsp = '\u00a0';
  parser.on('opentag', ({ name, attributes }) => {
    const node = visualNode(name, attributes, stack.at(-1));
    stack.push(node);
    for (const mark of node.parts) append(marks, typeof mark === 'string' ? mark : [mark, node.layout]);
  });
  parser.on('text', value => {
    const node = stack.at(-1);
    const glyphs = value.normalize('NFC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').replace(/\s+/gu, ' ');
    if (node.hidden || !glyphs) return;
    if (node.color === 'transparent') {
      node.invisibleGlyphs ||= Boolean(glyphs.trim());
      return;
    }
    const { 'font-family': family, 'font-style': style, 'font-weight': weight } = node.font;
    const font = family ? [family, style, weight].join('/') : '';
    const currencyOrNumber = font === 'KaTeX_Main/normal/normal' && /^[\d\s\p{Sc}.,%]+$/u.test(glyphs);
    const plain = node.color === 'foreground' && (!font || currencyOrNumber);
    append(node.parts, plain ? glyphs : ['glyph', font, node.color, glyphs]);
    append(marks, plain && !node.scriptOffset ? glyphs : ['glyph', font + '@' + node.scriptOffset, node.color, glyphs]);
    node.ink ||= Boolean(glyphs.trim());
  });
  parser.on('closetag', () => {
    const node = stack.pop();
    if (node.hidden) return;
    const parent = stack.at(-1);
    parent.ink ||= node.ink;
    parent.invisibleGlyphs ||= node.invisibleGlyphs;
    parent.relativeLine ||= node.relativeLine;
    parent.uncertain ||= node.uncertain || (node.layout.includes('mfrac') && node.relativeLine && !node.ink);
    if (!node.parts.length) return;
    if (node.layout.length) parent.parts.push([node.layout, node.parts]);
    else for (const part of node.parts) append(parent.parts, part);
  });
  parser.write('<root>' + renderLatex(clean).replaceAll('<br>', '<br/>') + '</root>').close();
  if (root.uncertain || (root.relativeLine && !root.ink) || (root.ink && root.invisibleGlyphs)) {
    throw new Error('Independent visual review required for the layout or painted area of this option.');
  }
  if (!root.ink) return { text: '', evidence: '[]' };
  const evidence = JSON.stringify(marks);
  if (root.parts.every(part => typeof part === 'string')) return { text: root.parts.join('').replace(/\s+/gu, ' ').trim(), evidence };
  return { structure: JSON.stringify(root.parts), evidence };
}
