import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it } from 'vitest';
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
