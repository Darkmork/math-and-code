import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { deleteApp as deleteClientApp, initializeApp } from 'firebase/app';
import { examSourceIntegrityHash } from '../functions/src/exam-publish.js';

const functionsHost = process.env.FUNCTIONS_EMULATOR_HOST ?? '127.0.0.1:5001';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const configured = Boolean(firestoreHost && authHost);
const projectId = 'exam-publish-concurrency-test';
const adminApp = configured ? initializeAdminApp({ projectId }, `publish-admin-${Date.now()}`) : null;
const db = adminApp ? getFirestore(adminApp) : null;
const clientApp = configured ? initializeApp({ apiKey: 'demo-key', projectId }, `publish-client-${Date.now()}`) : null;
const auth = clientApp ? getAuth(clientApp) : null;
if (auth && authHost) connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });

describe.skipIf(!configured)('concurrent exam publication', () => {
  let token = '';
  const endpoint = `http://${functionsHost}/${projectId}/southamerica-west1/publishExamDraft`;

  beforeAll(async () => {
    await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
    const credential = await createUserWithEmailAndPassword(auth!, 'jorge.gangale@gmail.com', 'teacher-password');
    token = await credential.user.getIdToken();
    await db!.collection('users').doc(credential.user.uid).set({ role: 'teacher', email: 'jorge.gangale@gmail.com' });
    const questionSnapshot = [{
      id: 'Q1', chapterId: 'M1-01', text: '¿Cuánto es 1 + 1?',
      options: { A: '1', B: '2', C: '3', D: '4' }, images: [], axis: 'numeros', difficultyBand: 'easy',
    }];
    const snapshotHash = createHash('sha256').update(JSON.stringify(questionSnapshot)).digest('hex');
    const sourceIntegrityHash = examSourceIntegrityHash([{
      id: 'Q1', correctKey: 'B', resolution: 'Dos.',
      imageStoragePaths: [{ path: 'protected-exam-images/Q1/original.png' }],
      optionImageStoragePaths: {}, bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
    }]);
    await db!.collection('examQuestions').doc('Q1').set({
      ...questionSnapshot[0],
      imageStoragePaths: [{ path: 'protected-exam-images/Q1/original.png' }],
      optionImageStoragePaths: {},
      bankScope: 'exam', origin: 'original',
      publicationStatus: 'approved',
    });
    await db!.collection('examQuestionAnswers').doc('Q1').set({ correctKey: 'B', resolution: 'Dos.' });
    for (const draftId of ['draftAlpha001', 'draftBeta0002']) {
      await db!.collection('examDrafts').doc(draftId).set({
        title: `Ensayo ${draftId}`, level: 'M1', examType: 'custom', durationMinutes: 5,
        rules: {
          level: 'M1', totalQuestions: 1, axisCounts: { numeros: 1 },
          difficultyCounts: { easy: 1, intermediate: 0, hard: 0 }, reuseMode: 'new_only', seed: draftId,
        },
        seed: draftId, questionIds: ['Q1'], questionSnapshot, snapshotHash, sourceIntegrityHash,
        composition: { repeatedQuestionIds: [], newQuestionIds: ['Q1'] }, status: 'draft',
      });
    }
  });

  afterAll(async () => {
    if (clientApp) await deleteClientApp(clientApp);
    if (adminApp) await deleteApp(adminApp);
  });

  it('allows exactly one new-only draft to publish a shared question', async () => {
    const publish = (draftId: string) => fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId }),
    });
    const responses = await Promise.all([publish('draftAlpha001'), publish('draftBeta0002')]);
    expect(responses.map(response => response.status).sort()).toEqual([201, 409]);
    expect((await db!.collection('exams').get()).size).toBe(1);
    expect((await db!.collection('questionStats').doc('Q1').get()).data()?.publishedExamCount).toBe(1);
    const exam = (await db!.collection('exams').limit(1).get()).docs[0];
    expect((await db!.collection('examMediaSnapshots').doc(exam.id).get()).data()?.questions.Q1.imageStoragePaths[0].path)
      .toContain('original.png');
    await db!.collection('examQuestions').doc('Q1').update({
      imageStoragePaths: [{ path: 'protected-exam-images/Q1/replaced.png' }],
    });
    expect((await db!.collection('examMediaSnapshots').doc(exam.id).get()).data()?.questions.Q1.imageStoragePaths[0].path)
      .toContain('original.png');
  }, 30_000);

  it('rejects a draft when its live question becomes editorially blocked', async () => {
    const questionSnapshot = [{
      id: 'Q2', chapterId: 'M1-01', text: '¿Cuánto es 2 + 2?',
      options: { A: '2', B: '3', C: '4', D: '5' }, images: [], axis: 'numeros', difficultyBand: 'easy',
    }];
    await db!.collection('examQuestions').doc('Q2').set({
      ...questionSnapshot[0], bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
    });
    await db!.collection('examQuestionAnswers').doc('Q2').set({ correctKey: 'C' });
    await db!.collection('examDrafts').doc('draftBlocked1').set({
      title: 'Bloqueado', level: 'M1', examType: 'custom', durationMinutes: 5,
      rules: { level: 'M1', totalQuestions: 1, reuseMode: 'allow_repeat', seed: 'blocked' },
      seed: 'blocked', questionIds: ['Q2'], questionSnapshot,
      snapshotHash: createHash('sha256').update(JSON.stringify(questionSnapshot)).digest('hex'),
      sourceIntegrityHash: examSourceIntegrityHash([{
        id: 'Q2', correctKey: 'C', resolution: '', imageStoragePaths: [],
        optionImageStoragePaths: {}, bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
      }]),
      composition: { repeatedQuestionIds: [], newQuestionIds: ['Q2'] }, status: 'draft',
    });
    await db!.collection('examQuestions').doc('Q2').update({ publicationStatus: 'blocked' });
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: 'draftBlocked1' }),
    });
    expect(response.status).toBe(409);
  });

  it('rejects publication when a private key or media changes after draft creation', async () => {
    const questionSnapshot = [{
      id: 'Q3', chapterId: 'M1-01', text: '¿Cuánto es 3 + 3?',
      options: { A: '5', B: '6', C: '7', D: '8' }, images: [], axis: 'numeros', difficultyBand: 'easy',
    }];
    const originalMedia = [{ path: 'protected-exam-images/Q3/q3-original.png' }];
    await db!.collection('examQuestions').doc('Q3').set({
      ...questionSnapshot[0], imageStoragePaths: originalMedia, optionImageStoragePaths: {}, publicationStatus: 'approved',
      bankScope: 'exam', origin: 'original',
    });
    await db!.collection('examQuestionAnswers').doc('Q3').set({ correctKey: 'B', resolution: 'Seis.' });
    await db!.collection('examDrafts').doc('draftChanged1').set({
      title: 'Cambiado', level: 'M1', examType: 'custom', durationMinutes: 5,
      rules: { level: 'M1', totalQuestions: 1, reuseMode: 'allow_repeat', seed: 'changed' },
      seed: 'changed', questionIds: ['Q3'], questionSnapshot,
      snapshotHash: createHash('sha256').update(JSON.stringify(questionSnapshot)).digest('hex'),
      sourceIntegrityHash: examSourceIntegrityHash([{
        id: 'Q3', correctKey: 'B', resolution: 'Seis.', imageStoragePaths: originalMedia,
        optionImageStoragePaths: {}, bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
      }]),
      composition: { repeatedQuestionIds: [], newQuestionIds: ['Q3'] }, status: 'draft',
    });
    await Promise.all([
      db!.collection('examQuestionAnswers').doc('Q3').update({ correctKey: 'A' }),
      db!.collection('examQuestions').doc('Q3').update({
        imageStoragePaths: [{ path: 'protected-exam-images/Q3/q3-replaced.png' }],
      }),
    ]);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: 'draftChanged1' }),
    });
    expect(response.status).toBe(409);
  });

  it('rejects legacy media URLs that bypass the protected exam namespace', async () => {
    const questionSnapshot = [{
      id: 'Q4', chapterId: 'M1-01', text: '¿Cuánto es 4 + 4?',
      options: { A: '7', B: '8', C: '9', D: '10' }, images: [], axis: 'numeros', difficultyBand: 'easy',
    }];
    await db!.collection('examQuestions').doc('Q4').set({
      ...questionSnapshot[0], bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
      imageUrl: '/question-images/M1-01/legacy.png', imageStoragePaths: [], optionImageStoragePaths: {},
    });
    await db!.collection('examQuestionAnswers').doc('Q4').set({ correctKey: 'B', resolution: 'Ocho.' });
    await db!.collection('examDrafts').doc('draftLegacy01').set({
      title: 'Legacy', level: 'M1', examType: 'custom', durationMinutes: 5,
      rules: { level: 'M1', totalQuestions: 1, reuseMode: 'allow_repeat', seed: 'legacy' },
      seed: 'legacy', questionIds: ['Q4'], questionSnapshot,
      snapshotHash: createHash('sha256').update(JSON.stringify(questionSnapshot)).digest('hex'),
      sourceIntegrityHash: examSourceIntegrityHash([{
        id: 'Q4', correctKey: 'B', resolution: 'Ocho.', imageStoragePaths: [], optionImageStoragePaths: {},
        bankScope: 'exam', origin: 'original', publicationStatus: 'approved',
      }]),
      composition: { repeatedQuestionIds: [], newQuestionIds: ['Q4'] }, status: 'draft',
    });
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId: 'draftLegacy01' }),
    });
    expect(response.status).toBe(409);
  });
});
