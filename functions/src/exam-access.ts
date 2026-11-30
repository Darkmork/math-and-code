export interface ExamAccessProfile {
  guidePlan?: 'M1' | 'M2' | 'M1M2';
}

export function canAccessPublishedExam(profile: ExamAccessProfile, level: unknown) {
  if (level !== 'M1' && level !== 'M2') return false;
  // Legacy accounts without a plan retain the conservative M1 default.
  if (!profile.guidePlan) return level === 'M1';
  return profile.guidePlan === 'M1M2' || profile.guidePlan === level;
}
