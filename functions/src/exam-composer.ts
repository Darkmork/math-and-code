import { createHash } from 'node:crypto';

export type DifficultyBand = 'easy' | 'intermediate' | 'hard';
export type ReuseMode = 'new_only' | 'mixed' | 'allow_repeat';

export interface ExamCandidate {
  id: string;
  bankScope: string;
  origin: string;
  publicationStatus: string;
  chapterId: string;
  level: 'M1' | 'M2';
  axis: string;
  topic: string;
  skill: string;
  difficultyBand: DifficultyBand;
  publishedExamCount: number;
  lastUsedAtMs?: number | null;
}

export interface ExamCompositionRules {
  level: 'M1' | 'M2';
  totalQuestions: number;
  axisCounts: Record<string, number>;
  difficultyCounts: Record<DifficultyBand, number>;
  includedChapterIds?: string[];
  reuseMode: ReuseMode;
  targetNewPercent?: number;
  maxUsageCount?: number | null;
  cooldownDays?: number;
  seed: string;
  nowMs?: number;
}

export interface ExamCompositionResult {
  questionIds: string[];
  newQuestionIds: string[];
  repeatedQuestionIds: string[];
  newQuestionCount: number;
  repeatedQuestionCount: number;
  newPercent: number;
  byAxis: Record<string, number>;
  byDifficulty: Record<DifficultyBand, number>;
  matrix: Record<string, Record<DifficultyBand, number>>;
}

export class ExamCompositionError extends Error {
  constructor(public readonly issues: string[]) {
    super(issues.join(' '));
    this.name = 'ExamCompositionError';
  }
}

export function summarizeExamInventory(candidates: ExamCandidate[]) {
  const eligible = candidates.filter(candidate => candidate.bankScope === 'exam' &&
    candidate.origin === 'original' && candidate.publicationStatus === 'approved');
  return {
    total: eligible.length,
    unused: eligible.filter(candidate => candidate.publishedExamCount === 0).length,
    used: eligible.filter(candidate => candidate.publishedExamCount > 0).length,
    byLevel: {
      M1: eligible.filter(candidate => candidate.level === 'M1').length,
      M2: eligible.filter(candidate => candidate.level === 'M2').length,
    },
    byDifficulty: Object.fromEntries(DIFFICULTIES.map(difficulty => [difficulty,
      eligible.filter(candidate => candidate.difficultyBand === difficulty).length])),
    byAxis: eligible.reduce<Record<string, number>>((result, candidate) => {
      result[candidate.axis] = (result[candidate.axis] ?? 0) + 1;
      return result;
    }, {}),
  };
}

const DIFFICULTIES: DifficultyBand[] = ['easy', 'intermediate', 'hard'];

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function validateCounts(rules: ExamCompositionRules) {
  const issues: string[] = [];
  if (!Number.isInteger(rules.totalQuestions) || rules.totalQuestions < 1 || rules.totalQuestions > 100) {
    issues.push('La cantidad total debe estar entre 1 y 100.');
  }
  const axisTotal = sum(Object.values(rules.axisCounts));
  const difficultyTotal = sum(DIFFICULTIES.map(key => rules.difficultyCounts[key] ?? 0));
  if (axisTotal !== rules.totalQuestions) issues.push(`La distribución por eje suma ${axisTotal}, no ${rules.totalQuestions}.`);
  if (difficultyTotal !== rules.totalQuestions) issues.push(`La distribución por dificultad suma ${difficultyTotal}, no ${rules.totalQuestions}.`);
  if (Object.entries(rules.axisCounts).some(([axis, count]) => !axis || !Number.isInteger(count) || count < 0)) {
    issues.push('La distribución por eje contiene valores inválidos.');
  }
  if (DIFFICULTIES.some(key => !Number.isInteger(rules.difficultyCounts[key]) || rules.difficultyCounts[key] < 0)) {
    issues.push('La distribución por dificultad contiene valores inválidos.');
  }
  if (rules.reuseMode === 'mixed' &&
      (typeof rules.targetNewPercent !== 'number' || rules.targetNewPercent < 0 || rules.targetNewPercent > 100)) {
    issues.push('El porcentaje de preguntas nuevas debe estar entre 0 y 100.');
  }
  if (!rules.seed.trim()) issues.push('La generación requiere una semilla.');
  if (issues.length) throw new ExamCompositionError(issues);
}

function seededRank(seed: string, id: string) {
  return createHash('sha256').update(`${seed}:${id}`).digest('hex');
}

function emptyMatrix(axes: string[]) {
  return Object.fromEntries(axes.map(axis => [axis, { easy: 0, intermediate: 0, hard: 0 }])) as
    Record<string, Record<DifficultyBand, number>>;
}

