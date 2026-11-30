import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const projectId = 'jgangaleclases';
const bucketName = 'jgangaleclases.firebasestorage.app';
const shouldCommit = process.argv.includes('--commit');
if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId, storageBucket: bucketName });
const db = getFirestore();
const bucket = getStorage().bucket();
const publicRoot = join(process.cwd(), 'public');

function sourceForUrl(url) {
  if (typeof url !== 'string') return null;
  const match = url.match(/^\/question-images\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  return {
    source: join(publicRoot, 'question-images', match[1], match[2]),
    path: `protected-question-images/${match[1]}/${match[2]}`,
  };
}

function metadata(entry, media) {
  return {
    path: media.path,
    ...(typeof entry?.widthPercent === 'number' ? { widthPercent: entry.widthPercent } : {}),
    ...(typeof entry?.width === 'number' ? { width: entry.width } : {}),
  };
}

const snapshot = await db.collection('questions').get();
const planned = [];
const uploads = new Map();
for (const document of snapshot.docs) {
  const data = document.data();
  const hasLegacyFields = data.imageUrl !== undefined || data.imageWidth !== undefined ||
    data.images !== undefined || data.optionImages !== undefined;
  const optionEntries = Object.entries(data.optionImages ?? {});
  const optionUrls = new Set(optionEntries.map(([, entry]) => entry?.url).filter(Boolean));
  const legacyMain = Array.isArray(data.images) && data.images.length
    ? data.images.filter(entry => !optionUrls.has(entry?.url))
    : data.imageUrl ? [{ url: data.imageUrl, width: data.imageWidth }] : [];
  const main = legacyMain.map(entry => ({ entry, media: sourceForUrl(entry?.url) })).filter(item => item.media);
  const options = optionEntries.map(([key, entry]) => ({ key, entry, media: sourceForUrl(entry?.url) })).filter(item => item.media);
  if (!main.length && !options.length && !hasLegacyFields) continue;
  for (const item of [...main, ...options]) uploads.set(item.media.path, item.media.source);
  planned.push({
    ref: document.ref,
    imageStoragePaths: main.map(item => metadata(item.entry, item.media)),
    optionImageStoragePaths: Object.fromEntries(options.map(item => [item.key, metadata(item.entry, item.media)])),
  });
}

const missingLocal = [...uploads.entries()].filter(([, source]) => !existsSync(source));
console.log(JSON.stringify({ questions: snapshot.size, documentsToMigrate: planned.length, uniqueImages: uploads.size, missingLocal: missingLocal.length }));
if (missingLocal.length) throw new Error(`Faltan ${missingLocal.length} imágenes locales; no se realizará la migración.`);
if (!shouldCommit) {
  console.log('Simulación terminada. Usa --commit para subir a Storage y actualizar Firestore.');
  process.exit(0);
}

let uploaded = 0;
for (const [path, source] of uploads) {
  const file = bucket.file(path);
  const [exists] = await file.exists();
  if (!exists) await bucket.upload(source, { destination: path, resumable: false, metadata: { cacheControl: 'private, max-age=3600' } });
  uploaded += 1;
  if (uploaded % 100 === 0 || uploaded === uploads.size) console.log(`Imágenes verificadas/subidas: ${uploaded}/${uploads.size}`);
}

for (let start = 0; start < planned.length; start += 200) {
  const batch = db.batch();
  for (const item of planned.slice(start, start + 200)) batch.update(item.ref, {
    imageStoragePaths: item.imageStoragePaths,
    optionImageStoragePaths: item.optionImageStoragePaths,
    imageUrl: FieldValue.delete(),
    imageWidth: FieldValue.delete(),
    images: FieldValue.delete(),
    optionImages: FieldValue.delete(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  console.log(`Documentos migrados: ${Math.min(start + 200, planned.length)}/${planned.length}`);
}
console.log('Migración de imágenes completada.');
