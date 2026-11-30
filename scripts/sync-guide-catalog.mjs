import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { GUIDE_CATALOG } from './guide-catalog.mjs';

const shouldCommit = process.argv.includes('--commit');

if (!shouldCommit) {
  const m2 = GUIDE_CATALOG.filter(guide => guide.level === 'M2');
  console.log(`Simulación correcta: ${m2.length} guías M2, ${m2.reduce((sum, guide) => sum + guide.expectedCount, 0)} ejercicios planificados.`);
  console.log('Usa --commit para sincronizar el catálogo en Firestore.');
  process.exit(0);
}

initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();

for (let start = 0; start < GUIDE_CATALOG.length; start += 400) {
  const batch = db.batch();
  GUIDE_CATALOG.slice(start, start + 400).forEach(guide => {
    batch.set(db.collection('chapters').doc(guide.id), {
      id: guide.id,
      title: guide.title,
      number: String(Number(guide.id.split('-')[1])),
      axis: guide.axis,
      level: guide.level,
      version: guide.version,
      topics: [guide.title],
      officialUnit: guide.officialUnit,
      questionCount: guide.expectedCount,
      questionsCount: guide.expectedCount,
      skills: ['Resolver problemas', 'Modelar', 'Representar', 'Argumentar'],
      status: guide.status,
      block: guide.block ?? 1,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  await batch.commit();
}

console.log(`✓ Catálogo sincronizado: ${GUIDE_CATALOG.length} guías (${GUIDE_CATALOG.filter(guide => guide.level === 'M2').length} M2).`);
