export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  text: string;
  options: string[]; // 4 options, index 0-3
  correctIndex: number; // 0-3
  topic: string;
  difficulty: Difficulty;
}
