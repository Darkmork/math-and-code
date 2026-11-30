# Despliegue seguro del motor de ensayos

Fecha de primera ejecución: 2026-11-30. Proyecto: `jgangaleclases`.

## Precondiciones

- Usar Application Default Credentials (`gcloud auth application-default login`).
- No usar `scripts/service-account.json` ni hacer `git push --mirror`.
- Tests, builds, reglas en emulador y revisión pre-PR deben estar verdes.
- Crear un export administrado de Firestore y esperar `done: true`.

## Orden del rollout

1. Desplegar primero las Functions nuevas. La práctica conserva un fallback temporal a las claves antiguas.
2. Desplegar Hosting con los endpoints y el frontend que ya no lee claves.
3. Ejecutar `node scripts/migrate-question-answers.mjs --commit`.
4. Ejecutar `node scripts/verify-question-answer-migration.mjs`; debe terminar con código 0 y reportar 3.280 documentos seguros.
5. Desplegar reglas e índices. Desde ese momento alumnos no pueden leer `questions`, `questionAnswers`, `exams` ni escribir resultados/progreso.
6. Ejecutar `node scripts/migrate-exam-bank.mjs` para auditar la fuente sin escribir.
7. Ejecutar `node scripts/migrate-exam-bank.mjs --commit` para copiar únicamente contenido
   original aprobado a `examQuestions` y sus claves a `examQuestionAnswers`.
8. Ejecutar `node scripts/verify-exam-bank.mjs`; debe reportar 185 preguntas, 185 claves,
   cero fugas y cero cruces con las 3.280 preguntas de las guías.

Las preguntas oficiales DEMRE con estado `blocked-pending-permission` no se migran. El
generador de ensayos no consulta `questions` bajo ninguna circunstancia.
6. Probar login, práctica de guía, listado/inicio/entrega de ensayo y panel admin.

## Rollback

- Antes de reglas: volver a desplegar Hosting anterior si el frontend falla.
- Después de migración: no copiar claves nuevamente a `questions`; corregir Functions/Hosting o restaurar el export administrado.
- Export inicial: `gs://jgangaleclases.firebasestorage.app/backups/pre-exam-engine-2026-11-30`.

## Scripts antiguos

No ejecutar `import-m1-01.mjs`, `import-m1-02.mjs` ni `reimport-banco.mjs`: pertenecen al esquema anterior y pueden reintroducir claves en documentos públicos. El importador vigente es `import-guides.mjs`.

## Imágenes protegidas

- Las imágenes de preguntas se almacenan bajo `protected-question-images/` en Cloud Storage.
- El navegador solo las obtiene mediante `/api/question-media` con token de Firebase y control del plan/guía habilitada.
- Verificar con `node scripts/verify-question-images.mjs`: debe reportar `legacyUrls: 0` y `missingObjects: 0`.
- La copia local histórica se movió de forma recuperable a `~/.Trash/math-and-code-question-images-2026-11-30`; no debe volver a `public/`.
