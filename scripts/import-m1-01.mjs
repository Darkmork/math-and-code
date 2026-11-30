// Compatibilidad: el importador único separa preguntas públicas y respuestas privadas.
if (!process.argv.includes('M1-01')) process.argv.push('M1-01');
await import('./import-guides.mjs');
