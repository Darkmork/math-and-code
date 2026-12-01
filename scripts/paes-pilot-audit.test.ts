import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { auditPilot, validatePilotBlueprint } from './paes-pilot-audit.mjs';
import { exportPortableItem, parseItemNote, renderItemNote } from './paes-obsidian-item.mjs';
import { transitionItem } from './paes-item-workflow.mjs';
import sources from '../paes-agents/sources/registry.json';

const blueprint = JSON.parse(readFileSync(new URL('../paes-agents/blueprints/pilot-20.json', import.meta.url), 'utf8'));

const testRoot = mkdtempSync(join(tmpdir(), 'paes-pilot-audit-'));
const templatePath = fileURLToPath(new URL('../paes-agents/templates/item.md', import.meta.url));
const template = parseItemNote(readFileSync(templatePath, 'utf8'), dirname(templatePath));
const difficultyLabels = ['muy_baja', 'baja', 'intermedia', 'alta', 'muy_alta'];
const contentByAxis: Record<string, string> = {
  numeros: 'Porcentaje', algebra_y_funciones: 'Función lineal y afín', geometria: 'Figuras geométricas',
  probabilidad_y_estadistica: 'Reglas de las probabilidades',
};
const reviews = Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [role, {
  reviewer: `reviewer-${role}`, verdict: 'pass', evidence: `Revisión independiente ${role}.`,
}]));
const operator = { actor: 'coordinator', reason: 'Ciclo editorial de prueba.', at: '2026-11-30T12:00:00Z' };
const uniquePrompts = [
  'Una alfarera clasifica esmaltes opacos.', 'Un cartógrafo compara senderos costeros.',
  'Una botánica registra brotes estivales.', 'Un músico ordena compases sincopados.',
  'Una astrónoma cataloga nebulosas tenues.', 'Un apicultor distribuye panales nuevos.',
  'Una restauradora examina vitrales góticos.', 'Un geólogo describe estratos volcánicos.',
  'Una bibliotecaria organiza manuscritos medievales.', 'Un cocinero combina especias aromáticas.',
  'Una navegante ajusta velas triangulares.', 'Un escultor pule superficies de mármol.',
  'Una veterinaria observa aves migratorias.', 'Un urbanista diseña plazas arboladas.',
  'Una fotógrafa revela placas monocromas.', 'Un carpintero ensambla marcos livianos.',
  'Una arqueóloga documenta mosaicos romanos.', 'Un jardinero trasplanta arbustos nativos.',
  'Una meteoróloga interpreta nubes lenticulares.', 'Un tejedor selecciona fibras naturales.',
];

afterAll(() => rmSync(testRoot, { recursive: true, force: true }));

function itemFor(slot: any, index: number) {
  const author = `author-${index + 1}`;
  let record = {
    ...template,
    itemId: `ITEM-${String(index + 1).padStart(3, '0')}`,
    slotId: slot.slotId,
    familyId: slot.familyId,
    prueba: slot.prueba,
    curriculumVersion: slot.curriculumVersion,
    eje: slot.eje,
    habilidad: slot.habilidad,
    unit: slot.eje,
    content: contentByAxis[slot.eje],
    dificultad: { ...template.dificultad, nivel: slot.dificultad, etiqueta: difficultyLabels[slot.dificultad - 1] },
    correctKey: slot.claveObjetivo,
    estimatedTimeSeconds: slot.tiempoObjetivoSegundos,
    author,
    stem: uniquePrompts[index],
    data: `Contexto exclusivo: ${uniquePrompts[index].toLowerCase()}`,
    distractors: template.options.filter(option => option.key !== slot.claveObjetivo)
      .map(option => ({ key: option.key, rationale: `Error plausible ${option.key}.` })),
    sources: [sources.sources[slot.prueba === 'M1' ? 0 : 1]],
  };
  for (const to of ['BRIEF', 'DRAFT', 'PARALLEL_REVIEW', 'PROVISIONALLY_CALIBRATED', 'APPROVED']) {
    if (to === 'PROVISIONALLY_CALIBRATED') record = { ...record, reviews };
    record = transitionItem(record, { ...operator, to });
  }
  const directory = join(testRoot, record.itemId);
  mkdirSync(directory);
  writeFileSync(join(directory, `${record.itemId}.md`), renderItemNote(record));
  return exportPortableItem(directory);
}

