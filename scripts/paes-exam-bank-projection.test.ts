import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { exportPortableItem, parseItemNote, renderItemNote } from './paes-obsidian-item.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import { projectExamRecords } from './paes-exam-bank-projection.mjs';

const templatePath = fileURLToPath(new URL('../paes-agents/templates/item.md', import.meta.url));
const template = parseItemNote(readFileSync(templatePath, 'utf8'), dirname(templatePath));
const folders: string[] = [];
const reviews = Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [role, {
  reviewer: role, verdict: 'pass', evidence: 'evidencia-privada-' + role,
}]));
const operator = { actor: 'coordinadora', at: '2026-11-30T12:00:00Z', reason: 'Registro editorial.' };

function approve(overrides = {}, independentReviews = reviews) {
  let item = { ...template, itemId: 'M1-ALG-0001', author: 'autora', ...overrides };
  for (const to of ['BRIEF', 'DRAFT', 'PARALLEL_REVIEW', 'PROVISIONALLY_CALIBRATED', 'APPROVED']) {
    if (to === 'PROVISIONALLY_CALIBRATED') item = { ...item, reviews: independentReviews };
    item = transitionItem(item, { ...operator, to });
  }
  return item;
}

function folder(item: typeof template, files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'paes-exam-'));
  folders.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  writeFileSync(join(root, 'item.md'), renderItemNote(item));
  return root;
}

afterEach(() => { for (const root of folders.splice(0)) rmSync(root, { recursive: true, force: true }); });

it('projects only approved versions into paired stable exam IDs and preserves the canonical export digest', () => {
  const approved = exportPortableItem(folder(approve()));
  const draft = exportPortableItem(folder({ ...template, stem: 'Calcula el área de un triángulo.', data: undefined }));
  const { publicRecords, privateRecords } = projectExamRecords([draft, approved]);
  expect(publicRecords).toHaveLength(1);
  expect(privateRecords).toHaveLength(1);
  expect(publicRecords[0]).toMatchObject({ sourceId: approved.item.itemId, version: 1, noteSha256: approved.sha256,
    bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
    text: approved.item.stem + '\n\n' + approved.item.data, options: { A: '$8+3t$', D: '$8-3t$' } });
  expect(privateRecords[0]).toMatchObject({ id: publicRecords[0].id, version: 1, noteSha256: approved.sha256,
    correctKey: 'A', resolution: approved.item.resolution, distractors: { B: approved.item.distractors[0].rationale } });
  expect(projectExamRecords([approved])).toEqual({ publicRecords, privateRecords });
});

it('keeps solution, distractor explanations, reviewer evidence and arbitrary option metadata private', () => {
  const item = approve({ options: template.options.map(option => ({ ...option, editorialNote: 'opción-privada' })) });
  const { publicRecords, privateRecords } = projectExamRecords([exportPortableItem(folder(item))]);
  const studentData = JSON.stringify(publicRecords);
  for (const secret of ['correctKey', 'resolution', 'distractors', 'reviews', item.resolution,
    ...item.distractors.map(entry => entry.rationale), 'evidencia-privada', 'opción-privada']) {
    expect(studentData).not.toContain(secret);
  }
  expect(privateRecords[0].reviews.math.evidence).toBe(reviews.math.evidence);
});

it('rejects stale approval evidence, mismatched export hashes and conflicting copies of a lineage', () => {
  const bundle = exportPortableItem(folder(approve()));
  expect(() => projectExamRecords([{ ...bundle, item: { ...bundle.item, reviews: {} } }])).toThrow(/review|note|bundle/i);
  expect(() => projectExamRecords([{ ...bundle, sha256: '0'.repeat(64) }])).toThrow(/digest|hash/i);
  expect(() => projectExamRecords([{ ...bundle, note: { ...bundle.note, markdown: bundle.note.markdown + '\n' } }])).toThrow(/digest|hash/i);
  expect(() => projectExamRecords([bundle, bundle])).toThrow(/duplicate|lineage/i);
});

