import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
initializeApp({ credential: applicationDefault(), projectId: 'jgangaleclases' });
const db = getFirestore();

async function createChapter(data) {
  const ref = db.collection('chapters').doc(data.id);
  await ref.set({
    ...data,
    createdAt: FieldValue.serverTimestamp(),
  });
  console.log(`✓ Chapter ${data.id}: ${data.title}`);
}

async function main() {
  await createChapter({
    id: 'M1-01',
    title: 'Números enteros',
    number: '1',
    axis: 'numeros',
    level: 'M1',
    topics: [
      'Conjunto Z',
      'Recta numérica',
      'Opuesto y valor absoluto',
      'Orden y comparación',
      'Cuatro operaciones',
      'Prioridad de operaciones',
      'Propiedades de las operaciones',
      'Lenguaje algebraico básico',
      'Problemas en contexto',
      'Divisibilidad, primos, mcm y MCD',
    ],
    officialUnit: 'Conjunto de los números enteros y racionales',
    questionsCount: 50,
    skills: ['Resolver problemas', 'Modelar', 'Representar', 'Argumentar'],
  });

  console.log('\nDone!');
}

main().catch(console.error);
