import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import type { AppUser } from '../models/user.model';
import type { Question } from '../models/question.model';
import type { Exam, ExamResult } from '../models/exam.model';

// ── Users ────────────────────────────────────────────────────────────────────

export async function createUser(data: Omit<AppUser, 'uid'>, _password?: string) {
  // Note: user creation with password is done via Firebase Auth SDK
  // This stores extra profile data in Firestore
  const ref = await addDoc(collection(db, 'users'), {
    ...data,
    createdAt: Timestamp.now(),
  });
  return ref.id;
}

export async function getStudents(): Promise<AppUser[]> {
  const snap = await getDocs(
    query(collection(db, 'users'), where('role', '==', 'student'), orderBy('name'))
  );
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as AppUser));
}

export async function getStudent(uid: string): Promise<AppUser | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? ({ uid: snap.id, ...snap.data() } as AppUser) : null;
}

// ── Questions ────────────────────────────────────────────────────────────────

export async function addQuestion(data: Omit<Question, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'questions'), data);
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

// ── Exams ──────────────────────────────────────────────────────────────────

export async function createExam(data: Omit<Exam, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'exams'), data);
  return ref.id;
}

export async function getExams(): Promise<Exam[]> {
  const snap = await getDocs(query(collection(db, 'exams'), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Exam));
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
