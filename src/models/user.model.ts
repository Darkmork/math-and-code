export type UserRole = 'teacher' | 'student';
export type GuidePlan = 'M1' | 'M2' | 'M1M2';

export interface AppUser {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
  guidePlan?: GuidePlan;
  enabledGuideIds?: string[];
  manuallyUnlockedChapterIds?: string[];
}
