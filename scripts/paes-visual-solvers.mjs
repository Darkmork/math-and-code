// Read measurements from the renderer and quantities from the question itself.
// The declared parameters, key and distractors are compared only after solving.
import { deepStrictEqual, ok } from 'node:assert/strict';

function fraction(n, d) {
  ok(Number.isSafeInteger(n) && Number.isSafeInteger(d) && d > 0, 'Fracción inválida.');
  let a = Math.abs(n), b = d;
  while (b) [a, b] = [b, a % b];
  return d === a ? String(n / a) : `${n / a}/${d / a}`;
}

function quantity(stem, pattern) {
  const number = pattern.exec(stem)?.[1];
  ok(number, 'Falta la cantidad requerida en el enunciado.');
  return Number(number);
}

function solved(params, choices, resolution) {
  return { params, choices: choices.map(String), resolution: resolution + ' ' + choices[0] + '.' };
}

function lineReadings(figure) {
  deepStrictEqual(figure.points.map(p => p.label), ['A', 'B']);
  const [a, b] = figure.points.map(p => p.value);
  ok(a < 0 && b > 0 && figure.ticks.some(t => t.value === 0));
  return { a: -a, b };
}

function linearReadings(figure) {
  const [[x1, y1], [x2, y2]] = figure.points.map(p => p.value);
  const m = (y2 - y1) / (x2 - x1), c = y1 - m * x1;
  deepStrictEqual(figure.coefficients, [0, m, c]);
  return { m, c };
}

