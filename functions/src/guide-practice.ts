export interface StoredGuideQuestion {
  chapterId?: unknown;
  chapterTitle?: unknown;
  number?: unknown;
  level?: unknown;
  axis?: unknown;
  topic?: unknown;
  skill?: unknown;
  type?: unknown;
  difficulty?: unknown;
  difficultyLevel?: unknown;
  difficultyBand?: unknown;
  text?: unknown;
  options?: unknown;
  imageUrl?: unknown;
  imageWidth?: unknown;
  images?: unknown;
  optionImages?: unknown;
  imageStoragePaths?: unknown;
  optionImageStoragePaths?: unknown;
  hasSuficienciaDatos?: unknown;
  correctKey?: unknown;
  resolution?: unknown;
  distractors?: unknown;
}

export interface GuideAnswerInput {
  attemptId: string;
  chapterId: string;
  questionId: string;
  selectedKey: string;
}

export function sanitizeGuideQuestion(id: string, value: StoredGuideQuestion) {
  const protectedImages = Array.isArray(value.imageStoragePaths) ? value.imageStoragePaths : null;
  const protectedOptionImages = value.optionImageStoragePaths && typeof value.optionImageStoragePaths === 'object'
    ? value.optionImageStoragePaths as Record<string, unknown> : null;
  const images = protectedImages ? protectedImages.map((entry, index) => {
    const metadata = entry && typeof entry === 'object' ? entry as Record<string, unknown> : {};
    return {
      url: `/api/question-media?questionId=${encodeURIComponent(id)}&kind=question&index=${index}`,
      ...(typeof metadata.widthPercent === 'number' ? { widthPercent: metadata.widthPercent } : {}),
    };
  }) : Array.isArray(value.images) ? value.images : [];
  const optionImages = protectedOptionImages ? Object.fromEntries(Object.entries(protectedOptionImages).map(([key, entry]) => {
    const metadata = entry && typeof entry === 'object' ? entry as Record<string, unknown> : {};
    return [key, {
      url: `/api/question-media?questionId=${encodeURIComponent(id)}&kind=option&key=${encodeURIComponent(key)}`,
      ...(typeof metadata.widthPercent === 'number' ? { widthPercent: metadata.widthPercent } : {}),
      ...(typeof metadata.width === 'number' ? { width: metadata.width } : {}),
    }];
  })) : value.optionImages && typeof value.optionImages === 'object' ? value.optionImages : {};
  return {
    id,
    chapterId: String(value.chapterId ?? ''),
    chapterTitle: String(value.chapterTitle ?? ''),
    number: Number(value.number ?? 0),
    level: String(value.level ?? ''),
    axis: String(value.axis ?? ''),
    topic: String(value.topic ?? ''),
    skill: String(value.skill ?? ''),
    type: String(value.type ?? ''),
    difficulty: String(value.difficulty ?? 'intermedia'),
    ...(value.difficultyLevel === undefined ? {} : { difficultyLevel: Number(value.difficultyLevel) }),
    ...(value.difficultyBand === undefined ? {} : { difficultyBand: String(value.difficultyBand) }),
    text: String(value.text ?? ''),
    options: value.options && typeof value.options === 'object' ? value.options : {},
    imageUrl: typeof value.imageUrl === 'string' ? value.imageUrl : null,
    imageWidth: typeof value.imageWidth === 'number' ? value.imageWidth : null,
    images,
    optionImages,
    hasSuficienciaDatos: value.hasSuficienciaDatos === true,
  };
}

export function sanitizeExamQuestion(id: string, value: StoredGuideQuestion) {
  return sanitizeGuideQuestion(id, {
    ...value,
    imageUrl: undefined,
    images: undefined,
    optionImages: undefined,
  });
}

export function parseGuideAnswerInput(value: unknown): GuideAnswerInput | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.attemptId !== 'string' || !/^[0-9a-f-]{36}$/.test(body.attemptId)) return null;
  if (typeof body.chapterId !== 'string' || !/^M[12]-(?:\d{2}|I[1-4])$/.test(body.chapterId)) return null;
  if (typeof body.questionId !== 'string' || body.questionId.length < 5 || body.questionId.length > 100) return null;
  if (typeof body.selectedKey !== 'string' || !/^[A-E]$/.test(body.selectedKey)) return null;
  return { attemptId: body.attemptId, chapterId: body.chapterId, questionId: body.questionId, selectedKey: body.selectedKey };
}

export function parseQuestionCount(value: unknown): number | null {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 60 ? count : null;
}

export function calculateGuideScore(correct: number, answered: number): number {
  if (!Number.isInteger(correct) || !Number.isInteger(answered) || correct < 0 || answered <= 0 || correct > answered) {
    throw new Error('invalid-guide-score');
  }
  return Math.round((correct / answered) * 100);
}
