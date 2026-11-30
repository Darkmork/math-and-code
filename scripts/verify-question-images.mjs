import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases', storageBucket: 'jgangaleclases.firebasestorage.app' });
const db = getFirestore();
const bucket = getStorage().bucket();
const snapshot = await db.collection('questions').get();
let legacyUrls = 0;
let protectedReferences = 0;
let missingObjects = 0;
for (const document of snapshot.docs) {
  const data = document.data();
  if (data.imageUrl !== undefined || data.images !== undefined || data.optionImages !== undefined) legacyUrls += 1;
  const entries = [
    ...(Array.isArray(data.imageStoragePaths) ? data.imageStoragePaths : []),
    ...Object.values(data.optionImageStoragePaths ?? {}),
  ];
  protectedReferences += entries.length;
  for (const entry of entries) {
    const [exists] = await bucket.file(entry.path).exists();
    if (!exists) missingObjects += 1;
  }
}
console.log(JSON.stringify({ questions: snapshot.size, legacyUrls, protectedReferences, missingObjects }));
if (legacyUrls || missingObjects) process.exitCode = 1;
