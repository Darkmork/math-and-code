import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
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
  return item;
}

const markdownParser = new MarkdownIt({ html: true });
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

function checkTokens(tokens, assets) {
  for (const token of tokens) {
    if (token.type === 'fence' && /^(query|dataview|dataviewjs)(?:\s|$)/iu.test(token.info.trim())) {
      throw new Error('Replace the vault query with its materialized results.');
    }
    if (token.type === 'link_open') checkTarget(token.attrGet('href'), assets);
    if (token.type === 'image') checkTarget(token.attrGet('src'), assets);
    if (token.type.startsWith('html_')) throw new Error('Use portable Markdown for content and figures instead of embedded HTML.');
    if (token.children) checkTokens(token.children, assets);
  }
}

// Replace each independently validated expression with an inert text character.
function markdownOutsideMath(value) {
  let open;
  let previousEnd = 0;
  const parts = [];
  for (const match of value.matchAll(/(\\*)(\$+)/gu)) {
    const dollars = match[2].slice(match[1].length % 2);
    if (!dollars) continue;
    const end = match.index + match[0].length;
    if (dollars.length > 2 || (open && open.delimiter !== dollars)) throw new Error('Mismatched math delimiters.');
    if (!open) {
      parts.push(value.slice(previousEnd, end - dollars.length));
      open = { delimiter: dollars, start: end };
      continue;
    }
    const expression = value.slice(open.start, end - dollars.length);
    if (!expression.trim() || (dollars === '$' && expression.includes('\n'))) throw new Error('Invalid inline math delimiters.');
    try {
      katex.renderToString(expression, { displayMode: dollars === '$$', throwOnError: true, strict: 'ignore',
        trust() { throw new Error('Math requires a URL or HTML command.'); } });
    } catch (error) {
      throw new Error('Invalid LaTeX: ' + error.message, { cause: error });
    }
    parts.push('×');
    previousEnd = end;
    open = undefined;
  }
  if (open) throw new Error('Unclosed math delimiter.');
  parts.push(value.slice(previousEnd));
  return parts.join('');
}

function checkBody(item, assets) {
  const values = [item.stem, item.data, item.resolution, ...(item.options ?? []).map(option => option.text),
    ...(item.distractors ?? []).map(entry => entry.rationale)];
  const prose = values.filter(value => value !== undefined).map(markdownOutsideMath);
  for (const value of prose) {
    for (const match of value.matchAll(/!?\[\[([^\]\n]+)\]\]/gu)) checkTarget(match[1].split('|')[0], assets);
    if (/\b(?:https?|file|ftp):\/\/|\bwww\./iu.test(value)) throw new Error('Remote solving dependency in the Markdown body.');
  }
  checkTokens(markdownParser.parse(prose.join('\n\n'), {}), assets);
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

function checkPng(bytes) {
  // The image decoder reads until its first IEND. Also require the standard chunk
  // ordering and verify that all supplied bytes belong to this one PNG.
  let offset = 8;
  let previousType;
  let hasData = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if ((offset === 8) !== (type === 'IHDR')) throw new Error('Invalid PNG header order.');
    offset += length + 12;
    if (offset > bytes.length) throw new Error('Truncated PNG chunk.');
    if (type === 'IDAT') {
      if (hasData && previousType !== 'IDAT') throw new Error('PNG image data must be consecutive.');
      hasData = true;
    }
    if (type === 'IEND') {
      if (!hasData || length !== 0 || offset !== bytes.length) throw new Error('Invalid PNG end or missing image data.');
      try { decodePng(bytes, { checkCrc: true }); }
      catch (error) { throw new Error('Invalid PNG image data: ' + error.message, { cause: error }); }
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

function readPortableRecord(markdown, itemDirectory) {
  if (typeof itemDirectory !== 'string' || !itemDirectory) throw new Error('Provide the item directory.');
  const item = parseRecord(markdown);
  const assetsByPath = new Map();
  for (const asset of item.assets ?? []) {
    checkRelativePath(asset.path);
    if (assetsByPath.has(asset.path)) throw new Error('Duplicate asset path: ' + asset.path);
    assetsByPath.set(asset.path, asset);
  }
  checkBody(item, assetsByPath);
  const assets = [...assetsByPath.keys()].sort().map(path => readAsset(realpathSync(itemDirectory), assetsByPath.get(path)));
  return { item, assets };
}

/** Verify the canonical note, its reviewed content binding and its local figure bytes. */
export function parseItemNote(markdown, itemDirectory) {
  return readPortableRecord(markdown, itemDirectory).item;
}

/** An in-memory, JSON-safe copy of the complete private item. No writes to the source vault. */
export function exportPortableItem(itemDirectory) {
  const { root, filename } = locateNote(itemDirectory);
  const markdown = readFileSync(filename, 'utf8');
  const { item, assets } = readPortableRecord(markdown, root);

  // SHA-256 of an unambiguous manifest of the source bytes and ordered asset names/digests.
  const noteDigest = createHash('sha256').update(markdown).digest('hex');
  const manifest = [noteDigest, assets.map(({ path, sha256 }) => [path, sha256])];
  const sha256 = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  return { item, note: { path: basename(filename), markdown }, assets, sha256 };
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
