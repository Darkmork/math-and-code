import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auditPilot, validatePilotBlueprint } from './paes-pilot-audit.mjs';

const blueprint = JSON.parse(readFileSync(new URL('../paes-agents/blueprints/pilot-20.json', import.meta.url), 'utf8'));

function itemFor(slot: any, index: number) {
  const author = `author-${index + 1}`;
  return {
    itemId: `ITEM-${String(index + 1).padStart(3, '0')}`,
    slotId: slot.slotId,
    status: 'APPROVED',
    prueba: slot.prueba,
    curriculumVersion: slot.curriculumVersion,
    eje: slot.eje,
    habilidad: slot.habilidad,
    dificultad: { nivel: slot.dificultad },
    correctKey: slot.claveObjetivo,
    estimatedTimeSeconds: slot.tiempoObjetivoSegundos,
    author,
    reviews: {
      math: { reviewer: `math-${index + 1}`, verdict: 'pass' },
      language: { reviewer: `language-${index + 1}`, verdict: 'pass' },
      rights: { reviewer: `rights-${index + 1}`, verdict: 'pass' },
      duplicates: { reviewer: `duplicates-${index + 1}`, verdict: 'pass' },
    },
    sources: [{
      id: 'licensed-source', title: 'Fuente abierta', url: 'https://example.test/source', holder: 'Example',
      license: 'CC-BY-4.0', allowedUses: ['conceptual_reference'], attribution: 'Example, fuente abierta.',
      licenseEvidence: 'https://example.test/license', accessedOn: '2026-11-30', restrictions: [],
    }],
    familyId: `family-${index + 1}`,
    portableBundle: { valid: true, canonicalHash: `hash-${index + 1}`, noteHash: `hash-${index + 1}` },
  };
}

const completePilot = () => blueprint.slots.map(itemFor);

describe('validatePilotBlueprint', () => {
  it('accepts a versioned 10 M1 / 10 M2 readiness blueprint with all axes represented', () => {
    expect(validatePilotBlueprint(blueprint)).toEqual({ valid: true, errors: [] });
  });

  it('rejects an unverified M2 curriculum and malformed slot distribution', () => {
    const bad = structuredClone(blueprint);
    bad.slots[10].curriculumVersion = 'admision-2026';
    bad.slots[19].prueba = 'M1';
    const result = validatePilotBlueprint(bad);
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.stringMatching(/M2.*admision-2027/i),
      expect.stringMatching(/10.*M1.*10.*M2/i),
    ]));
  });
});

describe('auditPilot', () => {
  it('returns a detailed blocking readiness report when no real items exist yet', () => {
    const report = auditPilot([], blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.summary).toMatchObject({ expected: 20, received: 0, m1: 0, m2: 0 });
    expect(report.errors).toContain('Faltan 20 ítems para completar los 20 cupos del piloto.');
    expect(report.missingSlots).toHaveLength(20);
  });

  it('passes a complete independently reviewed, licensed and portable pilot', () => {
    const report = auditPilot(completePilot(), blueprint);
    expect(report.status).toBe('PASS');
    expect(report.errors).toEqual([]);
    expect(report.summary).toMatchObject({ expected: 20, received: 20, m1: 10, m2: 10 });
    expect(report.coverage.axes).toEqual(expect.arrayContaining([
      'numeros', 'algebra_y_funciones', 'geometria', 'probabilidad_y_estadistica',
    ]));
  });

  it('blocks incomplete split, missing coverage and curriculum drift', () => {
    const items = completePilot().slice(0, 10);
    items[0].curriculumVersion = 'admision-2026';
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/10 M1 y 10 M2/);
    expect(report.errors.join('\n')).toMatch(/currículo/i);
    expect(report.missingSlots).toHaveLength(10);
  });

  it('blocks self-approval, blocked sources, repeated families and nonportable bundles', () => {
    const items = completePilot();
    items[1].reviews.math.reviewer = items[1].author;
    items[2].sources[0].license = 'unknown';
    items[3].familyId = items[4].familyId;
    items[5].portableBundle.valid = false;
    items[6].portableBundle.noteHash = 'different-hash';
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/autoaprobación/i);
    expect(report.errors.join('\n')).toMatch(/licencia/i);
    expect(report.errors.join('\n')).toMatch(/familia/i);
    expect(report.errors.join('\n')).toMatch(/portable/i);
    expect(report.errors.join('\n')).toMatch(/hash/i);
  });

  it('blocks a superficially licensed source whose complete rights record is invalid', () => {
    const items = completePilot();
    delete items[0].sources[0].holder;
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/registro de fuente/i);
  });

  it('blocks slot mismatch, unbalanced keys, invalid difficulty and excess timing', () => {
    const items = completePilot();
    items[0].eje = 'geometria';
    for (const item of items) item.correctKey = 'A';
    items[1].dificultad.nivel = 7;
    items[2].estimatedTimeSeconds = 10_000;
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/cupo.*eje/i);
    expect(report.errors.join('\n')).toMatch(/balance.*claves/i);
    expect(report.errors.join('\n')).toMatch(/dificultad/i);
    expect(report.errors.join('\n')).toMatch(/tiempo/i);
  });

  it('blocks keys assigned to the wrong slots even when the global balance remains unchanged', () => {
    const items = completePilot();
    [items[0].correctKey, items[1].correctKey] = [items[1].correctKey, items[0].correctKey];
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/clave.*cupo/i);
  });
});
