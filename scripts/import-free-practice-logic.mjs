export function toPrivateQuestionDocument(source) {
  return {
    id: source.id,
    exam: source.exam,
    axis: source.axis,
    number: source.number,
    text: source.text,
    options: source.options,
    correctKey: source.correctKey,
    imageUrl: source.imageFile ? `/free-practice-images/${source.imageFile}` : null,
    imageWidth: source.imageWidth ?? null,
  };
}

export function summarizeCatalog(questions) {
  return {
    total: questions.length,
    m1: questions.filter((question) => question.exam === 'M1').length,
    m2: questions.filter((question) => question.exam === 'M2').length,
  };
}