function desiredNewByCell(
  cells: Array<{ key: string; quota: number; newAvailable: number; repeatedAvailable: number }>,
  target: number,
) {
  const values = new Map<string, number>();
  let assigned = 0;
  for (const cell of cells) {
    const minimum = Math.max(0, cell.quota - cell.repeatedAvailable);
    values.set(cell.key, minimum);
    assigned += minimum;
  }
  const maximum = sum(cells.map(cell => Math.min(cell.quota, cell.newAvailable)));
  if (target < assigned || target > maximum) {
    throw new ExamCompositionError([
      `No es posible generar ${target} preguntas nuevas: el rango disponible para esta composición es ${assigned}–${maximum}.`,
    ]);
  }
  for (const cell of cells) {
    const current = values.get(cell.key)!;
    const room = Math.min(cell.quota, cell.newAvailable) - current;
    const addition = Math.min(room, target - assigned);
    values.set(cell.key, current + addition);
    assigned += addition;
    if (assigned === target) break;
  }
  return values;
}

function buildBalancedQuotaMatrix(
  axes: string[],
  axisCounts: Record<string, number>,
  difficultyCounts: Record<DifficultyBand, number>,
  capacities: Record<string, Record<DifficultyBand, number>>,
  freshCapacities?: Record<string, Record<DifficultyBand, number>>,
  repeatedCapacities?: Record<string, Record<DifficultyBand, number>>,
  targetFresh?: number,
) {
  const total = sum(Object.values(axisCounts));
  type Candidate = { matrix: Record<string, Record<DifficultyBand, number>>; cost: number };
  const memo = new Map<string, Candidate | null>();
  const solve = (
    index: number,
    remaining: Record<DifficultyBand, number>,
    minimumFresh: number,
    maximumFresh: number,
  ): Candidate | null => {
    const key = `${index}|${remaining.easy},${remaining.intermediate},${remaining.hard}|${minimumFresh},${maximumFresh}`;
    if (memo.has(key)) return memo.get(key)!;
    if (index === axes.length) {
      const marginsDone = DIFFICULTIES.every(difficulty => remaining[difficulty] === 0);
      const policyValid = targetFresh === undefined || (targetFresh >= minimumFresh && targetFresh <= maximumFresh);
      const result = marginsDone && policyValid ? { matrix: {}, cost: 0 } : null;
      memo.set(key, result);
      return result;
    }
    const axis = axes[index];
    const rowTotal = axisCounts[axis];
    let best: Candidate | null = null;
    for (let easy = 0; easy <= Math.min(rowTotal, remaining.easy, capacities[axis].easy); easy += 1) {
      for (let intermediate = 0; intermediate <= Math.min(rowTotal - easy, remaining.intermediate, capacities[axis].intermediate); intermediate += 1) {
        const hard = rowTotal - easy - intermediate;
        if (hard > remaining.hard || hard > capacities[axis].hard) continue;
        const row = { easy, intermediate, hard };
        let nextMinimum = minimumFresh;
        let nextMaximum = maximumFresh;
        if (freshCapacities && repeatedCapacities) {
          for (const difficulty of DIFFICULTIES) {
            nextMinimum += Math.max(0, row[difficulty] - repeatedCapacities[axis][difficulty]);
            nextMaximum += Math.min(row[difficulty], freshCapacities[axis][difficulty]);
          }
          if (targetFresh !== undefined && (nextMinimum > targetFresh || nextMaximum > targetFresh + total)) continue;
        }
        const tail = solve(index + 1, {
          easy: remaining.easy - easy,
          intermediate: remaining.intermediate - intermediate,
          hard: remaining.hard - hard,
        }, nextMinimum, nextMaximum);
        if (!tail) continue;
        const rowCost = DIFFICULTIES.reduce((cost, difficulty) => {
          const deviation = row[difficulty] * total - rowTotal * difficultyCounts[difficulty];
          return cost + deviation * deviation;
        }, 0);
        const candidate = { matrix: { [axis]: row, ...tail.matrix }, cost: rowCost + tail.cost };
        if (!best || candidate.cost < best.cost) best = candidate;
      }
    }
    memo.set(key, best);
    return best;
  };
  const result = solve(0, { ...difficultyCounts }, 0, 0);
  if (!result) {
    throw new ExamCompositionError(['El inventario no permite combinar simultáneamente la cobertura, dificultad y política de reutilización solicitadas.']);
  }
  return result.matrix;
}

