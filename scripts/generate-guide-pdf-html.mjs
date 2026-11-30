import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { GUIDE_CATALOG, getGuideCatalog } from './guide-catalog.mjs';

const projectRoot = process.cwd();
const vaultRoot = '/Users/jorgegangale/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAESJG';
const guideId = process.argv[2];
if (!guideId || !getGuideCatalog(guideId)) {
  throw new Error(`Uso: node scripts/generate-guide-pdf-html.mjs <guideId>. Disponibles: ${GUIDE_CATALOG.length}`);
}
const jsonPath = path.join(vaultRoot, '09_Web', `${guideId}_banco.json`);
const guide = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const catalog = getGuideCatalog(guideId);
const title = String(guide.tema).replace(/\s*\(nivel M2\)\s*$/i, '');

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

function renderInline(value) {
  const text = String(value ?? '').trim();
  let html = '';
  let cursor = 0;
  const math = /\$\$([\s\S]*?)\$\$|(?<!\\)\$((?:\\.|[^$])*)\$/g;
  for (const match of text.matchAll(math)) {
    html += escapeHtml(text.slice(cursor, match.index)).replaceAll('\n', '<br>');
    const source = (match[1] ?? match[2] ?? '').trim();
    html += katex.renderToString(source, { throwOnError: false, displayMode: Boolean(match[1]) });
    cursor = match.index + match[0].length;
  }
  html += escapeHtml(text.slice(cursor)).replaceAll('\n', '<br>');
  return html.replaceAll('\\$', '$');
}

function renderRichText(value, questionNumber) {
  const source = String(value ?? '');
  const imagePattern = /!\[[^\]]*\]\(img\/([^)]+)\)(?:\{width=(\d+(?:\.\d+)?)%\})?/g;
  let html = '';
  let cursor = 0;
  for (const match of source.matchAll(imagePattern)) {
    html += renderInline(source.slice(cursor, match.index));
    const file = decodeURIComponent(match[1]);
    const width = match[2] ? Math.min(92, Math.max(24, Number(match[2]))) : 68;
    html += `<div class="figure"><img src="${imageDataUrl(file)}" style="max-width:${width}%" alt="Figura de la pregunta ${questionNumber}"></div>`;
    cursor = match.index + match[0].length;
  }
  html += renderInline(source.slice(cursor));
  return html;
}

function parseTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null;
  return trimmed.slice(1, -1).split('|').map(cell => cell.trim());
}

