export function parseRequestedGuideIds(args, defaultGuideIds) {
  const requested = args.filter((argument) => !argument.startsWith('--'));
  return requested.length > 0 ? requested : defaultGuideIds;
}

export function getStaleQuestionIds(existingIds, desiredIds) {
  const desired = new Set(desiredIds);
  return existingIds.filter((id) => !desired.has(id));
}

export function buildChapterData(data, config) {
  const skills = [...new Set(data.preguntas.map((question) => question.habilidad).filter(Boolean))];
  return {
    id: data.guia,
    title: config.title ?? data.tema,
    number: data.guia.split('-')[1],
    axis: config.axis,
    level: data.prueba,
    version: data.version,
    topics: [data.tema],
    officialUnit: config.officialUnit,
    questionCount: data.preguntas.length,
    questionsCount: data.preguntas.length,
    skills,
    status: config.status ?? 'ready',
    block: config.block ?? 1,
    kind: config.kind ?? 'regular',
  };
}

export function validateGuide(guideId, data, expectedCount) {
  if (data.guia !== guideId) {
    throw new Error(`${guideId}: el campo guia contiene ${data.guia}`);
  }
  if (!data.tema || data.preguntas.length !== expectedCount) {
    throw new Error(`${guideId}: se esperaban tema y exactamente ${expectedCount} preguntas`);
  }

  const seenIds = new Set();
  for (const [index, question] of data.preguntas.entries()) {
    const expectedId = `${guideId}-P${String(index + 1).padStart(3, '0')}`;
    if (question.id !== expectedId || question.numero_en_guia !== index + 1) {
      throw new Error(`${guideId}: secuencia inválida en ${question.id ?? `posición ${index + 1}`}`);
    }
    if (seenIds.has(question.id)) throw new Error(`${guideId}: ID duplicado ${question.id}`);
    seenIds.add(question.id);

    const optionKeys = Object.keys(question.alternativas ?? {}).sort().join('');
    if (!question.enunciado || !['ABCD', 'ABCDE'].includes(optionKeys) || !/^[A-E]$/.test(question.clave) ||
        !Object.hasOwn(question.alternativas ?? {}, question.clave)) {
      throw new Error(`${question.id}: faltan enunciado, alternativas A-D/A-E o clave válida`);
    }
  }
}
