import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeApp as initializeAdminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { createUserWithEmailAndPassword, connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore';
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
    adminDb.doc('chapters/M1-01').set({ title: 'Números enteros' }),
    adminDb.doc('freePracticeQuestions/FREE-M1-001').set({ correctKey: 'A' }),
    adminDb.doc('freePracticeConfig/catalog').set({ total: 28 }),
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

  it('keeps existing bank access for authenticated students but denies the server-only free source', async () => {
    await createUserWithEmailAndPassword(clientAuth, 'student@example.com', 'secure-password');
    await expect(getDoc(doc(clientDb, 'questions/M1-01-P001'))).resolves.toMatchObject({ exists: expect.any(Function) });
    await expect(getDoc(doc(clientDb, 'chapters/M1-01'))).resolves.toMatchObject({ exists: expect.any(Function) });
    await expect(getDoc(doc(clientDb, 'freePracticeQuestions/FREE-M1-001'))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(clientDb, 'freePracticeConfig/catalog'))).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