it('requires a duplicate finding from the supplied corpus to be resolved for the exact peer revision', () => {
  const one = exportPortableItem(folder(approve()));
  const other = exportPortableItem(folder(approve({ itemId: 'M1-ALG-0002' })));
  expect(() => projectExamRecords([one, other])).toThrow(/duplicate.*M1-ALG-0002/i);
});

it('accepts a corpus match assessed by the independent reviewer for both peer versions', () => {
  const ids = ['M1-ALG-0001', 'M1-ALG-0002'];
  const bundles = ids.map((itemId, index) => exportPortableItem(folder(approve({ itemId }, { ...reviews,
    duplicates: { ...reviews.duplicates, evidence: 'Coincidencia evaluada.', comparedItems: [{ itemId: ids[1-index], version: 1 }] },
  }))));
  expect(projectExamRecords(bundles).publicRecords).toHaveLength(2);
});

it('projects only student-referenced figures, preserving question and option placement through the protected media route', () => {
  const paths = ['assets/recta 1.svg', 'assets/otra.svg', 'assets/resultado.svg'];
  const files = Object.fromEntries(paths.map((path, i) => [path,
    '<svg xmlns="http://www.w3.org/2000/svg"><title>Figura ' + i + '</title></svg>']));
  const assets = paths.map(path => ({ path, alt: 'Figura local', width: 100, height: 80,
    provenance: 'evidencia-privada-gráfico', sha256: createHash('sha256').update(files[path]).digest('hex') }));
  const item = approve({ assets, stem: 'Observe $f(x)$ y ![la recta][fig].', data: '| $x$ | $y$ |\n|---|---|\n| 1 | 2 |',
    options: [{ key: 'A', text: 'Opción ![[assets/otra.svg]]' }, ...template.options.slice(1)],
    resolution: '![Solución](assets/resultado.svg)\n\n[fig]: <assets/recta 1.svg>' });
  const { publicRecords: [record] } = projectExamRecords([exportPortableItem(folder(item, files))]);
  const pathFor = (index: number) => 'protected-exam-images/' + record.id + '/' + assets[index].sha256 + '.svg';
  expect(record.imageStoragePaths).toEqual([{ path: pathFor(0) }]);
  expect(record.optionImageStoragePaths).toEqual({ A: { path: pathFor(1) } });
  expect(record.text).toContain('Observe $f(x)$ y la recta.');
  expect(record.text).toContain(item.data);
  expect(record.options.A).toContain('Opción');
  for (const secret of ['assets/', 'evidencia-privada', assets[2].sha256]) expect(JSON.stringify(record)).not.toContain(secret);
});

it('runs the CLI without Firebase access by default and requires the exact commit switch to call the writer', async () => {
  const { runImport } = await import('./import-paes-items.mjs');
  const root = folder(approve());
  const writes: unknown[] = [];
  const persist = async (...args: unknown[]) => { writes.push(args); };
  expect(await runImport([root], persist)).toMatchObject({ commit: false, supplied: 1, eligible: 1, excluded: 0 });
  expect(await runImport(['--dry-run', root], persist)).toMatchObject({ commit: false });
  await expect(runImport(['--commit=true', root], persist)).rejects.toThrow();
  await expect(runImport(['--dry-run', '--commit', root], persist)).rejects.toThrow();
  await expect(runImport(['--commit'], persist)).rejects.toThrow();
  expect(writes).toHaveLength(0);
  expect(await runImport(['--commit', root], persist)).toMatchObject({ commit: true, eligible: 1 });
  expect(writes).toHaveLength(1);
});

it('keeps the surrounding amount, list number and LaTeX intact when extracting an inline figure', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>Recta</title></svg>';
  const path = 'assets/recta.svg';
  const bundle = exportPortableItem(folder(approve({
    stem: '2. Compare \\$10 con $x$ en ![la recta](assets/recta.svg).',
    assets: [{ path, alt: 'Recta', width: 20, height: 20, provenance: 'Original',
      sha256: createHash('sha256').update(svg).digest('hex') }],
  }), { [path]: svg }));
  expect(projectExamRecords([bundle]).publicRecords[0].text).toContain('2. Compare \\$10 con $x$ en la recta.');
});

