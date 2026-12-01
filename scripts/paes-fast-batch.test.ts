import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportPortableItem, parseItemNote, renderItemNote } from './paes-obsidian-item.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import blueprint from '../paes-agents/blueprints/pilot-20.json';
import { expect, it } from 'vitest';
import { auditFastBatch, selectDeepAuditSlots } from './paes-fast-batch.mjs';

it('fixes a reproducible 10% sample from planned slots before authors submit work', () => {
  const slots = Array.from({ length: 21 }, (_, index) => 'slot-' + index);
  const selected = selectDeepAuditSlots('lote-noviembre', slots);
  expect(selected).toHaveLength(3);
  expect(selectDeepAuditSlots('lote-noviembre', slots.toReversed())).toEqual(selected);
  expect(selectDeepAuditSlots('ejemplos', ['M1-02', 'M2-05'])).toHaveLength(1);
});

const exampleSlot = blueprint.slots.find(slot => slot.slotId === 'M1-05')!;
const templateDir = fileURLToPath(new URL('../paes-agents/templates/', import.meta.url));
const template = parseItemNote(readFileSync(join(templateDir, 'item.md'), 'utf8'), templateDir);
const verdict = (reviewer: string, evidence: string) => ({ reviewer, verdict: 'pass', evidence });

function approvedBundle(slot = exampleSlot, extra = {}, stopAt = 'APPROVED') {
  const item = {
    ...template, itemId: slot.slotId + '-example', slotId: slot.slotId, familyId: slot.familyId,
    prueba: slot.prueba, eje: slot.eje, habilidad: slot.habilidad, author: 'autor',
    dificultad: { ...template.dificultad, nivel: slot.dificultad, etiqueta: ['muy_baja', 'baja', 'intermedia', 'alta', 'muy_alta'][slot.dificultad - 1] },
    estimatedTimeSeconds: slot.tiempoObjetivoSegundos, correctKey: slot.claveObjetivo,
    options: [...'ABCD'].map((key, index) => ({ key, text: String(index + 2) })),
    distractors: [...'ABCD'].filter(key => key !== slot.claveObjetivo).map(key => ({ key, rationale: 'Error en ' + key })),
    ...extra,
  };
  let record = item;
  const reviews = Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [role, verdict('integral', 'Evidencia de ' + role)]));
  for (const to of ['BRIEF', 'DRAFT', 'PARALLEL_REVIEW', 'PROVISIONALLY_CALIBRATED', 'APPROVED']) {
    if (to === 'PROVISIONALLY_CALIBRATED') record = { ...record, reviews };
    record = transitionItem(record, { to, actor: 'coordinador', at: '2026-11-30T12:00:00Z', reason: 'Revisión editorial.' });
    if (to === stopAt) break;
  }
  const dir = mkdtempSync(join(tmpdir(), 'paes-fast-test-'));
  try {
    writeFileSync(join(dir, 'item.md'), renderItemNote(record));
    return exportPortableItem(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function batchFor(bundle = approvedBundle()) {
  return {
    workflowVersion: 1, batchId: 'ejemplos', slotIds: [bundle.item.slotId], blueprint, corpus: [],
    entries: [{
      bundle,
      flags: [],
      integralReview: { reviewer: 'integral', derivedKey: bundle.item.correctKey, noteSha256: bundle.sha256 },
      deepAudit: { ...verdict('auditor', 'Resolución y auditoría de trazabilidad.'), noteSha256: bundle.sha256 },
    }],
  };
}

it('closes a standard batch after independent integrated review and sampled deep audit', () => {
  const report = auditFastBatch(batchFor());
  expect(report.errors).toEqual([]);
  expect(report.status).toBe('PASS');
  expect(report.items[0].fullReviewReasons).toEqual([]);
});

it('escalates high M2 and requires a current passing specialist record in every area', () => {
  const slot = blueprint.slots.find(slot => slot.slotId === 'M2-05')!;
  const batch = batchFor(approvedBundle(slot));
  const report = auditFastBatch(batch);
  expect(report.items[0].fullReviewReasons).toContain('high_m2');
  expect(report.status).toBe('BLOCKED');
  const fullReview = {
    noteSha256: batch.entries[0].bundle.sha256,
    ...Object.fromEntries(['math', 'language', 'originality', 'difficulty'].map(role => [role, verdict(role, 'Comprobación ' + role)])),
  };
  Object.assign(batch.entries[0], { fullReview });
  expect(auditFastBatch(batch).errors).toEqual([]);
  Object.assign(fullReview, { math: verdict('autor', 'Autorrevisión.') });
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
});

it.each(['ambiguity', 'failed_gate', 'special_case'])('keeps a reported %s on the full review route', flag => {
  const batch = batchFor();
  Object.assign(batch.entries[0], { flags: [flag] });
  expect(auditFastBatch(batch)).toMatchObject({ status: 'BLOCKED', items: [{ fullReviewReasons: [flag] }] });
});

it('blocks a duplicate of an external canonical item and any reuse of its item ID', () => {
  const batch = batchFor();
  const other = approvedBundle(exampleSlot, { itemId: 'other' });
  Object.assign(batch, { corpus: [other] });
  expect(auditFastBatch(batch).errors.join(' ')).toMatch(/duplicad.*other/i);
  Object.assign(batch, { corpus: [batch.entries[0].bundle] });
  expect(auditFastBatch(batch).errors.join(' ')).toMatch(/itemId/i);
});

it('routes an invalid portable export to complete review and keeps its hard gate blocked', () => {
  const batch = batchFor();
  batch.entries[0].bundle.note.markdown += 'Error de integridad';
  expect(auditFastBatch(batch)).toMatchObject({
    status: 'BLOCKED', items: [{ fullReviewReasons: ['failed_gate'], errors: [expect.stringMatching(/digest/i)] }],
  });
});

it('validates the planned scope, occupied slots and immutable workflow version at batch close', () => {
  const batch = batchFor();
  expect(auditFastBatch({ ...batch, workflowVersion: 2 }).status).toBe('BLOCKED');
  expect(auditFastBatch({ ...batch, entries: [] }).errors.join(' ')).toMatch(/falta.*M1-05/i);
  expect(auditFastBatch({ ...batch, entries: [...batch.entries, ...batch.entries] }).errors.join(' ')).toMatch(/repetido/i);
  expect(auditFastBatch({ ...batch, slotIds: ['M1-01'] }).errors.join(' ')).toMatch(/cupo/i);
  const wrong = batchFor(approvedBundle(exampleSlot, { familyId: 'errónea' }));
  expect(auditFastBatch(wrong).errors.join(' ')).toMatch(/familyId/);
});

it('requires the independently derived key and binds the integrated review to the current export', () => {
  const batch = batchFor();
  batch.entries[0].integralReview.derivedKey = 'B';
  expect(auditFastBatch(batch).errors.join(' ')).toMatch(/clave independiente/i);
  batch.entries[0].integralReview.derivedKey = 'A';
  batch.entries[0].integralReview.noteSha256 = '0'.repeat(64);
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
});

it('runs from a manifest using relative paths and returns a failing exit code for a stale audit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'paes-fast-cli-'));
  try {
    const batch = batchFor();
    writeFileSync(join(dir, 'bundle.json'), JSON.stringify(batch.entries[0].bundle));
    writeFileSync(join(dir, 'blueprint.json'), JSON.stringify(blueprint));
    const manifest = { ...batch, blueprint: 'blueprint.json', entries: [{ ...batch.entries[0], bundle: 'bundle.json' }] };
    const file = join(dir, 'batch.json');
    const run = () => {
      writeFileSync(file, JSON.stringify(manifest));
      return spawnSync(process.execPath, [fileURLToPath(new URL('paes-fast-batch.mjs', import.meta.url)), file], { encoding: 'utf8' });
    };
    const pass = run();
    expect(pass.status, pass.stderr).toBe(0);
    expect(JSON.parse(pass.stdout).status).toBe('PASS');
    manifest.entries[0].deepAudit.noteSha256 = '0'.repeat(64);
    expect(run().status).toBe(1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('screens an authored draft before paying for review and cannot close a batch at preflight', () => {
  const batch = batchFor(approvedBundle(exampleSlot, {}, 'DRAFT'));
  Object.assign(batch.entries[0], { integralReview: undefined, deepAudit: undefined });
  expect(auditFastBatch(batch, { preflight: true })).toMatchObject({
    status: 'READY_FOR_REVIEW', items: [{ fullReviewReasons: [] }], errors: [],
  });
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
});

it('preflights one delivery against a fixed scope while batch close still requires all slots', () => {
  const batch = { ...batchFor(), slotIds: ['M1-05', 'M2-05'] };
  expect(auditFastBatch(batch, { preflight: true }).status).toBe('READY_FOR_REVIEW');
  expect(auditFastBatch(batch).errors.join(' ')).toMatch(/Falta el cupo M2-05/);
});

it('retains a failing deep audit or specialist verdict as a blocking finding', () => {
  const batch = batchFor();
  batch.entries[0].deepAudit.verdict = 'revise';
  expect(auditFastBatch(batch).items[0].fullReviewReasons).toContain('failed_gate');
  batch.entries[0].deepAudit.verdict = 'pass';
  Object.assign(batch.entries[0], { fullReview: { math: { verdict: 'blocked' } } });
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
});

it('accepts sidecar evidence from an integrated reviewer while preserving earlier canonical reviews', () => {
  const batch = batchFor();
  Object.assign(batch.entries[0].integralReview, { reviewer: 'lector' });
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
  Object.assign(batch.entries[0].integralReview, {
    checks: Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [role, 'Evidencia del lector en ' + role])),
  });
  expect(auditFastBatch(batch).status).toBe('PASS');
  Object.assign(batch.entries[0].integralReview, { verdict: 'revise' });
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
});

it('deep audits exactly the selected slot and requires an auditor separate from the integrated review', () => {
  const first = batchFor();
  const secondSlot = blueprint.slots.find(slot => slot.slotId === 'M1-04')!;
  const second = batchFor(approvedBundle(secondSlot, { stem: 'Un relojero mide el recorrido del engranaje.', data: 'Longitud del radio.' }));
  const batch = { ...first, slotIds: [...first.slotIds, ...second.slotIds], entries: [...first.entries, ...second.entries] };
  const [sample] = selectDeepAuditSlots(batch.batchId, batch.slotIds);
  const selected = batch.entries.find(entry => entry.bundle.item.slotId === sample)!;
  const unsampled = batch.entries.find(entry => entry.bundle.item.slotId !== sample)!;
  Object.assign(unsampled, { deepAudit: undefined });
  expect(auditFastBatch(batch).errors).toEqual([]);
  selected.deepAudit.reviewer = selected.integralReview.reviewer;
  expect(auditFastBatch(batch).status).toBe('BLOCKED');
});
