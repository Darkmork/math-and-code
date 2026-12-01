import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { collectReferences } from './paes-reference-corpus.mjs';

const script = fileURLToPath(new URL('./paes-reference-corpus.mjs', import.meta.url));
const temporary = [];
function fixture() {
  const parent = mkdtempSync(join(tmpdir(), 'reference-test-'));
  temporary.push(parent);
  const vault = join(parent, 'vault');
  mkdirSync(vault);
  return { parent, vault };
}
afterEach(() => temporary.splice(0).forEach(path => rmSync(path, { recursive: true, force: true })));
function note(level, question, prompt) {
  return `---\ntipo: ${level}\nensayo: 9\npregunta: ${question}\n---\n# Ensayo 9 – Pregunta ${question}\n\n${prompt}\n- A) secreto\n- B) distractor\n> Clave: B\n`;
}

it('extracts individual and repeated mini-exam sections using only student prompt fields', () => {
  const { vault } = fixture();
  writeFileSync(join(vault, 'a.md'), note('M1', 1, 'Calcula el total.\n## Datos\nDoce piezas.').replaceAll('\n', '\r\n'));
  writeFileSync(join(vault, 'b.md'), note('M2', 1, '*(Pregunta piloto)*\nHalla la diferencia.\n![ ](imagen-local.png)'));
  writeFileSync(join(vault, 'c.md'), note('M1', 1, 'Calcula el total.\n## Datos\nDoce piezas.'));
  writeFileSync(join(vault, 'd.md'), note('M2', 2, 'Halla   la diferencia.'));
  writeFileSync(join(vault, 'mini.md'), '---\ntipo: miniensayo\nprueba: M2\n---\n# Guía\n## Pregunta 1\nTexto uno\nA) oculto\n## Pregunta 2\nTexto dos\nA) oculto');
  writeFileSync(join(vault, 'pauta.md'), '---\ntipo: miniensayo-claves\nprueba: M2\n---\n## Pregunta 1\nSólo resolución\nA) secreto');
  writeFileSync(join(vault, 'incompleta.md'), note('M1', 4, 'texto').split('- A)')[0]);
  symlinkSync(join(vault, 'a.md'), join(vault, 'link.md'));
  const { counts, references } = collectReferences(vault);
  expect(counts).toEqual({ markdown: 7, recognized: 6, duplicateIds: 1, duplicateTexts: 1 });
  expect(references).toEqual([
    { itemId: 'legacy-M1-E9-P1', version: 1, stem: 'Calcula el total.', data: 'Doce piezas.' },
    { itemId: 'legacy-M2-E9-P1', version: 1, stem: 'Halla la diferencia.' },
    ...['uno', 'dos'].map((word, i) => ({ itemId: expect.stringMatching(new RegExp('^legacy-M2-mini-[a-f0-9]{24}-P' + (i+1) + '$')),
      version: 1, stem: 'Texto ' + word })),
  ]);
});

it('writes a private exclusive output outside the vault and logs only counts', () => {
  const { vault, parent } = fixture();
  const notePath = join(vault, 'one.md');
  writeFileSync(notePath, note('M1', 1, 'Privado.'));
  const args = [script, '--vault', vault, '--output'];
  const output = join(parent, 'corpus.json');
  expect(JSON.parse(execFileSync(process.execPath, [...args, output], { encoding: 'utf8' }))).toEqual({
    markdown: 1, recognized: 1, duplicateIds: 0, duplicateTexts: 0, references: 1,
  });
  expect(statSync(output).mode & 0o777).toBe(0o600);
  expect(JSON.parse(readFileSync(output, 'utf8'))).toHaveLength(1);
  symlinkSync(vault, join(parent, 'alias'));
  symlinkSync(notePath, join(parent, 'link.json'));
  for (const target of [output, join(vault, 'out.json'), join(parent, 'alias/out.json'), join(parent, 'link.json')]) {
    expect(spawnSync(process.execPath, [...args, target]).status).toBe(1);
  }
  expect(readFileSync(notePath, 'utf8')).toBe(note('M1', 1, 'Privado.'));
});
