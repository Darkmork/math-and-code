export type Difficulty = 'easy' | 'medium' | 'hard';
export type Skill = 'Resolver problemas' | 'Modelar' | 'Representar' | 'Argumentar';
export type DifficultyLevel = 'básica' | 'media' | 'intermedia' | 'alta' | 'avanzada';

export interface Chapter {
  id: string;
  title: string;
  number: string;
  axis: string;
  level: string;
  topics: string[];
  officialUnit: string;
  questionsCount: number;
  skills: Skill[];
  status?: 'ready' | 'next' | 'pending';
  block?: number;
  kind?: 'regular' | 'integrative';
}

export interface Question {
  id: string;
  chapterId: string;
  chapterTitle: string;
  number: number;
  level: string;
  topic: string;
  skill: Skill;
  type: string;
  // Texto del enunciado (con LaTeX)
  text: string;
  imageUrl?: string;
  imageWidth?: number;
  images?: Array<{ url: string; widthPercent?: number }>;
  // Alternativas { A: "...", B: "...", C: "...", D: "..." }
  options: Record<string, string>;
  optionImages?: Record<string, { url: string; width?: number; widthPercent?: number }>;
  // Clave: "A", "B", "C" o "D"
  correctKey?: string;
  difficulty: DifficultyLevel;
  difficultyLevel?: number;
  difficultyBand?: Difficulty;
  // Resolución (solo visible post-envío)
  resolution?: string;
  // Análisis de distractores (solo visible post-envío)
  distractors?: string;
  hasSuficienciaDatos: boolean;
}
