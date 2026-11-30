import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { transitionItem, invalidateReviews } from './paes-item-workflow.mjs';
import sources from '../paes-agents/sources/registry.json';
import { exportPortableItem, parseItemNote, renderItemNote, validatePortableItem } from './paes-obsidian-item.mjs';

const figure = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><path d="M0 60L80 0"/></svg>';
const item = {
  itemId: 'M1-ALG-001', version: 1, status: 'DRAFT', prueba: 'M1', eje: 'algebra_y_funciones',
  curriculumVersion: 'admision-2027', habilidad: 'representar', unit: 'Funciones', content: 'Función lineal y afín',
  cognitiveDemand: 'Leer el gráfico.', dificultad: { nivel: 2, etiqueta: 'baja', tipo: 'editorial_provisional',
    justificacion: 'Una inferencia.', confianza: 0.8 }, author: 'Ana',
  stem: '¿Qué valor toma $f(2)$?\n\n![Recta](assets/recta.svg)',
  data: '| $x$ | $f(x)$ |\n|---|---|\n| 1 | 2 |',
  options: ['4', '2', '1', '0'].map((text, index) => ({ key: 'ABCD'[index], text })),
  correctKey: 'A', resolution: 'Sustituimos:\n\n$$\nf(2)=2\\cdot 2=4.\n$$',
  distractors: [{ key: 'B', rationale: 'Omite el factor.' }, { key: 'C', rationale: 'Invierte la razón.' },
    { key: 'D', rationale: 'Lee el origen.' }],
  representations: ['simbólica', 'gráfica'], estimatedTimeSeconds: 60, assets: [{
    path: 'assets/recta.svg', alt: 'Recta creciente', provenance: 'Original', width: 80, height: 60,
  }], sources: [sources.sources[0]], transformationNote: 'Objetivo como referencia curricular.',
  reviews: {}, history: [
    { from: 'NEED', to: 'BRIEF', actor: 'editor', reason: 'Inicio', at: '2026-11-30T09:00:00Z', version: 1 },
    { from: 'BRIEF', to: 'DRAFT', actor: 'Ana', reason: 'Redacción', at: '2026-11-30T10:00:00Z', version: 1 },
  ],
};

let root: string;
let directory: string;
let note: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'paes-nota-'));
  directory = join(root, item.itemId);
  note = join(directory, item.itemId + '.md');
  mkdirSync(join(directory, 'assets'), { recursive: true });
  writeFileSync(join(directory, item.assets[0].path), figure);
});
afterEach(() => rmSync(root, { force: true, recursive: true }));

it('round trips authored Markdown, normalized curriculum properties, history and empirical provenance', () => {
  const measured = { ...item, empirical: { sampleSize: 30, difficulty: 0.7, discrimination: 0.3 } };
  const markdown = renderItemNote(measured);
  expect(markdown).toMatch(/^prueba: M1$/m);
  expect(markdown).toMatch(/^eje: algebra_y_funciones$/m);
  expect(markdown).toMatch(/^habilidad: representar$/m);
  expect(markdown).toMatch(/^dificultad:/m);
  expect(markdown).toContain('Álgebra y funciones');
  expect(markdown).toContain('editorial_provisional');
  expect(markdown).toContain(item.resolution);
  expect(parseItemNote(markdown, directory)).toEqual(measured);
  expect(parseItemNote(markdown.replace('Sustituimos:', 'Calculamos:'), directory).resolution)
    .toBe(item.resolution.replace('Sustituimos:', 'Calculamos:'));
});

it('preserves multiline choices and body text resembling section headings', () => {
  const record = { ...item, stem: item.stem + '\n## Datos\n\\## Datos', options: [
    { key: 'A', text: '  Cuatro\n### B\n\n' }, ...item.options.slice(1),
  ] };
  expect(parseItemNote(renderItemNote(record), directory)).toEqual(record);
});