it('refuses student figures too large to serve through the exam media endpoint during dry-run', () => {
  const path = 'assets/grande.svg';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><desc>' + 'x'.repeat(5_000_000) + '</desc></svg>';
  const bundle = exportPortableItem(folder(approve({ stem: 'Observe ![figura](assets/grande.svg).',
    assets: [{ path, alt: 'Figura', width: 10, height: 10, provenance: 'Original',
      sha256: createHash('sha256').update(svg).digest('hex') }] }), { [path]: svg }));
  expect(() => projectExamRecords([bundle])).toThrow(/size|large|bytes/i);
});

it('atomically writes each pair, supports same-version approved lifecycle progression, and rejects a stale replay', async () => {
  const { writeExamRecords } = await import('./import-paes-items.mjs');
  const initial = approve();
  const later = transitionItem(initial, { ...operator, to: 'AVAILABLE_FOR_EXAM' });
  const initialBundle = exportPortableItem(folder(initial));
  const nextBundle = exportPortableItem(folder(later));
  const stored = new Map<string, Record<string, unknown>>();
  const writes: string[][] = [];
  const fake = { bucket: {}, db: {
    collection: (name: string) => ({ doc: (id: string) => name + '/' + id }),
    runTransaction: async (operation: (transaction: unknown) => Promise<void>) => {
      const pending = new Map<string, Record<string, unknown>>();
      await operation({
        getAll: (...refs: string[]) => refs.map(ref => ({ exists: stored.has(ref), data: () => stored.get(ref) })),
        set: (ref: string, value: Record<string, unknown>) => pending.set(ref, value),
      });
      for (const [ref, value] of pending) stored.set(ref, value);
      if (pending.size) writes.push([...pending.keys()]);
    },
  } };
  const apply = (bundle: typeof initialBundle) => writeExamRecords(fake, projectExamRecords([bundle]), [bundle]);
  await apply(initialBundle);
  await apply(initialBundle);
  await apply(nextBundle);
  await expect(apply(initialBundle)).rejects.toThrow(/conflict|stale/i);
  const id = projectExamRecords([initialBundle]).publicRecords[0].id;
  const pair = ['examQuestions/' + id, 'examQuestionAnswers/' + id];
  expect(writes).toEqual([pair, pair]);
  expect(stored.get(pair[0])?.noteSha256).toBe(nextBundle.sha256);
  expect(stored.get(pair[1])?.noteSha256).toBe(nextBundle.sha256);
});

it('aborts the whole import before persistence when an approved canonical note contains an unresolved verdict', async () => {
  const { runImport } = await import('./import-paes-items.mjs');
  const good = folder(approve());
  const bad = folder(approve({ itemId: 'M1-OTHER' }));
  const path = join(bad, 'item.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace('verdict: pass', 'verdict: revise'));
  let written = false;
  await expect(runImport(['--commit', good, bad], async () => { written = true; })).rejects.toThrow(/pass|review/i);
  expect(written).toBe(false);
});

function projected(overrides: Record<string, unknown>) {
  return projectExamRecords([exportPortableItem(folder(approve(overrides)))]).publicRecords[0];
}

it('removes reference definitions, destinations and multiline titles from public fields while preserving code samples', () => {
  const literal = '`[demo]: #publico`';
  const stem = 'Lea [el gráfico][referencia].\n\n> [referencia]: #interno\n>   "pista privada del revisor"\n\n' + literal;
  const options = [{ key: 'A', text: '$8+3t$\n\n[sol]: #clave "metadato privado"' }, ...template.options.slice(1)];
  const record = projected({ stem, options });
  expect(record.text).toContain('Lea el gráfico.');
  expect(record.text).toContain(literal);
  for (const secret of ['#interno', '[referencia]:', 'pista privada', '#clave', 'metadato privado']) {
    expect(JSON.stringify(record)).not.toContain(secret);
  }
});

it('keeps heading names and numeric aliases in internal links used as student options', () => {
  const labels = ['[[#Inferior]]', '[[#Superior|2]]', '[punto medio](#mediana)', '[[#Extremo|punto final]]'];
  const options = labels.map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(projected({ options }).options).toEqual({ A: 'Inferior', B: '2', C: 'punto medio', D: 'punto final' });
});

it.each([
  ['[vacío]: #destino "secreto"', 'Otra opción', /nonblank|empty/i],
  ['[la mitad](#primero)', '[[#segundo|la mitad]]', /A.*B/],
  ['[50%](#primero)', '[0,5](#segundo)', /A.*B/],
])('rejects empty or equivalent projected choices from %s and %s', (first, second, error) => {
  const options = [{ key: 'A', text: first }, { key: 'B', text: second }, ...template.options.slice(2)];
  expect(() => projected({ options })).toThrow(error as RegExp);
});

it('keeps visible list prefixes and indentation before continuation-line media', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>Recta</title></svg>';
  const path = 'assets/recta.svg';
  const stem = '> 12. Compare el valor de $x$\n>     con ![la recta](assets/recta.svg).\n> 13. Continúe.';
  const bundle = exportPortableItem(folder(approve({ stem, assets: [{ path, alt: 'Recta', width: 20, height: 20,
    provenance: 'Original', sha256: createHash('sha256').update(svg).digest('hex') }] }), { [path]: svg }));
  expect(projectExamRecords([bundle]).publicRecords[0].text).toContain(stem.replace('![la recta](assets/recta.svg)', 'la recta'));
});

