import { createHash } from 'node:crypto';

export interface PublishableQuestion {
  id?: unknown;
  text?: unknown;
  options?: unknown;
  images?: unknown;
  bankScope?: unknown;
  origin?: unknown;
  publicationStatus?: unknown;
}

export function validatePublishableQuestion(question: PublishableQuestion, correctKey: unknown): string[] {
  const issues: string[] = [];
  const id = typeof question.id === 'string' ? question.id : 'pregunta-sin-id';
  const options = question.options && typeof question.options === 'object' && !Array.isArray(question.options)
    ? question.options as Record<string, unknown> : {};
  const optionKeys = Object.keys(options).sort().join('');
  if (typeof question.text !== 'string' || !question.text.trim()) issues.push(`${id}: enunciado vacío.`);
  if (!['ABCD', 'ABCDE'].includes(optionKeys)) issues.push(`${id}: alternativas inválidas.`);
  if (typeof correctKey !== 'string' || !Object.hasOwn(options, correctKey)) issues.push(`${id}: clave fuera de las alternativas.`);
  if (question.bankScope !== 'exam' || question.origin !== 'original' || question.publicationStatus !== 'approved') {
    issues.push(`${id}: origen o estado editorial no publicable.`);
  }
  if (question.images !== undefined && !Array.isArray(question.images)) issues.push(`${id}: imágenes inválidas.`);
  return issues;
}

export interface PublicationUsage {
  count: number;
  lastUsedAtMs: number | null;
}

export function publicationUsageIsStale(
  usage: PublicationUsage[],
  rules: { reuseMode?: string; targetNewPercent?: number; maxUsageCount?: number | null; cooldownDays?: number } | undefined,
  nowMs: number,
) {
  const currentNewCount = usage.filter(item => item.count === 0).length;
  const requiredNewCount = rules?.reuseMode === 'new_only' ? usage.length :
    rules?.reuseMode === 'mixed' ? Math.round(usage.length * (rules.targetNewPercent ?? 0) / 100) : null;
  const cooldownMs = Number(rules?.cooldownDays ?? 0) * 86_400_000;
  return (requiredNewCount !== null && currentNewCount !== requiredNewCount) || usage.some(item =>
    (rules?.maxUsageCount != null && item.count >= rules.maxUsageCount) ||
    (cooldownMs > 0 && item.lastUsedAtMs !== null && nowMs - item.lastUsedAtMs < cooldownMs));
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, canonicalize(entry)]));
  }
  return value;
}

export function examSourceIntegrityHash(entries: Array<Record<string, unknown>>) {
  return createHash('sha256').update(JSON.stringify(canonicalize(entries))).digest('hex');
}
