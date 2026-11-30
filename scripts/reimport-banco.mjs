// Compatibilidad: reimporta M1-01 y M1-02 mediante el pipeline seguro vigente.
for (const guideId of ['M1-01', 'M1-02']) {
  if (!process.argv.includes(guideId)) process.argv.push(guideId);
}
await import('./import-guides.mjs');