it('exports a reproducible JSON bundle with exact note and asset bytes anywhere', () => {
  const markdown = renderItemNote(item);
  writeFileSync(note, markdown);
  expect(validatePortableItem(directory)).toEqual({ valid: true, errors: [] });
  const bundle = JSON.parse(JSON.stringify(exportPortableItem(note)));
  expect(bundle.item).toEqual(item);
  expect(bundle.note).toEqual({ path: item.itemId + '.md', markdown });
  expect(bundle.assets).toEqual([{ path: 'assets/recta.svg', base64: Buffer.from(figure).toString('base64'),
    sha256: createHash('sha256').update(figure).digest('hex') }]);
  expect(bundle.sha256).toMatch(/^[0-9a-f]{64}$/);
  const copy = join(root, 'another-vault');
  mkdirSync(join(copy, 'assets'), { recursive: true });
  writeFileSync(join(copy, bundle.note.path), bundle.note.markdown);
  writeFileSync(join(copy, bundle.assets[0].path), Buffer.from(bundle.assets[0].base64, 'base64'));
  expect(exportPortableItem(copy)).toEqual(bundle);
  writeFileSync(note, markdown.replace('Omite el factor.', 'Omite un factor.'));
  expect(exportPortableItem(directory).sha256).not.toBe(bundle.sha256);
  writeFileSync(note, markdown);
  writeFileSync(join(directory, item.assets[0].path), figure.replace('80 0', '60 0'));
  expect(exportPortableItem(directory).sha256).not.toBe(bundle.sha256);
});

it.each([
  ['/tmp/image.svg', /path|relative/i],
  ['C:\\Users\\foto.svg', /path|relative/i],
  ['../externo.svg', /path|relative|outside/i],
  ['assets/ausente.svg', /asset|ENOENT/i],
  ['https://example.org/photo.svg', /path|relative|remote/i],
])('rejects asset path %s', (path, reason) => {
  writeFileSync(note, renderItemNote({ ...item, stem: 'Pregunta', assets: [{ ...item.assets[0], path }] }));
  expect(validatePortableItem(directory).errors.join(' ')).toMatch(reason);
  expect(() => exportPortableItem(directory)).toThrow();
});

it.each([
  '[Tabla](https://example.org/tabla)', '![[Otra nota#Tabla]]', '![Otra](%2E%2E/otro.svg)',
  'Consulte https://example.org/tabla', '[Tabla][t]\n\n[t]: https://example.org/tabla',
  '<img src="https://example.org/x.svg">', '![No declarada](assets/otra.svg)',
])('rejects unavailable solving dependency in %s', stem => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(validatePortableItem(directory).valid).toBe(false);
  expect(() => exportPortableItem(note)).toThrow();
});

it.each(['$x', '$$x$', '$x$$', '$x\ncontinúa$', '$\\frac{2}{$'])('rejects invalid LaTeX %s', resolution => {
  writeFileSync(note, renderItemNote({ ...item, resolution }));
  expect(validatePortableItem(note).errors.join(' ')).toMatch(/math|LaTeX/i);
});

it('allows escaped currency and adjacent inline and display formulas', () => {
  writeFileSync(note, renderItemNote({ ...item, stem: 'Cuesta \\$500 y $x$ más.\n\n$$y=x+1$$' }));
  expect(validatePortableItem(note)).toEqual({ valid: true, errors: [] });
});

it('rejects an asset symlink that resolves outside the item folder', () => {
  writeFileSync(join(root, 'externo.svg'), figure);
  symlinkSync(join(root, 'externo.svg'), join(directory, 'assets/link.svg'));
  writeFileSync(note, renderItemNote({ ...item, stem: 'Pregunta', assets: [{ ...item.assets[0], path: 'assets/link.svg' }] }));
  expect(validatePortableItem(directory).errors.join(' ')).toMatch(/escape|outside|symlink/i);
});

it('rejects a declared digest that differs from the actual asset', () => {
  writeFileSync(note, renderItemNote({ ...item, assets: [{ ...item.assets[0], sha256: '0'.repeat(64) }] }));
  expect(validatePortableItem(directory).errors.join(' ')).toMatch(/digest|sha256/i);
});