it('preserves the authored continuation tab when CommonMark consumes part of its indentation', () => {
  const stem = '1. Compare los valores\n\tcon [la mediana](#apoyo).';
  expect(projected({ stem }).text).toContain('1. Compare los valores\n\tcon la mediana.');
});

it.each([true, false])('uses the displayed figure identity when comparing equally labeled options (same = %s)', same => {
  const paths = ['assets/primera.svg', 'assets/segunda.svg'];
  const files = Object.fromEntries(paths.map((path, i) => [path,
    '<svg xmlns="http://www.w3.org/2000/svg"><title>Opción ' + (same ? 0 : i) + '</title></svg>']));
  const assets = paths.map(path => ({ path, alt: 'Figura', width: 20, height: 20, provenance: 'Original',
    sha256: createHash('sha256').update(files[path]).digest('hex') }));
  const options = [...paths.map((path, i) => ({ key: 'AB'[i], text: '![Figura](' + path + ')' })), ...template.options.slice(2)];
  const bundle = exportPortableItem(folder(approve({ assets, options }), files));
  if (same) expect(() => projectExamRecords([bundle])).toThrow(/A.*B/);
  else expect(projectExamRecords([bundle]).publicRecords[0].options).toMatchObject({ A: 'Figura', B: 'Figura' });
});

it('publishes the displayed image description without the title of a link nested in its alt text', () => {
  const path = 'assets/plano.svg';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>Plano</title></svg>';
  const item = approve({ stem: 'Observe ![el [plano](#apoyo "pista interna")](' + path + ').',
    assets: [{ path, alt: 'Figura', width: 10, height: 10, provenance: 'Original',
      sha256: createHash('sha256').update(svg).digest('hex') }] });
  const { publicRecords: [record] } = projectExamRecords([exportPortableItem(folder(item, { [path]: svg }))]);
  expect(record.text).toContain('Observe el plano.');
  expect(record.text).not.toContain('pista interna');
});

it.each([
  '| 1 | 2 | [etiqueta](#privado "pista privada") |',
  '| 1 |',
])('rejects a table before projection when its authored row cannot be represented: %s', row => {
  const stem = 'Tabla de valores\n\n| Tiempo | Precio |\n| --- | --- |\n' + row;
  expect(() => projected({ stem })).toThrow(/table|column|cell/i);
});

it.each([
  ['\u200b\u2060', 'opción', /empty|nonblank/i],
  ['costo\u200b final', 'costo final', /A.*B/i],
  ['costo\u0007 final', 'costo final', /A.*B/i],
  ['\\$100', '$\\text{\\$100}$', /A.*B/i],
  ['$x+1$', '$$ {x} + 1 $$', /A.*B/i],
  ['$\\phantom{x}$', 'opción', /empty|nonblank/i],
])('uses student rendering to reject blank or duplicate alternatives %s and %s', (a, b, error) => {
  const options = [{ key: 'A', text: a }, { key: 'B', text: b }, ...template.options.slice(2)];
  expect(() => projected({ options })).toThrow(error as RegExp);
});

