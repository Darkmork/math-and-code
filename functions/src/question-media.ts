export interface StoredQuestionMedia {
  imageStoragePaths?: unknown;
  optionImageStoragePaths?: unknown;
}

function validStorageEntry(value: unknown, namespace: 'guide' | 'exam'): { path: string } | null {
  if (!value || typeof value !== 'object') return null;
  const path = (value as Record<string, unknown>).path;
  const prefix = namespace === 'exam' ? 'protected-exam-images' : 'protected-question-images';
  if (typeof path !== 'string' ||
      !new RegExp(`^${prefix}/[A-Za-z0-9-]+/[A-Za-z0-9._-]+$`).test(path)) return null;
  return { path };
}

export function resolveQuestionMedia(
  question: StoredQuestionMedia,
  query: Record<string, unknown>,
  namespace: 'guide' | 'exam' = 'guide',
) {
  if (query.kind === 'question') {
    const index = Number(query.index);
    if (!Number.isInteger(index) || index < 0 || index > 20 || !Array.isArray(question.imageStoragePaths)) return null;
    return validStorageEntry(question.imageStoragePaths[index], namespace);
  }
  if (query.kind === 'option' && typeof query.key === 'string' && /^[A-E]$/.test(query.key) &&
      question.optionImageStoragePaths && typeof question.optionImageStoragePaths === 'object') {
    return validStorageEntry((question.optionImageStoragePaths as Record<string, unknown>)[query.key], namespace);
  }
  return null;
}

export function addExamAttemptToMediaUrls<T>(question: T, attemptId: string): T {
  if (!question || typeof question !== 'object') return question;
  const value = question as Record<string, unknown>;
  const withAttempt = (entry: unknown) => {
    if (!entry || typeof entry !== 'object') return entry;
    const media = entry as Record<string, unknown>;
    if (typeof media.url !== 'string' || !media.url.startsWith('/api/question-media?')) return entry;
    return { ...media, url: `${media.url}&attemptId=${encodeURIComponent(attemptId)}` };
  };
  return {
    ...value,
    images: Array.isArray(value.images) ? value.images.map(withAttempt) : value.images,
    optionImages: value.optionImages && typeof value.optionImages === 'object'
      ? Object.fromEntries(Object.entries(value.optionImages as Record<string, unknown>).map(([key, entry]) => [key, withAttempt(entry)]))
      : value.optionImages,
  } as T;
}
