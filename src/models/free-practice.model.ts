export type FreePracticeExam = 'M1' | 'M2';
export type FreePracticeKey = 'A' | 'B' | 'C' | 'D';

export interface FreePracticeQuestion {
  id: string;
  exam: FreePracticeExam;
  axis: string;
  number: number;
  text: string;
  options: Record<FreePracticeKey, string>;
  imageUrl: string | null;
  imageWidth: number | null;
  attemptToken: string;
}

export interface DailyFreePractice {
  date: string;
  nextRotationAt: string;
  questions: FreePracticeQuestion[];
}

export type CorrectionStatus = 'idle' | 'submitting' | 'correct' | 'incorrect' | 'error';

export interface PracticeAnswerState {
  selectedKey: FreePracticeKey;
  status: CorrectionStatus;
}

export interface FreePracticeState {
  date: string;
  answers: Record<string, PracticeAnswerState>;
}