it('rejects SVGs with external image dependencies', () => {
  writeFileSync(note, renderItemNote(item));
  writeFileSync(join(directory, item.assets[0].path), figure.replace('<path', '<image href="https://example.org/a.png"/><path'));
  expect(validatePortableItem(directory).errors.join(' ')).toMatch(/SVG|remote/i);
});

it('refuses to select among multiple Markdown notes', () => {
  writeFileSync(note, renderItemNote(item));
  writeFileSync(join(directory, 'segunda.md'), 'Otra');
  expect(validatePortableItem(directory).errors.join(' ')).toMatch(/one|exactly/i);
});

it('validates the editorial record after manual YAML edits', () => {
  writeFileSync(note, renderItemNote(item).replace('prueba: M1', 'prueba: M3'));
  expect(validatePortableItem(note).errors.join(' ')).toMatch(/prueba/i);
});

it('round trips a NEED record without synthesizing a draft', () => {
  const { itemId, version, prueba, curriculumVersion, eje, habilidad, dificultad } = item;
  const need = { itemId, version, prueba, curriculumVersion, eje, habilidad, dificultad, status: 'NEED', history: [] };
  expect(parseItemNote(renderItemNote(need), directory)).toEqual(need);
});

it('rejects a canonical note symlink even when given the note path', () => {
  const other = join(root, 'otra.md');
  writeFileSync(other, renderItemNote(item));
  symlinkSync(other, note);
  expect(validatePortableItem(note).errors.join(' ')).toMatch(/symlink/i);
});

it('accepts a local Obsidian embed and an SVG with a fragment-only reference', () => {
  writeFileSync(note, renderItemNote({ ...item, stem: '![[assets/recta.svg|80]]' }));
  writeFileSync(join(directory, item.assets[0].path), figure.replace('<path', '<use href="#line"/><path id="line"'));
  expect(validatePortableItem(note)).toEqual({ valid: true, errors: [] });
});

it('rejects math that requires an external resource', () => {
  writeFileSync(note, renderItemNote({ ...item, resolution: '$\\includegraphics{https://example.org/a.png}$' }));
  expect(validatePortableItem(note).valid).toBe(false);
});

it('allows legitimate local paths containing spaces', () => {
  const path = 'assets/recta creciente.svg';
  writeFileSync(join(directory, path), figure);
  writeFileSync(note, renderItemNote({ ...item, stem: '![Recta](<assets/recta creciente.svg>)', assets: [{ ...item.assets[0], path }] }));
  expect(validatePortableItem(note)).toEqual({ valid: true, errors: [] });
});

it('exports the editable item template', () => {
  const template = readFileSync(new URL('../paes-agents/templates/item.md', import.meta.url), 'utf8');
  writeFileSync(note, template);
  const bundle = exportPortableItem(note);
  expect(bundle.item.prueba).toBe('M1');
  expect(bundle.item.options).toHaveLength(4);
  expect(bundle.item.resolution).toBeTruthy();
});

it('keeps editorial annotations attached to keyed alternatives and distractors', () => {
  const annotated = { ...item, options: item.options.map(option => ({ ...option, language: 'es-CL' })),
    distractors: item.distractors.map(entry => ({ ...entry, rubric: 'lectura' })) };
  expect(parseItemNote(renderItemNote(annotated), directory)).toEqual(annotated);
});

it('round trips reviews recorded by a single reviewer for two roles', () => {
  const review = { reviewer: 'Eva', verdict: 'pass', evidence: 'Revisado.' };
  const record = { ...item, reviews: { language: review, rights: review } };
  expect(parseItemNote(renderItemNote(record), directory)).toEqual(record);
});

it('rejects a truncated PNG with only the signature', () => {
  const path = 'assets/recta.png';
  writeFileSync(join(directory, path), Buffer.from('89504e470d0a1a0a', 'hex'));
  writeFileSync(note, renderItemNote({ ...item, stem: '![Recta](assets/recta.png)', assets: [{ ...item.assets[0], path }] }));
  expect(validatePortableItem(note).valid).toBe(false);
});

