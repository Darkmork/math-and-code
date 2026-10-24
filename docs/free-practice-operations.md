# Operación de la muestra pública PAES

## Alcance y seguridad

La muestra pública usa exclusivamente 28 ejercicios de `Ejercicios_gratuitos`: 20 M1 y 8 M2. La selección diaria contiene 3 M1 y 2 M2. Las colecciones `freePracticeQuestions`, `freePracticeConfig` y `freePracticeAttempts` están bloqueadas para todos los clientes por reglas de Firestore. Solo las Functions usan Admin SDK para leer la clave y responder `{ "correct": true|false }`.

La protección reduce la copia masiva, pero no puede impedir capturas de pantalla o transcripción manual. Nunca se deben copiar preguntas del banco privado a `public/` ni devolver `correctKey`, resoluciones o análisis de distractores desde la API.

## Regenerar e importar

La fuente única está en:

`/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG/Ejercicios_gratuitos/Ejercicios gratuitos PAES M1 y M2.md`

Ejecutar desde la raíz del proyecto:

```bash
node scripts/generate-free-practice.mjs
npm test -- scripts/free-practice-parser.test.ts scripts/import-free-practice-logic.test.ts
node scripts/import-free-practice.mjs
node scripts/import-free-practice.mjs --commit
```

El generador debe informar exactamente 28 ejercicios y 6 imágenes. El importador debe informar 20 M1 y 8 M2. Sin `--commit` es siempre una simulación. El importador solo crea, actualiza o elimina documentos dentro de `freePracticeQuestions` y actualiza `freePracticeConfig/catalog`.

## Rotación diaria

`functions/src/free-practice.ts` calcula la fecha en `America/Santiago`. La rotación es determinística y cambia a medianoche local. No usa números aleatorios: recorre de forma balanceada el conjunto fijo y nunca selecciona contenido externo.

Cada navegador conserva un identificador local. El servidor firma un token por ejercicio, fecha y navegador. El token puede consumirse una sola vez. Borrar los datos del navegador permite obtener otra sesión; esta es una limitación conocida de una muestra sin cuenta.

## Verificación local

```bash
npm test
npx firebase-tools emulators:exec --only auth,firestore --project jgangaleclases-rules-test "npm test -- scripts/firestore-rules.test.ts"
npm --prefix functions test
npm --prefix functions run build
npm run lint
npm run build
git diff --check
```

El único aviso de lint aceptado actualmente es el de Fast Refresh en `src/context/AuthContext.tsx`.

## Despliegue seguro

El proyecto Firebase debe usar el plan Blaze, porque Functions v2 necesita Cloud Build y Artifact Registry.

1. Confirmar que existe el secreto `FREE_PRACTICE_TOKEN_SECRET`.
2. Importar y verificar los 28 ejercicios.
3. Desplegar backend primero:

   ```bash
   npx firebase-tools deploy --only functions,firestore:rules --project jgangaleclases
   ```

4. Probar `/api/free-practice/daily` y `/api/free-practice/check` en producción.
5. Solo después desplegar el frontend:

   ```bash
   npm run build
   npx firebase-tools deploy --only hosting --project jgangaleclases
   ```

## Comprobaciones de producción

- `daily` devuelve exactamente 5 preguntas: 3 M1 y 2 M2.
- Cada pregunta contiene solo `id`, `exam`, `axis`, `number`, `text`, `options`, `imageUrl`, `imageWidth` y `attemptToken`.
- El JSON no contiene `correctKey`, `resolution` ni `distractors`.
- `check` devuelve únicamente `correct` y rechaza un segundo uso del token.
- Las lecturas directas de `freePracticeQuestions` y `freePracticeConfig` son denegadas.
- `/practica-gratis` funciona sin iniciar sesión; `/login` y los paneles autenticados siguen operativos.

## Recuperación

- Si falla la API, no desplegar Hosting. Corregir y volver a desplegar Functions.
- Si falla la interfaz, usar el historial de versiones de Firebase Hosting para volver a la versión anterior sin tocar Functions ni Firestore.
- Si una Function nueva falla, volver a desplegar el commit anterior de `functions/`; las colecciones privadas pueden permanecer publicadas porque las reglas niegan su acceso.
- No relajar las reglas de Firestore como solución temporal.
