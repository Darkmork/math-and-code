import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFreePracticeMarkdown, validateFreePracticeCatalog } from './free-practice-parser.mjs';

const SOURCE = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG/Ejercicios_gratuitos/Ejercicios gratuitos PAES M1 y M2.md';
const sourceDirectory = dirname(SOURCE);
const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const generatedDirectory = join(projectRoot, 'scripts', 'generated');
const publicImageDirectory = join(projectRoot, 'public', 'free-practice-images');

const questions = parseFreePracticeMarkdown(readFileSync(SOURCE, 'utf8'));
validateFreePracticeCatalog(questions, join(sourceDirectory, 'img'));

mkdirSync(generatedDirectory, { recursive: true });
mkdirSync(publicImageDirectory, { recursive: true });
writeFileSync(join(generatedDirectory, 'free-practice-private.json'), JSON.stringify({
  version: '2026-10-24',
  questions,
}, null, 2));

const imageFiles = [...new Set(questions.map((question) => question.imageFile).filter(Boolean))];
for (const imageFile of imageFiles) {
  copyFileSync(join(sourceDirectory, 'img', imageFile), join(publicImageDirectory, imageFile));
}

console.log(`Catálogo gratuito generado: ${questions.length} ejercicios, ${imageFiles.length} imágenes.`);
