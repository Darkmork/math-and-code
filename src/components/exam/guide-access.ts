import type { GuidePlan } from '../../models/user.model';

export interface GuideAccessChapter {
  id: string;
  level: string;
  number: string;
  questionsCount: number;
  kind?: string;
}

export interface GuideAccessProfile {
  guidePlan?: GuidePlan;
  enabledGuideIds?: string[];
}

export type GuideAccess = Record<string, { visible: boolean }>;

export function guideMatchesPlan(chapter: Pick<GuideAccessChapter, 'level'>, plan: GuidePlan): boolean {
  return plan === 'M1M2' || chapter.level === plan;
}

export function getGuideAccess(
  chapters: GuideAccessChapter[],
  profile: GuideAccessProfile,
): GuideAccess {
  const legacyProfile = profile.guidePlan === undefined && profile.enabledGuideIds === undefined;
  const plan = profile.guidePlan ?? 'M1M2';
  const enabled = new Set(profile.enabledGuideIds ?? []);
  return Object.fromEntries(
    chapters.map(chapter => [chapter.id, {
      visible: legacyProfile || (guideMatchesPlan(chapter, plan) && enabled.has(chapter.id)),
    }]),
  );
}
