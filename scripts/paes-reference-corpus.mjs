import { createHash } from 'node:crypto';
import { constants, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';

const hash = value => createHash('sha256').update(value).digest('hex');
const optionA = /^\s*(?:[-*]\s+)?A[).][ \t]*/mu;
const heading = /^#{1,4}[ \t]+Pregunta[ \t]+(\d+)[ \t]*$/gimu;

function extractQuestion(itemId, body) {
  const boundary = optionA.exec(body);
  if (!boundary) return;
  const prompt = body.slice(0, boundary.index)
    .replace(/^\s*\*+\s*\(?Pregunta piloto\.?\)?\s*\*+\s*$/gimu, '')
    .replace(/!\[\[[^\]]+\]\]/gu, '')
    .replace(/!\[([^\]]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/gu, '$1')
    .trim();
  const [rawStem, rawData] = prompt.split(/^#{2,4}\s+Datos[ \t]*$/imu);
  const stem = rawStem.replace(/^#{2,4}\s+Enunciado[ \t]*$/imu, '').trim();
  if (!stem || !/[\p{L}\p{N}]/u.test(stem)) return;
  return { itemId, version: 1, stem, ...(rawData?.trim() ? { data: rawData.trim() } : {}) };
}

function fromNote(markdown, path) {
  const source = markdown.replace(/^\uFEFF/u, '').replaceAll('\r\n', '\n');
  const front = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(source);
  if (!front || !/^tipo:[ \t]*["']?(?:M[12]|miniensayo)["']?[ \t]*$/mu.test(front[1])) return [];
  let meta;
  try {
    meta = parse(front[1], { maxAliasCount: 0, logLevel: 'silent' });
  } catch {
    throw new Error('Metadatos ilegibles en una nota legada reconocida.');
  }
  const body = source.slice(front[0].length);
  if (meta.tipo === 'miniensayo' && ['M1', 'M2'].includes(meta.prueba)) {
    const group = hash(path.normalize('NFC')).slice(0, 24);
    const sections = [...body.matchAll(heading)];
    return sections.map((section, index) => extractQuestion(
      `legacy-${meta.prueba}-mini-${group}-P${Number(section[1])}`,
      body.slice(section.index + section[0].length, sections[index + 1]?.index),
    )).filter(Boolean);
  }

  const title = /^\s*#\s+Ensayo\s+(\d+)\s*[–—-]\s*Pregunta\s+(\d+)[ \t]*$/imu.exec(body);
  if (!['M1', 'M2'].includes(meta.tipo) || !title
    || Number(title[1]) !== meta.ensayo || Number(title[2]) !== meta.pregunta) return [];
  const result = extractQuestion(`legacy-${meta.tipo}-E${meta.ensayo}-P${meta.pregunta}`, body.slice(title.index + title[0].length));
  return result ? [result] : [];
}

export function collectReferences(vault) {
  const root = realpathSync(vault);
  const ids = new Set(), texts = new Set(), references = [];
  const counts = { markdown: 0, recognized: 0, duplicateIds: 0, duplicateTexts: 0 };
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name))) {
      if (entry.name.startsWith('.')) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
      counts.markdown++;
      for (const item of fromNote(readFileSync(path, { encoding: 'utf8', flag: constants.O_RDONLY | constants.O_NOFOLLOW }), relative(root, path))) {
        counts.recognized++;
        const text = hash(JSON.stringify([item.stem, item.data ?? ''].map(
          part => part.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim(),
        )));
        if (ids.has(item.itemId)) counts.duplicateIds++;
        else if (texts.has(text)) counts.duplicateTexts++;
        else {
          references.push(item);
          texts.add(text);
        }
        ids.add(item.itemId);
      }
    }
  }
  walk(root);
  return { references, counts };
}

function run(args) {
  const { values } = parseArgs({ args, options: { vault: { type: 'string' }, output: { type: 'string' } } });
  if (!values.vault || !values.output) throw new Error('Indique --vault y --output.');
  const root = realpathSync(values.vault);
  const destination = resolve(values.output);
  // Pin the actual parent directory for exclusive creation, including through aliased paths.
  process.chdir(realpathSync(dirname(destination)));
  const offset = relative(root, realpathSync('.'));
  if (offset !== '..' && !offset.startsWith('..' + sep) && !isAbsolute(offset)) throw new Error('La salida debe quedar fuera de la bóveda.');
  const { references, counts } = collectReferences(root);
  if (!references.length) throw new Error('No se encontraron preguntas reconocibles.');
  writeFileSync(basename(destination), JSON.stringify(references) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ ...counts, references: references.length }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { run(process.argv.slice(2)); }
  catch (error) {
    console.error(error.code ?? error.message);
    process.exitCode = 1;
  }
}
