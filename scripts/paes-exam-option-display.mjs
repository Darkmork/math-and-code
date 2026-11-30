import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import colors from 'color-name';
import { SaxesParser } from 'saxes';
import { renderLatex } from '../src/utils/latex.ts';

const neutralClasses = new Set('katex katex-display katex-html katex-base mord mopen mclose mbin mrel mpunct minner text'.split(' '));
const invisibleCharacters = /[\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]|(?![\t\n\r])\p{Cc}/gu;

// Read the font families and relative font sizes used by the exam renderer.
const fontRules = new Map();
const sizeRules = new Map();
const katexCss = new URL(import.meta.resolve('katex/dist/katex.css'));
postcss.parse(readFileSync(katexCss, 'utf8')).walkRules(rule => {
  const font = {};
  rule.walkDecls(/^font-(family|style|weight)$/u, ({ prop, value }) => { font[prop] = value; });
  for (const selector of rule.selectors) {
    const cls = /^\.katex \.([\w-]+)$/u.exec(selector)?.[1];
    if (cls && Object.keys(font).length) fontRules.set(cls, { ...fontRules.get(cls), ...font });
    const sizing = /^\.katex \.katex-sizing\.(reset-size\d+)\.(size\d+)$/u.exec(selector);
    if (sizing) rule.walkDecls('font-size', ({ value }) => sizeRules.set(sizing[1] + '.' + sizing[2], parseFloat(value)));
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
  else if (last?.[0] === 'space' && value[0] === 'space') {
    const total = last[1] + value[1];
    if (total) parts[parts.length - 1] = ['space', total];
    else parts.pop();
  } else if (last?.[0] === 'glyph' && value[0] === 'glyph' && last[1] === value[1] && last[2] === value[2]) last[3] += value[3];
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
  node.backdrop = parent.backdrop;
  node.vlist = classes.includes('vlist') ? node : parent.vlist;
  node.inScript = parent.inScript || classes.includes('msupsub');
  node.scriptOffset = node.inScript ? style.top ?? parent.scriptOffset ?? 'script' : '';
  const border = paint(style['border-color'], node.color);
  const backgroundColor = style['background-color']?.toLowerCase();
  let background = 'transparent';
  if (backgroundColor === 'inherit') background = parent.background;
  else if (backgroundColor && !['unset', 'initial'].includes(backgroundColor)) background = paint(backgroundColor, node.color);
  node.background = background;
  delete style['border-color'];
  delete style['background-color'];
  node.font = { ...(classes.includes('katex') ? roman : parent.font) };
  for (const cls of classes) Object.assign(node.font, fontRules.get(cls));
  node.scale = parent.scale;
  if (classes.includes('katex-sizing')) {
    const reset = classes.find(cls => /^reset-size\d+$/u.test(cls));
    const target = classes.find(cls => /^size\d+$/u.test(cls));
    const size = sizeRules.get(reset + '.' + target);
    if (!size) throw new Error('Independent visual review required for an unknown KaTeX font size.');
    node.scale *= size;
  }
  const gap = classes.includes('mspace') && style['margin-right'];
  node.mayOverlap = classes.some(cls => ['llap', 'rlap', 'clap', 'katex-smash'].includes(cls)) || parseFloat(gap) < 0;
  if (gap) {
    // KaTeX serializes dimensions to four decimal places in em.
    if (!/^-?\d+(?:\.\d{1,4})?em$/u.test(gap)) throw new Error('Independent visual review required for spacing ' + gap + '.');
    const width = Math.round(node.scale * parseFloat(gap) * 10000);
    if (width) node.parts.push(['space', width]);
    delete style['margin-right'];
  }
  const layout = classes.filter(cls => !neutralClasses.has(cls) && !fontRules.has(cls) && !(gap && cls === 'mspace'));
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
    node.uncertain ||= uncertainContrast(border, background === 'transparent' ? node.backdrop : background);
    // A bar sized to 100% only paints if the surrounding fraction or accent has width.
    node.relativeLine = line;
    node.ink = !line;
  }
  if (background !== 'transparent') {
    node.backdrop = background;
    node.parts.push(['background', background]);
    // KaTeX paints the background in the first layer of a vlist, then the
    // foreground in a sibling layer. Nested boxes have their own vlist.
    if (classes.some(cls => cls === 'colorbox' || cls === 'fcolorbox') && node.vlist && parseFloat(style.height) > 0) {
      node.vlist.backdrop = background;
      node.ink = true;
    } else node.uncertain = true;
  }
  if (['path', 'line'].includes(name) && node.color !== 'transparent') {
    node.parts.push(['drawing', node.color, attributes]);
    node.uncertain ||= uncertainContrast(node.color, node.backdrop);
    node.ink = true;
  }
  return node;
}

function uncertainContrast(color, backdrop) {
  if (!backdrop) return false;
  // The inherited UI color and translucent backdrops depend on the exam theme.
  return color === 'foreground' || backdrop === 'foreground' || backdrop.length === 9 || color.slice(0, 7) === backdrop;
}

// Read the visual KaTeX HTML used by the exam. Neutral grouping spans and the parallel
// accessibility tree have no ink. Font classes, explicit glue, script positioning and drawn
// marks all contribute to the signature of a visible choice.
export function optionDisplay(text) {
  const clean = text.replace(invisibleCharacters, '');
  const root = { parts: [], color: 'foreground', background: 'transparent', font: {}, scale: 1, ink: false, uncertain: false };
  const stack = [root];
  // A different DOM wrapper does not by itself establish a discernible distinction.
  // Record the glyphs, their effective paint and font, explicit gaps and drawn geometry.
  const marks = [];
  let hasBackground = false;
  let mayOverlap = false;
  const parser = new SaxesParser();
  parser.ENTITIES.nbsp = '\u00a0';
  parser.on('opentag', ({ name, attributes }) => {
    const node = visualNode(name, attributes, stack.at(-1));
    stack.push(node);
    if (node.hidden) return;
    hasBackground ||= node.background !== 'transparent';
    mayOverlap ||= node.mayOverlap;
    for (const mark of node.parts) {
      append(marks, typeof mark === 'string' || mark[0] === 'space' ? mark : [mark, node.layout]);
    }
  });
  parser.on('text', value => {
    const node = stack.at(-1);
    const glyphs = value.normalize('NFC').replace(invisibleCharacters, '').replace(/\s+/gu, ' ');
    if (node.hidden || !glyphs) return;
    if (node.color === 'transparent') {
      node.invisibleGlyphs ||= Boolean(glyphs.trim());
      return;
    }
    if (glyphs.trim() && uncertainContrast(node.color, node.backdrop)) node.uncertain = true;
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
  if (root.uncertain || (hasBackground && mayOverlap) || (root.relativeLine && !root.ink) || (root.ink && root.invisibleGlyphs)) {
    throw new Error('Independent visual review required for the layout or painted area of this option.');
  }
  if (!root.ink) return { text: '', evidence: '[]' };
  // Independent rounding of KaTeX margins can introduce a 0.0001em discrepancy
  // between equal gaps (three thin spaces and a half em, for example). Keep
  // the full precision in the structure and compare paint evidence to 0.001em.
  const visibleMarks = [];
  for (const mark of marks) {
    if (mark[0] === 'space') {
      const width = Math.round(mark[1] / 10);
      if (width) visibleMarks.push(['space', width]);
    } else append(visibleMarks, mark);
  }
  const evidence = JSON.stringify(visibleMarks);
  if (root.parts.every(part => typeof part === 'string')) return { text: root.parts.join('').replace(/\s+/gu, ' ').trim(), evidence };
  return { structure: JSON.stringify(root.parts), evidence };
}
