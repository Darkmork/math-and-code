import { describe, expect, it } from 'vitest';
import { loadCurriculum, validateSource } from './paes-curriculum.mjs';
import sourceSchema from '../paes-agents/schemas/source.schema.json' with { type: 'json' };
import registry from '../paes-agents/sources/registry.json' with { type: 'json' };

const version = 'admision-2027';
const axes = ['numeros', 'algebra_y_funciones', 'geometria', 'probabilidad_y_estadistica'];
const skills = ['resolver_problemas', 'modelar', 'representar', 'argumentar'];

describe('loadCurriculum', () => {
  it('loads the verified regular M1 format and topics', () => {
    const rules = loadCurriculum('M1', version);

    expect(rules).toMatchObject({
      test: 'M1',
      version,
      verified: true,
      officialSourceUrl: 'https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m1.pdf',
      publishedOn: '2026-03-19',
      totalQuestions: 65,
      scoredQuestions: 60,
      optionCounts: [4],
      durationMinutes: 140,
      supportsDataSufficiency: false,
      axes,
      skills,
    });
    expect(rules.contents.numeros).toEqual([
      'Números enteros y racionales', 'Porcentaje', 'Potencias y raíces enésimas',
    ]);
  });

  it('loads the verified regular M2 format for Admisión 2027', () => {
    const rules = loadCurriculum('M2', version);

    expect(rules).toMatchObject({
      test: 'M2',
      version,
      verified: true,
      officialSourceUrl: 'https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m2.pdf',
      publishedOn: '2026-03-19',
      totalQuestions: 55,
      scoredQuestions: 50,
      optionCounts: [4, 5],
      durationMinutes: 140,
      supportsDataSufficiency: true,
      axes,
      skills,
    });
  });

  it('combines all M1 topics with only the specified M2 extensions', () => {
    const m1 = loadCurriculum('M1', version);
    const m2 = loadCurriculum('M2', version);

    expect(m2.extensions).toEqual({
      numeros: ['números reales', 'matemática financiera', 'logaritmos'],
      algebra_y_funciones: [
        'clasificación de soluciones de sistemas 2×2',
        'funciones potencia, exponencial y logarítmica',
        'funciones seno y coseno',
      ],
      geometria: [
        'homotecia', 'razones trigonométricas', 'relaciones métricas en la circunferencia',
        'esfera', 'rectas en el plano',
      ],
      probabilidad_y_estadistica: [
        'dispersión', 'probabilidad condicional', 'permutación y combinatoria', 'modelos binomial y normal',
      ],
    });
    for (const axis of axes) {
      expect(m2.contents[axis]).toEqual([...m1.contents[axis], ...m2.extensions![axis]]);
    }
  });

  it.each(['admision-2026', 'admision-2028', ''])('blocks unavailable M2 version %j', (requested) => {
    expect(() => loadCurriculum('M2', requested)).toThrow(/M2.+admision-2027/);
  });

  it('rejects unsupported tests', () => {
    // @ts-expect-error verifies the runtime guard for unchecked callers
    expect(() => loadCurriculum('M3', version)).toThrow(/M3/);
  });

  it('does not let callers alter verified rules for a later load', () => {
    const rules = loadCurriculum('M2', version);
    rules.contents.numeros.push('unverified topic');

    expect(loadCurriculum('M2', version).contents.numeros).not.toContain('unverified topic');
  });
});

describe('source schema URL shape', () => {
  const shape = new RegExp(sourceSchema.$defs.webUrl.pattern, 'u');

  it.each([
    ['https://', false],
    ['ftp://example.org/terms', false],
    ['https://example.org/terms pending', false],
    ['https://%EF%BC%8Fexample.org/', true],
    ['https://example.org:65536/terms', true],
    ['https://example.org/%zz', true],
    ['https://%65xample.org/terms', true],
  ] as const)('checks the HTTP(S) scheme, authority and nonblank text in %j', (value, validShape) => {
    expect(shape.test(value)).toBe(validShape);
  });
});