it('keeps mathematical structure in the comparison of rendered alternatives', () => {
  const texts = ['$x^2$', '$x_2$', '$x2$', '$\\sqrt{x2}$'];
  const options = texts.map((text, i) => ({ key: 'ABCD'[i], text }));
  expect(Object.values(projected({ options }).options)).toEqual(texts);
});

it('keeps quote and list continuation prefixes inside a multiline visible link label', () => {
  const stem = '> 4. Lea [primera línea\n>    segunda línea](#apoyo).';
  expect(projected({ stem }).text).toContain('> 4. Lea primera línea\n>    segunda línea.');
});

it('preserves list markers when a reference definition opens the numbered item', () => {
  const stem = '> 4. [r]: #destino "revisión interna"\n>    Lea [el resultado][r].\n> 5. Continúe.';
  const { text } = projected({ stem });
  expect(text).toContain('> 4.');
  expect(text).toContain('>    Lea el resultado.\n> 5. Continúe.');
  expect(text).not.toContain('revisión interna');
});

it('preserves the continuation line after removing a multiline link title', () => {
  const stem = '> 4. Lea [la recta](#apoyo\n>    "pista interna") y responda.';
  const { text } = projected({ stem });
  expect(text).toContain('> 4. Lea la recta\n>     y responda.');
  expect(text).not.toContain('pista interna');
});

it('retains differences between displayed rules and fraction structures', () => {
  const texts = ['$\\rule{1em}{2em}$', '$\\rule{2em}{1em}$', '$\\frac{x}{y}$', '$\\genfrac{}{}{0pt}{}{x}{y}$'];
  expect(Object.values(projected({ options: texts.map((text, i) => ({ key: 'ABCD'[i], text })) }).options)).toEqual(texts);
});

it('checks a display-math fraction for numeric equivalence after extracting the option labels', () => {
  const options = [{ key: 'A', text: '[$$\\frac{1}{2}$$](#primera)' }, { key: 'B', text: '[50%](#segunda)' }, ...template.options.slice(2)];
  expect(() => projected({ options })).toThrow(/A.*B/);
});

function optionRecord(...texts: string[]) {
  const options = texts.map((text, i) => ({ key: 'ABCD'[i], text }));
  return projected({ options });
}

it.each([
  '\\color{Transparent}{x}', '\\textcolor{#abc0}{x}', '\\color{#11223300}{\\sqrt{x}}',
  '\\color{red}{\\phantom{x}}', '{}^{}', '\\rule{0em}{2em}', '\\rule{2em}{0em}',
])('blocks a choice with no painted marks in the exam UI: %s', expression => {
  expect(() => optionRecord('$' + expression + '$', 'B', 'C', 'D')).toThrow(/empty|ink|visual review/i);
});

it.each([
  ['red', 'Red'], ['Red', '#ff0000'], ['#F00', '#ff0000ff'], ['aqua', 'cyan'],
])('recognizes two spellings of the same rendered color: %s and %s', (one, two) => {
  expect(() => optionRecord('$\\color{' + one + '}{x}$', '$\\color{' + two + '}{x}$', 'C', 'D')).toThrow(/A.*B/);
});

it('keeps choices distinguished by an upright math font or by intentional spacing between digits', () => {
  const texts = ['$x$', '$\\mathrm{x}$', '$1\\quad2$', '$12$'];
  expect(Object.values(optionRecord(...texts).options)).toEqual(texts);
});

it('recognizes visible child colors even when the surrounding formula is transparent', () => {
  const texts = ['$\\color{transparent}{\\color{red}{x}}$', '$\\color{blue}{x}$', 'C', 'D'];
  expect(Object.values(optionRecord(...texts).options)).toEqual(texts);
});

it('requests visual review for an unrecognized CSS color rather than relying on an uncertain signature', () => {
  expect(() => optionRecord('$\\color{unrecognized}{x}$', '$x$', 'C', 'D')).toThrow(/visual review/i);
});

