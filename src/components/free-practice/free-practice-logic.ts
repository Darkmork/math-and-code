import type {
  DailyFreePractice,
  FreePracticeKey,
  FreePracticeQuestion,
  FreePracticeState,
} from '../../models/free-practice.model';

const keys: FreePracticeKey[] = ['A', 'B', 'C', 'D'];
const finalStatuses = new Set(['correct', 'incorrect']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseQuestion(value: unknown): FreePracticeQuestion {
  if (!isRecord(value) || typeof value.id !== 'string' ||
      (value.exam !== 'M1' && value.exam !== 'M2') || typeof value.axis !== 'string' ||
      typeof value.number !== 'number' || typeof value.text !== 'string' ||
      typeof value.attemptToken !== 'string' || !isRecord(value.options)) {
    throw new Error('Pregunta pública inválida.');
  }
  const rawOptions = value.options;
  if (!isRecord(rawOptions)) throw new Error('Alternativas públicas inválidas.');
  const options = Object.fromEntries(keys.map((key) => {
    const option = rawOptions[key];
    if (typeof option !== 'string') throw new Error('Alternativas públicas inválidas.');
    return [key, option];
  })) as Record<FreePracticeKey, string>;
  if (value.imageUrl !== null && typeof value.imageUrl !== 'string') throw new Error('Imagen pública inválida.');
  if (value.imageWidth !== null && typeof value.imageWidth !== 'number') throw new Error('Ancho de imagen inválido.');
  return {
    id: value.id,
    exam: value.exam,
    axis: value.axis,
    number: value.number,
    text: value.text,
    options,
    imageUrl: value.imageUrl as string | null,
    imageWidth: value.imageWidth as number | null,
    attemptToken: value.attemptToken,
  };
}

export function validateDailyPractice(value: unknown): DailyFreePractice {
  if (!isRecord(value) || typeof value.date !== 'string' ||
      typeof value.nextRotationAt !== 'string' || !Array.isArray(value.questions)) {
    throw new Error('Respuesta de práctica inválida.');
  }
  const questions = value.questions.map(parseQuestion);
  if (questions.length !== 5 || new Set(questions.map((question) => question.id)).size !== 5 ||
      questions.filter((question) => question.exam === 'M1').length !== 3 ||
      questions.filter((question) => question.exam === 'M2').length !== 2) {
    throw new Error('La práctica diaria debe contener 3 ejercicios M1 y 2 M2.');
  }
  return { date: value.date, nextRotationAt: value.nextRotationAt, questions };
}

export function createPracticeState(date: string): FreePracticeState {
  return { date, answers: {} };
}

type PracticeAction =
  | { type: 'select'; questionId: string; selectedKey: FreePracticeKey }
  | { type: 'submit'; questionId: string }
  | { type: 'result'; questionId: string; correct: boolean }
  | { type: 'error'; questionId: string };

export function freePracticeReducer(state: FreePracticeState, action: PracticeAction): FreePracticeState {
  const current = state.answers[action.questionId];
  if (action.type === 'select') {
    if (current && (current.status === 'submitting' || finalStatuses.has(current.status))) return state;
    return { ...state, answers: { ...state.answers, [action.questionId]: { selectedKey: action.selectedKey, status: 'idle' } } };
  }
  if (!current) return state;
  if (action.type === 'submit') {
    if (current.status !== 'idle' && current.status !== 'error') return state;
    return { ...state, answers: { ...state.answers, [action.questionId]: { ...current, status: 'submitting' } } };
  }
  if (action.type === 'result') {
    if (current.status !== 'submitting') return state;
    return { ...state, answers: { ...state.answers, [action.questionId]: { ...current, status: action.correct ? 'correct' : 'incorrect' } } };
  }
  if (current.status !== 'submitting') return state;
  return { ...state, answers: { ...state.answers, [action.questionId]: { ...current, status: 'error' } } };
}

export function restorePracticeState(serialized: string | null, date: string): FreePracticeState {
  if (!serialized) return createPracticeState(date);
  try {
    const parsed = JSON.parse(serialized) as unknown;
    if (!isRecord(parsed) || parsed.date !== date || !isRecord(parsed.answers)) return createPracticeState(date);
    const answers: FreePracticeState['answers'] = {};
    for (const [questionId, answer] of Object.entries(parsed.answers)) {
      if (!isRecord(answer) || !keys.includes(answer.selectedKey as FreePracticeKey) ||
          !['idle', 'correct', 'incorrect', 'error'].includes(String(answer.status))) continue;
      answers[questionId] = {
        selectedKey: answer.selectedKey as FreePracticeKey,
        status: answer.status as 'idle' | 'correct' | 'incorrect' | 'error',
      };
    }
    return { date, answers };
  } catch {
    return createPracticeState(date);
  }
}
