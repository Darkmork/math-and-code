import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { inflateSync } from 'node:zlib';
import { decode as decodePng } from 'fast-png';
import katex from 'katex';
import MarkdownIt from 'markdown-it';
import { SaxesParser } from 'saxes';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { validateItem } from './paes-item-workflow.mjs';

const sections = {
  stem: 'Enunciado', data: 'Datos', options: 'Alternativas',
  correctKey: 'Clave', resolution: 'Solución', distractors: 'Distractores',
};
const sectionFields = Object.fromEntries(Object.entries(sections).map(([field, title]) => [title, field]));
const headingPattern = new RegExp('^## (' + Object.values(sections).join('|') + ')$', 'gm');
const reservedLine = new RegExp('^(\\\\*)(## (?:' + Object.values(sections).join('|') + ')|### [A-E])$', 'gm');
const axisLabels = { numeros: 'Números', algebra_y_funciones: 'Álgebra y funciones',
  geometria: 'Geometría', probabilidad_y_estadistica: 'Probabilidad y estadística' };
const skillLabels = { resolver_problemas: 'Resolver problemas', modelar: 'Modelar',
  representar: 'Representar', argumentar: 'Argumentar' };

function labels(item) {
  return {
    prueba_etiqueta: 'Competencia Matemática ' + (item.prueba === 'M1' ? '1' : '2'),
    eje_etiqueta: axisLabels[item.eje],
    habilidad_etiqueta: skillLabels[item.habilidad],
    dificultad_nivel: item.dificultad.nivel,
    dificultad_tipo: item.dificultad.tipo,
    dificultad_etiqueta: item.dificultad.etiqueta.replaceAll('_', ' ').replace(/^./u, c => c.toUpperCase()),
  };
}

function escapeHeadings(value) {
  return value.replace(reservedLine, line => '\\' + line);
}

function unescapeHeadings(value) {
  return value.replace(reservedLine, (line, prefix) => prefix ? line.slice(1) : line);
}

function entryField(field) {
  if (field === 'options') return 'text';
  if (field === 'distractors') return 'rationale';
}

function renderBody(field, value) {
  const property = entryField(field);
  if (!property) return escapeHeadings(value);
  return value.map(entry => '### ' + entry.key + '\n\n' + escapeHeadings(entry[property])).join('\n\n');
}

/** The Markdown body is the only stored copy of the question, alternatives and answer. */
export function renderItemNote(item) {
  const validation = validateItem(item, { requireReviewedDigest: true });
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  const metadata = Object.fromEntries(Object.entries(item).filter(([key]) => !Object.hasOwn(sections, key)));
  for (const field of ['options', 'distractors']) {
    const extras = {};
    for (const entry of item[field] ?? []) {
      const { key, [entryField(field)]: _content, ...attributes } = entry;
      if (Object.keys(attributes).length) extras[key] = attributes;
    }
    if (Object.keys(extras).length) metadata[field + '_metadata'] = extras;
  }
  const yaml = stringifyYaml({ ...metadata, ...labels(item) }, {
    sortMapEntries: true, lineWidth: 0, aliasDuplicateObjects: false,
  });
  const blocks = Object.entries(sections).filter(([field]) => item[field] !== undefined)
    .map(([field, title]) => '## ' + title + '\n\n' + renderBody(field, item[field]));
  return '---\n' + yaml + '---\n' + (blocks.length ? '\n' + blocks.join('\n\n') + '\n' : '');
}

// Remove only the structural blank lines the renderer adds. Authored whitespace survives.
function headingBlocks(body, pattern) {
  if (body === '') return [];
  const matches = [...body.matchAll(pattern)];
  if (!matches.length || matches[0].index !== 0) throw new Error('Expected a canonical Markdown section heading.');
  return matches.map((match, index) => {
    const next = matches[index + 1];
    let content = body.slice(match.index + match[0].length, next?.index ?? body.length);
    if (next) content = content.replace(/\n\n?$/u, '');
    return [match[1], content.replace(/^\n\n?/u, '')];
  });
}

