// Compatibilidad: el importador único separa preguntas públicas y respuestas privadas.
if (!process.argv.includes('M1-02')) process.argv.push('M1-02');
await import('./import-guides.mjs');
