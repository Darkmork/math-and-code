const OFFICIAL_DEMRE_SOURCES = new Set([
  'DEMRE, Universidad de Chile',
  'Universidad de Chile / DEMRE — Modelo de Prueba Matemática, Proceso de Admisión 2020 (reconstruido como ensayo M2 de 55 preguntas, ver observaciones)',
  'DEMRE — Registro Propiedad Intelectual Nº 2024-A-4622',
  'DEMRE — Registro Propiedad Intelectual Nº 2023-A-8892',
]);

export function classifyChallengeSource(source) {
  if (String(source).startsWith('Creación propia (Claude)')) {
    return {
      origin: 'original',
      publicationStatus: 'eligible',
      rightsHolder: 'Jorge Gangale',
      displayNotice: 'Creación propia estilo PAES, alineada al temario DEMRE.',
      copyrightNotice: '© 2027 Jorge Gangale. Material de elaboración propia.',
    };
  }
  if (OFFICIAL_DEMRE_SOURCES.has(String(source))) {
    return {
      origin: 'official-demre',
      publicationStatus: 'blocked-pending-permission',
      rightsHolder: 'DEMRE de la Universidad de Chile',
      displayNotice: 'Fuente: ensayo DEMRE de la Universidad de Chile.',
      copyrightNotice: '© DEMRE de la Universidad de Chile. Uso sujeto a autorización del titular.',
    };
  }
  return null;
}
export function canSkipRejectedQuestion(classification) {
  return classification?.origin === 'official-demre';
}

export function normalizeChallengeDifficulty(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (['sencilla', 'baja', 'básica', 'basica'].includes(normalized)) return 'easy';
  if (['media', 'intermedia', 'intermedio'].includes(normalized)) return 'medium';
  if (['compleja', 'alta', 'media-alta', 'intermedia-alta', 'intermedio-alto'].includes(normalized)) return 'hard';
  return 'medium';
}

function relativeComplexity(question) {
  const textWeight = Math.min(4, String(question.text).length / 180);
  const optionWeight = Math.min(2, Object.values(question.options).join(' ').length / 240);
  const imageWeight = question.images.length ? 0.6 : 0;
  const skillWeight = ['Modelar', 'Argumentar'].includes(question.skill) ? 0.8 : 0;
  return textWeight + optionWeight + imageWeight + skillWeight;
}

export function assignRelativeDifficulty(questions) {
  const ordered = [...questions].sort((left, right) =>
    relativeComplexity(left) - relativeComplexity(right) || left.sourceId.localeCompare(right.sourceId));
  const easyEnd = Math.ceil(ordered.length * 0.3);
  const mediumEnd = Math.ceil(ordered.length * 0.8);
  return new Map(ordered.map((question, index) => [question.sourceId,
    index < easyEnd ? 'easy' : index < mediumEnd ? 'medium' : 'hard']));
}

function parseFrontmatter(markdown) {
  if (!String(markdown).startsWith('---')) throw new Error('Falta frontmatter.');
  const end = markdown.indexOf('\n---', 3);
  if (end === -1) throw new Error('Frontmatter sin cierre.');
  const values = {};
  for (const line of markdown.slice(4, end).split('\n')) {
    const match = line.match(/^([\wÀ-ÿ_-]+):\s*(.*)$/);
    if (!match) continue;
    values[match[1]] = match[2].trim().replace(/^"|"$/g, '');
  }
  return { values, body: markdown.slice(end + 4).trim() };
}

function extractImages(value) {
  const images = [];
  const text = String(value).replace(
    /!\[[^\]]*\]\(data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)\)/g,
    (_match, mimeType, data) => {
      images.push({ mimeType, data: data.replace(/\s/g, '') });
      return '';
    },
  );
  return { text: text.replace(/[ \t]+\n/g, '\n').replace(/\s{2,}/g, ' ').trim(), images };
}

export function parseChallengeQuestionMarkdown(markdown, fileName = '') {
  const { values, body } = parseFrontmatter(String(markdown));
  const exam = values.tipo;
  const essay = Number(values.ensayo);
  const number = Number(values.pregunta);
  if (!/^M[12]$/.test(exam) || !Number.isInteger(essay) || !Number.isInteger(number)) {
    throw new Error(`${fileName}: identificación inválida.`);
  }

  const key = body.match(/> \[!success\]- Clave\s*\n>\s*([A-E])\s*(?:\n|$)/)?.[1];
  const options = {};
  for (const match of body.matchAll(/^-\s*([A-E])\)[ \t]*(.*)$/gm)) options[match[1]] = match[2].trim();
  const optionKeys = Object.keys(options).sort().join('');
  const hasEmbeddedImage = /!\[[^\]]*\]\(data:image\//.test(body);
  const hasBlankOptions = Object.values(options).some((value) => !value);
  if (!key || (optionKeys !== 'ABCD' && optionKeys !== 'ABCDE') || !(key in options) ||
      (hasBlankOptions && !hasEmbeddedImage)) {
    throw new Error(`${fileName}: alternativas o clave inválidas.`);
  }

  const withoutHeading = body.replace(/^#.*\n+/, '');
  const optionIndex = withoutHeading.search(/^-\s*A\)\s/m);
  if (optionIndex < 0) throw new Error(`${fileName}: falta el enunciado.`);
  const extracted = extractImages(withoutHeading.slice(0, optionIndex).trim());
  if (!extracted.text) throw new Error(`${fileName}: enunciado vacío.`);

  return {
    sourceId: `${exam}-E${String(essay).padStart(2, '0')}-P${String(number).padStart(2, '0')}`,
    sourceFile: fileName,
    exam,
    essay,
    number,
    axis: values.eje,
    topic: values.contenido,
    skill: values.habilidad,
    year: Number(values.anio) || null,
    source: values.fuente,
    rawDifficulty: values.dificultad ?? values.nivel_diagnostico ?? null,
    text: extracted.text,
    options,
    correctKey: key,
    images: extracted.images,
  };
}

export function toChallengeDocument(question, classification, imagePaths = []) {
  return {
    sourceId: question.sourceId,
    exam: question.exam,
    essay: question.essay,
    number: question.number,
    axis: question.axis,
    topic: question.topic,
    skill: question.skill,
    year: question.year,
    source: question.source,
    text: question.text,
    options: question.options,
    correctKey: question.correctKey,
    imageStoragePaths: imagePaths,
    challengeDifficulty: question.challengeDifficulty ?? normalizeChallengeDifficulty(question.rawDifficulty),
    ...classification,
  };
}