function renderContent(value, questionNumber) {
  const lines = String(value ?? '').split('\n');
  const output = [];
  let plain = [];
  const flush = () => {
    if (plain.length) output.push(renderRichText(plain.join('\n'), questionNumber));
    plain = [];
  };
  for (let index = 0; index < lines.length;) {
    const header = parseTableRow(lines[index]);
    const separator = parseTableRow(lines[index + 1] ?? '');
    const isSeparator = separator && separator.length === header?.length && separator.every(cell => /^:?-{3,}:?$/.test(cell));
    if (!header || !isSeparator) {
      plain.push(lines[index]);
      index += 1;
      continue;
    }
    flush();
    const rows = [];
    index += 2;
    while (index < lines.length) {
      const row = parseTableRow(lines[index]);
      if (!row || row.length !== header.length) break;
      rows.push(row);
      index += 1;
    }
    output.push(`<table class="data-table"><thead><tr>${header.map(cell => `<th>${renderRichText(cell, questionNumber)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${renderRichText(cell, questionNumber)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  }
  flush();
  return output.join('');
}

function imageDataUrl(file) {
  const fullPath = path.join(projectRoot, 'public', 'question-images', guideId, file);
  const mime = file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(fullPath).toString('base64')}`;
}

function renderQuestion(question) {
  const options = Object.entries(question.alternativas).map(([key, value]) => {
    const optionImage = question.optionImages?.[key];
    const optionFile = optionImage?.url ? path.basename(optionImage.url) : null;
    const image = optionFile ? `<div class="figure figure-option"><img src="${imageDataUrl(optionFile)}" style="max-width:${Math.min(92, Math.max(24, Number(optionImage.width ?? 420) / 6.8))}%"></div>` : '';
    return `<div class="option"><span class="letter">${key}</span><div>${renderContent(value, question.numero_en_guia)}${image}</div></div>`;
  }).join('');
  const legacyFile = question.imageFile ?? (question.imageUrl ? path.basename(question.imageUrl) : null);
  const legacyImage = legacyFile
    ? `<div class="figure"><img src="${imageDataUrl(legacyFile)}" style="max-width:${Math.min(92, Math.max(24, Number(question.imageWidth ?? 460) / 6.8))}%" alt="Figura de la pregunta ${question.numero_en_guia}"></div>`
    : '';
  return `<article class="question">
    <div class="prompt"><span class="number">${question.numero_en_guia}.</span><div>${renderContent(question.enunciado, question.numero_en_guia)}${legacyImage}</div></div>
    <div class="options">${options}</div>
  </article>`;
}

const answerCells = guide.preguntas.map((question) =>
  `<div class="answer"><strong>${question.numero_en_guia}</strong><span>${question.clave}</span></div>`
).join('');

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<title>${guideId} - ${guide.tema}</title>
<link rel="stylesheet" href="/node_modules/katex/dist/katex.min.css">
<style>
@page { size: A4; margin: 14mm 15mm 15mm; }
* { box-sizing: border-box; }
html { font-family: Arial, Helvetica, sans-serif; color: #17211b; }
body { margin: 0; font-size: 10pt; line-height: 1.36; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.watermark {
  position: fixed;
  top: 22%;
  left: -12%;
  width: 124%;
  transform: rotate(-32deg);
  text-align: center;
  font-weight: 900;
  font-size: 82pt;
  line-height: .92;
  letter-spacing: .08em;
  color: rgba(21,128,61,.06);
  z-index: -1;
}
.watermark span { display: block; }
.masthead { border: 1px solid #bddbc7; border-radius: 10px; overflow: hidden; margin-bottom: 7mm; }
.masthead-top { display: flex; justify-content: space-between; align-items: center; background: #14532d; color: white; padding: 5mm 6mm; }
.brand { font-weight: 900; letter-spacing: .08em; font-size: 15pt; }
.tag { font-size: 8pt; text-transform: uppercase; letter-spacing: .09em; opacity: .9; }
.masthead-body { display: grid; grid-template-columns: 1fr auto; gap: 8mm; padding: 4mm 6mm; background: #f3fbf5; }
h1 { font-size: 16pt; margin: 0 0 1mm; color: #163d25; }
.meta { color: #50705b; font-size: 8.5pt; }
.badge { align-self: center; border: 1px solid #83bb94; border-radius: 999px; padding: 2mm 4mm; color: #166534; font-weight: 700; }
.instructions { margin: 0 0 6mm; padding: 3.5mm 5mm; background: #f7f8f7; border-left: 3px solid #2f855a; font-size: 8.5pt; }
.question { break-inside: avoid; page-break-inside: avoid; margin: 0 0 6mm; padding: 0 0 5mm; border-bottom: .5px solid #d9e0db; }
.prompt { display: grid; grid-template-columns: 8mm 1fr; gap: 1mm; font-weight: 600; }
.number { color: #166534; font-weight: 900; }
.figure { text-align: center; margin: 3mm 0; }
.figure img { width: auto; max-height: 82mm; object-fit: contain; }
.figure-option { text-align: left; margin: 1.5mm 0; }
.data-table { margin: 3mm auto; border-collapse: collapse; font-size: 8.5pt; font-weight: 400; }
.data-table th, .data-table td { border: .6px solid #809087; padding: 1.2mm 2.4mm; text-align: center; }
.data-table th { background: #e9f4ec; font-weight: 700; }
.options { margin: 2.5mm 0 0 8mm; display: grid; gap: 1.4mm; }
.option { display: grid; grid-template-columns: 7mm 1fr; align-items: start; }
.letter { display: inline-flex; width: 5mm; height: 5mm; align-items: center; justify-content: center; border: .7px solid #607068; border-radius: 50%; font-weight: 700; font-size: 8pt; }
.katex { font-size: 1em; }
.answers-page { break-before: page; page-break-before: always; }
.answers-head { padding: 6mm; color: white; background: #14532d; border-radius: 10px; margin-bottom: 7mm; }
.answers-head h2 { margin: 0 0 1mm; font-size: 17pt; }
.answers-head p { margin: 0; font-size: 8.5pt; opacity: .9; }
.answer-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.2mm; }
.answer { display: flex; justify-content: space-between; border: .7px solid #cddbd1; border-radius: 5px; padding: 2mm 3mm; background: #f8fbf9; }
.answer strong { color: #54665a; }.answer span { color: #14532d; font-weight: 900; }
.notice { margin-top: 8mm; padding: 4mm; border: 1px solid #d5dfd8; border-radius: 7px; color: #617066; font-size: 8pt; }
</style></head><body>
<div class="watermark"><span>JGPAES</span><span>MATERIAL</span><span>PERSONAL</span></div>
<header class="masthead">
  <div class="masthead-top"><div class="brand">JGPAES</div><div class="tag">Preparación Competencia Matemática ${catalog.level.slice(1)}</div></div>
  <div class="masthead-body"><div><h1>${escapeHtml(title)}</h1><div class="meta">${guideId} · ${catalog.kind === 'integrative' ? 'Guía integradora' : 'Guía de ejercicios'} · Versión ${guide.version}</div></div><div class="badge">${guide.preguntas.length} preguntas</div></div>
</header>
<div class="instructions"><strong>Instrucciones.</strong> Lee atentamente cada pregunta y marca una sola alternativa. Puedes utilizar este espacio como cuadernillo de trabajo. La clave se encuentra al final del documento.</div>
<main>${guide.preguntas.map(renderQuestion).join('\n')}</main>
<section class="answers-page">
  <div class="answers-head"><h2>Clave de respuestas</h2><p>Comprueba tus respuestas al terminar la guía.</p></div>
  <div class="answer-grid">${answerCells}</div>
  <div class="notice"><strong>Uso personal.</strong> Este material fue preparado por JGPAES para práctica académica. No corresponde a un instrumento oficial de DEMRE.</div>
</section>
</body></html>`;

const outputDirectory = path.join(projectRoot, 'tmp', 'pdfs', 'guides');
fs.mkdirSync(outputDirectory, { recursive: true });
const outputPath = path.join(outputDirectory, `${guideId}.html`);
fs.writeFileSync(outputPath, html);
console.log(outputPath);
