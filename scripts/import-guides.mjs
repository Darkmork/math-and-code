import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { buildChapterData, getStaleQuestionIds, parseRequestedGuideIds, validateGuide } from './import-guides-logic.mjs';
import { GUIDE_CATALOG, getGuideCatalog } from './guide-catalog.mjs';
import { extractPandocImages } from './question-markdown.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_BASE = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG/09_Web';
const VAULT_BASE = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG';
const DEFAULT_GUIDE_IDS = GUIDE_CATALOG
  .map((guide) => guide.id)
  .filter((guideId) => existsSync(join(WEB_BASE, `${guideId}_banco.json`)));
const shouldCommit = process.argv.includes('--commit');
const guideIds = parseRequestedGuideIds(process.argv.slice(2), DEFAULT_GUIDE_IDS);

initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases', storageBucket: 'jgangaleclases.firebasestorage.app' });
const db = getFirestore();
const bucket = getStorage().bucket();

function difficultyMetadata(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (['básica', 'basica', 'fácil', 'facil', 'easy'].includes(normalized)) return { difficultyLevel: 2, difficultyBand: 'easy' };
  if (['alta', 'avanzada', 'difícil', 'dificil', 'hard'].includes(normalized)) return { difficultyLevel: 4, difficultyBand: 'hard' };
  return { difficultyLevel: 3, difficultyBand: 'intermediate' };
}

function loadAndValidateGuide(guideId) {
  const config = getGuideCatalog(guideId);
  if (!config) throw new Error(`Guía no configurada: ${guideId}`);
  const data = JSON.parse(
    readFileSync(join(WEB_BASE, `${guideId}_banco.json`), 'utf8'),
  );
  validateGuide(guideId, data, config.expectedCount);
  const normalizedTitle = data.tema.replace(/\s*\(nivel M2\)\s*$/i, '');
  if (data.version !== config.version) {
    throw new Error(`${guideId}: versión no coincide con el catálogo oficial`);
  }
  if (!normalizedTitle) throw new Error(`${guideId}: falta el tema de la guía`);
  return { data, config };
}

function findGuideDirectory(guideId) {
  const roots = guideId.includes('-I')
    ? [join(VAULT_BASE, '05_Integradoras', guideId.slice(0, 2))]
    : [join(VAULT_BASE, guideId.startsWith('M2') ? '04_Ruta_M2' : '04_Ruta_M1')];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    const pending = [{ directory: root, depth: 0 }];
    while (pending.length) {
      const current = pending.shift();
      for (const entry of readdirSync(current.directory, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const path = join(current.directory, entry.name);
        if (entry.name === guideId || entry.name.startsWith(`${guideId} `)) return path;
        if (current.depth < 2) pending.push({ directory: path, depth: current.depth + 1 });
      }
    }
  }
  throw new Error(`${guideId}: no se encontró su carpeta fuente`);
}

function prepareGuideAssets(data) {
  const sourceDirectory = findGuideDirectory(data.guia);

  for (const question of data.preguntas) {
    const statement = extractPandocImages(question.enunciado);
    question.enunciado = statement.text;
    const protectedImages = [];
    for (const field of ['resolucion', 'distractores']) {
      const parsed = extractPandocImages(question[field]);
      question[field] = parsed.text;
      protectedImages.push(...parsed.images);
    }
    if (protectedImages.length) {
      throw new Error(`${question.id}: resolución/distractores contienen imágenes; deben migrarse al almacenamiento protegido antes de importar`);
    }
    const collected = [...statement.images];
    const optionImages = {};
    for (const [key, value] of Object.entries(question.alternativas ?? {})) {
      const parsed = extractPandocImages(value);
      question.alternativas[key] = parsed.text;
      if (parsed.images[0]) optionImages[key] = parsed.images[0];
      collected.push(...parsed.images);
    }

    const declared = [...(question.imagenes ?? [])].sort();
    const referenced = [...new Set(collected.map(image => image.file))].sort();
    if (declared.join('\n') !== referenced.join('\n')) {
      throw new Error(`${question.id}: las imágenes declaradas no coinciden con las referencias del texto`);
    }
    question.preparedImages = collected.map(image => {
      const source = join(sourceDirectory, 'img', image.file);
      if (!existsSync(source)) throw new Error(`${question.id}: no se encontró ${source}`);
      return { source, path: `protected-question-images/${data.guia}/${image.file}` };
    });
    question.webImageStoragePaths = statement.images.map(image => ({
      path: `protected-question-images/${data.guia}/${image.file}`,
      ...(image.widthPercent ? { widthPercent: image.widthPercent } : {}),
    }));
    question.webOptionImageStoragePaths = Object.fromEntries(Object.entries(optionImages).map(([key, image]) => [key, {
      path: `protected-question-images/${data.guia}/${image.file}`,
      ...(image.widthPercent ? { widthPercent: image.widthPercent } : {}),
    }]));
  }
}

const guides = guideIds.map(loadAndValidateGuide);
guides.forEach(({ data }) => prepareGuideAssets(data));
const totalQuestions = guides.reduce((total, guide) => total + guide.data.preguntas.length, 0);
console.log(`Validación correcta: ${guides.length} guías y ${totalQuestions} preguntas.`);

if (!shouldCommit) {
  console.log('Simulación terminada. Usa --commit para escribir en Firestore.');
  process.exit(0);
}

for (const { data, config } of guides) {
  const batch = db.batch();
  const chapterRef = db.collection('chapters').doc(data.guia);

  batch.set(chapterRef, {
    ...buildChapterData(data, config),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  const existingSnapshot = await db.collection('questions')
    .where('chapterId', '==', data.guia)
    .get();
  const desiredIds = data.preguntas.map((question) => question.id);
  const staleIds = getStaleQuestionIds(existingSnapshot.docs.map((document) => document.id), desiredIds);
  for (const staleId of staleIds) {
    batch.delete(db.collection('questions').doc(staleId));
    batch.delete(db.collection('questionAnswers').doc(staleId));
  }

  for (const question of data.preguntas) {
    for (const image of question.preparedImages) {
      const file = bucket.file(image.path);
      const [exists] = await file.exists();
      if (!exists) await bucket.upload(image.source, {
        destination: image.path,
        resumable: false,
        metadata: { cacheControl: 'private, max-age=3600' },
      });
    }
    const questionRef = db.collection('questions').doc(question.id);
    batch.set(questionRef, {
      chapterId: question.guia,
      chapterTitle: config.title,
      number: question.numero_en_guia,
      level: question.prueba,
      axis: config.axis,
      topic: question.tema,
      skill: question.habilidad,
      type: question.criterio,
      difficulty: question.dificultad_provisional,
      ...difficultyMetadata(question.dificultad_provisional),
      options: question.alternativas,
      text: question.enunciado,
      imageStoragePaths: question.webImageStoragePaths,
      optionImageStoragePaths: question.webOptionImageStoragePaths,
      imageUrl: FieldValue.delete(),
      imageWidth: FieldValue.delete(),
      images: FieldValue.delete(),
      optionImages: FieldValue.delete(),
      hasSuficienciaDatos: false,
      sourceId: question.id,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.set(db.collection('questionAnswers').doc(question.id), {
      questionId: question.id,
      chapterId: question.guia,
      correctKey: question.clave,
      resolution: question.resolucion,
      distractors: question.distractores,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }

  await batch.commit();
  console.log(`✓ ${data.guia}: ${data.tema} (${data.preguntas.length} preguntas, ${staleIds.length} anteriores eliminadas)`);
}
