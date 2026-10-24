import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
export const SANTIAGO_TIME_ZONE = 'America/Santiago';
export function getLocalDateKey(date, timeZone = SANTIAGO_TIME_ZONE) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);
    const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${value.year}-${value.month}-${value.day}`;
}
function dayNumber(dateKey) {
    const [year, month, day] = dateKey.split('-').map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}
function takeRotating(items, count, offset) {
    if (items.length < count) {
        throw new Error(`El catálogo requiere al menos ${count} ejercicios.`);
    }
    return Array.from({ length: count }, (_, index) => items[(offset + index) % items.length]);
}
export function selectDailyQuestionIds(now, catalog) {
    const day = dayNumber(getLocalDateKey(now));
    return [
        ...takeRotating(catalog.m1, 3, (day * 3) % catalog.m1.length),
        ...takeRotating(catalog.m2, 2, (day * 2) % catalog.m2.length),
    ];
}
export function serializePublicQuestion(question, attemptToken) {
    return {
        id: question.id,
        exam: question.exam,
        axis: question.axis,
        number: question.number,
        text: question.text,
        options: {
            A: question.options.A,
            B: question.options.B,
            C: question.options.C,
            D: question.options.D,
        },
        imageUrl: question.imageUrl,
        imageWidth: question.imageWidth,
        attemptToken,
    };
}
function sign(payload, secret) {
    return createHmac('sha256', secret).update(payload).digest('base64url');
}
export function createAttemptToken(claims, secret) {
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${payload}.${sign(payload, secret)}`;
}
function verifyAttemptToken(token, secret) {
    const [payload, signature, extra] = token.split('.');
    if (!payload || !signature || extra)
        return null;
    const expected = sign(payload, secret);
    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
        return null;
    }
    try {
        const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (typeof claims.questionId !== 'string' || typeof claims.dateKey !== 'string' ||
            typeof claims.sessionId !== 'string')
            return null;
        return claims;
    }
    catch {
        return null;
    }
}
export function hashAttemptToken(token) {
    return createHash('sha256').update(token).digest('hex');
}
export class FreePracticeError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
export async function checkFreePracticeAnswer(input, dependencies) {
    if (!/^FREE-M[12]-\d{3}$/.test(input.questionId) ||
        !['A', 'B', 'C', 'D'].includes(input.selectedKey) ||
        !dependencies.dailyIds.includes(input.questionId)) {
        throw new FreePracticeError('invalid-request');
    }
    const claims = verifyAttemptToken(input.attemptToken, dependencies.secret);
    if (!claims || claims.questionId !== input.questionId || claims.dateKey !== input.dateKey ||
        claims.sessionId !== input.sessionId) {
        throw new FreePracticeError('invalid-request');
    }
    const question = await dependencies.getQuestion(input.questionId);
    if (!question)
        throw new FreePracticeError('invalid-request');
    const consumed = await dependencies.consumeAttempt(hashAttemptToken(input.attemptToken), input.questionId);
    if (!consumed)
        throw new FreePracticeError('already-used');
    return { correct: question.correctKey === input.selectedKey };
}
