import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { families as m1 } from '../paes-agents/families/m1.mjs';
import { families as m2 } from '../paes-agents/families/m2.mjs';

const read = (path) => JSON.parse(readFileSync(new URL('../paes-agents/' + path, import.meta.url), 'utf8'));
const catalog = read('seed-cards/index.json');
const schema = read('schemas/seed-cards.schema.json');
const validate = new Ajv2020().compile(schema);
const registry = read('sources/registry.json');
const families = [...m1, ...m2];

describe('catálogo versionado de semillas abstractas', () => {
  it('valida el catálogo completo con su esquema cerrado', () => {
    expect(validate(catalog), JSON.stringify(validate.errors)).toBe(true);
  });

  it('mantiene el vocabulario editorial en etiquetas breves sin rutas ni datos de instancia', () => {
    for (const name of ['estructura', 'tarea', 'dificultad', 'error']) {
      for (const label of schema.$defs[name].enum) {
        expect(label).toMatch(/^[a-záéíóúñü]+(?: [a-záéíóúñü]+){1,13}$/u);
        expect(label).not.toMatch(/^(?:calcula|cuánto|cuál|considera|determina|elige|identifica|selecciona|supón)\b/u);
      }
    }
  });

  it('vincula cada semilla con exactamente una familia y todos sus modos actuales', () => {
    const familyIds = catalog.cards.map(card => card.familyId).sort();
    expect(familyIds).toEqual(families.map(family => family.familyId).sort());
    for (const family of families) {
      const card = catalog.cards.find(candidate => candidate.familyId === family.familyId);
      expect(card).toMatchObject({
        seedId: 'seed-' + family.familyId,
        familyVersion: family.version,
        prueba: family.prueba,
        eje: family.eje,
        habilidad: family.habilidad,
        representaciones: family.representations,
      });
      expect(card.modes.toSorted()).toEqual(family.modes.toSorted());
    }
  });

  it('limita cada rol a la evidencia identificada y al uso curricular registrado', () => {
    for (const card of catalog.cards) {
      const curriculum = read('curriculum/' + card.prueba.toLowerCase() + '-admision-2027.json');
      const official = registry.sources.find(source => source.id === curriculum.officialSourceId);
      expect(official.allowedUses).toContain('curriculum_reference');
      expect(card.provenance).toEqual(expect.arrayContaining([
        { category: 'DEMRE', role: 'curriculum', referenceId: official.id },
        { category: 'otros', role: 'pattern', referenceId: card.familyId },
      ]));
      expect(card.allowedSourceRoles.toSorted()).toEqual(card.provenance.map(source => source.role).sort());
    }
  });

  it.each([
    { stem: 'Un vehículo cambia de sentido.' },
    { options: [{ key: 'A', text: 'Un cuarto' }] },
    { tarea: 'Determinar cuántas personas subieron al último tren' },
    { estructura: 'una caja contiene fichas de distinto tamaño' },
    { dificultadLevers: ['posición inicial negativa', '1200, 3400, 5610, 7890'] },
    { distractorArchetypes: ['A) cinco', 'B) diez'] },
    { representaciones: ['file:///directorio/privado/material'] },
    { modes: ['../../archivo'] },
    { allowedSourceRoles: ['reproduce'] },
    { provenance: [catalog.cards[0].provenance[0], { category: 'otros', role: 'pattern', referenceId: '/home/persona/archivo' }] },
    { copyProhibitions: ['enunciados'] },
  ])('rechaza texto libre, datos de ítems y referencias fuera del contrato (%j)', patch => {
    const modified = structuredClone(catalog);
    Object.assign(modified.cards[0], patch);
    expect(validate(modified)).toBe(false);
  });
});