it('resolves reference-style links defined in a different note section', () => {
  writeFileSync(note, renderItemNote({ ...item, stem: 'Lea la [tabla][t].', data: '[t]: ../otra/tabla.svg' }));
  expect(validatePortableItem(note).valid).toBe(false);
});

it('exposes the numeric editorial difficulty and its provenance as searchable Obsidian scalar properties', () => {
  const markdown = renderItemNote(item);
  expect(markdown).toMatch(/^dificultad_nivel: 2$/m);
  expect(markdown).toMatch(/^dificultad_tipo: editorial_provisional$/m);
  expect(parseItemNote(markdown, directory)).toEqual(item);
});

const reviews = Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [
  role, { reviewer: 'Revisor ' + role, verdict: 'pass', evidence: 'Revisión terminada.' },
]));
const operator = { actor: 'Editor', reason: 'Revisión independiente.', at: '2026-11-30T15:00:00Z' };

function reviewedFigure() {
  const asset = { ...item.assets[0], sha256: createHash('sha256').update(figure).digest('hex') };
  const reviewed = transitionItem({ ...item, assets: [asset], reviews }, { ...operator, to: 'PARALLEL_REVIEW' });
  const calibrated = transitionItem(reviewed, { ...operator, to: 'PROVISIONALLY_CALIBRATED' });
  return transitionItem(calibrated, { ...operator, to: 'APPROVED' });
}

it('blocks an edited approved note and allows a fresh review through the editorial workflow', () => {
  const original = reviewedFigure();
  const markdown = renderItemNote(original);
  writeFileSync(note, markdown);
  expect(exportPortableItem(note).item).toEqual(original);
  const edited = markdown.replace('Omite el factor.', 'Interpreta mal la pendiente.');
  writeFileSync(note, edited);
  expect(() => parseItemNote(edited, directory)).toThrow(/review|approval/i);
  expect(() => exportPortableItem(note)).toThrow(/review|approval/i);
  expect(() => renderItemNote({ ...original, stem: '¿Cómo se obtiene la pendiente?' })).toThrow(/review|approval/i);

  const repaired = invalidateReviews(original, { ...original, version: 2, stem: '¿Cómo se obtiene la pendiente?' });
  expect(repaired.status).toBe('REVALIDATION');
  const calibrated = transitionItem({ ...repaired, reviews }, { ...operator, to: 'PROVISIONALLY_CALIBRATED' });
  const approved = transitionItem(calibrated, { ...operator, to: 'APPROVED' });
  writeFileSync(note, renderItemNote(approved));
  expect(exportPortableItem(note).item).toEqual(approved);
});

it('checks the reviewed asset bytes on both direct parsing and export', () => {
  const approved = reviewedFigure();
  const markdown = renderItemNote(approved);
  writeFileSync(note, markdown);
  writeFileSync(join(directory, item.assets[0].path), figure.replace('80 0', '60 0'));
  expect(() => parseItemNote(markdown, directory)).toThrow(/digest|sha256/i);
  expect(() => exportPortableItem(note)).toThrow(/digest|sha256/i);
  const newDigest = createHash('sha256').update(figure.replace('80 0', '60 0')).digest('hex');
  expect(() => parseItemNote(markdown.replace(approved.assets[0].sha256, newDigest), directory))
    .toThrow(/review|approval/i);
});

it('keeps approval across editorial metadata-only version updates, but requires a seal on approved notes', () => {
  const approved = reviewedFigure();
  const updated = invalidateReviews(approved, { ...approved, version: 2, unit: 'Funciones afines' });
  const markdown = renderItemNote(updated);
  expect(parseItemNote(markdown, directory)).toEqual(updated);
  const unsigned = markdown.replace(/^\s+reviewedContentSha256: .+\n/gm, '\n');
  expect(() => parseItemNote(unsigned, directory)).toThrow(/review|approval/i);
});