export function composeExam(candidates: ExamCandidate[], rules: ExamCompositionRules): ExamCompositionResult {
  validateCounts(rules);
  const now = rules.nowMs ?? Date.now();
  const cooldownMs = (rules.cooldownDays ?? 0) * 86_400_000;
  const included = rules.includedChapterIds?.length ? new Set(rules.includedChapterIds) : null;
  const eligible = candidates.filter(candidate =>
    candidate.bankScope === 'exam' &&
    candidate.origin === 'original' &&
    candidate.publicationStatus === 'approved' &&
    candidate.level === rules.level &&
    rules.axisCounts[candidate.axis] !== undefined &&
    (!included || included.has(candidate.chapterId)) &&
    (rules.maxUsageCount == null || candidate.publishedExamCount < rules.maxUsageCount) &&
    (!candidate.lastUsedAtMs || now - candidate.lastUsedAtMs >= cooldownMs));
  const axes = Object.keys(rules.axisCounts).sort();
  const buckets = new Map<string, ExamCandidate[]>();
  for (const candidate of eligible) {
    const key = `${candidate.axis}|${candidate.difficultyBand}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(candidate);
    buckets.set(key, bucket);
  }
  for (const bucket of buckets.values()) bucket.sort((a, b) =>
    seededRank(rules.seed, a.id).localeCompare(seededRank(rules.seed, b.id)));

  const capacities = emptyMatrix(axes);
  const freshCapacities = emptyMatrix(axes);
  const repeatedCapacities = emptyMatrix(axes);
  for (const axis of axes) for (const difficulty of DIFFICULTIES) {
    const bucket = buckets.get(`${axis}|${difficulty}`) ?? [];
    capacities[axis][difficulty] = bucket.length;
    freshCapacities[axis][difficulty] = bucket.filter(item => item.publishedExamCount === 0).length;
    repeatedCapacities[axis][difficulty] = bucket.length - freshCapacities[axis][difficulty];
  }
  const targetFresh = rules.reuseMode === 'new_only' ? rules.totalQuestions :
    rules.reuseMode === 'mixed' ? Math.round(rules.totalQuestions * (rules.targetNewPercent ?? 0) / 100) : undefined;
  const matrix = buildBalancedQuotaMatrix(
    axes,
    rules.axisCounts,
    rules.difficultyCounts,
    rules.reuseMode === 'new_only' ? freshCapacities : capacities,
    freshCapacities,
    repeatedCapacities,
    targetFresh,
  );
  const cells = axes.flatMap(axis => DIFFICULTIES.map(difficulty => {
    const bucket = buckets.get(`${axis}|${difficulty}`) ?? [];
    return {
      key: `${axis}|${difficulty}`,
      quota: matrix[axis][difficulty],
      newAvailable: bucket.filter(item => item.publishedExamCount === 0).length,
      repeatedAvailable: bucket.filter(item => item.publishedExamCount > 0).length,
    };
  })).filter(cell => cell.quota > 0);

  let newTargets: Map<string, number> | null = null;
  if (rules.reuseMode === 'new_only') newTargets = desiredNewByCell(cells, rules.totalQuestions);
  if (rules.reuseMode === 'mixed') {
    newTargets = desiredNewByCell(cells, Math.round(rules.totalQuestions * (rules.targetNewPercent ?? 0) / 100));
  }

  const selected: ExamCandidate[] = [];
  for (const cell of cells) {
    const bucket = buckets.get(cell.key) ?? [];
    const fresh = bucket.filter(item => item.publishedExamCount === 0);
    const repeated = bucket.filter(item => item.publishedExamCount > 0)
      .sort((a, b) => a.publishedExamCount - b.publishedExamCount ||
        seededRank(rules.seed, a.id).localeCompare(seededRank(rules.seed, b.id)));
    if (newTargets) {
      const freshCount = newTargets.get(cell.key) ?? 0;
      selected.push(...fresh.slice(0, freshCount), ...repeated.slice(0, cell.quota - freshCount));
    } else {
      selected.push(...[...fresh, ...repeated].slice(0, cell.quota));
    }
  }
  if (selected.length !== rules.totalQuestions) {
    throw new ExamCompositionError([`Solo fue posible seleccionar ${selected.length} de ${rules.totalQuestions} preguntas.`]);
  }
  const ordered = selected.sort((a, b) => seededRank(`${rules.seed}:order`, a.id).localeCompare(seededRank(`${rules.seed}:order`, b.id)));
  const newQuestionCount = ordered.filter(item => item.publishedExamCount === 0).length;
  const newQuestionIds = ordered.filter(item => item.publishedExamCount === 0).map(item => item.id);
  const repeatedQuestionIds = ordered.filter(item => item.publishedExamCount > 0).map(item => item.id);
  return {
    questionIds: ordered.map(item => item.id),
    newQuestionIds,
    repeatedQuestionIds,
    newQuestionCount,
    repeatedQuestionCount: ordered.length - newQuestionCount,
    newPercent: Math.round(newQuestionCount * 100 / ordered.length),
    byAxis: { ...rules.axisCounts },
    byDifficulty: { ...rules.difficultyCounts },
    matrix,
  };
}

export function normalizeDifficultyBand(value: unknown): DifficultyBand {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (['easy', 'fácil', 'facil', 'básica', 'basica'].includes(normalized)) return 'easy';
  if (['hard', 'difícil', 'dificil', 'alta', 'avanzada'].includes(normalized)) return 'hard';
  return 'intermediate';
}
