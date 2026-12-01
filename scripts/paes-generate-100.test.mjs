import { expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as cli from './paes-generate-100.mjs';

// Compact catalogue fixtures let this test corrupt one published artefact at a time.
function fixtureFamilies() {
  return Array.from({ length: 20 }, (_, i) => {
    const prefix = String.fromCharCode(97+i);
    return {
      familyId: 'test-' + prefix, prueba: i < 10 ? 'M1' : 'M2', eje: 'numeros', habilidad: 'resolver_problemas',
      content: 'Porcentaje', unit: 'Números', cognitiveDemand: 'Reconstruir la cantidad explícita',
      dificultad: 2, version: 1, modes: [...'uvwxy'], representations: ['texto'],
      generate(mode, rng) {
        const n = rng.int(40, 120);
        return {
          params: { n }, stem: `${prefix}${mode} ${n}`, answer: String(n), resolution: 'Leer el valor explícito.',
          structure: mode, distractors: [2, 3, 4].map(k => ({ text: String(n*k), errorId: 'factor-' + k, rationale: 'Multiplica por ' + k })),
        };
      },
      verifyVisible({ stem, options }) {
        return { decision: 'proved', derivedKeys: options.filter(o => o.text === stem.split(' ')[1]).map(o => o.key), evidence: 'Valor explícito.' };
      },
    };
  });
}
it('writes five cross-form preflights and can detect missing or edited evidence on disk', () => {
  const out = mkdtempSync(join(tmpdir(), 'paes-generator-'));
  const families = fixtureFamilies();
  const path = join(out, 'prueba');
  const reference = join(out, 'referencia.json');
  writeFileSync(reference, JSON.stringify([{ itemId: 'externo', version: 1, stem: '¿Qué entero es el inverso aditivo?' }]));
  try {
    const report = cli.runGeneration({ families, seed: 'TDD', out, runId: 'prueba', referencePaths: [reference] });
    expect(report.status).toBe('READY_FOR_REVIEW');
    expect(report.corpusCount).toBe(1);
    expect(report.generatedCount).toBe(100);
    const manifestPath = join(path, 'forma-1', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expect(manifest.corpus).toHaveLength(80);
    expect(manifest.entries).toHaveLength(20);
    expect(() => cli.runGeneration({ families, seed: 'otra', out, runId: 'prueba' })).toThrow(/existe/u);
    expect(cli.verifyRun(path, families).generatedCount).toBe(100);
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, entries: manifest.entries.slice(1) }));
    expect(() => cli.verifyRun(path, families)).toThrow();
    writeFileSync(manifestPath, JSON.stringify(manifest));
    const reportPath = join(path, 'forma-3', 'preflight.json');
    const reportBytes = readFileSync(reportPath, 'utf8');
    rmSync(reportPath);
    expect(() => cli.verifyRun(path, families)).toThrow();
    writeFileSync(reportPath, reportBytes);
    const benchmarkPath = join(path, 'benchmark.json');
    const benchmark = readFileSync(benchmarkPath, 'utf8');
    writeFileSync(benchmarkPath, JSON.stringify({ ...JSON.parse(benchmark), generatedCount: 0 }));
    expect(() => cli.verifyRun(path, families)).toThrow();
    writeFileSync(benchmarkPath, benchmark);
    const tracePath = join(path, 'traces.json');
    const source = readFileSync(tracePath, 'utf8');
    const traces = JSON.parse(source);
    traces[0].params.n++;
    writeFileSync(tracePath, JSON.stringify(traces));
    expect(() => cli.verifyRun(path, families)).toThrow(/traza/u);
    writeFileSync(tracePath, source);
    const id = manifest.slotIds[0];
    const plan = JSON.parse(readFileSync(join(path, 'plan.json'), 'utf8'));
    const { itemId } = plan.forms[0].slots.find(s => s.slotId === id);
    const note = join(path, 'forma-1', itemId, itemId + '.md');
    writeFileSync(note, readFileSync(note, 'utf8').replace('Leer el valor explícito.', 'Contenido editado.'));
    expect(() => cli.verifyRun(path, families)).toThrow();
  } finally { rmSync(out, { recursive: true, force: true }); }
}, 60000);
it('keeps incomplete runs unpublished and rejects escaping the output root', () => {
  const out = mkdtempSync(join(tmpdir(), 'paes-incomplete-'));
  try {
    const families = fixtureFamilies();
    families[0].generate = () => ({ rejected: 'parámetros incompatibles' });
    expect(() => cli.runGeneration({ families, seed: 'TDD', out, runId: 'incompleta' })).toThrow(/32 intentos/u);
    expect(readdirSync(out)).toEqual([]);
    expect(() => cli.runGeneration({ families, seed: 'TDD', out, runId: '../escape' })).toThrow(/runId/u);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
