import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { exportPortableItem } from './paes-obsidian-item.mjs';
import { projectExamRecords, protectedAssetPath } from './paes-exam-bank-projection.mjs';

const projectId = 'jgangaleclases';

async function persist({ publicRecords, privateRecords }, bundles) {
  const { applicationDefault, getApps, initializeApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getStorage } = await import('firebase-admin/storage');
  const appName = 'paes-exam-bank-import';
  const app = getApps().find(existing => existing.name === appName)
    ?? initializeApp({ credential: applicationDefault(), projectId }, appName);
  const db = getFirestore(app);
  const bucket = getStorage(app).bucket(projectId + '.firebasestorage.app');
  await writeExamRecords({ db, bucket }, { publicRecords, privateRecords }, bundles);
}

/** Each visible item and its private answer change together, after its protected assets exist. */
export async function writeExamRecords({ db, bucket }, { publicRecords, privateRecords }, bundles) {
  const byItem = new Map(bundles.map(bundle => [bundle.item.itemId, bundle]));
  for (const [index, question] of publicRecords.entries()) {
    const answer = privateRecords[index];
    const bundle = byItem.get(question.sourceId);
    const visiblePaths = new Set([...question.imageStoragePaths, ...Object.values(question.optionImageStoragePaths)]
      .map(entry => entry.path));
    for (const asset of bundle.assets) {
      const path = protectedAssetPath(question.id, asset);
      if (!visiblePaths.has(path)) continue;
      const bytes = Buffer.from(asset.base64, 'base64');
      const contentType = extname(path) === '.svg' ? 'image/svg+xml' : 'image/png';
      await bucket.file(path).save(bytes, { resumable: false, metadata: { contentType, cacheControl: 'private' } });
    }

    const questionRef = db.collection('examQuestions').doc(question.id);
    const answerRef = db.collection('examQuestionAnswers').doc(question.id);
    await db.runTransaction(async transaction => {
      const [storedQuestion, storedAnswer] = (await transaction.getAll(questionRef, answerRef)).map(snapshot => snapshot.data());
      if (isDeepStrictEqual(storedQuestion, question) && isDeepStrictEqual(storedAnswer, answer)) return;
      if (storedQuestion || storedAnswer) {
        const sameLineage = storedQuestion?.sourceId === question.sourceId && storedAnswer?.sourceId === question.sourceId;
        const paired = sameLineage && storedQuestion.noteSha256 === storedAnswer.noteSha256 && storedQuestion.version === storedAnswer.version;
        const prior = storedAnswer?.history;
        const extendsHistory = Array.isArray(prior) && prior.length < answer.history.length
          && isDeepStrictEqual(prior, answer.history.slice(0, prior.length));
        if (!paired || storedQuestion.publicationStatus !== 'approved' || storedQuestion.version > question.version || !extendsHistory) {
          throw new Error('Conflicting stored version for ' + question.sourceId + '.');
        }
      }
      transaction.set(questionRef, question);
      transaction.set(answerRef, answer);
    });
  }
}

/** Usage: node scripts/import-paes-items.mjs [--dry-run | --commit] ITEM_NOTE_OR_FOLDER [...] */
export async function runImport(args, writer = persist) {
  const { values, positionals } = parseArgs({
    args, options: { commit: { type: 'boolean' }, 'dry-run': { type: 'boolean' } }, allowPositionals: true,
  });
  if (!positionals.length || (values.commit && values['dry-run'])) {
    throw new Error('Usage: node scripts/import-paes-items.mjs [--dry-run | --commit] ITEM_NOTE_OR_FOLDER [...]');
  }
  const bundles = positionals.map(exportPortableItem);
  const projected = projectExamRecords(bundles);
  const eligible = projected.publicRecords.length;
  const byLevel = { M1: 0, M2: 0 };
  for (const question of projected.publicRecords) byLevel[question.level]++;
  const commit = values.commit === true;
  if (commit && eligible) await writer(projected, bundles);
  return { commit, supplied: bundles.length, eligible, excluded: bundles.length - eligible, byLevel };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await runImport(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
