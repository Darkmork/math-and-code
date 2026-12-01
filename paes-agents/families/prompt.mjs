// A scaled field prints a measurement in a smaller unit (e.g. {h*100} cm for h metres).
// Matching reconstructs the original integer only when the printed quantity permits it.
const field = /\{([a-z]+|\d+)(?:\*(\d+))?\}/gu;
const quote = text => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

export function compilePrompt(template) {
  const fields = [...template.matchAll(field)];
  let pattern = '^', start = 0;
  for (const match of fields) {
    pattern += quote(template.slice(start, match.index)) + '(-?(?:0|[1-9]\\d{0,6}))';
    start = match.index + match[0].length;
  }
  const grammar = new RegExp(pattern + quote(template.slice(start)) + '$', 'u');
  return {
    render(values) {
      return template.replace(field, (_, name, scale = 1) => {
        if (!Number.isSafeInteger(values[name])) throw new Error('Dato visible inválido: ' + name);
        return String(values[name] * Number(scale));
      });
    },
    read(stem) {
      const captures = grammar.exec(stem);
      if (!captures) return;
      const values = {};
      for (const [i, [, name, scale = 1]] of fields.entries()) {
        const value = Number(captures[i + 1]) / Number(scale);
        if (!Number.isSafeInteger(value) || (name in values && value !== values[name])) return;
        values[name] = value;
      }
      return values;
    },
  };
}
