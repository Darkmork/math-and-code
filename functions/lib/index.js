import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { checkFreePracticeAnswer, createAttemptToken, FreePracticeError, getLocalDateKey, selectDailyQuestionIds, serializePublicQuestion, } from './free-practice.js';
if (!getApps().length)
    initializeApp();
const db = getFirestore();
const tokenSecret = defineSecret('FREE_PRACTICE_TOKEN_SECRET');
const REGION = 'southamerica-west1';
const SESSION_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;
function sendJson(response, status, body) {
    response.status(status).set('Content-Type', 'application/json; charset=utf-8').send(JSON.stringify(body));
}
function sessionFromHeader(value) {
    const session = Array.isArray(value) ? value[0] : value;
    return session && SESSION_PATTERN.test(session) ? session : null;
}
function nextSantiagoMidnight(now) {
    const currentDate = getLocalDateKey(now);
    const cursor = new Date(Math.floor(now.getTime() / 60_000) * 60_000 + 60_000);
    for (let minute = 0; minute < 26 * 60; minute += 1) {
        if (getLocalDateKey(cursor) !== currentDate)
            return cursor;
        cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
    }
    throw new Error('No fue posible calcular la próxima rotación.');
}
async function loadCatalog() {
    const snapshot = await db.collection('freePracticeQuestions').get();
    return snapshot.docs
        .map((document) => document.data())
        .sort((left, right) => left.id.localeCompare(right.id));
}
export const freePracticeDaily = onRequest({ region: REGION, secrets: [tokenSecret] }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'GET') {
        sendJson(response, 405, { error: 'Método no permitido.' });
        return;
    }
    const sessionId = sessionFromHeader(request.headers['x-free-practice-session']);
    if (!sessionId) {
        sendJson(response, 400, { error: 'Solicitud inválida.' });
        return;
    }
    try {
        const now = new Date();
        const dateKey = getLocalDateKey(now);
        const catalog = await loadCatalog();
        const m1 = catalog.filter((question) => question.exam === 'M1').map((question) => question.id);
        const m2 = catalog.filter((question) => question.exam === 'M2').map((question) => question.id);
        if (m1.length !== 20 || m2.length !== 8)
            throw new Error('Catálogo público incompleto.');
        const dailyIds = selectDailyQuestionIds(now, { m1, m2 });
        const byId = new Map(catalog.map((question) => [question.id, question]));
        const questions = dailyIds.map((id) => {
            const question = byId.get(id);
            if (!question)
                throw new Error('Pregunta pública ausente.');
            const attemptToken = createAttemptToken({ questionId: id, dateKey, sessionId }, tokenSecret.value());
            return serializePublicQuestion(question, attemptToken);
        });
        sendJson(response, 200, {
            date: dateKey,
            nextRotationAt: nextSantiagoMidnight(now).toISOString(),
            questions,
        });
    }
    catch (error) {
        console.error('freePracticeDaily failed', error);
        sendJson(response, 503, { error: 'La práctica diaria no está disponible temporalmente.' });
    }
});
export const freePracticeCheck = onRequest({ region: REGION, secrets: [tokenSecret] }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'Método no permitido.' });
        return;
    }
    if (Number(request.headers['content-length'] ?? 0) > 4096) {
        sendJson(response, 413, { error: 'Solicitud demasiado grande.' });
        return;
    }
    const sessionId = sessionFromHeader(request.headers['x-free-practice-session']);
    const body = request.body;
    if (!sessionId || !body || typeof body.questionId !== 'string' ||
        typeof body.selectedKey !== 'string' || typeof body.attemptToken !== 'string') {
        sendJson(response, 400, { error: 'Solicitud inválida.' });
        return;
    }
    try {
        const now = new Date();
        const dateKey = getLocalDateKey(now);
        const catalog = await loadCatalog();
        const dailyIds = selectDailyQuestionIds(now, {
            m1: catalog.filter((question) => question.exam === 'M1').map((question) => question.id),
            m2: catalog.filter((question) => question.exam === 'M2').map((question) => question.id),
        });
        const result = await checkFreePracticeAnswer({
            questionId: body.questionId,
            selectedKey: body.selectedKey,
            attemptToken: body.attemptToken,
            sessionId,
            dateKey,
        }, {
            secret: tokenSecret.value(),
            dailyIds,
            getQuestion: async (id) => catalog.find((question) => question.id === id) ?? null,
            consumeAttempt: async (tokenHash, questionId) => {
                const reference = db.collection('freePracticeAttempts').doc(tokenHash);
                return db.runTransaction(async (transaction) => {
                    if ((await transaction.get(reference)).exists)
                        return false;
                    transaction.create(reference, {
                        questionId,
                        createdAt: FieldValue.serverTimestamp(),
                        expiresAt: Timestamp.fromDate(nextSantiagoMidnight(now)),
                    });
                    return true;
                });
            },
        });
        sendJson(response, 200, result);
    }
    catch (error) {
        if (error instanceof FreePracticeError) {
            const status = error.code === 'already-used' ? 409 : 400;
            sendJson(response, status, { error: error.code === 'already-used' ? 'Este ejercicio ya fue corregido.' : 'Solicitud inválida.' });
            return;
        }
        console.error('freePracticeCheck failed', error);
        sendJson(response, 503, { error: 'No fue posible corregir el ejercicio.' });
    }
});
