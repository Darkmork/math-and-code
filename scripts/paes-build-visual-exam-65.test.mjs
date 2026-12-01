import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import blueprint from '../paes-agents/blueprints/m1-exam-65-visual.json' with { type: 'json' };
import { buildVisualExam, verifyVisualExam } from './paes-build-visual-exam-65.mjs';
import { generateVisualItems } from './paes-generate-visual-items.mjs';
import { exportPortableItem } from './paes-obsidian-item.mjs';

const root = mkdtempSync(join(tmpdir(), 'ensayo-visual-m1-'));
const gp = new URL('../paes-agents/text-items/m1-text-specs-gp.json', import.meta.url);
const na = new URL('../paes-agents/text-items/m1-text-specs-na.json', import.meta.url);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const txt = path => readFileSync(path, 'utf8');
const options = { out: join(root, 'out'), examId: 'forma', visualRun: join(root, 'figuras'), referencesPath: join(root, 'references.json') };
const directory = join(options.out, 'forma');
const ref = { itemId: 'test-referencia', version: 1, stem: 'Las brigadas censan pingüinos en el archipiélago.' };

beforeAll(() => {
  mkdirSync(options.out);
  generateVisualItems({ out: root, runId: 'figuras' });
  writeFileSync(options.referencesPath, JSON.stringify([ref]));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('ensayo visual completo', () => {
  it('publica los 65 cupos con notas y figuras portables, separa las claves y se verifica tras mover la carpeta', () => {
    const result = buildVisualExam(options);
    expect(result).toMatchObject({ count: 65, textCount: 47, visualCount: 18, status: 'DRAFT',
      duplicates: { internalPairs: 2080, referenceCount: 1, referencePairs: 65, matches: 0 } });
    const exam = txt(join(directory, 'Ensayo.md')), keyTable = txt(join(directory, 'Claves.md'));
    const index = txt(join(directory, 'contact-sheet.html'));
    const sections = exam.split(/^## \d+$/gmu).slice(1);
    expect(sections).toHaveLength(65);
    const visuals = readJson(join(options.visualRun, 'manifest.json'));
    for (const [i, e] of result.items.entries()) {
      expect(e).toMatchObject(blueprint.slots[i]);
      const { item } = exportPortableItem(dirname(join(directory, e.note)));
      expect(item).toMatchObject({ status: 'DRAFT', slotId: e.slotId, correctKey: e.claveObjetivo });
      expect(sections[i]).toContain(item.stem);
      expect(sections[i]).not.toContain(item.resolution);
      for (const o of item.options) expect(sections[i]).toContain(o.key + ') ' + o.text);
      expect(keyTable).toContain('| ' + (i + 1) + ' | ' + item.correctKey + ' | [Ficha ' + (i + 1) + '](' + e.note + ') |');
      for (const field of ['bundle', 'note', 'trace']) expect(index).toContain('href="' + e[field] + '"');
      if (e.requiereFigura) {
        expect(sections[i]).toContain('(' + e.asset + ')');
        expect(index).toContain('src="' + e.asset + '"');
        const source = visuals.entries.find(v => v.slotId === e.slotId);
        for (const field of ['asset', 'note', 'bundle', 'trace']) {
          expect(readFileSync(join(directory, e[field])).equals(readFileSync(join(options.visualRun, source[field])))).toBe(true);
        }
      } else if (item.data) expect(sections[i]).toContain(item.data);
    }
    expect(() => buildVisualExam(options)).toThrow('Ya existe');
    const moved = join(root, 'trasladado');
    renameSync(directory, moved);
    expect(verifyVisualExam(moved, options)).toEqual(result);
    writeFileSync(join(moved, 'Claves.md'), 'archivo alterado');
    expect(() => verifyVisualExam(moved, options)).toThrow(/Claves\.md/u);
  }, 30000);

  it.each([
    ['faltante', c => c.specs.pop(), /47 cupos/u],
    ['cupo repetido', c => { c.specs[1].slotId = c.specs[0].slotId; }, /47 cupos/u],
    ['cupo visual usado como textual', c => { c.specs[0].slotId = 'M1-02'; }, /Asignación incorrecta/u],
    ['habilidad distinta', c => { c.specs[0].habilidad = 'incorrecta'; }, /Ficha textual/u],
    ['evidencia ausente', c => { delete c.specs[0].solverCertificate.evidence; }, /certificado/u],
    ['clave distinta del certificado', c => { c.specs[0].solverCertificate.computedAnswer = 'incorrecta'; }, /respuesta del certificado/u],
    ['dos opciones equivalentes', c => {
      const s = c.specs[0];
      s.answer = '1/2';
      s.solverCertificate.computedAnswer = s.answer;
      s.distractors[0].text = '0,5';
    }, /equivalent/u],
    ['pregunta duplicada', c => {
      const [first, second] = c.specs;
      second.stem = first.stem;
      if (first.data) second.data = first.data;
      else delete second.data;
    }, /coincide con/u],
  ])('rechaza %s y descarta la salida parcial', (_label, modify, error) => {
    const modified = readJson(na);
    modify(modified);
    const file = join(root, 'editado.json');
    writeFileSync(file, JSON.stringify(modified));
    expect(() => buildVisualExam({ ...options, examId: 'fallido', textPaths: [file, gp] })).toThrow(error);
    expect(readdirSync(options.out).filter(name => name.includes('fallido'))).toEqual([]);
  });

  it('rechaza un duplicado del corpus y exige referencias válidas', () => {
    const s = readJson(na).specs[0];
    const path = join(root, 'otro-corpus.json');
    for (const [rows, error] of [
      [[{ ...ref, stem: s.stem, ...(s.data ? { data: s.data } : {}) }], /coincide con test-referencia/u],
      [[{ ...ref, itemId: s.id }], /ID ya existe/u],
      [[], /Corpus de referencia/u],
    ]) {
      writeFileSync(path, JSON.stringify(rows));
      expect(() => buildVisualExam({ ...options, referencesPath: path })).toThrow(error);
    }
  }, 30000);
});