it('requires figure digests when binding a review to item content', () => {
  const reviewed = transitionItem({ ...item, reviews }, { ...operator, to: 'PARALLEL_REVIEW' });
  expect(() => transitionItem(reviewed, { ...operator, to: 'PROVISIONALLY_CALIBRATED' })).toThrow(/asset|figure/i);
});

it('detects a calibrated text edit before independently approving it', () => {
  const approved = reviewedFigure();
  const calibrated = { ...approved, status: 'PROVISIONALLY_CALIBRATED', history: approved.history.slice(0, -1) };
  expect(() => transitionItem({ ...calibrated, stem: 'Una pregunta diferente' }, { ...operator, to: 'APPROVED' }))
    .toThrow(/review|approval/i);
});

it.each(['$a<b>c$', '$[x^2](1+x)^4$', '$$\n[x^2](1+x)^4\n$$'])('keeps validated LaTeX outside Markdown link and HTML parsing (%s)', stem => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(validatePortableItem(note)).toEqual({ valid: true, errors: [] });
});

it('still checks links adjacent to a valid formula', () => {
  writeFileSync(note, renderItemNote({ ...item, stem: '$[x^2](1+x)^4$ seguida de [tabla](otra-nota.md)' }));
  expect(validatePortableItem(note).errors.join(' ')).toMatch(/otra-nota/);
});

it.each(['query', 'dataview', 'dataviewjs'])('blocks a live %s vault dependency', language => {
  writeFileSync(note, renderItemNote({ ...item, data: ['~~~' + language, 'LIST FROM "otras notas"', '~~~'].join('\n') }));
  expect(validatePortableItem(note).errors.join(' ')).toMatch(/query|dataview|vault/i);
});

