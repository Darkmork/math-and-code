import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { createHash, randomUUID } from 'node:crypto';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { checkFreePracticeAnswer, createAttemptToken, FreePracticeError, getLocalDateKey, selectDailyQuestionIds, serializePublicQuestion, } from './free-practice.js';
import { canAccessGuidePdf, extractBearerToken, guideIdFromPath } from './guide-pdf.js';
import { buildContactEmail, parseContactSubmission } from './contact.js';
import { parseGuideAnswerInput, parseQuestionCount, sanitizeExamQuestion, sanitizeGuideQuestion } from './guide-practice.js';
import { composeExam, ExamCompositionError, normalizeDifficultyBand, summarizeExamInventory, } from './exam-composer.js';
import { submitExamTransaction } from './exam-submit.js';
import { addExamAttemptToMediaUrls, resolveQuestionMedia } from './question-media.js';
import { canAccessPublishedExam } from './exam-access.js';
import { saveExamAnswerTransaction } from './exam-attempt.js';
import { examSourceIntegrityHash, publicationUsageIsStale, validatePublishableQuestion } from './exam-publish.js';
import { getSantiagoDateKey, sanitizeAlias, scoreAttempt, selectDailyChallenge, } from './daily-challenge.js';
if (!getApps().length)
    initializeApp();
