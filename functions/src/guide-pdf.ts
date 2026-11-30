const REGULAR_GUIDE = /^M(1-(?:0[1-9]|1\d|2[01])|2-(?:0[1-9]|[12]\d|3[0-4]))$/;
const INTEGRATIVE_GUIDE = /^M[12]-I[1-4]$/;

export function extractBearerToken(header: string | undefined): string | null {
  const match = header?.match(/^Bearer ([A-Za-z0-9._-]+)$/);
  return match?.[1] ?? null;
}

export function isGuidePdfId(value: string): boolean {
  return REGULAR_GUIDE.test(value) || INTEGRATIVE_GUIDE.test(value);
}

export function guideIdFromPath(path: string): string | null {
  const match = path.match(/^\/api\/guides\/([^/]+)\/pdf$/);
  return match && isGuidePdfId(match[1]) ? match[1] : null;
}

interface GuideAccessProfile {
  role?: string;
  guidePlan?: 'M1' | 'M2' | 'M1M2';
  enabledGuideIds?: unknown;
}

export function canAccessGuidePdf(profile: GuideAccessProfile, guideId: string): boolean {
  if (profile.role === 'teacher') return true;
  if (profile.guidePlan === undefined && profile.enabledGuideIds === undefined) return true;
  const level = guideId.startsWith('M1-') ? 'M1' : 'M2';
  const matchesPlan = profile.guidePlan === 'M1M2' || profile.guidePlan === level;
  return matchesPlan && Array.isArray(profile.enabledGuideIds) && profile.enabledGuideIds.includes(guideId);
}