it.each([
  ['no image data', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAAAElFTkSuQmCC', false],
  ['corrupt compressed image data', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAABElEQVRmYWtlBqrJdAAAAABJRU5ErkJggg==', false],
  ['trailing bytes after IEND', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggnRyYWlsaW5n', false],
  ['second IHDR', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAADUlIRFIAAAABAAAAAQgAAAAAOn6bVQAAAApJREFUeJxjYAAAAAIAAUivpHEAAAAASUVORK5CYII=', false],
  ['duplicate IEND', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJgggAAAABJRU5ErkJggg==', false],
  ['nonconsecutive IDAT', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAAAklEQVR4nGKkkSsAAAANdEVYdEF1dGhvcgBFZGl0b3J/rnGOAAAACElEQVRjYAAAAAIAAU8ZUsIAAAAASUVORK5CYII=', false],
  ['incorrect zlib Adler checksum', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgAAP6iU5wAAAABJRU5ErkJggg==', false],
  ['missing grayscale pixel', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACUlEQVR4nGMAAAABAAFe/335AAAAAElFTkSuQmCC', false],
  ['extra grayscale pixel', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAAC0lEQVR4nGNgZAIAAAcABHZJ4ygAAAAASUVORK5CYII=', false],
  ['excess data after zlib stream', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAAD0lEQVR4nGNgAAAAAgABZXh0cmGhAJUYAAAAAElFTkSuQmCC', false],
  ['unsupported Adam7 interlace', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAFNeavDAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', false],
  ['packed 1-bit rows', 'iVBORw0KGgoAAAANSUhEUgAAAAkAAAABAQAAAAAkubnQAAAAC0lEQVR4nGP43wAAAoEBgFnpL/wAAAAASUVORK5CYII=', true],
  ['complete image data', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', true],
])('validates PNG %s', (_name, base64, valid) => {
  const path = 'assets/punto.png';
  writeFileSync(join(directory, path), Buffer.from(base64 as string, 'base64'));
  writeFileSync(note, renderItemNote({ ...item, stem: '![Punto](assets/punto.png)', assets: [{ ...item.assets[0], path, width: 1, height: 1 }] }));
  expect(validatePortableItem(note).valid).toBe(valid);
});

it('requires fresh reviews when an unsigned legacy calibration returns through revision', () => {
  const approved = reviewedFigure();
  const history = approved.history.slice(0, -1).map(({ reviewedContentSha256: _digest, ...event }: Record<string, unknown>) => event);
  const legacy = { ...approved, history, status: 'PROVISIONALLY_CALIBRATED', stem: 'Una pregunta diferente' };
  expect(() => transitionItem(legacy, { ...operator, to: 'APPROVED' })).toThrow(/review|digest/i);
  const revision = transitionItem(legacy, { ...operator, to: 'REVISION' });
  const ready = transitionItem(revision, { ...operator, to: 'REVALIDATION' });
  expect(ready.reviews).toEqual({});
  expect(() => transitionItem(ready, { ...operator, to: 'PROVISIONALLY_CALIBRATED' })).toThrow(/math/i);
  const calibrated = transitionItem({ ...ready, reviews }, { ...operator, to: 'PROVISIONALLY_CALIBRATED' });
  expect(transitionItem(calibrated, { ...operator, to: 'APPROVED' }).status).toBe('APPROVED');
});

it.each([
  ['`$$`\n\n~~~dataview\nLIST\n~~~\n\n`$$`', /vault/i],
  ['`$$` ![recta](assets/ausente.svg) `$$`', /ausente/i],
  ['`$$` [Tabla](https://example.org/tabla) `$$`', /relative|remote/i],
  ['`$$` ![[Otra nota#Tabla]] `$$`', /Otra nota/i],
])('validates real Markdown between literal math examples %s', (stem, error) => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(validatePortableItem(note).errors.join(' ')).toMatch(error);
});

it.each(['![Figura](assets/trazo$x$.svg)', '![[assets/trazo$x$.svg|80]]',
  '![Figura][trazo]\n\n[trazo]: assets/trazo$x$.svg'])('preserves dollar signs in literal asset destinations %s', stem => {
  const path = 'assets/trazo$x$.svg';
  writeFileSync(join(directory, path), figure);
  writeFileSync(note, renderItemNote({ ...item, stem, assets: [{ ...item.assets[0], path }] }));
  expect(validatePortableItem(note)).toEqual({ valid: true, errors: [] });
});

it.each(['El delimitador es `$`.', '~~~text\n$un ejemplo\n~~~',
  'Ejemplo literal: `![recurso](https://example.org/a.png)`.'])('leaves code examples literal %s', stem => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(validatePortableItem(note)).toEqual({ valid: true, errors: [] });
});

it.each(['$a + `literal$`', '$a + ![recta](assets/trazo$.svg)', '$a + ![[assets/trazo$.svg]]'])
('a dollar in a literal cannot close an unmatched formula %s', stem => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(validatePortableItem(note).errors.join(' ')).toMatch(/math delimiter/i);
});

it('preserves a multiline display expression containing a blank line', () => {
  const resolution = '$$\nf(x) = x\n\n+1\n$$';
  writeFileSync(note, renderItemNote({ ...item, resolution }));
  expect(exportPortableItem(note).item.resolution).toBe(resolution);
});

it.each(['https://example.org/recta.svg', 'assets/faltante.svg'])
('resolves duplicate figure definitions in source order when an option uses %s', target => {
  const record = { ...item, stem: 'Lea ![la recta][figura].', options: [
    { key: 'A', text: 'Cuatro\n\n[figura]: ' + target }, ...item.options.slice(1),
  ], resolution: 'Sustituimos.\n\n[figura]: assets/recta.svg' };
  writeFileSync(note, renderItemNote(record));
  expect(() => exportPortableItem(note)).toThrow(/relative|remote|faltante|conflict/i);
});

it('uses the actual edited section order for reference targets', () => {
  const record = { ...item, stem: 'Lea ![la recta][figura].', data: '[figura]: assets/recta.svg',
    resolution: 'Sustituimos.\n\n[figura]: assets/faltante.svg' };
  const rendered = renderItemNote(record);
  const data = '## Datos\n\n[figura]: assets/recta.svg\n\n';
  const reordered = rendered.replace(data, '').replace('## Distractores', data + '## Distractores');
  writeFileSync(note, reordered);
  expect(() => exportPortableItem(note)).toThrow(/faltante|conflict/i);
});

it('keeps TeX quotes inside a formula before a separate Markdown code span', () => {
  const stem = "$\\text{``sí''}$ seguido de ``código de ejemplo``.";
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(exportPortableItem(note).item.stem).toBe(stem);
});

it.each(["$``sí''$ y ``un ejemplo``.", "$\\text{la marca ``}$ y ``un ejemplo``.", "$\\verb|``|$ y ``un ejemplo``."])
('interprets TeX quotation and verbatim syntax before returning to Markdown %s', stem => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(exportPortableItem(note).item.stem).toBe(stem);
});

it.each(['https://example.org/recta.svg', 'assets/faltante.svg'])
('rejects a fence in the stem that hides a later definition for %s', target => {
  const record = { ...item, stem: 'Lea ![la recta][figura].\n\n~~~text\nejemplo',
    data: '[figura]: ' + target, resolution: '~~~\nFin.' };
  writeFileSync(note, renderItemNote(record));
  expect(() => exportPortableItem(note)).toThrow(/fence/i);
});

it('requires a fence to close in the individual alternative where it opens', () => {
  const options = [{ key: 'A', text: '  ~~~~text\n~~~' }, { key: 'B', text: '~~~~' }, ...item.options.slice(2)];
  writeFileSync(note, renderItemNote({ ...item, options }));
  expect(() => exportPortableItem(note)).toThrow(/fence/i);
});

it.each(['https://example.org/recta.svg', 'assets/faltante.svg'])
('rejects conflicting definitions even when the first figure is local and the later one is %s', target => {
  const stem = 'Lea ![la recta][figura  uno].\n\n[FIGURA UNO]: assets/recta.svg\n[figura uno]:\n  ' + target;
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(() => exportPortableItem(note)).toThrow(/conflict/i);
});

it('rejects conflicting unused references defined in different canonical fields', () => {
  const data = '> [Gráfico]: assets/recta.svg';
  const resolution = '- [GRÁFICO]: assets/otro.svg';
  writeFileSync(note, renderItemNote({ ...item, data, resolution }));
  expect(() => exportPortableItem(note)).toThrow(/conflict/i);
});

it('accepts repeated local references with equivalent destinations and different captions', () => {
  const stem = 'Lea ![la recta][figura].\n\n[Figura]: <assets/recta.svg> "Una recta"';
  const data = '[figura]: ./assets/recta.svg "El gráfico"';
  writeFileSync(note, renderItemNote({ ...item, stem, data }));
  expect(exportPortableItem(note).item.stem).toBe(stem);
});

it('distinguishes a fragment from an encoded filename in duplicate definitions', () => {
  const stem = 'Lea [figura].\n\n[figura]: #recta\n[figura]: %23recta';
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(() => exportPortableItem(note)).toThrow(/conflict/i);
});

it.each([['#a', './#a'], ['./#a', '#a']])
('rejects duplicate references to the note and directory in the order %s then %s', (first, second) => {
  const stem = `Lea [figura].\n\n[figura]: ${first}\n[figura]: ${second}`;
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(() => exportPortableItem(note)).toThrow(/conflict/i);
});

it.each(["$``cuesta \\$2''$ y ``un ejemplo``.", "$`\\verb|$|'$ y `un ejemplo`.",
  "$$``a \\verb*+$+ b''$$ y ``un ejemplo``.", "$``[a\\$2''$ y ](assets/recta.svg) con ``un ejemplo``."])
('preserves quoted TeX dollar signs followed by Markdown code %s', stem => {
  writeFileSync(note, renderItemNote({ ...item, stem }));
  expect(exportPortableItem(note).item.stem).toBe(stem);
});