const basePilot = blueprint.slots.map(itemFor);
const completePilot = () => structuredClone(basePilot);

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

  it('rejects contradictory or disabled mandatory constraints even when slots look valid', () => {
    const bad = structuredClone(blueprint);
    Object.assign(bad.constraints, {
      itemCount: 19, m1Count: 9, maxTotalSeconds: -1, requireIndependentReviews: false,
      requireCompatibleLicense: false, requirePortableBundle: false, allowRepeatedFamily: true,
    });
    const result = validatePilotBlueprint(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.join('\n')).toMatch(/itemCount/);
    expect(result.errors.join('\n')).toMatch(/m1Count/);
    expect(result.errors.join('\n')).toMatch(/maxTotalSeconds/);
    expect(result.errors.join('\n')).toMatch(/requireIndependentReviews/);
    expect(result.errors.join('\n')).toMatch(/requireCompatibleLicense/);
    expect(result.errors.join('\n')).toMatch(/requirePortableBundle/);
    expect(result.errors.join('\n')).toMatch(/allowRepeatedFamily/);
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

  it('rejects twenty fabricated summaries with arbitrary matching hashes', () => {
    const fake = blueprint.slots.map((slot: any, index: number) => ({
      itemId: 'FAKE', slotId: slot.slotId, status: 'APPROVED', prueba: slot.prueba,
      curriculumVersion: slot.curriculumVersion, eje: slot.eje, habilidad: slot.habilidad,
      dificultad: { nivel: slot.dificultad }, correctKey: slot.claveObjetivo,
      estimatedTimeSeconds: slot.tiempoObjetivoSegundos, author: `author-${index}`,
      reviews: Object.fromEntries(['math', 'language', 'rights', 'duplicates'].map(role => [role, {
        reviewer: `${role}-${index}`, verdict: 'pass',
      }])),
      sources: [sources.sources[slot.prueba === 'M1' ? 0 : 1]], familyId: `family-${index}`,
      portableBundle: { valid: true, canonicalHash: `hash-${index}`, noteHash: `hash-${index}` },
    }));
    const report = auditPilot(fake, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/portable|export|bundle|itemId/i);
  });

  it('rejects duplicate canonical item identities', () => {
    const items = completePilot();
    items[1].item.itemId = items[0].item.itemId;
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/itemId.*repetido/i);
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

  it('runs the Task 6 duplicate screen instead of trusting declared families and verdicts', () => {
    const items = completePilot();
    items[1].item.stem = items[0].item.stem;
    items[1].item.data = items[0].item.data;
    items[1].item.familyId = 'a-different-declared-family';
    items[1].item.reviews.duplicates = {
      reviewer: 'duplicate-reviewer', verdict: 'pass', evidence: 'Sin coincidencias declaradas.',
    };
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/duplicad|coincidencia.*ITEM-001|ITEM-001.*revisi[oó]n/i);
  });

  it('blocks incomplete split, missing coverage and curriculum drift', () => {
    const items = completePilot().slice(0, 10);
    items[0].item.curriculumVersion = 'admision-2026';
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/10 M1 y 10 M2/);
    expect(report.errors.join('\n')).toMatch(/currículo/i);
    expect(report.missingSlots).toHaveLength(10);
  });

  it('blocks self-approval, blocked sources, repeated families and nonportable bundles', () => {
    const items = completePilot();
    items[1].item.reviews.math.reviewer = items[1].item.author;
    items[2].item.sources[0].license = 'unknown';
    items[3].item.familyId = items[4].item.familyId;
    items[5].sha256 = '0'.repeat(64);
    items[6].note.markdown += '\n';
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
    delete items[0].item.sources[0].holder;
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/registro de fuente/i);
  });

  it('blocks slot mismatch, unbalanced keys, invalid difficulty and excess timing', () => {
    const items = completePilot();
    items[0].item.eje = 'geometria';
    for (const bundle of items) bundle.item.correctKey = 'A';
    items[1].item.dificultad.nivel = 7;
    items[2].item.estimatedTimeSeconds = 10_000;
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/cupo.*eje/i);
    expect(report.errors.join('\n')).toMatch(/balance.*claves/i);
    expect(report.errors.join('\n')).toMatch(/dificultad/i);
    expect(report.errors.join('\n')).toMatch(/tiempo/i);
  });

  it('blocks keys assigned to the wrong slots even when the global balance remains unchanged', () => {
    const items = completePilot();
    [items[0].item.correctKey, items[1].item.correctKey] = [items[1].item.correctKey, items[0].item.correctKey];
    const report = auditPilot(items, blueprint);
    expect(report.status).toBe('BLOCKED');
    expect(report.errors.join('\n')).toMatch(/clave.*cupo/i);
  });
});
