import { expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as cli from './paes-generate-100.mjs';
import { families as m1 } from '../paes-agents/families/m1.mjs';
import { families as m2 } from '../paes-agents/families/m2.mjs';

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
    const saved = JSON.parse(benchmark);
    for (const patch of [
      { targetSeconds: 999999 }, { targetMet: false }, { elapsedSeconds: -1 },
      { elapsedSeconds: '0' }, { stages: null }, { stages: { ...saved.stages, auditSeconds: -1 } },
      { stages: { ...saved.stages, preparationSeconds: null } }, { stages: { auditSeconds: 1 } },
      { stages: { ...saved.stages, unknownSeconds: 2 } }, { elapsedSeconds: saved.elapsedSeconds + 1 },
      { stages: { ...saved.stages, generationExportSeconds: saved.elapsedSeconds + 1 } },
      { elapsedSeconds: 1800, stages: { preparationSeconds: 300, generationExportSeconds: 1000, auditSeconds: 500 }, targetMet: true },
    ]) {
      writeFileSync(benchmarkPath, JSON.stringify({ ...saved, ...patch }));
      expect(() => cli.verifyRun(path, families)).toThrow(/Benchmark inconsistente/u);
    }
    writeFileSync(benchmarkPath, benchmark.replace(/"elapsedSeconds": [\d.]+/u, '"elapsedSeconds": 1e999'));
    expect(() => cli.verifyRun(path, families)).toThrow(/Benchmark inconsistente/u);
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

it('publishes and verifies a second real batch against every item in the first', () => {
  const out = mkdtempSync(join(tmpdir(), 'paes-repeat-'));
  const families = [...m1, ...m2];
  try {
    cli.runGeneration({ families, seed: 'primera-edicion', runId: 'primera', out });
    const root = join(out, 'primera');
    const { forms } = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8'));
    const corpusPaths = forms.flatMap(form => form.slots.map(({ itemId }) => join(root, form.id, itemId, itemId + '.json')));
    const report = cli.runGeneration({ families, seed: 'segunda-edicion', runId: 'segunda', out, corpusPaths });
    expect(report.portableCorpusCount).toBe(100);
    expect(report.forms.map(f => f.status)).toEqual(Array(5).fill('READY_FOR_REVIEW'));
    expect(cli.verifyRun(join(out, 'segunda'), families).generatedCount).toBe(100);
    const traces = run => JSON.parse(readFileSync(join(out, run, 'traces.json'), 'utf8'));
    const editions = new Map(traces('primera').map(t => [t.familyId + '/' + t.mode, t.params.edition]));
    for (const t of traces('segunda')) {
      expect(t.params.edition).not.toBe(editions.get(t.familyId + '/' + t.mode));
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 120000);
