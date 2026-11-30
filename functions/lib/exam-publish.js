import { createHash } from 'node:crypto';
export function validatePublishableQuestion(question, correctKey) {
    const issues = [];
    const id = typeof question.id === 'string' ? question.id : 'pregunta-sin-id';
    const options = question.options && typeof question.options === 'object' && !Array.isArray(question.options)
        ? question.options : {};
    const optionKeys = Object.keys(options).sort().join('');
    if (typeof question.text !== 'string' || !question.text.trim())
        issues.push(`${id}: enunciado vacío.`);
    if (!['ABCD', 'ABCDE'].includes(optionKeys))
        issues.push(`${id}: alternativas inválidas.`);
    if (typeof correctKey !== 'string' || !Object.hasOwn(options, correctKey))
        issues.push(`${id}: clave fuera de las alternativas.`);
    if (question.bankScope !== 'exam' || question.origin !== 'original' || question.publicationStatus !== 'approved') {
        issues.push(`${id}: origen o estado editorial no publicable.`);
    }
    if (question.images !== undefined && !Array.isArray(question.images))
        issues.push(`${id}: imágenes inválidas.`);
    return issues;
}
export function publicationUsageIsStale(usage, rules, nowMs) {
    const currentNewCount = usage.filter(item => item.count === 0).length;
    const requiredNewCount = rules?.reuseMode === 'new_only' ? usage.length :
        rules?.reuseMode === 'mixed' ? Math.round(usage.length * (rules.targetNewPercent ?? 0) / 100) : null;
    const cooldownMs = Number(rules?.cooldownDays ?? 0) * 86_400_000;
    return (requiredNewCount !== null && currentNewCount !== requiredNewCount) || usage.some(item => (rules?.maxUsageCount != null && item.count >= rules.maxUsageCount) ||
        (cooldownMs > 0 && item.lastUsedAtMs !== null && nowMs - item.lastUsedAtMs < cooldownMs));
}
function canonicalize(value) {
    if (Array.isArray(value))
        return value.map(canonicalize);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value)
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([key, entry]) => [key, canonicalize(entry)]));
    }
    return value;
}
export function examSourceIntegrityHash(entries) {
    return createHash('sha256').update(JSON.stringify(canonicalize(entries))).digest('hex');
}
