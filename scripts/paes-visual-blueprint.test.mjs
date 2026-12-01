import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';

const read = path => JSON.parse(readFileSync(new URL('../paes-agents/' + path, import.meta.url), 'utf8'));
const blueprint = read('blueprints/m1-exam-65-visual.json');
const curriculum = read('curriculum/m1-admision-2027.json');
const validate = new Ajv2020().compile(read('schemas/m1-exam-65-visual.schema.json'));
const { slots } = blueprint;
const quotas = [
  { eje: 'numeros', count: 21, figures: 2 },
  { eje: 'algebra_y_funciones', count: 20, figures: 3 },
  { eje: 'geometria', count: 11, figures: 9 },
  { eje: 'probabilidad_y_estadistica', count: 13, figures: 4 },
];

describe('matriz visual de ensayo M1 de 65 preguntas', () => {
  it('cumple el esquema y numera los cupos en cuatro bloques consecutivos', () => {
    expect(validate(blueprint), JSON.stringify(validate.errors)).toBe(true);
    expect(slots).toHaveLength(curriculum.totalQuestions);
    expect(slots.map(slot => slot.eje)).toEqual(quotas.flatMap(({ eje, count }) => Array(count).fill(eje)));
    slots.forEach(({ numero, slotId }, index) => {
      expect(numero).toBe(index + 1);
      expect(slotId).toBe('M1-' + String(index + 1).padStart(2, '0'));
    });
  });

  it('cubre cada unidad y habilidad del currículo de admisión 2027', () => {
    expect(blueprint.curriculumVersion).toBe(curriculum.version);
    expect(blueprint.prueba).toBe(curriculum.test);
    expect(new Set(slots.map(slot => slot.habilidad))).toEqual(new Set(curriculum.skills));
    for (const eje of curriculum.axes) {
      const contents = slots.filter(slot => slot.eje === eje).map(slot => slot.contenido);
      expect(new Set(contents)).toEqual(new Set(curriculum.contents[eje]));
    }
  });

  it('conserva la cuota visual de cada eje y el perfil editorial de la forma', () => {
    for (const { eje, figures } of quotas) {
      expect(slots.filter(slot => slot.eje === eje && slot.requiereFigura)).toHaveLength(figures);
    }
    expect(['A', 'B', 'C', 'D'].map(key => slots.filter(slot => slot.claveObjetivo === key).length))
      .toEqual([17, 16, 16, 16]);
    expect([1, 2, 3, 4, 5].map(level => slots.filter(slot => slot.dificultad === level).length))
      .toEqual([7, 15, 24, 14, 5]);
    expect(curriculum.skills.map(skill => slots.filter(slot => slot.habilidad === skill).length))
      .toEqual([37, 8, 13, 7]);
  });

  it('vincula cada cupo visual con una única ficha y la misma tarea matemática', () => {
    const { specs } = read('visual-items/m1-visual-specs.json');
    const visualSlots = slots.filter(slot => slot.requiereFigura);
    const byId = new Map(specs.map(spec => [spec.id, spec]));
    expect(specs).toHaveLength(visualSlots.length);
    expect(new Set(visualSlots.map(slot => slot.specId)).size).toBe(visualSlots.length);
    for (const slot of visualSlots) {
      expect(byId.get(slot.specId)).toMatchObject({
        slotId: slot.slotId,
        eje: slot.eje,
        contenido: slot.contenido,
        habilidad: slot.habilidad,
        dificultad: slot.dificultad,
        visualType: slot.tipoFigura,
        task: slot.objetivo,
      });
    }
  });

  it.each([
    { requiereFigura: false, tipoFigura: 'triangle', specId: null, representacion: 'verbal' },
    { requiereFigura: true, tipoFigura: null },
    { requiereFigura: true, tipoFigura: 'graph' },
    { requiereFigura: true, tipoFigura: 'triangle', representacion: 'verbal' },
    { requiereFigura: false, tipoFigura: null, specId: null, representacion: 'geométrica' },
    { specId: null },
    { specId: 'm1-visual-19' },
    { dificultad: 6 },
    { claveObjetivo: 'E' },
  ])('rechaza un contrato de slot incoherente (%j)', patch => {
    const invalid = structuredClone(blueprint);
    Object.assign(invalid.slots[1], patch);
    expect(validate(invalid)).toBe(false);
  });
});
