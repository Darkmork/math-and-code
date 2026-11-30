export type DifficultyProfile = 'leveling' | 'standard' | 'advanced';

export function getExamLevelDefaults(level: 'M1' | 'M2') {
  const total = level === 'M1' ? 65 : 55;
  return { total, durationMinutes: Math.ceil(total * 1.5) };
}

export function canGenerateCompleteExam(level: 'M1' | 'M2', available: number) {
  return available >= getExamLevelDefaults(level).total;
}

const PROFILE_RATIOS: Record<DifficultyProfile, [number, number, number]> = {
  leveling: [0.5, 0.4, 0.1],
  standard: [0.3, 0.5, 0.2],
  advanced: [0.1, 0.4, 0.5],
};

export function distributeTotal(total: number, keys: string[]): Record<string, number> {
  if (!Number.isInteger(total) || total < 0 || !keys.length) return {};
  const base = Math.floor(total / keys.length);
  let remainder = total - base * keys.length;
  return Object.fromEntries(keys.map(key => [key, base + (remainder-- > 0 ? 1 : 0)]));
}

export function difficultyCounts(total: number, profile: DifficultyProfile) {
  const ratios = PROFILE_RATIOS[profile];
  const raw = ratios.map(ratio => total * ratio);
  const counts = raw.map(Math.floor);
  let remainder = total - counts.reduce((sum, value) => sum + value, 0);
  raw.map((value, index) => ({ index, fraction: value - counts[index] }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index)
    .forEach(item => { if (remainder-- > 0) counts[item.index] += 1; });
  return { easy: counts[0], intermediate: counts[1], hard: counts[2] };
}
