export interface Exam {
  id: string;
  title: string;
  questionIds?: string[];
  questionCount?: number;
  timeMinutes: number;
  topic: string;
  createdBy: string; // teacher uid
  level?: string;
  examType?: string;
  durationMinutes?: number;
  status?: 'draft' | 'published' | 'archived';
  questionSnapshot?: unknown[];
}

export interface ExamResult {
  id: string;
  examId: string;
  studentId: string;
  score: number; // 0-100
  answers: Record<string, number>; // questionId -> selectedIndex
  completedAt: Date;
}