function parseBody(field, body) {
  const property = entryField(field);
  if (!property) return unescapeHeadings(body);
  return headingBlocks(body, /^### ([A-E])$/gm)
    .map(([key, value]) => ({ key, [property]: unescapeHeadings(value) }));
}

function parseRecord(markdown) {
  const normalized = markdown.replaceAll('\r\n', '\n');
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(normalized);
  if (!match) throw new Error('Expected YAML frontmatter for the canonical PAES note.');
  const item = parseYaml(match[1], { maxAliasCount: 0 });
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Expected item metadata in YAML.');
  if (Object.keys(sections).some(field => Object.hasOwn(item, field))) throw new Error('Put question and answer fields in the Markdown body.');
  const body = normalized.slice(match[0].length).replace(/^\n/u, '').replace(/\n$/u, '');
  for (const [title, value] of headingBlocks(body, headingPattern)) {
    const field = sectionFields[title];
    if (Object.hasOwn(item, field)) throw new Error('Duplicate Markdown heading: ' + title);
    item[field] = parseBody(field, value);
    const property = entryField(field);
    const metadataKey = field + '_metadata';
    if (property && Object.hasOwn(item, metadataKey)) {
      for (const [key, extra] of Object.entries(item[metadataKey])) {
        const index = item[field].findIndex(entry => entry.key === key);
        if (index < 0 || !extra || typeof extra !== 'object' || Array.isArray(extra)
          || Object.hasOwn(extra, 'key') || Object.hasOwn(extra, property)) throw new Error('Invalid ' + metadataKey);
        item[field][index] = { ...extra, ...item[field][index] };
      }
      delete item[metadataKey];
    }
  }
  const validation = validateItem(item, { requireReviewedDigest: true });
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  for (const [key, label] of Object.entries(labels(item))) {
    if (item[key] !== undefined && item[key] !== label) throw new Error('Update ' + key + ' to match the normalized property.');
    delete item[key];
  }
  return { item, body };
}

const markdownParser = new MarkdownIt({ html: true });
// Keep CommonMark's source spans for stripping definition labels, destinations and titles from student text.
markdownParser.core.ruler.disable('strip_references');
// Keep every link visible to the portable-path check, including non-Web URI schemes.
markdownParser.validateLink = () => true;

function checkRelativePath(path) {
  // eslint-disable-next-line no-control-regex -- Control characters cannot name portable files.
  if (!path || path !== path.trim() || /[\\:#?%\u0000-\u001f]/u.test(path) || posix.isAbsolute(path)
    || path.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Use a relative path inside the item folder: ' + path);
  }
}

function checkTarget(target, assets) {
  if (target.startsWith('#')) return;
  const path = decodeURIComponent(target).split('#')[0].replace(/^\.\//u, '');
  checkRelativePath(path);
  if (!assets.has(path)) throw new Error('Link requires an undeclared local asset: ' + path);
}

// Inline rules run only at a Markdown token boundary. Code, link destinations,
// link titles and fenced bodies are consumed by their own Markdown rules.
function obsidianTarget(state, silent) {
  if (!state.src.startsWith('[[', state.pos) && !state.src.startsWith('![[', state.pos)) return false;
  const match = /^!?\[\[([^\]\n]+)\]\]/u.exec(state.src.slice(state.pos, state.posMax));
  if (!match) return false;
  if (!silent) state.push('obsidian_target', '', 0).content = match[1].split('|')[0];
  state.pos += match[0].length;
  return true;
}

const literalParser = new MarkdownIt({ html: true });
literalParser.validateLink = markdownParser.validateLink;
literalParser.inline.ruler.before('link', 'obsidian_target', obsidianTarget);
markdownParser.inline.ruler.before('link', 'obsidian_target', obsidianTarget);

// Parse each definition with CommonMark's reference rule, including nested
// and multiline definitions. A fresh table exposes even the later duplicates.
// Capture physical table bounds while the block parser still knows the offsets of nested
// containers. Its public row tokens otherwise drop surplus cells and pad short rows.
literalParser.block.ruler.enableOnly('table');
const [readTable] = literalParser.block.ruler.getRules('');
markdownParser.block.ruler.at('table', (state, start, end, silent) => {
  const before = state.tokens.length;
  const matched = readTable(state, start, end, silent);
  if (matched && !silent) {
    for (const token of state.tokens.slice(before)) {
      if (token.type !== 'tr_open') continue;
      const line = token.map[0];
      const offset = state.bMarks[line] + state.tShift[line];
      const content = state.src.slice(offset, state.eMarks[line]).trim();
      const cells = content.split(/(?<!\\)\|/u);
      if (cells[0] === '') cells.shift();
      if (cells.at(-1) === '') cells.pop();
      token.meta = { offset, columns: cells.length };
    }
  }
  return matched;
}, { alt: ['paragraph', 'reference'] });

literalParser.block.ruler.enableOnly('reference');
const [readReference] = literalParser.block.ruler.getRules('');
function normalizedDestination(href) {
  // Reserved URI characters retain their role (e.g. a literal # versus %23).
  // Keep ./ unless a relative path segment follows. ./#a targets the directory.
  return decodeURI(href).replace(/^\.\/(?=[^/:?#]+(?:[/?#]|$))/u, '');
}
markdownParser.block.ruler.at('reference', (state, start, end, silent) => {
  if (state.src[state.bMarks[start] + state.tShift[start]] !== '[') return false;
  if (silent) return readReference(state, start, end, true);
  const references = state.env.references;
  const definition = Object.create(null);
  state.env.references = definition;
  const matched = readReference(state, start, end, false);
  state.env.references = references;
  if (matched) {
    const token = state.tokens.at(-1);
    token.meta.sourceRanges = [];
    for (let line = start; line < token.map[1]; line++) {
      token.meta.sourceRanges.push([state.bMarks[line] + state.tShift[line], state.eMarks[line]]);
    }
    const label = token.meta.label;
    const previous = references[label];
    if (previous && normalizedDestination(previous.href) !== normalizedDestination(definition[label].href)) {
      throw new Error('Conflicting destinations for reference: ' + label);
    }
    references[label] ??= definition[label];
  }
  return matched;
});

markdownParser.block.ruler.before('fence', 'paes_display_math', (state, start, end, silent) => {
  const line = i => state.src.slice(state.bMarks[i] + state.tShift[i], state.eMarks[i]).trimEnd();
  if (line(start) !== '$$') return false;
  let close = start + 1;
  while (close < end && line(close) !== '$$') close++;
  if (close === end) return false;
  if (!silent) {
    const token = state.push('paes_math', '', 0);
    token.content = state.getLines(start + 1, close, state.blkIndent, false);
    token.markup = '$$';
    state.line = close + 1;
  }
  return true;
}, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });

function texEscapeEnd(source, pos, end) {
  if (!source.startsWith('\\verb', pos)) return pos + 2;
  let marker = pos + 5;
  if (source[marker] === '*') marker++;
  if (marker >= end || /[A-Za-z\s]/u.test(source[marker])) return pos + 2;
  for (let i = marker + 1; i < end && source[i] !== '\n'; i++) {
    if (source[i] === source[marker]) return i + 1;
  }
  return pos + 2; // KaTeX diagnoses an unfinished verbatim command.
}

function crossesLiteral(state, starts, close) {
  const cursor = new literalParser.inline.State(state.src, literalParser, state.env, []);
  cursor.posMax = state.posMax;
  return starts.some(start => {
    cursor.pos = start;
    literalParser.inline.skipToken(cursor);
    return cursor.pos > close;
  });
}

// Scan TeX first. Markdown cannot advance the cursor inside an expression.
// At its proposed end, an unpaired quote or bracket may have opened a
// Markdown literal containing that dollar (e.g. an incomplete formula
// followed by a code sample). Such a dollar cannot terminate the formula.
function mathClose(state, start, delimiter) {
  const { src, posMax } = state;
  const literalStarts = [];
  let quote;
  let depth = 0;
  for (let pos = start; pos < posMax;) {
    const char = src[pos];
    if (char === '\\') {
      pos = texEscapeEnd(src, pos, posMax);
      continue;
    }
    if (char === '{') depth++;
    if (char === '}' && depth) depth--;
    if (!depth && char === '[') literalStarts.push(pos);
    if (!depth && char === '`') {
      const opening = pos;
      while (pos < posMax && src[pos] === '`') pos++;
      quote ??= { end: "'".repeat(pos - opening), firstLiteral: literalStarts.length };
      literalStarts.push(opening);
      continue;
    }
    if (!depth && char === "'" && quote && src.startsWith(quote.end, pos)) {
      pos += quote.end.length;
      literalStarts.length = quote.firstLiteral;
      quote = undefined;
      continue;
    }
    if (!depth && char === '$') {
      if (pos === start || !src.startsWith(delimiter, pos) || src[pos + delimiter.length] === '$') return -1;
      return literalStarts.length && crossesLiteral(state, literalStarts, pos) ? -1 : pos;
    }
    pos++;
  }
  return -1;
}

markdownParser.inline.ruler.before('escape', 'paes_math', (state, silent) => {
  if (state.src[state.pos] !== '$') return false;
  const delimiter = state.src.startsWith('$$', state.pos) ? '$$' : '$';
  const start = state.pos + delimiter.length;
  const close = mathClose(state, start, delimiter);
  if (close < 0) {
    if (silent) return false;
    throw new Error('Unclosed or mismatched math delimiter.');
  }
  if (!silent) {
    const token = state.push('paes_math', '', 0);
    token.markup = delimiter;
    token.content = state.src.slice(start, close);
  }
  state.pos = close + delimiter.length;
  return true;
});

function validateMath(token) {
  const display = token.markup === '$$';
  if (!token.content.trim() || (!display && token.content.includes('\n'))) throw new Error('Invalid inline math delimiters.');
  try {
    katex.renderToString(token.content, { displayMode: display, throwOnError: true, strict: 'ignore',
      trust() { throw new Error('Math requires a URL or HTML command.'); } });
  } catch (error) {
    throw new Error('Invalid LaTeX: ' + error.message, { cause: error });
  }
}

function checkTokens(tokens, assets) {
  for (const token of tokens) {
    if (token.type === 'fence') {
      // Inputs end with a newline. A closed fence spans the content lines
      // plus both marker lines, including inside block quotes and lists.
      const contentLines = token.content.split('\n').length - 1;
      if (token.map[1] - token.map[0] !== contentLines + 2) throw new Error('Unclosed code fence in a canonical field.');
      if (/^(query|dataview|dataviewjs)(?:\s|$)/iu.test(token.info.trim())) {
        throw new Error('Replace the vault query with its materialized results.');
      }
    }
    if (token.type === 'link_open') checkTarget(token.attrGet('href'), assets);
    if (token.type === 'image') checkTarget(token.attrGet('src'), assets);
    if (token.type === 'obsidian_target') checkTarget(token.content, assets);
    if (token.type === 'paes_math') validateMath(token);
    if (token.type === 'text' && /\b(?:https?|file|ftp):\/\/|\bwww\./iu.test(token.content)) {
      throw new Error('Remote solving dependency in the Markdown body.');
    }
    if (token.type.startsWith('html_')) throw new Error('Use portable Markdown for content and figures instead of embedded HTML.');
    if (token.children) checkTokens(token.children, assets);
  }
}

function checkBody(body, item, assets) {
  const values = [item.stem, item.data, item.correctKey, item.resolution, ...(item.options ?? []).map(option => option.text),
    ...(item.distractors ?? []).map(entry => entry.rationale)].filter(value => value !== undefined);
  // References apply to the whole note. Block boundaries, including code fences
  // and display math, stay within the authored question, option or answer field.
  const environment = { references: Object.create(null) };
  const completeNote = markdownParser.parse(body + '\n', environment);
  for (const value of values) checkTokens(markdownParser.parse(value + '\n', environment), assets);
  checkTokens(completeNote, assets);
  return environment;
}

const svgElements = new Set(('svg g defs title desc symbol use path rect circle ellipse line polyline polygon ' +
  'text tspan textPath marker pattern clipPath mask linearGradient radialGradient stop style').split(' '));

function checkSvgCss(css) {
  // Permit local paint servers, gradients and clip paths. Imports, escapes and other
  // CSS functions can introduce hidden network loads into a copied SVG.
  const simple = css.replace(/url\(\s*(['"]?)#[\w.:-]+\1\s*\)/giu, '');
  if (/[\\@]|\/\*|(?:url|image|image-set|src)\s*\(|(?:https?|file|data):/iu.test(simple)) {
    throw new Error('SVG requires external or unsupported CSS.');
  }
}

function checkSvg(bytes) {
  const parser = new SaxesParser({ xmlns: true });
  let isRoot = true;
  let inStyle = false;
  parser.on('doctype', () => { throw new Error('SVG must be self-contained.'); });
  parser.on('processinginstruction', () => { throw new Error('SVG cannot depend on a processing instruction.'); });
  parser.on('opentag', tag => {
    if ((isRoot && tag.local !== 'svg') || tag.uri !== 'http://www.w3.org/2000/svg' || !svgElements.has(tag.local)) {
      throw new Error('Unsupported element in portable SVG: ' + tag.name);
    }
    isRoot = false;
    inStyle = tag.local === 'style';
    for (const attribute of Object.values(tag.attributes)) {
      if (attribute.uri === 'http://www.w3.org/2000/xmlns/') continue;
      if (/^on/iu.test(attribute.local) || attribute.name === 'xml:base'
          || (attribute.local === 'href' && !/^#[\w.:-]+$/u.test(attribute.value))) {
        throw new Error('SVG contains an active or external reference.');
      }
      checkSvgCss(attribute.value);
    }
  });
  parser.on('closetag', tag => { if (tag.local === 'style') inStyle = false; });
  parser.on('text', value => { if (inStyle) checkSvgCss(value); });
  parser.on('cdata', value => { if (inStyle) checkSvgCss(value); });
  parser.write(bytes.toString('utf8')).close();
}

function checkPngScanlines(bytes, chunks) {
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const depth = bytes[24];
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[bytes[25]];
  if (bytes[28] !== 0) throw new Error('Unsupported interlaced PNG: use a non-interlaced figure.');
  if (!width || !height || !channels) throw new Error('Invalid PNG image header.');
  // Every non-interlaced row starts with one filter byte; sub-byte samples
  // are padded to the next byte independently on each row.
  const expected = height * (1 + Math.ceil(width * channels * depth / 8));
  const compressed = Buffer.concat(chunks);
  const { buffer, engine } = inflateSync(compressed, { info: true, maxOutputLength: expected });
  if (buffer.length !== expected || engine.bytesWritten !== compressed.length) throw new Error('Invalid PNG scanline length or zlib trailer.');
}

function checkPng(bytes) {
  // The image decoder reads until its first IEND. Also require the standard chunk
  // ordering and verify that all supplied bytes belong to this one PNG.
  let offset = 8;
  let previousType;
  const chunks = [];
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if ((offset === 8) !== (type === 'IHDR')) throw new Error('Invalid PNG header order.');
    if (type === 'IHDR' && length !== 13) throw new Error('Invalid PNG header length.');
    const dataStart = offset + 8;
    offset += length + 12;
    if (offset > bytes.length) throw new Error('Truncated PNG chunk.');
    if (type === 'IDAT') {
      if (chunks.length && previousType !== 'IDAT') throw new Error('PNG image data must be consecutive.');
      chunks.push(bytes.subarray(dataStart, dataStart + length));
    }
    if (type === 'IEND') {
      if (!chunks.length || length !== 0 || offset !== bytes.length) throw new Error('Invalid PNG end or missing image data.');
      try {
        checkPngScanlines(bytes, chunks);
        decodePng(bytes, { checkCrc: true });
      } catch (error) { throw new Error('Invalid PNG image data: ' + error.message, { cause: error }); }
      return;
    }
    previousType = type;
  }
  throw new Error('Missing PNG end chunk.');
}

function readAsset(root, asset) {
  checkRelativePath(asset.path);
  const actual = realpathSync(join(root, asset.path));
  const fromRoot = relative(root, actual);
  if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith('..' + sep)) throw new Error('Asset resolves outside the item folder.');
  if (!statSync(actual).isFile()) throw new Error('Expected a regular asset file: ' + asset.path);
  const bytes = readFileSync(actual);
  return verifyAssetBytes(asset, bytes);
}

function verifyAssetBytes(asset, bytes) {
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (asset.sha256 && asset.sha256 !== sha256) throw new Error('Asset SHA256 differs from the declared digest: ' + asset.path);
  switch (extname(asset.path).toLowerCase()) {
    case '.svg': checkSvg(bytes); break;
    case '.png': checkPng(bytes); break;
    default: throw new Error('Use an SVG or PNG for a portable figure.');
  }
  return { path: asset.path, base64: bytes.toString('base64'), sha256 };
}

function locateNote(input) {
  const path = resolve(input);
  const info = lstatSync(path);
  if (info.isSymbolicLink()) throw new Error('A symlink cannot identify a canonical item note or folder.');
  const root = realpathSync(info.isDirectory() ? path : dirname(path));
  const notes = readdirSync(root).filter(name => extname(name).toLowerCase() === '.md');
  if (notes.length !== 1 || (!info.isDirectory() && notes[0] !== basename(path))) {
    throw new Error('An item folder must contain exactly one Markdown note.');
  }
  const filename = join(root, notes[0]);
  if (!lstatSync(filename).isFile()) throw new Error('Expected a regular Markdown note, not a symlink.');
  return { root, filename };
}

// Token boundaries distinguish real figures from code, math and escaped syntax. Keep authored
// link labels in place so Markdown container prefixes survive even when a label spans lines.
function inlineMediaEdits(source, environment, replace) {
  const state = new markdownParser.inline.State(source, markdownParser, environment, []);
  const edits = [];
  while (state.pos < state.posMax) {
    const start = state.pos;
    markdownParser.inline.skipToken(state);
    const literal = source.slice(start, state.pos);
    if (!/^[![<]/u.test(literal)) continue;
    const tokens = [];
    markdownParser.inline.parse(literal, markdownParser, environment, tokens);
    const first = tokens[0];
    if (first?.type === 'obsidian_target') {
      const target = first.content;
      const alias = literal.slice(literal.indexOf('[[') + 2, -2).split('|')[1];
      const dimensions = literal.startsWith('![[') && !target.startsWith('#') && /^\d+(?:x\d+)?$/u.test(alias);
      const label = dimensions ? undefined : alias ?? (target.startsWith('#') ? target.slice(1) : undefined);
      edits.push({ start, end: state.pos, text: replace(target, label) });
      continue;
    }
    if (first?.type !== 'image' && first?.type !== 'link_open') continue;
    const image = first.type === 'image';
    const target = first.attrGet(image ? 'src' : 'href');
    const opening = image ? 1 : 0;
    const cursor = new markdownParser.inline.State(literal, markdownParser, environment, []);
    const closing = markdownParser.helpers.parseLinkLabel(cursor, opening);
    if (closing < 0) {
      edits.push({ start, end: state.pos, text: replace(target, '') });
      continue;
    }
    const label = literal.slice(opening + 1, closing);
    const nested = inlineMediaEdits(label, environment, image ? (_target, text) => text || '' : replace);
    let displayed = label;
    for (const edit of nested.toReversed()) displayed = displayed.slice(0, edit.start) + edit.text + displayed.slice(edit.end);
    const replacement = replace(target, displayed);
    if (replacement !== displayed) {
      edits.push({ start, end: state.pos, text: replacement });
      continue;
    }
    const labelStart = start + opening + 1;
    edits.push({ start, end: labelStart, text: '' });
    for (const edit of nested) edits.push({ start: labelStart + edit.start, end: labelStart + edit.end, text: edit.text });
    edits.push({ start: start + closing, end: state.pos, text: '' });
  }
  return edits;
}

function readPortableRecord(markdown, loadAsset) {
  const { item, body } = parseRecord(markdown);
  const assetsByPath = new Map();
  for (const asset of item.assets ?? []) {
    checkRelativePath(asset.path);
    if (assetsByPath.has(asset.path)) throw new Error('Duplicate asset path: ' + asset.path);
    assetsByPath.set(asset.path, asset);
  }
  const environment = checkBody(body, item, assetsByPath);
  const assets = [...assetsByPath.keys()].sort().map(path => loadAsset(assetsByPath.get(path)));
  return { item, assets,
    parseField: value => markdownParser.parse(value, environment),
    inlineMediaEdits: (value, replace) => inlineMediaEdits(value, environment, replace),
  };
}

/** Verify the canonical note, its reviewed content binding and its local figure bytes. */
export function parseItemNote(markdown, itemDirectory) {
  if (typeof itemDirectory !== 'string' || !itemDirectory) throw new Error('Provide the item directory.');
  return readPortableRecord(markdown, asset => readAsset(realpathSync(itemDirectory), asset)).item;
}

/** An in-memory, JSON-safe copy of the complete private item. No writes to the source vault. */
export function exportPortableItem(itemDirectory) {
  const { root, filename } = locateNote(itemDirectory);
  const markdown = readFileSync(filename, 'utf8');
  const { item, assets } = readPortableRecord(markdown, asset => readAsset(root, asset));
  return { item, note: { path: basename(filename), markdown }, assets, sha256: portableDigest(markdown, assets) };
}

function portableDigest(markdown, assets) {
  // SHA-256 of an unambiguous manifest of the source bytes and ordered asset names/digests.
  const noteDigest = createHash('sha256').update(markdown).digest('hex');
  const manifest = [noteDigest, assets.map(({ path, sha256 }) => [path, sha256])];
  return createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
}

/** Verify a JSON portable export without trusting its parsed fields or hydrated figure bytes. */
export function verifyPortableExport(bundle) {
  const markdown = bundle.note.markdown;
  const byPath = new Map(bundle.assets.map(asset => [asset.path, asset]));
  if (bundle.sha256 !== portableDigest(markdown, bundle.assets)) throw new Error('Portable note digest mismatch.');
  const verified = readPortableRecord(markdown, asset => {
    const copy = byPath.get(asset.path);
    if (!copy) throw new Error('Missing portable asset: ' + asset.path);
    return verifyAssetBytes(asset, Buffer.from(copy.base64, 'base64'));
  });
  if (!isDeepStrictEqual(verified.item, bundle.item) || !isDeepStrictEqual(verified.assets, bundle.assets)) {
    throw new Error('Portable bundle differs from the canonical note or assets.');
  }
  return verified;
}

/** @returns {{ valid: boolean, errors: string[] }} */
export function validatePortableItem(itemDirectory) {
  try {
    exportPortableItem(itemDirectory);
    return { valid: true, errors: [] };
  } catch (error) {
    return { valid: false, errors: [error.message] };
  }
}