const db = getFirestore();
const tokenSecret = defineSecret('FREE_PRACTICE_TOKEN_SECRET');
const resendApiKey = defineSecret('RESEND_API_KEY');
const REGION = 'southamerica-west1';
const SESSION_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;
const PDF_BUCKET = 'jgangaleclases.firebasestorage.app';
const DAILY_SESSION_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;
async function authenticatedProfile(authorization) {
    const token = extractBearerToken(authorization);
    if (!token)
        return null;
    const decoded = await getAuth().verifyIdToken(token);
    const profile = await db.collection('users').doc(decoded.uid).get();
    if (!profile.exists)
        return null;
    return { uid: decoded.uid, email: decoded.email ?? '', emailVerified: decoded.email_verified === true, data: profile.data() ?? {} };
}
function teacherProfile(profile) {
    return profile?.email.toLowerCase() === 'jorge.gangale@gmail.com' && profile.data.role === 'teacher';
}
function normalizeAxis(value) {
    return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z]+/g, ' ').trim()
        .replace(/^numeros.*$/, 'numeros')
        .replace(/^algebra.*$/, 'algebra')
        .replace(/^geometria.*$/, 'geometria')
        .replace(/^probabilidad.*$/, 'probabilidad');
}
function parseExamDraftRequest(value) {
    if (!value || typeof value !== 'object')
        return null;
    const body = value;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const examType = typeof body.examType === 'string' ? body.examType : '';
    const level = body.level;
    const totalQuestions = Number(body.totalQuestions);
    const durationMinutes = Number(body.durationMinutes);
    const reuseMode = body.reuseMode;
    if (title.length < 3 || title.length > 120 || !['full', 'thematic', 'axis', 'diagnostic', 'custom'].includes(examType) ||
        (level !== 'M1' && level !== 'M2') || !Number.isInteger(totalQuestions) || !Number.isInteger(durationMinutes) ||
        durationMinutes < 5 || durationMinutes > 300 ||
        (reuseMode !== 'new_only' && reuseMode !== 'mixed' && reuseMode !== 'allow_repeat') ||
        !body.axisCounts || typeof body.axisCounts !== 'object' || !body.difficultyCounts || typeof body.difficultyCounts !== 'object')
        return null;
    const axisCounts = Object.fromEntries(Object.entries(body.axisCounts)
        .map(([axis, count]) => [normalizeAxis(axis), Number(count)]));
    const difficulty = body.difficultyCounts;
    return {
        title,
        examType,
        durationMinutes,
        rules: {
            level,
            totalQuestions,
            axisCounts,
            difficultyCounts: {
                easy: Number(difficulty.easy), intermediate: Number(difficulty.intermediate), hard: Number(difficulty.hard),
            },
            includedChapterIds: Array.isArray(body.includedChapterIds) ? body.includedChapterIds.filter(item => typeof item === 'string') : undefined,
            reuseMode,
            targetNewPercent: body.targetNewPercent === undefined ? undefined : Number(body.targetNewPercent),
            maxUsageCount: body.maxUsageCount === undefined || body.maxUsageCount === null ? null : Number(body.maxUsageCount),
            cooldownDays: body.cooldownDays === undefined ? 0 : Number(body.cooldownDays),
            seed: typeof body.seed === 'string' && body.seed.trim() ? body.seed.trim() : randomUUID(),
        },
    };
}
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
function dailySession(request) {
    const value = request.headers['x-daily-challenge-session'];
    const session = Array.isArray(value) ? value[0] : value;
    return session && DAILY_SESSION_PATTERN.test(session) ? session : null;
}
function dailyAttemptId(session, dateKey, level) {
    return createHash('sha256').update(`${session}:${dateKey}:${level}`).digest('hex');
}
async function loadDailyCandidates() {
    const snapshot = await db.collection('dailyChallengeQuestions').where('publicationStatus', '==', 'eligible').get();
    return snapshot.docs.map(document => ({ id: document.id, ...document.data() }));
}
async function loadOrCreateDailyQuestions(dateKey, level) {
    const challengeRef = db.collection('dailyChallenges').doc(`${dateKey}-${level}`);
    const saved = await challengeRef.get();
    let questionIds = saved.data()?.questionIds;
    if (!Array.isArray(questionIds) || questionIds.length !== 5) {
        const candidates = await loadDailyCandidates();
        questionIds = selectDailyChallenge(candidates, dateKey, level);
        await challengeRef.set({ dateKey, level, questionIds, createdAt: FieldValue.serverTimestamp() });
    }
    const snapshots = await Promise.all(questionIds.map(id => db.collection('dailyChallengeQuestions').doc(id).get()));
    const questions = snapshots.map(snapshot => ({ id: snapshot.id, ...snapshot.data() }));
    if (questions.some(question => question.publicationStatus !== 'eligible'))
        throw new Error('Reto diario inválido.');
    return { questionIds, questions };
}
function publicDailyQuestion(question) {
    const imageUrls = (question.imageStoragePaths ?? []).map((_path, index) => `/api/daily-challenge/image?level=${question.exam}&questionId=${encodeURIComponent(question.id)}&index=${index}`);
    return {
        id: question.id,
        exam: question.exam,
        axis: question.axis,
        topic: question.topic ?? '',
        skill: question.skill ?? '',
        difficulty: question.challengeDifficulty ?? 'medium',
        text: question.text,
        options: question.options,
        imageUrls,
    };
}
export const dailyChallenge = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'GET')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const session = dailySession(request);
    const level = request.query.level;
    if (!session || (level !== 'M1' && level !== 'M2'))
        return sendJson(response, 400, { error: 'Solicitud inválida.' });
    try {
        const dateKey = getSantiagoDateKey(new Date());
        const { questionIds, questions: dailyQuestions } = await loadOrCreateDailyQuestions(dateKey, level);
        const attemptId = dailyAttemptId(session, dateKey, level);
        const attemptRef = db.collection('dailyChallengeAttempts').doc(attemptId);
        const attempt = await db.runTransaction(async (transaction) => {
            const existing = await transaction.get(attemptRef);
            if (existing.exists)
                return existing.data();
            const value = {
                dateKey, level, questionIds, responses: [], currentIndex: 0, completed: false,
                startedAt: FieldValue.serverTimestamp(), questionStartedAt: FieldValue.serverTimestamp(),
            };
            transaction.create(attemptRef, value);
            return { ...value, startedAt: Timestamp.now(), questionStartedAt: Timestamp.now() };
        });
        const byId = new Map(dailyQuestions.map(question => [question.id, question]));
        const questions = questionIds.map(id => publicDailyQuestion(byId.get(id)));
        sendJson(response, 200, {
            date: dateKey, level, attemptId, questions,
            currentIndex: Number(attempt.currentIndex ?? 0),
            responses: Array.isArray(attempt.responses) ? attempt.responses.map((item) => ({ questionId: item.questionId, correct: item.correct })) : [],
            completed: attempt.completed === true,
        });
    }
    catch (error) {
        console.error('dailyChallenge failed', error);
        sendJson(response, 503, { error: 'El reto de hoy no está disponible temporalmente.' });
    }
});
export const dailyChallengeImage = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, max-age=3600');
    const level = request.query.level;
    const questionId = request.query.questionId;
    const imageIndex = Number(request.query.index);
    if ((level !== 'M1' && level !== 'M2') || typeof questionId !== 'string' ||
        !Number.isInteger(imageIndex) || imageIndex < 0 || imageIndex > 5) {
        response.status(400).end();
        return;
    }
    try {
        const dateKey = getSantiagoDateKey(new Date());
        const challenge = await db.collection('dailyChallenges').doc(`${dateKey}-${level}`).get();
        const dailyIds = challenge.data()?.questionIds;
        if (!Array.isArray(dailyIds) || dailyIds.length !== 5) {
            response.status(404).end();
            return;
        }
        if (!dailyIds.includes(questionId)) {
            response.status(404).end();
            return;
        }
        const questionSnapshot = await db.collection('dailyChallengeQuestions').doc(questionId).get();
        const question = { id: questionSnapshot.id, ...questionSnapshot.data() };
        const path = question?.imageStoragePaths?.[imageIndex];
        if (!path) {
            response.status(404).end();
            return;
        }
        const file = getStorage().bucket(PDF_BUCKET).file(path);
        response.set('Content-Type', path.toLowerCase().endsWith('.jpg') || path.toLowerCase().endsWith('.jpeg') ? 'image/jpeg' : 'image/png');
        file.createReadStream().on('error', error => {
            console.error('dailyChallengeImage failed', error);
            if (!response.headersSent)
                response.status(404).end();
            else
                response.destroy(error);
        }).pipe(response);
    }
    catch (error) {
        console.error('dailyChallengeImage failed', error);
        response.status(404).end();
    }
});
export const dailyChallengeAnswer = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const session = dailySession(request);
    const body = request.body;
    if (!session || !body || typeof body.attemptId !== 'string' || typeof body.questionId !== 'string' ||
        typeof body.selectedKey !== 'string' || !/^[A-E]$/.test(body.selectedKey)) {
        return sendJson(response, 400, { error: 'Solicitud inválida.' });
    }
    try {
        const attemptId = body.attemptId;
        const questionId = body.questionId;
        const selectedKey = body.selectedKey;
        const attemptRef = db.collection('dailyChallengeAttempts').doc(attemptId);
        const result = await db.runTransaction(async (transaction) => {
            const attemptSnapshot = await transaction.get(attemptRef);
            if (!attemptSnapshot.exists)
                throw new Error('invalid-attempt');
            const attempt = attemptSnapshot.data();
            const expectedId = dailyAttemptId(session, attempt.dateKey, attempt.level);
            if (expectedId !== attemptId || attempt.completed === true)
                throw new Error('invalid-attempt');
            const currentIndex = Number(attempt.currentIndex ?? 0);
            if (attempt.questionIds?.[currentIndex] !== questionId)
                throw new Error('wrong-question');
            const questionSnapshot = await transaction.get(db.collection('dailyChallengeQuestions').doc(questionId));
            const question = questionSnapshot.data();
            if (!question || question.publicationStatus !== 'eligible')
                throw new Error('invalid-question');
            const now = Timestamp.now();
            const started = attempt.questionStartedAt instanceof Timestamp ? attempt.questionStartedAt.toMillis() : now.toMillis();
            const elapsedMs = Math.min(120_000, Math.max(250, now.toMillis() - started));
            const correct = question.correctKey === selectedKey;
            const responses = [...(attempt.responses ?? []), { questionId, correct, elapsedMs }];
            const completed = responses.length === 5;
            const score = scoreAttempt(responses);
            transaction.update(attemptRef, {
                responses, currentIndex: responses.length, completed, questionStartedAt: now,
                ...(completed ? { completedAt: now, ...score } : {}),
            });
            return { correct, completed, answeredCount: responses.length, ...(completed ? score : {}) };
        });
        sendJson(response, 200, result);
    }
    catch (error) {
        console.error('dailyChallengeAnswer failed', error);
        sendJson(response, 409, { error: 'Esta respuesta no puede registrarse nuevamente.' });
    }
});
export const dailyChallengeRanking = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    const session = dailySession(request);
    const level = (request.method === 'POST' ? request.body?.level : request.query.level);
    if (!session || (level !== 'M1' && level !== 'M2'))
        return sendJson(response, 400, { error: 'Solicitud inválida.' });
    try {
        const dateKey = getSantiagoDateKey(new Date());
        if (request.method === 'POST') {
            const attemptId = String(request.body?.attemptId ?? '');
            if (attemptId !== dailyAttemptId(session, dateKey, level))
                return sendJson(response, 400, { error: 'Solicitud inválida.' });
            const attempt = await db.collection('dailyChallengeAttempts').doc(attemptId).get();
            if (!attempt.exists || attempt.data()?.completed !== true)
                return sendJson(response, 409, { error: 'Primero debes terminar el reto.' });
            const attemptData = attempt.data();
            await db.collection('dailyChallengeScores').doc(attemptId).set({
                attemptId, dateKey, level, alias: sanitizeAlias(request.body?.alias),
                correctCount: Number(attemptData.correctCount ?? 0),
                totalTimeMs: Number(attemptData.totalTimeMs ?? 0),
                completedAt: attemptData.completedAt ?? FieldValue.serverTimestamp(),
            });
        }
        else if (request.method !== 'GET')
            return sendJson(response, 405, { error: 'Método no permitido.' });
        const snapshot = await db.collection('dailyChallengeScores').where('dateKey', '==', dateKey).get();
        const ranking = snapshot.docs.map(document => document.data()).filter(item => item.level === level)
            .sort((a, b) => Number(b.correctCount) - Number(a.correctCount) || Number(a.totalTimeMs) - Number(b.totalTimeMs))
            .slice(0, 20).map((item, index) => ({ rank: index + 1, alias: item.alias, correctCount: item.correctCount, totalTimeMs: item.totalTimeMs }));
        sendJson(response, 200, { date: dateKey, level, ranking });
    }
    catch (error) {
        console.error('dailyChallengeRanking failed', error);
        sendJson(response, 503, { error: 'No fue posible cargar la clasificación.' });
    }
});
const METRIC_EVENTS = new Set([
    'page_view', 'reto_iniciado', 'reto_completado', 'ranking_publicado',
    'whatsapp_abierto', 'formulario_enviado', 'login_exitoso',
]);
export const siteMetricEvent = onRequest({ region: REGION, timeoutSeconds: 15, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const body = request.body;
    const header = request.headers['x-site-metrics-session'];
    const session = Array.isArray(header) ? header[0] : header;
    const event = body?.event;
    if (!session || !SESSION_PATTERN.test(session) || typeof event !== 'string' || !METRIC_EVENTS.has(event)) {
        return sendJson(response, 400, { error: 'Solicitud inválida.' });
    }
    try {
        const dateKey = getSantiagoDateKey(new Date());
        const sessionHash = createHash('sha256').update(`${dateKey}:${session}`).digest('hex');
        const sessionRef = db.collection('siteMetricSessions').doc(sessionHash);
        const metricRef = db.collection('siteMetrics').doc(dateKey);
        await db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(sessionRef);
            const count = Number(snapshot.data()?.eventCount ?? 0);
            if (count >= 100)
                return;
            const increments = {
                dateKey,
                updatedAt: FieldValue.serverTimestamp(),
                events: { [event]: FieldValue.increment(1) },
            };
            if (event === 'page_view')
                increments.pageViews = FieldValue.increment(1);
            if (!snapshot.exists)
                increments.uniqueVisitors = FieldValue.increment(1);
            transaction.set(metricRef, increments, { merge: true });
            transaction.set(sessionRef, {
                dateKey, eventCount: count + 1,
                expiresAt: Timestamp.fromMillis(Date.now() + 3 * 86_400_000),
            }, { merge: true });
        });
        sendJson(response, 200, { ok: true });
    }
    catch (error) {
        console.error('siteMetricEvent failed', error);
        sendJson(response, 503, { error: 'Métrica no disponible.' });
    }
});
export const guidePdf = onRequest({ region: REGION, timeoutSeconds: 60, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'GET') {
        sendJson(response, 405, { error: 'Método no permitido.' });
        return;
    }
    const guideId = guideIdFromPath(request.path);
    const token = extractBearerToken(request.headers.authorization);
    if (!guideId || !token) {
        sendJson(response, 401, { error: 'Debes iniciar sesión para descargar esta guía.' });
        return;
    }
    try {
        const decoded = await getAuth().verifyIdToken(token);
        const [profile, chapter] = await Promise.all([
            db.collection('users').doc(decoded.uid).get(),
            db.collection('chapters').doc(guideId).get(),
        ]);
        if (!profile.exists) {
            sendJson(response, 403, { error: 'Tu cuenta no tiene un perfil habilitado.' });
            return;
        }
        if (!canAccessGuidePdf(profile.data() ?? {}, guideId)) {
            sendJson(response, 403, { error: 'Esta guía no está habilitada para tu cuenta.' });
            return;
        }
        if (!chapter.exists || chapter.data()?.status !== 'ready') {
            sendJson(response, 404, { error: 'Esta guía no está disponible.' });
            return;
        }
        const file = getStorage().bucket(PDF_BUCKET).file(`guide-pdfs/${guideId}.pdf`);
        if (!(await file.exists())[0]) {
            sendJson(response, 404, { error: 'El PDF todavía no está disponible.' });
            return;
        }
        await db.collection('users').doc(decoded.uid).collection('pdfDownloads').doc(guideId).set({
            guideId,
            count: FieldValue.increment(1),
            lastDownloadedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        response.status(200);
        response.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="JGPAES-${guideId}.pdf"`,
            'X-Content-Type-Options': 'nosniff',
        });
        const stream = file.createReadStream();
        stream.on('error', (error) => {
            console.error('guidePdf stream failed', { guideId, error });
            if (!response.headersSent)
                sendJson(response, 503, { error: 'No fue posible descargar la guía.' });
            else
                response.destroy(error);
        });
        stream.pipe(response);
    }
    catch (error) {
        console.error('guidePdf failed', { guideId, error });
        if (!response.headersSent)
            sendJson(response, 401, { error: 'La sesión no es válida.' });
    }
});
export const guidePracticeQuestions = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'GET')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const chapterId = typeof request.query.chapterId === 'string' ? request.query.chapterId : '';
    const count = parseQuestionCount(request.query.count);
    if (!/^M[12]-(?:\d{2}|I[1-4])$/.test(chapterId) || count === null)
        return sendJson(response, 400, { error: 'Guía inválida.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        if (!canAccessGuidePdf(authenticated.data, chapterId))
            return sendJson(response, 403, { error: 'Esta guía no está habilitada.' });
        const snapshot = await db.collection('questions').where('chapterId', '==', chapterId).get();
        const candidates = snapshot.docs
            .map(document => sanitizeGuideQuestion(document.id, document.data()))
            .sort((left, right) => left.number - right.number);
        const nonce = randomUUID();
        const questions = candidates
            .map(question => ({
            question,
            rank: createHash('sha256').update(`${authenticated.uid}:${nonce}:${question.id}`).digest('hex'),
        }))
            .sort((left, right) => left.rank.localeCompare(right.rank))
            .slice(0, Math.min(count, candidates.length))
            .map(item => item.question);
        const attemptId = randomUUID();
        await db.collection('guidePracticeAttempts').doc(attemptId).create({
            uid: authenticated.uid,
            chapterId,
            questionIds: questions.map(question => question.id),
            answeredQuestionIds: [],
            correctCount: 0,
            createdAt: FieldValue.serverTimestamp(),
            expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
        });
        sendJson(response, 200, { attemptId, chapterId, questions });
    }
    catch (error) {
        console.error('guidePracticeQuestions failed', { chapterId, error });
        sendJson(response, 401, { error: 'La sesión no es válida.' });
    }
});
export const guidePracticeAnswer = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    if (Number(request.headers['content-length'] ?? 0) > 4096)
        return sendJson(response, 413, { error: 'Solicitud demasiado grande.' });
    const input = parseGuideAnswerInput(request.body);
    if (!input)
        return sendJson(response, 400, { error: 'Respuesta inválida.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        if (!canAccessGuidePdf(authenticated.data, input.chapterId))
            return sendJson(response, 403, { error: 'Esta guía no está habilitada.' });
        const questionRef = db.collection('questions').doc(input.questionId);
        const answerRef = db.collection('questionAnswers').doc(input.questionId);
        const attemptRef = db.collection('guidePracticeAttempts').doc(input.attemptId);
        const studentAnswerRef = db.collection('guidePracticeAnswers').doc(`${input.attemptId}_${input.questionId}`);
        const progressRef = db.collection('users').doc(authenticated.uid).collection('guideProgress').doc(input.chapterId);
        const result = await db.runTransaction(async (transaction) => {
            const [attemptSnapshot, questionSnapshot, privateSnapshot, previousAnswer, progressSnapshot] = await Promise.all([
                transaction.get(attemptRef), transaction.get(questionRef), transaction.get(answerRef),
                transaction.get(studentAnswerRef), transaction.get(progressRef),
            ]);
            if (previousAnswer.exists)
                throw new Error('already-answered');
            const attempt = attemptSnapshot.data();
            if (!attemptSnapshot.exists || attempt?.uid !== authenticated.uid || attempt?.chapterId !== input.chapterId ||
                !Array.isArray(attempt?.questionIds) || !attempt.questionIds.includes(input.questionId) ||
                (attempt.expiresAt instanceof Timestamp && attempt.expiresAt.toMillis() < Date.now())) {
                throw new Error('invalid-attempt');
            }
            if (!questionSnapshot.exists || questionSnapshot.data()?.chapterId !== input.chapterId)
                throw new Error('invalid-question');
            const privateAnswer = privateSnapshot.data() ?? {};
            const correctKey = privateAnswer.correctKey;
            if (typeof correctKey !== 'string' || !/^[A-E]$/.test(correctKey))
                throw new Error('missing-answer');
            const correct = correctKey === input.selectedKey;
            const progress = progressSnapshot.data() ?? {};
            const answeredIds = new Set(Array.isArray(progress.answeredQuestionIds) ? progress.answeredQuestionIds : []);
            const correctIds = new Set(Array.isArray(progress.correctQuestionIds) ? progress.correctQuestionIds : []);
            answeredIds.add(input.questionId);
            if (correct)
                correctIds.add(input.questionId);
            transaction.create(studentAnswerRef, {
                chapterId: input.chapterId, questionId: input.questionId, selectedKey: input.selectedKey,
                correct, answeredAt: FieldValue.serverTimestamp(), expiresAt: attempt.expiresAt,
            });
            transaction.update(attemptRef, {
                answeredQuestionIds: FieldValue.arrayUnion(input.questionId),
                correctCount: FieldValue.increment(correct ? 1 : 0),
                updatedAt: FieldValue.serverTimestamp(),
            });
            transaction.set(progressRef, {
                chapterId: input.chapterId,
                answeredQuestionIds: [...answeredIds],
                correctQuestionIds: [...correctIds],
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            return {
                correct,
                resolution: typeof privateAnswer.resolution === 'string' ? privateAnswer.resolution : null,
            };
        });
        sendJson(response, 200, result);
    }
    catch (error) {
        if (error instanceof Error && error.message === 'already-answered') {
            return sendJson(response, 409, { error: 'Esta pregunta ya fue corregida.' });
        }
        console.error('guidePracticeAnswer failed', { questionId: input.questionId, error });
        sendJson(response, 409, { error: 'No fue posible corregir esta pregunta.' });
    }
});
export const questionMedia = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'GET')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const questionId = typeof request.query.questionId === 'string' ? request.query.questionId : '';
    if (questionId.length < 5 || questionId.length > 100)
        return sendJson(response, 400, { error: 'Imagen inválida.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        const attemptId = typeof request.query.attemptId === 'string' ? request.query.attemptId : '';
        let authorized = false;
        let mediaSource;
        let mediaNamespace = 'guide';
        if (/^[0-9a-f]{64}$/.test(attemptId)) {
            const attemptSnapshot = await db.collection('examAttempts').doc(attemptId).get();
            const attempt = attemptSnapshot.data();
            authorized = attemptSnapshot.exists && attempt?.studentId === authenticated.uid &&
                Array.isArray(attempt.questionIds) && attempt.questionIds.includes(questionId);
            if (authorized && typeof attempt?.examId === 'string') {
                const manifestSnapshot = await db.collection('examMediaSnapshots').doc(attempt.examId).get();
                const manifest = manifestSnapshot.data()?.questions;
                mediaSource = manifest && typeof manifest === 'object'
                    ? manifest[questionId]
                    : undefined;
                mediaNamespace = 'exam';
            }
        }
        if (!authorized) {
            const questionSnapshot = await db.collection('questions').doc(questionId).get();
            const question = questionSnapshot.data();
            if (!questionSnapshot.exists || typeof question?.chapterId !== 'string') {
                return sendJson(response, 404, { error: 'Imagen no encontrada.' });
            }
            authorized = canAccessGuidePdf(authenticated.data, question.chapterId);
            mediaSource = question;
        }
        if (!authorized)
            return sendJson(response, 403, { error: 'Imagen no habilitada.' });
        const media = resolveQuestionMedia(mediaSource ?? {}, {
            kind: request.query.kind,
            index: request.query.index,
            key: request.query.key,
        }, mediaNamespace);
        if (!media)
            return sendJson(response, 404, { error: 'Imagen no encontrada.' });
        const file = getStorage().bucket(PDF_BUCKET).file(media.path);
        const [metadata] = await file.getMetadata();
        if (Number(metadata.size ?? 0) > 5_000_000)
            return sendJson(response, 413, { error: 'Imagen demasiado grande.' });
        const [buffer] = await file.download();
        response.status(200)
            .set('Content-Type', metadata.contentType || 'application/octet-stream')
            .set('Cache-Control', 'private, max-age=3600')
            .send(buffer);
    }
    catch (error) {
        console.error('questionMedia failed', { questionId, error });
        sendJson(response, 404, { error: 'Imagen no disponible.' });
    }
});
export const createExamDraft = onRequest({ region: REGION, timeoutSeconds: 60, memory: '512MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    if (Number(request.headers['content-length'] ?? 0) > 32_768)
        return sendJson(response, 413, { error: 'Solicitud demasiado grande.' });
    const input = parseExamDraftRequest(request.body);
    if (!input)
        return sendJson(response, 400, { error: 'Configuración de ensayo inválida.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated || !teacherProfile(authenticated))
            return sendJson(response, 403, { error: 'Acceso reservado al profesor.' });
        const [questionsSnapshot, statsSnapshot] = await Promise.all([
            db.collection('examQuestions').get(), db.collection('questionStats').get(),
        ]);
        const stats = new Map(statsSnapshot.docs.map(document => [document.id, document.data()]));
        const candidates = questionsSnapshot.docs.filter(document => !['blocked', 'needs_review'].includes(String(document.data().publicationStatus ?? ''))).map(document => {
            const question = document.data();
            const usage = stats.get(document.id) ?? {};
            return {
                id: document.id,
                bankScope: String(question.bankScope ?? ''),
                origin: String(question.origin ?? ''),
                publicationStatus: String(question.publicationStatus ?? ''),
                chapterId: String(question.chapterId ?? question.topic ?? ''),
                level: String(question.level ?? question.exam) === 'M2' ? 'M2' : 'M1',
                axis: normalizeAxis(question.axis),
                topic: String(question.topic ?? ''),
                skill: String(question.skill ?? ''),
                difficultyBand: normalizeDifficultyBand(question.difficultyBand ?? question.difficulty),
                publishedExamCount: Number(usage.publishedExamCount ?? 0),
                lastUsedAtMs: usage.lastUsedAt instanceof Timestamp ? usage.lastUsedAt.toMillis() : null,
            };
        });
        const composition = composeExam(candidates, input.rules);
        const byId = new Map(questionsSnapshot.docs.map(document => [document.id, document.data()]));
        const candidatesById = new Map(candidates.map(candidate => [candidate.id, candidate]));
        const questionSnapshot = composition.questionIds.map(id => ({
            ...sanitizeExamQuestion(id, byId.get(id) ?? {}),
            axis: candidatesById.get(id)?.axis ?? '',
            difficultyBand: candidatesById.get(id)?.difficultyBand ?? 'intermediate',
        }));
        const selectedAnswerSnapshots = await Promise.all(composition.questionIds.map(id => db.collection('examQuestionAnswers').doc(id).get()));
        if (selectedAnswerSnapshots.some(snapshot => !snapshot.exists ||
            !/^[A-E]$/.test(String(snapshot.data()?.correctKey ?? '')))) {
            return sendJson(response, 409, { error: 'La selección contiene preguntas sin respuesta privada verificada.' });
        }
        const sourceIntegrityHash = examSourceIntegrityHash(composition.questionIds.map((id, index) => {
            const question = byId.get(id) ?? {};
            const answer = selectedAnswerSnapshots[index].data() ?? {};
            return {
                id,
                correctKey: answer.correctKey,
                resolution: answer.resolution ?? '',
                imageStoragePaths: question.imageStoragePaths ?? [],
                optionImageStoragePaths: question.optionImageStoragePaths ?? {},
                bankScope: question.bankScope ?? '',
                origin: question.origin ?? '',
                publicationStatus: question.publicationStatus ?? '',
            };
        }));
        const serializedBytes = Buffer.byteLength(JSON.stringify(questionSnapshot));
        if (serializedBytes > 800_000)
            return sendJson(response, 409, { error: 'El ensayo supera el tamaño seguro. Reduce la cantidad o las imágenes.' });
        const reference = db.collection('examDrafts').doc();
        const snapshotHash = createHash('sha256').update(JSON.stringify(questionSnapshot)).digest('hex');
        await reference.create({
            title: input.title,
            examType: input.examType,
            level: input.rules.level,
            durationMinutes: input.durationMinutes,
            rules: input.rules,
            seed: input.rules.seed,
            questionIds: composition.questionIds,
            questionSnapshot,
            snapshotHash,
            sourceIntegrityHash,
            composition,
            status: 'draft',
            createdBy: authenticated.uid,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        });
        sendJson(response, 201, { draftId: reference.id, title: input.title, composition, questions: questionSnapshot });
    }
    catch (error) {
        if (error instanceof ExamCompositionError)
            return sendJson(response, 409, { error: error.message, issues: error.issues });
        console.error('createExamDraft failed', error);
        sendJson(response, 500, { error: 'No fue posible generar el borrador.' });
    }
});
export const examInventory = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated || !teacherProfile(authenticated))
            return sendJson(response, 403, { error: 'Acceso reservado al profesor.' });
        const [questionsSnapshot, statsSnapshot, blockedOfficialSnapshot, guideCountSnapshot] = await Promise.all([
            db.collection('examQuestions').get(),
            db.collection('questionStats').get(),
            db.collection('dailyChallengeQuestions').where('publicationStatus', '==', 'blocked-pending-permission').count().get(),
            db.collection('questions').count().get(),
        ]);
        const stats = new Map(statsSnapshot.docs.map(document => [document.id, document.data()]));
        const candidates = questionsSnapshot.docs.map(document => {
            const question = document.data();
            const usage = stats.get(document.id) ?? {};
            return {
                id: document.id,
                bankScope: String(question.bankScope ?? ''),
                origin: String(question.origin ?? ''),
                publicationStatus: String(question.publicationStatus ?? ''),
                chapterId: String(question.chapterId ?? question.topic ?? ''),
                level: String(question.level) === 'M2' ? 'M2' : 'M1',
                axis: normalizeAxis(question.axis),
                topic: String(question.topic ?? ''),
                skill: String(question.skill ?? ''),
                difficultyBand: normalizeDifficultyBand(question.difficultyBand),
                publishedExamCount: Number(usage.publishedExamCount ?? 0),
                lastUsedAtMs: usage.lastUsedAt instanceof Timestamp ? usage.lastUsedAt.toMillis() : null,
            };
        });
        sendJson(response, 200, {
            overall: summarizeExamInventory(candidates),
            M1: summarizeExamInventory(candidates.filter(candidate => candidate.level === 'M1')),
            M2: summarizeExamInventory(candidates.filter(candidate => candidate.level === 'M2')),
            blockedOfficialDemre: blockedOfficialSnapshot.data().count,
            guideQuestionsExcluded: guideCountSnapshot.data().count,
        });
    }
    catch (error) {
        console.error('examInventory failed', error);
        sendJson(response, 500, { error: 'No fue posible auditar el banco de ensayos.' });
    }
});
export const publishExamDraft = onRequest({ region: REGION, timeoutSeconds: 60, memory: '512MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const draftId = typeof request.body?.draftId === 'string' ? request.body.draftId : '';
    if (!/^[A-Za-z0-9]{10,40}$/.test(draftId))
        return sendJson(response, 400, { error: 'Borrador inválido.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated || !teacherProfile(authenticated))
            return sendJson(response, 403, { error: 'Acceso reservado al profesor.' });
        const draftRef = db.collection('examDrafts').doc(draftId);
        const initialDraft = await draftRef.get();
        if (!initialDraft.exists || initialDraft.data()?.status !== 'draft')
            return sendJson(response, 409, { error: 'El borrador ya no está disponible.' });
        const questionIds = initialDraft.data()?.questionIds;
        if (!Array.isArray(questionIds) || questionIds.length < 1 || questionIds.length > 100 ||
            questionIds.some(id => typeof id !== 'string') || new Set(questionIds).size !== questionIds.length) {
            return sendJson(response, 409, { error: 'El borrador contiene una selección inválida.' });
        }
        const initialQuestionSnapshot = initialDraft.data()?.questionSnapshot;
        const initialSnapshotHash = initialDraft.data()?.snapshotHash;
        if (!Array.isArray(initialQuestionSnapshot) || initialQuestionSnapshot.length !== questionIds.length ||
            initialQuestionSnapshot.some((question, index) => question?.id !== questionIds[index]) ||
            typeof initialSnapshotHash !== 'string' ||
            createHash('sha256').update(JSON.stringify(initialQuestionSnapshot)).digest('hex') !== initialSnapshotHash) {
            return sendJson(response, 409, { error: 'El contenido del borrador no supera la validación de integridad.' });
        }
        const initialSourceIntegrityHash = initialDraft.data()?.sourceIntegrityHash;
        if (typeof initialSourceIntegrityHash !== 'string') {
            return sendJson(response, 409, { error: 'El borrador es anterior al control de integridad. Genéralo nuevamente.' });
        }
        const examRef = db.collection('exams').doc();
        await db.runTransaction(async (transaction) => {
            const currentDraft = await transaction.get(draftRef);
            if (!currentDraft.exists || currentDraft.data()?.status !== 'draft')
                throw new Error('draft-already-published');
            const draft = currentDraft.data();
            if (JSON.stringify(draft.questionIds) !== JSON.stringify(questionIds))
                throw new Error('draft-stale');
            if (draft.snapshotHash !== initialSnapshotHash ||
                createHash('sha256').update(JSON.stringify(draft.questionSnapshot)).digest('hex') !== initialSnapshotHash) {
                throw new Error('draft-stale');
            }
            const statisticSnapshots = await Promise.all(questionIds.map(questionId => transaction.get(db.collection('questionStats').doc(questionId))));
            const liveQuestionSnapshots = await Promise.all(questionIds.map(questionId => transaction.get(db.collection('examQuestions').doc(questionId))));
            const liveAnswerSnapshots = await Promise.all(questionIds.map(questionId => transaction.get(db.collection('examQuestionAnswers').doc(questionId))));
            if (liveQuestionSnapshots.some(snapshot => !snapshot.exists) || liveAnswerSnapshots.some(snapshot => !snapshot.exists)) {
                throw new Error('draft-stale');
            }
            const hasLegacyMedia = liveQuestionSnapshots.some(snapshot => {
                const question = snapshot.data() ?? {};
                return typeof question.imageUrl === 'string' ||
                    (Array.isArray(question.images) && question.images.length > 0) ||
                    (question.optionImages && typeof question.optionImages === 'object' && Object.keys(question.optionImages).length > 0);
            });
            if (hasLegacyMedia)
                throw new Error('draft-stale');
            const invalidMediaNamespace = liveQuestionSnapshots.some(snapshot => {
                const question = snapshot.data() ?? {};
                const images = Array.isArray(question.imageStoragePaths) ? question.imageStoragePaths : [];
                const optionImages = question.optionImageStoragePaths && typeof question.optionImageStoragePaths === 'object'
                    ? Object.keys(question.optionImageStoragePaths) : [];
                return images.some((_, index) => !resolveQuestionMedia(question, { kind: 'question', index }, 'exam')) ||
                    optionImages.some(key => !resolveQuestionMedia(question, { kind: 'option', key }, 'exam'));
            });
            if (invalidMediaNamespace)
                throw new Error('draft-stale');
            const liveSourceIntegrityHash = examSourceIntegrityHash(questionIds.map((id, index) => ({
                id,
                correctKey: liveAnswerSnapshots[index].data()?.correctKey,
                resolution: liveAnswerSnapshots[index].data()?.resolution ?? '',
                imageStoragePaths: liveQuestionSnapshots[index].data()?.imageStoragePaths ?? [],
                optionImageStoragePaths: liveQuestionSnapshots[index].data()?.optionImageStoragePaths ?? {},
                bankScope: liveQuestionSnapshots[index].data()?.bankScope ?? '',
                origin: liveQuestionSnapshots[index].data()?.origin ?? '',
                publicationStatus: liveQuestionSnapshots[index].data()?.publicationStatus ?? '',
            })));
            if (liveSourceIntegrityHash !== initialSourceIntegrityHash)
                throw new Error('draft-stale');
            const editorialIssues = initialQuestionSnapshot.flatMap((question, index) => validatePublishableQuestion({
                ...question,
                bankScope: liveQuestionSnapshots[index].data()?.bankScope,
                origin: liveQuestionSnapshots[index].data()?.origin,
                publicationStatus: liveQuestionSnapshots[index].data()?.publicationStatus,
            }, liveAnswerSnapshots[index].data()?.correctKey));
            if (editorialIssues.length)
                throw new Error('draft-stale');
            const usage = statisticSnapshots.map(snapshot => ({
                count: Number(snapshot.data()?.publishedExamCount ?? 0),
                lastUsedAtMs: snapshot.data()?.lastUsedAt instanceof Timestamp ? snapshot.data().lastUsedAt.toMillis() : null,
            }));
            const rules = draft.rules;
            if (publicationUsageIsStale(usage, rules, Date.now()))
                throw new Error('draft-stale');
            transaction.create(examRef, {
                title: draft.title,
                level: draft.level,
                examType: draft.examType,
                questionIds,
                questionSnapshot: draft.questionSnapshot,
                composition: draft.composition,
                seed: draft.seed,
                durationMinutes: draft.durationMinutes,
                timeMinutes: draft.durationMinutes,
                topic: draft.examType,
                version: 1,
                status: 'published',
                createdBy: authenticated.uid,
                createdAt: FieldValue.serverTimestamp(),
                publishedAt: FieldValue.serverTimestamp(),
            });
            transaction.create(db.collection('examAnswerSnapshots').doc(examRef.id), {
                examId: examRef.id,
                answers: Object.fromEntries(liveAnswerSnapshots.map(snapshot => [snapshot.id, {
                        correctKey: snapshot.data().correctKey,
                        resolution: snapshot.data().resolution ?? '',
                    }])),
                createdAt: FieldValue.serverTimestamp(),
            });
            transaction.create(db.collection('examMediaSnapshots').doc(examRef.id), {
                examId: examRef.id,
                questions: Object.fromEntries(liveQuestionSnapshots.map(snapshot => [snapshot.id, {
                        imageStoragePaths: snapshot.data()?.imageStoragePaths ?? [],
                        optionImageStoragePaths: snapshot.data()?.optionImageStoragePaths ?? {},
                    }])),
                createdAt: FieldValue.serverTimestamp(),
            });
            questionIds.forEach((questionId, index) => {
                transaction.create(db.collection('examQuestionUsage').doc(`${examRef.id}_${questionId}`), {
                    examId: examRef.id,
                    questionId,
                    draftId,
                    examType: draft.examType,
                    version: 1,
                    order: index + 1,
                    isRepeated: Array.isArray(draft.composition?.repeatedQuestionIds) &&
                        draft.composition.repeatedQuestionIds.includes(questionId),
                    publishedAt: FieldValue.serverTimestamp(),
                });
                transaction.set(db.collection('questionStats').doc(questionId), {
                    publishedExamCount: FieldValue.increment(1),
                    lastUsedAt: FieldValue.serverTimestamp(),
                    lastPublishedExamId: examRef.id,
                }, { merge: true });
            });
            transaction.update(draftRef, {
                status: 'published', examId: examRef.id, publishedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
            });
        });
        sendJson(response, 201, { examId: examRef.id, status: 'published' });
    }
    catch (error) {
        if (error instanceof Error && error.message === 'draft-already-published') {
            return sendJson(response, 409, { error: 'Este borrador ya fue publicado.' });
        }
        if (error instanceof Error && error.message === 'draft-stale') {
            return sendJson(response, 409, { error: 'El banco cambió desde que se creó el borrador. Genéralo nuevamente para respetar la política de reutilización.' });
        }
        console.error('publishExamDraft failed', error);
        sendJson(response, 500, { error: 'No fue posible publicar el ensayo.' });
    }
});
export const listPublishedExams = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        const snapshot = await db.collection('exams').where('status', '==', 'published').get();
        const exams = snapshot.docs.filter(document => {
            const exam = document.data();
            return canAccessPublishedExam(authenticated.data, exam.level);
        }).map(document => {
            const exam = document.data();
            return {
                id: document.id,
                title: exam.title,
                level: exam.level,
                examType: exam.examType,
                topic: exam.topic ?? exam.examType,
                durationMinutes: exam.durationMinutes ?? exam.timeMinutes,
                timeMinutes: exam.timeMinutes ?? exam.durationMinutes,
                questionCount: Array.isArray(exam.questionIds) ? exam.questionIds.length : 0,
                status: 'published',
                publishedAt: exam.publishedAt?.toDate?.().toISOString?.() ?? null,
            };
        });
        sendJson(response, 200, { exams });
    }
    catch (error) {
        console.error('listPublishedExams failed', error);
        sendJson(response, 500, { error: 'No fue posible cargar los ensayos.' });
    }
});
export const startExamAttempt = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const examId = typeof request.body?.examId === 'string' ? request.body.examId : '';
    if (!/^[A-Za-z0-9]{10,40}$/.test(examId))
        return sendJson(response, 400, { error: 'Ensayo inválido.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        const examRef = db.collection('exams').doc(examId);
        const exam = await examRef.get();
        if (!exam.exists || exam.data()?.status !== 'published')
            return sendJson(response, 404, { error: 'Este ensayo no está disponible.' });
        const examData = exam.data();
        if (!canAccessPublishedExam(authenticated.data, examData.level)) {
            return sendJson(response, 403, { error: 'Este ensayo no está habilitado para tu plan.' });
        }
        const attemptId = createHash('sha256').update(`${authenticated.uid}:${examId}:1`).digest('hex');
        const attemptRef = db.collection('examAttempts').doc(attemptId);
        const durationMinutes = Number(examData.durationMinutes ?? examData.timeMinutes ?? 90);
        const attempt = await db.runTransaction(async (transaction) => {
            const existing = await transaction.get(attemptRef);
            if (existing.exists)
                return existing.data();
            const now = Timestamp.now();
            const value = {
                examId, examVersion: Number(examData.version ?? 1), studentId: authenticated.uid,
                questionIds: examData.questionIds, answers: {}, answerRevisions: {}, markedForReview: [], status: 'active',
                startedAt: now,
                expiresAt: Timestamp.fromMillis(now.toMillis() + durationMinutes * 60_000),
                purgeAt: Timestamp.fromMillis(now.toMillis() + durationMinutes * 60_000 + 90 * 86_400_000),
            };
            transaction.create(attemptRef, value);
            return value;
        });
        if (attempt.status === 'submitted')
            return sendJson(response, 409, { error: 'Este ensayo ya fue entregado.', resultId: attempt.resultId ?? null });
        sendJson(response, 200, {
            attemptId,
            exam: {
                id: exam.id, title: examData.title, level: examData.level, examType: examData.examType,
                durationMinutes,
                questions: Array.isArray(examData.questionSnapshot)
                    ? examData.questionSnapshot.map((question) => addExamAttemptToMediaUrls(question, attemptId))
                    : [],
            },
            answers: attempt.answers ?? {},
            answerRevisions: attempt.answerRevisions ?? {},
            markedForReview: attempt.markedForReview ?? [],
            startedAt: attempt.startedAt?.toDate?.().toISOString?.() ?? null,
            expiresAt: attempt.expiresAt?.toDate?.().toISOString?.() ?? null,
        });
    }
    catch (error) {
        console.error('startExamAttempt failed', error);
        sendJson(response, 500, { error: 'No fue posible iniciar el ensayo.' });
    }
});
export const saveExamAnswer = onRequest({ region: REGION, timeoutSeconds: 30, memory: '256MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const attemptId = typeof request.body?.attemptId === 'string' ? request.body.attemptId : '';
    const questionId = typeof request.body?.questionId === 'string' ? request.body.questionId : '';
    const selectedKey = typeof request.body?.selectedKey === 'string' ? request.body.selectedKey : '';
    const markedForReview = request.body?.markedForReview === true;
    const revision = Number(request.body?.revision);
    if (!/^[a-f0-9]{64}$/.test(attemptId) || questionId.length < 5 || questionId.length > 100 ||
        !/^[A-E]$/.test(selectedKey) || !Number.isSafeInteger(revision) || revision < 0) {
        return sendJson(response, 400, { error: 'Respuesta inválida.' });
    }
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        const result = await saveExamAnswerTransaction(db, {
            attemptId, studentId: authenticated.uid, questionId, selectedKey, markedForReview, revision,
        });
        sendJson(response, 200, result);
    }
    catch (error) {
        console.error('saveExamAnswer failed', error);
        sendJson(response, 409, { error: 'No fue posible guardar esta respuesta.' });
    }
});
export const submitExamAttempt = onRequest({ region: REGION, timeoutSeconds: 60, memory: '512MiB' }, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST')
        return sendJson(response, 405, { error: 'Método no permitido.' });
    const attemptId = typeof request.body?.attemptId === 'string' ? request.body.attemptId : '';
    const submittedAnswers = request.body?.answers;
    if (!/^[a-f0-9]{64}$/.test(attemptId))
        return sendJson(response, 400, { error: 'Intento inválido.' });
    try {
        const authenticated = await authenticatedProfile(request.headers.authorization);
        if (!authenticated)
            return sendJson(response, 401, { error: 'Debes iniciar sesión.' });
        if (!submittedAnswers || typeof submittedAnswers !== 'object' || Array.isArray(submittedAnswers)) {
            return sendJson(response, 400, { error: 'Las respuestas entregadas no son válidas.' });
        }
        const responseResult = await submitExamTransaction(db, {
            attemptId,
            studentId: authenticated.uid,
            submittedAnswers: submittedAnswers,
        });
        sendJson(response, 200, responseResult);
    }
    catch (error) {
        if (error instanceof Error && error.message === 'attempt-not-found')
            return sendJson(response, 404, { error: 'Intento no encontrado.' });
        if (error instanceof Error && error.message === 'invalid-answers')
            return sendJson(response, 400, { error: 'Las respuestas entregadas no son válidas.' });
        if (error instanceof Error && ['attempt-not-active', 'result-not-found', 'uncorrectable-exam'].includes(error.message)) {
            return sendJson(response, 409, { error: 'Este intento no puede entregarse en este momento.' });
        }
        console.error('submitExamAttempt failed', error);
        sendJson(response, 500, { error: 'No fue posible entregar el ensayo.' });
    }
});
export const contactForm = onRequest({
    region: REGION,
    timeoutSeconds: 30,
    memory: '256MiB',
    secrets: [resendApiKey],
}, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'Método no permitido.' });
        return;
    }
    try {
        const contact = parseContactSubmission(request.body);
        if (contact.isSpam) {
            sendJson(response, 200, { ok: true });
            return;
        }
        const forwarded = request.headers['x-forwarded-for'];
        const clientIp = (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0])?.trim() || request.ip || 'unknown';
        const hourWindow = Math.floor(Date.now() / 3_600_000);
        const rateId = createHash('sha256').update(`${clientIp}:${hourWindow}`).digest('hex');
        const rateRef = db.collection('contactRateLimits').doc(rateId);
        await db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(rateRef);
            const count = Number(snapshot.data()?.count ?? 0);
            if (count >= 5)
                throw new Error('contact-rate-limit');
            transaction.set(rateRef, {
                count: count + 1,
                expiresAt: Timestamp.fromMillis((hourWindow + 2) * 3_600_000),
            }, { merge: true });
        });
        const resendResponse = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${resendApiKey.value()}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(buildContactEmail(contact)),
        });
        if (!resendResponse.ok) {
            console.error('Resend rejected contact email', { status: resendResponse.status, body: await resendResponse.text() });
            sendJson(response, 502, { error: 'No fue posible enviar el mensaje. Intenta nuevamente.' });
            return;
        }
        sendJson(response, 200, { ok: true });
    }
    catch (error) {
        if (error instanceof Error && error.message === 'contact-rate-limit') {
            sendJson(response, 429, { error: 'Has enviado varios mensajes. Intenta nuevamente más tarde.' });
            return;
        }
        if (error instanceof Error && error.message === 'invalid-contact') {
            sendJson(response, 400, { error: 'Revisa tu nombre, correo y mensaje.' });
            return;
        }
        console.error('contactForm failed', error);
        sendJson(response, 500, { error: 'No fue posible enviar el mensaje.' });
    }
});
