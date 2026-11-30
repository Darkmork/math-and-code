import { describe, expect, it } from 'vitest';
import { getGuideAccess } from './guide-access';

const chapters = [
  { id: 'M1-01', level: 'M1', number: '01', questionsCount: 60, kind: 'regular' },
  { id: 'M1-02', level: 'M1', number: '02', questionsCount: 60, kind: 'regular' },
  { id: 'M2-01', level: 'M2', number: '01', questionsCount: 60, kind: 'regular' },
  { id: 'M2-02', level: 'M2', number: '02', questionsCount: 60, kind: 'regular' },
];

describe('getGuideAccess', () => {
  it('mantiene todas las guías visibles para perfiles antiguos sin configuración', () => {
    const access = getGuideAccess(chapters, {});
    expect(Object.values(access).every(guide => guide.visible)).toBe(true);
  });

  it('oculta todas las guías a una cuenta nueva que todavía no tiene asignaciones', () => {
    const access = getGuideAccess(chapters, { guidePlan: 'M1', enabledGuideIds: [] });
    expect(Object.values(access).every(guide => !guide.visible)).toBe(true);
  });

  it('muestra solamente las guías asignadas que pertenecen al plan', () => {
    const access = getGuideAccess(chapters, {
      guidePlan: 'M1',
      enabledGuideIds: ['M1-02', 'M2-01'],
    });
    expect(access['M1-02'].visible).toBe(true);
    expect(access['M1-01'].visible).toBe(false);
    expect(access['M2-01'].visible).toBe(false);
  });

  it('permite asignar guías de ambos niveles en el plan combinado', () => {
    const access = getGuideAccess(chapters, {
      guidePlan: 'M1M2',
      enabledGuideIds: ['M1-01', 'M2-02'],
    });
    expect(access['M1-01'].visible).toBe(true);
    expect(access['M2-02'].visible).toBe(true);
  });
});
