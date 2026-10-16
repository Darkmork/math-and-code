export interface Exam {
  id: string;
  title: string;
  questionIds: string[];
  timeMinutes: number;
  topic: string;
  createdBy: string; // teacher uid
}

export interface ExamResult {
  id: string;
  examId: string;
  studentId: string;
  score: number; // 0-100
  answers: Record<string, number>; // questionId -> selectedIndex
  completedAt: Date;
}
