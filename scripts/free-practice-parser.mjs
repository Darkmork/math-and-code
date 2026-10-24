import { existsSync } from 'node:fs';
import { basename } from 'node:path';

const AXES = ['Números', 'Álgebra y funciones', 'Geometría', 'Probabilidad y estadística'];

export function parseFreePracticeMarkdown(markdown) {
  const exerciseSection = String(markdown).split(/^# Respuestas\s*$/m)[0];
  const answerSection = String(markdown).match(/^# Respuestas\s*$([\s\S]*?)(?=^# Solucionario\s*$)/m)?.[1] ?? '';
  const answers = new Map();

  for (const match of answerSection.matchAll(/^\|\s*(\d+)\s*\|\s*([A-D])\s*\|\s*(M[12])\s*\|\s*([^|]+?)\s*\|$/gm)) {
    answers.set(Number(match[1]), { correctKey: match[2], exam: match[3], axis: match[4].trim() });
  }

  const starts = [...exerciseSection.matchAll(/^\*\*(\d+)\.\*\*\s*/gm)];
  return starts.map((start, index) => {
    const number = Number(start[1]);
    const answer = answers.get(number);
    if (!answer) throw new Error(`Ejercicio ${number}: falta su fila en Respuestas`);
    const blockStart = start.index + start[0].length;
    const blockEnd = starts[index + 1]?.index ?? exerciseSection.length;
    const block = exerciseSection.slice(blockStart, blockEnd).replace(/^## .+$/gm, '').trim();
    const optionStart = block.search(/^A\)\s/m);
    if (optionStart === -1) throw new Error(`Ejercicio ${number}: faltan alternativas`);
    const prompt = block.slice(0, optionStart).trim();
    const options = {};
    for (const option of block.slice(optionStart).matchAll(/^([A-D])\)\s*(.+)$/gm)) {
      options[option[1]] = option[2].trim();
    }
    const imageMatch = prompt.match(/!\[([^\]]*)\]\(([^\n)]+)\)/);
    const width = imageMatch?.[1].match(/\|(\d+)$/)?.[1];
    const imageFile = imageMatch ? basename(decodeURIComponent(imageMatch[2].trim())) : undefined;
    const examNumber = answer.exam === 'M2' ? number - 20 : number;

    return {
      id: `FREE-${answer.exam}-${String(examNumber).padStart(3, '0')}`,
      exam: answer.exam,
      axis: answer.axis,
      number,
      text: prompt.replace(/!\[[^\]]*\]\([^\n)]+\)/g, '').replace(/\n{3,}/g, '\n\n').trim(),
      options,
      correctKey: answer.correctKey,
      imageFile,
      imageWidth: width ? Number(width) : undefined,
    };
  });
}

export function validateFreePracticeCatalog(questions, imageDirectory) {
  if (questions.length !== 28) throw new Error(`Se esperaban exactamente 28 ejercicios y se recibieron ${questions.length}`);
  const ids = new Set();
  for (const question of questions) {
    if (ids.has(question.id)) throw new Error(`ID duplicado: ${question.id}`);
    ids.add(question.id);
    if (!question.text || Object.keys(question.options).sort().join('') !== 'ABCD' || !/^[A-D]$/.test(question.correctKey)) {
      throw new Error(`${question.id}: enunciado, alternativas o clave inválidos`);
    }
    if (question.imageFile && !existsSync(`${imageDirectory}/${question.imageFile}`)) {
      throw new Error(`${question.id}: imagen inexistente ${question.imageFile}`);
    }
  }
  for (const exam of ['M1', 'M2']) {
    const expectedPerAxis = exam === 'M1' ? 5 : 2;
    for (const axis of AXES) {
      const count = questions.filter((question) => question.exam === exam && question.axis === axis).length;
      if (count !== expectedPerAxis) throw new Error(`${exam}/${axis}: se esperaban ${expectedPerAxis} ejercicios y hay ${count}`);
    }
  }
}
