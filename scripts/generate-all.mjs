// Regenerate _banco.json from Obsidian .md files in 08_Banco_preguntas
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parseObsidianImageReference, parseQuestionContent } from './question-markdown.mjs';
import { GUIDE_CATALOG, getGuideCatalog } from './guide-catalog.mjs';

const VAULT_ROOT = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG';
const VAULT_BASE = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG/08_Banco_preguntas';
const WEB_BASE   = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG/09_Web';

const __dirname = dirname(fileURLToPath(import.meta.url));

function parseQuestionMd(content, guia, tema) {
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fmMatch) return null;
  const fm = fmMatch[1];
  const body = content.slice(fmMatch[0].length);

  const get = (key) => {
    const m = fm.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return m ? m[1].trim() : '';
  };

  // Enunciado
  const { text: enunciado, imageFile, imageWidth } = parseQuestionContent(body);

  // Alternativas
  const altMatches = body.match(/^[A-D]\)\s*([^\n]*)/gm);
  const alts = {};
  if (altMatches) {
    altMatches.forEach(m => {
      const letter = m[0];
      const text = m.replace(/^[A-D]\)\s*/, '').trim();
      alts[letter] = text;
    });
  }

  // Clave
  const claveMatch = body.match(/\*\*([A-D])\*\*/);
  const clave = claveMatch ? claveMatch[1] : '';

  // Resolución
  const resMatch = body.match(/^## Resolución\s*\n([\s\S]*?)(?=^## |$)/m);
  const resolucion = resMatch ? resMatch[1].trim() : '';

  // Distractores
  const disMatch = body.match(/^## Análisis de distractores\s*\n([\s\S]*?)$/m);
  const distractores = disMatch ? disMatch[1].trim() : '';

  const id = get('id') || '';
  const m = id.match(/P(\d+)$/);
  const numero_en_guia = m ? parseInt(m[1]) : 0;

  return {
    id,
    guia,
    numero_en_guia,
    prueba: get('prueba') || 'M1',
    tema,
    habilidad: get('habilidad'),
    criterio_codigo: get('criterio_codigo'),
    criterio: get('criterio'),
    dificultad_provisional: get('dificultad_provisional'),
    alternativas: alts,
    clave,
    enunciado,
    imageFile,
    imageWidth,
    resolucion,
    distractores,
    autoria: get('autoria'),
    procedencia: get('procedencia'),
    convocatoria_referencia: get('convocatoria_referencia'),
    clave_verificada_con_codigo: true,
    estado_revision: 'pendiente',
  };
}

function generate({ id: guia, title: tema, version }) {
  const dir = join(VAULT_BASE, guia);
  const files = readdirSync(dir).filter(f => f.endsWith('.md') && f.match(/P\d+\.md$/)).sort();

  const preguntas = [];
  for (const file of files) {
    const content = readFileSync(join(dir, file), 'utf-8');
    const q = parseQuestionMd(content, guia, tema);
    if (q) {
      if (q.imageFile) {
        copyQuestionImage(guia, q.id, q.imageFile);
        q.imageUrl = `/question-images/${guia}/${q.imageFile}`;
      }
      q.optionImages = {};
      for (const [key, value] of Object.entries(q.alternativas)) {
        const optionImage = parseObsidianImageReference(value);
        if (!optionImage) continue;
        copyQuestionImage(guia, q.id, optionImage.imageFile);
        q.optionImages[key] = {
          url: `/question-images/${guia}/${optionImage.imageFile}`,
          width: optionImage.imageWidth,
        };
        q.alternativas[key] = '';
      }
      if (Object.keys(q.optionImages).length === 0) delete q.optionImages;
      preguntas.push(q);
    }
  }

  preguntas.sort((a, b) => a.numero_en_guia - b.numero_en_guia);

  const out = {
    guia,
    tema,
    prueba: 'M1',
    version,
    preguntas,
  };

  const outPath = join(WEB_BASE, `${guia}_banco.json`);
  writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`✓ ${guia}: ${preguntas.length} questions → ${outPath}`);

  // Stats
  const byDiff = {};
  for (const q of preguntas) {
    byDiff[q.dificultad_provisional] = (byDiff[q.dificultad_provisional] || 0) + 1;
  }
  console.log('  Dificultad:', byDiff);
}

function copyQuestionImage(guideId, questionId, imageFile) {
  const imageSource = findFile(VAULT_ROOT, imageFile);
  if (!imageSource) throw new Error(`${questionId}: no se encontró la imagen ${imageFile}`);
  const imageDirectory = join(__dirname, '..', 'public', 'question-images', guideId);
  mkdirSync(imageDirectory, { recursive: true });
  copyFileSync(imageSource, join(imageDirectory, imageFile));
}

function findFile(directory, fileName) {
  const directPath = join(directory, fileName);
  if (existsSync(directPath)) return directPath;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const match = findFile(join(directory, entry.name), fileName);
    if (match) return match;
  }
  return null;
}

const requestedGuides = process.argv.slice(2);
const guideIds = requestedGuides.length > 0 ? requestedGuides : GUIDE_CATALOG.map((guide) => guide.id);
for (const guideId of guideIds) {
  const guide = getGuideCatalog(guideId);
  if (!guide) throw new Error(`Guía no configurada: ${guideId}`);
  generate(guide);
}
