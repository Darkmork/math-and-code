import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeApp as initializeAdminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { createUserWithEmailAndPassword, connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { deleteApp, initializeApp } from 'firebase/app';

const projectId = 'jgangaleclases-rules-test';
const emulatorsConfigured = Boolean(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST);
const clientApp = initializeApp({ apiKey: 'demo-key', projectId }, 'rules-test-client');
const clientDb = getFirestore(clientApp);
const clientAuth = getAuth(clientApp);
const adminApp = initializeAdminApp({ projectId }, 'rules-test-admin');

const [firestoreHost, firestorePort] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8180').split(':');
const [authHost, authPort] = (process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9199').split(':');
connectFirestoreEmulator(clientDb, firestoreHost, Number(firestorePort));
connectAuthEmulator(clientAuth, `http://${authHost}:${authPort}`, { disableWarnings: true });

beforeAll(async () => {
  if (!emulatorsConfigured) return;
  const adminDb = getAdminFirestore(adminApp);
  await Promise.all([
    adminDb.doc('questions/M1-01-P001').set({ chapterId: 'M1-01' }),
    adminDb.doc('questionAnswers/M1-01-P001').set({ correctKey: 'A' }),
    adminDb.doc('examQuestions/EXAM-M1-001').set({ bankScope: 'exam', level: 'M1' }),
    adminDb.doc('examQuestionAnswers/EXAM-M1-001').set({ correctKey: 'A' }),
    adminDb.doc('chapters/M1-01').set({ title: 'Números enteros' }),
    adminDb.doc('freePracticeQuestions/FREE-M1-001').set({ correctKey: 'A' }),
    adminDb.doc('freePracticeConfig/catalog').set({ total: 28 }),
    adminDb.doc('exams/published-exam').set({ status: 'published', questionSnapshot: [{ id: 'M1-01-P001' }] }),
  ]);
});

afterAll(async () => {
  await deleteApp(clientApp);
  await deleteAdminApp(adminApp);
});

describe.skipIf(!emulatorsConfigured)('Firestore rules for the isolated public catalog', () => {
  it('denies unauthenticated reads of both the private bank and free-practice source', async () => {
    await expect(getDoc(doc(clientDb, 'questions/M1-01-P001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'freePracticeQuestions/FREE-M1-001'))).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('keeps the bank and answer keys private from authenticated students', async () => {
    const credential = await createUserWithEmailAndPassword(clientAuth, 'student@example.com', 'secure-password');
    await expect(getDoc(doc(clientDb, 'questions/M1-01-P001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'questionAnswers/M1-01-P001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'examQuestions/EXAM-M1-001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'examQuestionAnswers/EXAM-M1-001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'exams/published-exam'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'chapters/M1-01'))).resolves.toMatchObject({ exists: expect.any(Function) });
    await expect(getDoc(doc(clientDb, 'freePracticeQuestions/FREE-M1-001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'freePracticeConfig/catalog'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(setDoc(doc(clientDb, 'users', credential.user.uid, 'guideProgress', 'M1-01'), {
      chapterId: 'M1-01', answeredQuestionIds: ['M1-01-P001'], correctQuestionIds: ['M1-01-P001'],
    })).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('allows students to read only their server-created result and rejects forged results', async () => {
    const credential = clientAuth.currentUser
      ? { user: clientAuth.currentUser }
      : await createUserWithEmailAndPassword(clientAuth, 'result-student@example.com', 'secure-password');
    const adminDb = getAdminFirestore(adminApp);
    await Promise.all([
      adminDb.doc('results/own-result').set({ studentId: credential.user.uid, score: 70 }),
      adminDb.doc('results/other-result').set({ studentId: 'another-user', score: 100 }),
    ]);
    await expect(getDoc(doc(clientDb, 'results/own-result'))).resolves.toMatchObject({ exists: expect.any(Function) });
    await expect(getDoc(doc(clientDb, 'results/other-result'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(setDoc(doc(clientDb, 'results/forged-result'), {
      studentId: credential.user.uid, score: 100,
    })).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
