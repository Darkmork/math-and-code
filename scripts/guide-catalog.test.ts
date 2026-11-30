import { describe, expect, it } from 'vitest';
import { GUIDE_CATALOG, getGuideCatalog } from './guide-catalog.mjs';

describe('GUIDE_CATALOG', () => {
  it('contains the 63 downloadable guides', () => {
    expect(GUIDE_CATALOG).toHaveLength(63);
  });
  it('describes the complete official M1 2.1 bank', () => {
    const m1 = GUIDE_CATALOG.filter(guide => guide.level === 'M1' && guide.kind === 'regular');
    expect(m1).toHaveLength(21);
    expect(m1.reduce((total, guide) => total + guide.expectedCount, 0)).toBe(1260);
    expect(m1.map(({ id, title, axis }) => ({ id, title, axis }))).toEqual([
      { id: 'M1-01', title: 'Números enteros', axis: 'numeros' },
      { id: 'M1-02', title: 'Números racionales', axis: 'numeros' },
      { id: 'M1-03', title: 'Porcentaje', axis: 'numeros' },
      { id: 'M1-04', title: 'Potencias y raíces', axis: 'numeros' },
      { id: 'M1-05', title: 'Álgebra', axis: 'algebra' },
      { id: 'M1-06', title: 'Proporcionalidad', axis: 'algebra' },
      { id: 'M1-07', title: 'Ecuaciones y sistemas de ecuaciones', axis: 'algebra' },
      { id: 'M1-08', title: 'Números reales', axis: 'numeros' },
      { id: 'M1-09', title: 'Desigualdades e inecuaciones', axis: 'algebra' },
      { id: 'M1-10', title: 'Función lineal y afín', axis: 'algebra' },
      { id: 'M1-11', title: 'Ecuación de segundo grado', axis: 'algebra' },
      { id: 'M1-12', title: 'Función cuadrática', axis: 'algebra' },
      { id: 'M1-13', title: 'Ángulos y triángulos', axis: 'geometria' },
      { id: 'M1-14', title: 'Pitágoras, Euclides y áreas', axis: 'geometria' },
      { id: 'M1-15', title: 'Cuadriláteros y círculos', axis: 'geometria' },
      { id: 'M1-16', title: 'Cuerpos geométricos', axis: 'geometria' },
      { id: 'M1-17', title: 'Transformaciones isométricas', axis: 'geometria' },
      { id: 'M1-18', title: 'Semejanza y modelos a escala', axis: 'geometria' },
      { id: 'M1-19', title: 'Tablas, gráficos y promedio', axis: 'probabilidad' },
      { id: 'M1-20', title: 'Medidas de posición', axis: 'probabilidad' },
      { id: 'M1-21', title: 'Probabilidades', axis: 'probabilidad' },
    ]);
  });

  it('describes the 34-guide official M2 plan with 1,620 exercises', () => {
    const m2 = GUIDE_CATALOG.filter(guide => guide.level === 'M2' && guide.kind === 'regular');
    expect(m2).toHaveLength(34);
    expect(m2.reduce((total, guide) => total + guide.expectedCount, 0)).toBe(1620);
    expect(m2.slice(0, 21).every(guide => guide.expectedCount === 40)).toBe(true);
    expect(m2.slice(21).every(guide => guide.expectedCount === 60)).toBe(true);
    expect(getGuideCatalog('M2-13')?.title).toBe('Ángulos y triángulos');
    expect(getGuideCatalog('M2-22')?.title).toBe('Matemática financiera');
    expect(getGuideCatalog('M2-34')?.title).toBe('Modelos probabilísticos');
  });

  it('adds four 50-question integrative guides at the end of each level', () => {
    const integrative = GUIDE_CATALOG.filter(guide => guide.kind === 'integrative');
    expect(integrative).toHaveLength(8);
    expect(integrative.reduce((total, guide) => total + guide.expectedCount, 0)).toBe(400);
    expect(integrative.map(guide => guide.id)).toEqual([
      'M1-I1', 'M1-I2', 'M1-I3', 'M1-I4',
      'M2-I1', 'M2-I2', 'M2-I3', 'M2-I4',
    ]);
  });

  it('marks Números reales as a support guide and every guide as version 2.1', () => {
    expect(getGuideCatalog('M1-08').officialUnit).toBe('Números (guía de apoyo)');
    expect(new Set(GUIDE_CATALOG.map((guide) => guide.version))).toEqual(new Set(['2.1']));
  });
});
