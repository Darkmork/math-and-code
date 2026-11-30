export function getQuestionBlockSize(totalQuestions: number, level?: string): number {
  if (totalQuestions === 65 && level === 'M1') return 13;
  if (totalQuestions === 55 && level === 'M2') return 11;
  return 10;
}

export function getDefaultPracticeQuestionCount(availableQuestions: number): number {
  return Math.min(60, Math.max(0, availableQuestions));
}

export function paginateQuestions<T>(questions: T[], page: number, pageSize: number): T[] {
  const start = page * pageSize;
  return questions.slice(start, start + pageSize);
}
