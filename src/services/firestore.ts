import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  Timestamp,
  updateDoc,
  arrayUnion,
  arrayRemove,
  runTransaction,
  writeBatch,
  limit,
} from 'firebase/firestore';
import { db } from './firebase';
import type { AppUser, GuidePlan } from '../models/user.model';
import type { Question, Chapter } from '../models/question.model';
import type { Exam, ExamResult } from '../models/exam.model';
import { compareChapters, normalizeChapter } from './firestore-normalizers';

// ── Users ────────────────────────────────────────────────────────────────────

export async function createUserProfile(uid: string, data: Omit<AppUser, 'uid'>) {
  await setDoc(doc(db, 'users', uid), {
    ...data,
    createdAt: Timestamp.now(),
  });
  return uid;
}

export async function deleteUserProfile(uid: string) {
  await deleteDoc(doc(db, 'users', uid));
}

export async function getStudents(): Promise<AppUser[]> {
  const snap = await getDocs(
    query(collection(db, 'users'), where('role', '==', 'student'))
  );
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as AppUser))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getStudent(uid: string): Promise<AppUser | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? ({ uid: snap.id, ...snap.data() } as AppUser) : null;
}

export async function setStudentChapterUnlock(uid: string, chapterId: string, unlocked: boolean) {
  await updateDoc(doc(db, 'users', uid), {
    manuallyUnlockedChapterIds: unlocked ? arrayUnion(chapterId) : arrayRemove(chapterId),
  });
}

export async function updateStudentGuideAccess(uid: string, guidePlan: GuidePlan, enabledGuideIds: string[]) {
  await updateDoc(doc(db, 'users', uid), { guidePlan, enabledGuideIds });
}

export interface GuideProgress {
  chapterId: string;
  answeredQuestionIds: string[];
  correctQuestionIds: string[];
}

export async function getGuideProgress(studentId: string): Promise<GuideProgress[]> {
  const snap = await getDocs(collection(db, 'users', studentId, 'guideProgress'));
  return snap.docs.map(item => {
    const data = item.data();
    return {
      chapterId: item.id,
      answeredQuestionIds: Array.isArray(data.answeredQuestionIds) ? data.answeredQuestionIds : [],
      correctQuestionIds: Array.isArray(data.correctQuestionIds) ? data.correctQuestionIds : [],
    };
  });
}

export async function recordGuideAnswer(studentId: string, chapterId: string, questionId: string, correct: boolean) {
  const ref = doc(db, 'users', studentId, 'guideProgress', chapterId);
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    const data = snap.data() ?? {};
    const answered = new Set(Array.isArray(data.answeredQuestionIds) ? data.answeredQuestionIds : []);
    const correctIds = new Set(Array.isArray(data.correctQuestionIds) ? data.correctQuestionIds : []);
    answered.add(questionId);
    if (correct) correctIds.add(questionId);
    transaction.set(ref, {
      chapterId,
      answeredQuestionIds: [...answered],
      correctQuestionIds: [...correctIds],
      updatedAt: Timestamp.now(),
    }, { merge: true });
  });
}

// ── Questions ────────────────────────────────────────────────────────────────

export async function addQuestion(data: Omit<Question, 'id'>): Promise<string> {
  const ref = doc(collection(db, 'questions'));
  const batch = writeBatch(db);
  const { correctKey, resolution, distractors, ...publicQuestion } = data;
  batch.set(ref, publicQuestion);
  batch.set(doc(db, 'questionAnswers', ref.id), { correctKey, resolution: resolution ?? '', distractors: distractors ?? '' });
  await batch.commit();
  return ref.id;
}

export async function getQuestions(): Promise<Question[]> {
  const snap = await getDocs(query(collection(db, 'questions'), orderBy('topic')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Question));
}

export async function getQuestionsByTopic(topic: string): Promise<Question[]> {
  const snap = await getDocs(
    query(collection(db, 'questions'), where('topic', '==', topic))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Question));
}

export async function deleteQuestion(id: string) {
  await deleteDoc(doc(db, 'questions', id));
}

// ── Chapters ─────────────────────────────────────────────────────────────────

