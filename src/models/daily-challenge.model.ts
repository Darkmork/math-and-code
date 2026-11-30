export type ChallengeLevel = 'M1' | 'M2';

export interface DailyChallengeQuestion {
  id: string;
  exam: ChallengeLevel;
  axis: string;
  topic: string;
  skill: string;
  difficulty: 'easy' | 'medium' | 'hard';
  text: string;
  options: Record<string, string>;
  imageUrls: string[];
}

export interface DailyChallengeData {
  date: string;
  level: ChallengeLevel;
  attemptId: string;
  questions: DailyChallengeQuestion[];
  currentIndex: number;
  responses: { questionId: string; correct: boolean }[];
  completed: boolean;
}

export interface RankingEntry {
  rank: number;
  alias: string;
  correctCount: number;
  totalTimeMs: number;
}
