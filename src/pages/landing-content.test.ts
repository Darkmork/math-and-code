import { describe, expect, it } from 'vitest';
import { landingContent } from './landing-content';

describe('landing content contract', () => {
  it('publishes the exact M1 curriculum totals', () => {
    expect(landingContent.m1.guides).toBe(21);
    expect(landingContent.m1.exercises).toBe(1260);
    expect(landingContent.m1.axes.map((axis) => axis.exercises)).toEqual([300, 420, 360, 180]);
    expect(landingContent.m1.axes.reduce((sum, axis) => sum + axis.exercises, 0)).toBe(1260);
  });

  it('describes M2 honestly and routes to practice and login', () => {
    expect(landingContent.m2.status).toBe('En preparación');
    expect(landingContent.m2.publicExercises).toBe(8);
    expect(landingContent.actions.practice).toBe('/practica-gratis');
    expect(landingContent.actions.login).toBe('/login');
  });

  it('does not offer public account creation', () => {
    expect(JSON.stringify(landingContent).toLowerCase()).not.toMatch(/crear cuenta|registrarse|registro gratis|cuenta gratuita/);
  });

  it('covers the four official DEMRE axes and references the official 2027 syllabus', () => {
    expect(landingContent.m1.axes.map((axis) => axis.name)).toEqual([
      'Números', 'Álgebra y funciones', 'Geometría', 'Probabilidad y estadística',
    ]);
    expect(landingContent.demre.url).toContain('demre.cl/publicaciones/2027/');
    expect(landingContent.demre.label).toMatch(/temario oficial DEMRE/i);
  });

  it('keeps the four additional teaching services visible', () => {
    expect(landingContent.otherClasses.map((item) => item.name)).toEqual([
      'Enseñanza media', 'Álgebra y cálculo universitario', 'Programación Python', 'Excel aplicado',
    ]);
  });
});