const solvers = {
  '01'(f) {
    const { a, b } = lineReadings(f);
    return solved({ a, b }, [-a - b, a + b, b - a, -a], `La posición final es −${a} y la inicial es ${b}. El desplazamiento es (−${a}) − ${b} =`);
  },
  '02'(f) {
    const { a, b } = lineReadings(f);
    return solved({ a, b }, [b - a, a + b, a - b, b], `Las distancias al cero son ${a} y ${b}. Su aumento, en unidades, es ${b} − ${a} =`);
  },
  '03'(f) {
    const { m, c } = linearReadings(f);
    return solved({ m, c }, [c, m, c + m, c + 2 * m], `La marca (0, ${c}) indica la lectura en el minuto cero. El contador ya registraba un número de vueltas igual a`);
  },
  '04'(f, stem) {
    const { m, c } = linearReadings(f), t = quantity(stem, /en el minuto (\d+)/u);
    return solved({ m, c, t }, [c + m * t, m * t, c + m * (t - 1), c + 3 * m],
      `La gráfica parte en ${c} litros. Entre las dos marcas el volumen crece ${2 * m} litros en 2 minutos, a razón de ${m} litros por minuto. Al minuto ${t}, el volumen en litros es ${c} + ${m} × ${t} =`);
  },
  '05'(f) {
    const [[h, k]] = f.points.map(p => p.value);
    deepStrictEqual(f.coefficients, [1, -2 * h, h ** 2 + k]);
    return solved({ h, k }, [h, k, h ** 2 + k, 2 * h], `El punto más bajo de la parábola es (${h}, ${k}). Su coordenada horizontal indica las horas transcurridas hasta el mínimo. La respuesta es`);
  },
  '06'(f) {
    const [ab, bc, ac] = f.sideLengths;
    return solved({ s: ab / 3 }, [ab + ac - bc, bc, ab + ac, ac - ab], `Pasar por A requiere ${ab} + ${ac} = ${ab + ac} cm. El trayecto directo mide ${bc} cm. El ahorro, en centímetros, es ${ab + ac} − ${bc} =`);
  },
  '07'(f) {
    const [w, , v, u, , h] = f.sideLengths;
    const whole = w * h;
    return solved({ w, h, u, v }, [fraction(f.area, whole), fraction(u * v, whole), fraction(w - v, w), fraction(h - u, h)],
      `La lámina medía ${w} × ${h} = ${whole} cm². Se retiraron ${u} × ${v} = ${u * v} cm². Quedan ${f.area} cm², una fracción de la lámina igual a`);
  },
  '08'(f, stem) {
    const r = f.radius, d = quantity(stem, /aumentará en (\d+) cm/u);
    return solved({ r, d }, [(r + d) ** 2 - r ** 2, d ** 2, 2 * d, (r + d) ** 2],
      `El radio pasa de ${r} a ${r + d} cm. La diferencia de áreas es π × (${r + d}² − ${r}²) cm². El coeficiente de π es`);
  },
  '09'(f) {
    const { length: l, width: w, height: h, surfaceArea } = f, base = l * w, lateral = surfaceArea - 2 * base;
    return solved({ l, w, h }, [lateral, surfaceArea, lateral / 2, lateral + base],
      `Dos paredes miden ${l} × ${h} cm y las otras dos, ${w} × ${h} cm. El área en cm² suma 2 × ${l * h} + 2 × ${w * h} =`);
  },
  '10'(f) {
    const [x, b] = f.points.map(p => p.value).toSorted((a, b) => b[1] - a[1])[0];
    return solved({ a: -x, b }, [-x, x, b, -b], `La marca superior tiene coordenadas (${x}, ${b}). Reflejarla respecto del eje vertical cambia el signo de su abscisa. La nueva abscisa es`);
  },
  '11'(f, stem) {
    const [[x1, y1], [x2, y2]] = f.points.map(p => p.value).toSorted((a, b) => a[1] - b[1]);
    const dx = x2 - x1, dy = y2 - y1, k = quantity(stem, /punto de abscisa (\d+)/u);
    return solved({ dx, dy, k }, [k + 2 * dx, k + dx, k + 2 * dy, k - 2 * dx],
      `La componente horizontal de la traslación es ${x2} − (${x1}) = ${dx}. Aplicarla dos veces desde ${k} da ${k} + 2 × ${dx} =`);
  },
  '12'(f) {
    const { length: l, width: w, height: h, volume } = f;
    return solved({ l, w, h }, [fraction(volume, 2), fraction(3 * volume, 4), fraction(volume, 4), volume],
      `La capacidad es ${l} × ${w} × ${h} = ${volume} cm³. La base es constante, así que subir de un cuarto a tres cuartos de la altura requiere la mitad de la capacidad. El volumen agregado, en cm³, es`);
  },
  '13'(f) {
    const [ab, bc, cd, da] = f.sideLengths, s = da / 3;
    return {
      params: { s, b: cd / s },
      choices: [2 * bc, bc, 2 * cd, ab].map(String),
      resolution: `La figura indica que BC mide ${bc} cm. Cada perímetro incluye una copia de BC, y al unir las piezas ambas quedan en el interior. La suma excede el perímetro exterior en 2 × ${bc} cm = ${2 * bc} cm.`,
    };
  },
  '14'(f, stem) {
    const [ab, bc, ac] = f.sideLengths, perimeter = quantity(stem, /tendrá (\d+) cm de perímetro/u);
    const scale = perimeter / (ab + bc + ac);
    return solved({ s: ab / 3, t: perimeter / 12 }, [scale * ac, scale * ab, scale * bc, ac],
      `La plantilla tiene ${ab + bc + ac} cm de perímetro. La copia multiplica cada longitud por ${perimeter}/${ab + bc + ac}. El lado homólogo a AC mide, en centímetros, ${ac} × (${perimeter}/${ab + bc + ac}) =`);
  },
  '15'(f) {
    deepStrictEqual(f.bars.map(bar => bar.label), ['Hoja', 'Onda', 'Luna', 'Nube']);
    const [a, b, c, d] = f.bars.map(bar => bar.value), tallest = f.bars.toSorted((a, b) => b.height - a.height)[0];
    return solved({ a, b, c, d }, [tallest.value, a, c, d], `La barra más alta corresponde a ${tallest.label}. La cantidad de personas que indica esa barra es`);
  },
  '16'(f) {
    deepStrictEqual(f.bars.map(bar => bar.label), ['1 ficha', '2 fichas', '3 fichas']);
    const [a, b, c] = f.bars.map(bar => bar.value), chips = a + 2 * b + 3 * c, boxes = a + b + c;
    return solved({ a, b, c }, [fraction(2 * b, chips), fraction(b, boxes), fraction(b, chips), fraction(2 * b, boxes)],
      `Las cajas aportan ${a} + 2 × ${b} + 3 × ${c} = ${chips} fichas. Las cajas de dos aportan ${2 * b}. Su fracción del total es`);
  },
  '17'(f) {
    const [u, q1, median, q3, max] = f.summary;
    return solved({ u, s: (q1 - u) / 2 }, [q3 - median, median - q1, max - median, q3 - q1],
      `La línea interior marca ${median} minutos y el borde derecho de la caja marca ${q3}. La diferencia en minutos es ${q3} − ${median} =`);
  },
  '18'(f) {
    const paths = f.leaves.map(leaf => leaf.path.slice(1).join('/'));
    deepStrictEqual(paths, ['Acierto/Acierto', 'Acierto/Fallo', 'Fallo/Acierto', 'Fallo/Fallo']);
    const [both, firstOnly, secondOnly, neither] = f.leaves.map(leaf => leaf.probability);
    const p = both + firstOnly, q = both / p;
    return solved({ a: 8 * p, b: 8 * q }, [firstOnly + secondOnly, firstOnly, both, neither + both].map(v => fraction(v * 64, 64)),
      `Hay dos caminos con un acierto. Sus probabilidades son ${fraction(firstOnly * 64, 64)} y ${fraction(secondOnly * 64, 64)}. Como son disjuntos, se suman y dan`);
  },
};

export function solveVisualSpec(spec, verification) {
  const { assetData } = spec.example;
  deepStrictEqual(verification.kind, spec.visualType, spec.id + ': tipo de figura incorrecto.');
  if (verification.vertices) {
    deepStrictEqual(assetData.labels, [...'ABCDEF'].slice(0, verification.vertices.length));
    ok(assetData.showMeasures === true, spec.id + ': faltan las medidas visibles.');
  }
  if (verification.vertices || verification.radius || verification.volume) {
    deepStrictEqual(assetData.unit, 'cm', spec.id + ': unidad de medida incorrecta.');
  }
  const result = solvers[spec.id.slice(-2)](verification, spec.example.stem);
  deepStrictEqual(result.params, spec.example.values, spec.id + ': parámetros incompatibles con la figura o el enunciado.');
  for (const [name, value] of Object.entries(result.params)) {
    ok(spec.parameters[name].domain.includes(value), spec.id + ': parámetro fuera de dominio.');
  }
  deepStrictEqual(result.choices, [spec.example.answer, ...spec.example.distractorValues], spec.id + ': las alternativas difieren del cálculo.');
  const reasons = spec.example.justifications;
  const choices = reasons ? result.choices.map((v, i) => v + ' ' + assetData.unit + ', porque ' + reasons[i]) : result.choices;
  ok(new Set(choices).size === 4, spec.id + ': alternativas repetidas.');
  return reasons ? { ...result, choices, computedValues: result.choices } : result;
}
