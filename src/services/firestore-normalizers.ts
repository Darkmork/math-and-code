import type { Chapter, Skill } from '../models/question.model';

function normalizeAxis(value: unknown): string {
  const axis = String(value ?? '');
  const comparableAxis = axis.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (comparableAxis.startsWith('algebra')) return 'algebra';
  return axis;
}

export function normalizeChapter(id: string, data: Record<string, unknown>): Chapter {
  return {
    id,
    title: String(data.title ?? id),
    number: String(data.number ?? ''),
    axis: normalizeAxis(data.axis),
    level: String(data.level ?? ''),
    topics: Array.isArray(data.topics) ? data.topics.map(String) : [],
    officialUnit: String(data.officialUnit ?? ''),
    questionsCount: Number(data.questionsCount ?? data.questionCount ?? 0),
    skills: Array.isArray(data.skills) ? data.skills.map(String) as Skill[] : [],
    status: data.status === 'ready' || data.status === 'next' || data.status === 'pending' ? data.status : 'ready',
    block: Number(data.block ?? 1),
    kind: data.kind === 'integrative' ? 'integrative' : 'regular',
  };
}

export function compareChapters(a: Chapter, b: Chapter): number {
  const levelOrder = a.level.localeCompare(b.level, 'es', { numeric: true });
  if (levelOrder !== 0) return levelOrder;
  const kindOrder = (a.kind === 'integrative' ? 1 : 0) - (b.kind === 'integrative' ? 1 : 0);
  if (kindOrder !== 0) return kindOrder;
  const aNumber = Number(String(a.number).replace(/^I/, ''));
  const bNumber = Number(String(b.number).replace(/^I/, ''));
  return aNumber - bNumber;
}
