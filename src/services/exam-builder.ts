import { auth } from './firebase';
import type { Question } from '../models/question.model';

export type ExamReuseMode = 'new_only' | 'mixed' | 'allow_repeat';
export type ExamDifficultyBand = 'easy' | 'intermediate' | 'hard';

export interface ExamDraftRequest {
  title: string;
  examType: 'full' | 'thematic' | 'axis' | 'diagnostic' | 'custom';
  level: 'M1' | 'M2';
  totalQuestions: number;
  durationMinutes: number;
  axisCounts: Record<string, number>;
  difficultyCounts: Record<ExamDifficultyBand, number>;
  includedChapterIds?: string[];
  reuseMode: ExamReuseMode;
  targetNewPercent?: number;
  maxUsageCount?: number | null;
  cooldownDays?: number;
  seed?: string;
}

export interface ExamDraftResult {
  draftId: string;
  title: string;
  composition: {
    questionIds: string[];
    newQuestionCount: number;
    repeatedQuestionCount: number;
    newPercent: number;
    byAxis: Record<string, number>;
    byDifficulty: Record<ExamDifficultyBand, number>;
  };
  questions: Question[];
}

export interface ExamInventorySummary {
  total: number;
  unused: number;
  used: number;
  byLevel: { M1: number; M2: number };
  byDifficulty: Record<ExamDifficultyBand, number>;
  byAxis: Record<string, number>;
}

export interface ExamInventoryResult {
  overall: ExamInventorySummary;
  M1: ExamInventorySummary;
  M2: ExamInventorySummary;
  blockedOfficialDemre: number;
  guideQuestionsExcluded: number;
}

async function teacherRequest<T>(url: string, init: RequestInit): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Debes iniciar sesión como profesor.');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${await currentUser.getIdToken()}`);
  const response = await fetch(url, { ...init, headers });
  const payload = await response.json().catch(() => null) as (T & { error?: string; issues?: string[] }) | null;
  if (!response.ok) throw new Error(payload?.issues?.join(' ') || payload?.error || 'No fue posible completar la solicitud.');
  if (!payload) throw new Error('El servidor entregó una respuesta inválida.');
  return payload;
}

export function createExamDraft(input: ExamDraftRequest) {
  return teacherRequest<ExamDraftResult>('/api/exam-drafts/create', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
}

export function getExamInventory() {
  return teacherRequest<ExamInventoryResult>('/api/exam-inventory', { method: 'POST' });
}

export function publishExamDraft(draftId: string) {
  return teacherRequest<{ examId: string; status: string }>('/api/exam-drafts/publish', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draftId }),
  });
}