export async function getChapters(): Promise<Chapter[]> {
  const snap = await getDocs(collection(db, 'chapters'));
  const chapters = snap.docs.map((d) => normalizeChapter(d.id, d.data()));
  // Sort by level then number client-side
  return chapters.sort(compareChapters);
}

// ── Questions by Chapter ─────────────────────────────────────────────────────

export async function getQuestionsByChapter(chapterId: string): Promise<Question[]> {
  const snap = await getDocs(
    query(collection(db, 'questions'), where('chapterId', '==', chapterId))
  );
  const answers = await Promise.all(snap.docs.map(item => getDoc(doc(db, 'questionAnswers', item.id))));
  return snap.docs
    .map((item, index) => ({ id: item.id, ...item.data(), ...(answers[index].data() ?? {}) } as Question))
    .sort((a, b) => a.number - b.number);
}

// ── Exams ──────────────────────────────────────────────────────────────────

export async function createExam(data: Omit<Exam, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'exams'), data);
  return ref.id;
}

export async function getExams(): Promise<Exam[]> {
  const snap = await getDocs(collection(db, 'exams'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Exam))
    .filter(exam => exam.status === 'published');
}

export async function getExam(id: string): Promise<Exam | null> {
  const snap = await getDoc(doc(db, 'exams', id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Exam) : null;
}

export async function deleteExam(id: string) {
  await deleteDoc(doc(db, 'exams', id));
}

// ── Results ─────────────────────────────────────────────────────────────────

export async function saveResult(data: Omit<ExamResult, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'results'), {
    ...data,
    completedAt: Timestamp.fromDate(new Date(data.completedAt)),
  });
  return ref.id;
}

function toDate(val: unknown): Date {
  if (val instanceof Date) return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000);
  }
  return new Date();
}

export async function getResultsByStudent(studentId: string): Promise<ExamResult[]> {
  const snap = await getDocs(
    query(collection(db, 'results'), where('studentId', '==', studentId), orderBy('completedAt', 'desc'))
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return { id: d.id, ...data, completedAt: toDate(data.completedAt) } as ExamResult;
  });
}

export async function getAllResults(): Promise<ExamResult[]> {
  const snap = await getDocs(
    query(collection(db, 'results'), orderBy('completedAt', 'desc'))
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return { id: d.id, ...data, completedAt: toDate(data.completedAt) } as ExamResult;
  });
}

export async function getAllQuestions(): Promise<Question[]> {
  const snap = await getDocs(collection(db, 'questions'));
  const answers = await Promise.all(snap.docs.map(item => getDoc(doc(db, 'questionAnswers', item.id))));
  return snap.docs.map((item, index) => ({ id: item.id, ...item.data(), ...(answers[index].data() ?? {}) } as Question));
}

export async function getStats() {
  const [questionSnapshot, results, students] = await Promise.all([
    getDocs(collection(db, 'questions')),
    getAllResults(),
    getStudents(),
  ]);
  const questions = questionSnapshot.docs.map(item => ({ id: item.id, ...item.data() } as Question));
  const byChapter: Record<string, number> = {};
  const byDifficulty: Record<string, number> = {};
  questions.forEach(q => {
    byChapter[q.chapterId] = (byChapter[q.chapterId] ?? 0) + 1;
    byDifficulty[q.difficulty ?? 'media'] = (byDifficulty[q.difficulty ?? 'media'] ?? 0) + 1;
  });
  const avgScore = results.length
    ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length)
    : null;
  return {
    totalQuestions: questions.length,
    totalResults: results.length,
    totalStudents: students.length,
    byChapter,
    byDifficulty,
    avgScore,
  };
}

export interface SiteMetricDay {
  dateKey: string;
  uniqueVisitors: number;
  pageViews: number;
  events: Record<string, number>;
}

export async function getSiteMetrics(): Promise<SiteMetricDay[]> {
  const snapshot = await getDocs(query(collection(db, 'siteMetrics'), orderBy('dateKey', 'desc'), limit(30)));
  return snapshot.docs.map(item => {
    const data = item.data();
    return {
      dateKey: String(data.dateKey ?? item.id),
      uniqueVisitors: Number(data.uniqueVisitors ?? 0),
      pageViews: Number(data.pageViews ?? 0),
      events: data.events && typeof data.events === 'object' ? data.events as Record<string, number> : {},
    };
  });
}