it('rechecks presentation when invisible glyphs may still space visible glyphs apart', () => {
  expect(() => optionRecord('$a\\phantom{b}c$', '$ac$', 'C', 'D')).toThrow(/visual review/i);
});

it('requires a measured width before treating a fraction bar between two empty groups as visible', () => {
  expect(() => optionRecord('$\\frac{}{}$', '$x$', 'C', 'D')).toThrow(/empty|visual review/i);
});

it.each([
  ['$\\mathrm{xy}$', '$\\mathrm{x}\\mathrm{y}$'],
  ['$\\mathsf{x}$', '$\\textsf{x}$'],
  ['$\\color{red}{ab}$', '$\\color{Red}{a}\\color{#f00}{b}$'],
])('detects equal glyph runs despite different source grouping or equivalent font rules', (a, b) => {
  expect(() => optionRecord(a, b, 'C', 'D')).toThrow(/A.*B|visual review/i);
});

it('requires visual review when different layout wrappers paint the same glyphs without a verified distinction', () => {
  expect(() => optionRecord('$x$', '$\\smash{x}$', 'C', 'D')).toThrow(/visual review|identical/i);
});

it.each(['\u2800', '\u2800\u200b\u2060\u0007', '\u0600', '$\\char"2800$'])('requires visible ink in an option containing blank characters (%j)', blank => {
  expect(() => optionRecord(blank, 'B', 'C', 'D')).toThrow(/empty|nonblank|visual review/i);
});

it.each([
  ['$1\\quad\\quad2$', '$1\\qquad2$'],
  ['$1\\hspace{0.4em}\\hspace{0.6em}2$', '$1\\quad2$'],
  ['$1\\,\\!2$', '$12$'],
  ['$x{\\large\\quad\\quad}y$', '$x\\hspace{2.4em}y$'],
  ['$a^{1\\quad\\quad2}$', '$a^{1\\qquad2}$'],
  ['$1\\,\\,\\,2$', '$1\\hspace{0.5em}2$'],
])('compares the total rendered gap between digits in %s and %s', (a, b) => {
  expect(() => optionRecord(a, b, 'C', 'D')).toThrow(/A.*B/);
});

it('preserves distinguishable total gaps between the same digits', () => {
  const texts = ['$12$', '$1\\quad2$', '$1\\qquad2$', '$1\\quad\\qquad2$'];
  expect(Object.values(optionRecord(...texts).options)).toEqual(texts);
});

it('uses the current font size for spacing in the exam', () => {
  const texts = ['$x{\\large\\quad}y$', '$x\\quad y$', 'C', 'D'];
  expect(Object.values(optionRecord(...texts).options)).toEqual(texts);
});

it.each([
  '$\\colorbox{red}{\\textcolor{#ff0000}{x}}$',
  '$\\textcolor{red}{\\colorbox{red}{x}}$',
  '$\\fcolorbox{blue}{red}{\\textcolor{Red}{x}}$',
  '$\\colorbox{white}{\\colorbox{red}{\\textcolor{red}{x}}}$',
  '$\\colorbox{red}{\\textcolor{red}{\\rule{1em}{1em}}}$',
  '$\\colorbox{red}{\\textcolor{blue}{\\colorbox{inherit}{\\textcolor{red}{x}}}}$',
  '$\\colorbox{red}{\\textcolor{blue}{\\colorbox{unset}{\\textcolor{red}{x}}}}$',
  '$\\rlap{\\colorbox{red}{\\rule{0pt}{1em}\\quad}}\\textcolor{red}{x}$',
])('requires visual review when a box can mask the painted glyph in %s', option => {
  expect(() => optionRecord(option, 'B', 'C', 'D')).toThrow(/visual review/i);
});

it('uses the immediate box background and keeps its effect local to the box', () => {
  const texts = [
    '$\\colorbox{red}{\\colorbox{white}{\\textcolor{red}{x}}}$',
    '$\\colorbox{red}{\\textcolor{blue}{x}}\\textcolor{red}{y}$', 'C', 'D',
  ];
  expect(Object.values(optionRecord(...texts).options)).toEqual(texts);
});