describe('validateSource', () => {
  const source = {
    id: 'reviewed-concept-source',
    title: 'Example Reviewed Concept Source',
    url: 'https://example.org/math/concepts',
    holder: 'Example Rights Holder',
    license: 'CC-BY-4.0',
    allowedUses: ['conceptual_reference'],
    attribution: 'Example Reviewed Concept Source, Example Rights Holder, CC BY 4.0',
    licenseEvidence: 'https://example.org/math/concepts#license',
    accessedOn: '2026-11-30',
    restrictions: ['Credit the source and link to its license.'],
  };

  it('accepts a compatible source with recorded rights evidence', () => {
    expect(validateSource(source)).toEqual({ valid: true, errors: [] });
  });

  it.each([undefined, '', '   '])('blocks a free URL with missing license evidence %j', (licenseEvidence) => {
    const result = validateSource({ ...source, licenseEvidence });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/licenseEvidence/)]));
  });

  it.each(['unknown', 'approval from the publisher', 'https://', 'https://example.org/license pending'])(
    'blocks license evidence without a checkable URL %j', (licenseEvidence) => {
      const result = validateSource({ ...source, licenseEvidence });

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/licenseEvidence/)]));
    },
  );

  it('accepts explicit permission with a documented permission URL', () => {
    expect(validateSource({
      ...source,
      license: 'EXPLICIT-PERMISSION',
      licenseEvidence: 'https://example.org/permissions/reviewed-concept-source.pdf',
    })).toEqual({ valid: true, errors: [] });
  });

  it.each([
    ['https://example.org/%zz', false],
    ['https://%z5xample.org/terms', false],
    ['https://%2Fexample.org/terms', false],
    ['https://%EF%BC%8Fexample.org/', false],
    ['https://%E2%80%8Dexample.org/', false],
    ['https://%FFexample.org/terms', false],
    ['https://ex%C3ample.org/terms', false],
    ['https://ex%E0%80%AFample.org/terms', false],
    ['https://%65xample.org:99999/terms', false],
    ['https://example.org:99999/terms', false],
    ['https://example.org:65536/terms', false],
    ['https://example.org/términos', false],
    ['https://example.org/#terms#license', false],
    ['https://256.256.256.256/terms', false],
    ['https://192.0.2.1/t%C3%A9rminos', true],
    ['https://%65xample.org/terms', true],
    ['https://%EF%BD%85xample.org/terms', true],
    ['https://%C3%A9xample.org/terms', true],
    ['https://%E4%BE%8B.org/%FF%2F', true],
    ['https://%F0%9F%98%80.org/terms', true],
    ['https://example.org:65535/terms%20of%20use', true],
  ])('checks URL semantics for %j in both the source and license evidence', (url, valid) => {
    expect.soft(validateSource({ ...source, url }).valid).toBe(valid);
    expect(validateSource({ ...source, licenseEvidence: url }).valid).toBe(valid);
  });

  it('accepts a third-party source URL with an escaped hostname and a valid port', () => {
    expect(validateSource({ ...source, url: 'https://%65xample.org:8443/math/concepts' })).toEqual({
      valid: true,
      errors: [],
    });
  });

  it.each(['unknown', 'free to read', 'CC-BY-NC-4.0'])('blocks unverified or incompatible license %j', (license) => {
    const result = validateSource({ ...source, license });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/license/)]));
  });

  it('accepts each official PDF as a curriculum reference only', () => {
    expect(registry.sources.map((record) => record.url)).toEqual([
      loadCurriculum('M1', version).officialSourceUrl,
      loadCurriculum('M2', version).officialSourceUrl,
    ]);
    for (const record of registry.sources) {
      expect(record.allowedUses).toEqual(['curriculum_reference']);
      expect(validateSource(record)).toEqual({ valid: true, errors: [] });
      const result = validateSource({ ...record, allowedUses: ['conceptual_reference'] });
      expect(result.valid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/curriculum_reference/)]));
    }
  });

  it.each([
    { id: 'demre-m1-admision-2027', url: 'https://example.org/another-publication' },
    { id: 'other-source-id', url: 'https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m1.pdf' },
    { id: 'other-source-id', url: 'https://%64emre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m1.pdf' },
    { id: 'other-source-id', url: 'https://%EF%BD%84emre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m1.pdf' },
    { id: 'other-source-id', url: 'http://www.DEMRE.cl/publicaciones/%70df/2027-26-03-19-temario-paes-regular-m1.pdf?ref=1#page=3' },
  ])('preserves DEMRE rights when a registered ID or official URL matches %#', (identity) => {
    const result = validateSource({ ...source, ...identity });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.stringMatching(/license.*DEMRE-REFERENCE-ONLY/),
      expect.stringMatching(/allowedUses.*curriculum_reference/),
    ]));
  });

  it('blocks pairing a registered DEMRE ID with a different document URL', () => {
    const [m1, m2] = registry.sources;
    const result = validateSource({ ...m1, url: m2.url });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/url.*registered DEMRE/)]));
  });

  it.each(['https://demre.cl:8443', 'https://demre.cl:443', 'http://demre.cl:80', 'https://%64emre.cl:443', 'https://%EF%BD%84emre.cl:443'])(
    'blocks an explicit port in the official DEMRE source URL %j', (origin) => {
      const [record] = registry.sources;
      const url = `${origin}${new URL(record.url).pathname}`;
      const result = validateSource({ ...record, url });

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/url.*port/)]));
    },
  );

  it('blocks a different evidence URL for a registered DEMRE source', () => {
    const [record] = registry.sources;
    const result = validateSource({ ...record, licenseEvidence: 'https://example.org/unrelated-license' });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/licenseEvidence.*registered/)]));
  });

  it('blocks the DEMRE classification for an unregistered publication', () => {
    const result = validateSource({ ...source, license: 'DEMRE-REFERENCE-ONLY', allowedUses: ['curriculum_reference'] });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/registered DEMRE/)]));
  });

  it('blocks missing attribution and access metadata with field-specific errors', () => {
    const result = validateSource({ ...source, holder: '', attribution: ' ', url: 'http://', accessedOn: '2026-02-30' });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.stringMatching(/holder/), expect.stringMatching(/attribution/),
      expect.stringMatching(/url/), expect.stringMatching(/accessedOn/),
    ]));
  });

  it('rejects missing entries in permission and restriction lists', () => {
    const result = validateSource({ ...source, allowedUses: new Array(1), restrictions: new Array(1) });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.stringMatching(/allowedUses/), expect.stringMatching(/restrictions/),
    ]));
  });
});
