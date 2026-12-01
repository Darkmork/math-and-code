// Both authored editions reconstruct their inputs from the published prompt.
import { compilePrompt } from './prompt.mjs';

function task(structure, template, alternate, derive, build) {
  return { structure, prompts: [template, alternate].map(compilePrompt), derive, build };
}

function family(metadata, draw, tasks) {
  return {
    ...metadata,
    version: 2,
    prueba: 'M1',
    modes: Object.keys(tasks),
    generate(mode, rng) {
      const t = tasks[mode];
      if (!t) return { rejected: true, reason: 'Modo desconocido.' };
      const params = draw(rng);
      const [values, answer, resolution, errors] = t.build(params);
      if (!Number.isSafeInteger(answer)) throw new Error('Respuesta fuera del dominio entero.');
      const edition = rng.int(0, t.prompts.length - 1);
      const stem = t.prompts[edition].render(values);
      const seen = new Set([answer]);
      const distractors = [];
      for (const [index, [value, rationale]] of errors.entries()) {
        if (seen.has(value) || !Number.isSafeInteger(value)) continue;
        seen.add(value);
        distractors.push({ text: String(value), rationale, errorId: mode + '-' + (index + 1) });
        if (distractors.length === 3) break;
      }
      if (distractors.length !== 3) return { rejected: true, reason: 'Coincidencia entre alternativas.' };
      return { params: { ...params, edition: edition + 1 }, stem, answer: String(answer), resolution, distractors, structure: t.structure };
    },
    verifyVisible({ stem, data, options }) {
      const unknown = {
        decision: 'undetermined',
        derivedKeys: [],
        evidence: 'El contenido visible no corresponde a la gramática de la familia.',
      };
      if (
        typeof stem !== 'string' ||
        (data !== undefined && data !== '') ||
        !Array.isArray(options) ||
        options.length !== 4
      )
        return unknown;
      // An unreadable option might conceal another solution.
      if (
        options.some(
          (o) =>
            !o || !/^[ABCD]$/.test(o.key) || typeof o.text !== 'string' || !/^-?(?:0|[1-9]\d{0,7})$/.test(o.text),
        )
      )
        return unknown;
      if (new Set(options.map((o) => o.key)).size !== 4) return unknown;
      for (const t of Object.values(tasks)) {
        const values = t.prompts.map(prompt => prompt.read(stem)).find(Boolean);
        if (!values) continue;
        if (t !== tasks.mezcla && metadata.familyId !== 'm1-niveles' && Object.values(values).some(value => value <= 0))
          return unknown;
        const result = t.derive(values);
        if (!Number.isSafeInteger(result)) return unknown;
        const derivedKeys = options.filter((o) => Number(o.text) === result).map((o) => o.key);
        const distinct = new Set(options.map((o) => Number(o.text))).size === 4;
        return {
          decision: distinct && derivedKeys.length === 1 ? 'proved' : 'invalid',
          derivedKeys,
          evidence: `A partir de los datos del enunciado se obtiene ${result}.`,
        };
      }
      return unknown;
    },
  };
}

const levels = family(
  {
    familyId: 'm1-niveles',
    eje: 'numeros',
    habilidad: 'resolver_problemas',
    content: 'Números enteros y racionales',
    unit: 'Operaciones con enteros',
    cognitiveDemand: 'Relacionar niveles y variaciones respecto de un origen.',
    representations: ['verbal', 'numérica'],
    dificultad: 2,
  },
  (rng) => ({ a: rng.int(7, 19), b: rng.int(2, 6), c: rng.int(1, 5) }),
  {
    lectura: task(
      'sumar dos cambios al nivel inicial',
      'Un flotador comienza a {i} cm respecto de una marca de referencia. Sube {u} cm y luego baja {d} cm. ¿Qué nivel, en centímetros respecto de la marca, indica al final?',
      'En una prueba hidráulica, la posición inicial de la boya es {i*10} mm respecto del cero. Luego sube {u} cm y desciende {d} cm. ¿Con qué coordenada en centímetros termina el ensayo?',
      ({ i, u, d }) => i + u - d,
      ({ a, b, c }) => [
        { i: -a, u: b, d: c },
        -a + b - c,
        `Se parte de ${-a}. La subida suma ${b} y la bajada resta ${c}, por lo que el nivel final es ${-a + b - c} cm.`,
        [
          [-a + b + c, 'Suma la bajada como si fuera otra subida.'],
          [b - c, 'Entrega la variación sin sumar el nivel inicial.'],
          [a + b - c, 'Cambia el signo del nivel inicial.'],
        ],
      ],
    ),
    origen: task(
      'deshacer una caída para recuperar la lectura previa',
      'Después de descender {d} cm, el nivel de un depósito quedó en {f} cm respecto de su marca. ¿Cuál era la lectura, en centímetros, antes del descenso?',
      'Una regla graduada en milímetros muestra {f*10} mm luego de que el agua bajara {d} cm. El cero de la regla no cambió. ¿A cuántos centímetros del cero estaba inicialmente el agua, usando signo?',
      ({ d, f }) => f + d,
      ({ a, b }) => [
        { d: a + b, f: -b },
        a,
        `Al deshacer el descenso se suman ${a + b} cm a ${-b} cm y se recupera el nivel de ${a} cm.`,
        [
          [-a - 2 * b, 'Vuelve a aplicar el descenso.'],
          [a + 2 * b, 'Toma el valor absoluto de la lectura final antes de sumar.'],
          [a + b, 'Confunde la variación con el nivel inicial.'],
        ],
      ],
    ),
    distancia: task(
      'medir la distancia entre dos lecturas',
      'Dos sensores registran niveles de agua respecto de una misma marca. Uno indica {i} cm y el otro {f} cm. ¿Cuántos centímetros separan las dos lecturas?',
      'En la pared de un canal se señalan dos cotas a partir del mismo cero, {f} cm y {i*10} mm. ¿Cuánto debe medir en centímetros una cinta que una verticalmente las marcas?',
      ({ i, f }) => Math.abs(f - i),
      ({ a, b }) => [
        { i: -a, f: b },
        a + b,
        `Desde ${-a} hasta cero hay ${a} cm, y desde cero hasta ${b} hay otros ${b} cm. La separación es ${a + b} cm.`,
        [
          [a - b, 'Resta las magnitudes pese a que los niveles están en lados opuestos.'],
          [a, 'Cuenta solo el tramo bajo la marca.'],
          [b, 'Cuenta solo el tramo sobre la marca.'],
        ],
      ],
    ),
    ajuste: task(
      'hallar el ajuste con signo de un instrumento',
      'Una sonda muestra {l} cm cuando una medición patrón indica {r} cm. ¿Qué número de centímetros debe sumarse a la lectura de la sonda para corregirla?',
      'Al calibrar una sonda, el laboratorio certifica una posición de {r*10} mm. El instrumento informa {l} cm. Si se corrige sumando una constante en centímetros a lo informado, ¿cuál es esa constante con su signo?',
      ({ l, r }) => r - l,
      ({ a, b }) => [
        { l: a, r: -b },
        -a - b,
        `El ajuste debe satisfacer ${a} + ajuste = ${-b}. Hace falta restar ${a + b} cm, así que el número pedido es ${-a - b}.`,
        [
          [a + b, 'Entrega el tamaño del ajuste sin su signo.'],
          [a - b, 'Suma ambas lecturas.'],
          [-b, 'Usa la medición patrón como si fuera el ajuste.'],
        ],
      ],
    ),
    ritmo: task(
      'dividir la subida total por los intervalos transcurridos',
      'El agua de una esclusa subió uniformemente desde {i} cm hasta {f} cm respecto del nivel de referencia en {t} minutos. ¿Cuántos centímetros subió por minuto?',
      'El registro de una crecida comienza en {i} cm y termina en {f} cm, sobre la misma escala vertical. El ascenso fue uniforme y duró {t*60} segundos. ¿Cuál fue la rapidez de ascenso en centímetros por minuto?',
      ({ i, f, t }) => (f - i) / t,
      ({ a, b, c }) => [
        { i: -a, f: (a + c) * b - a, t: b },
        a + c,
        `La subida entre ambas lecturas es ${(a + c) * b} cm. En ${b} minutos corresponde a ${a + c} cm por minuto.`,
        [
          [(a + c) * b, 'Entrega el ascenso total.'],
          [(a + c) * b - a, 'Entrega la última lectura.'],
          [a, 'Usa la distancia inicial a la referencia.'],
          [b, 'Intercambia duración y tasa.'],
        ],
      ],
    ),
  },
);

const rebates = family(
  {
    familyId: 'm1-rebajas',
    eje: 'numeros',
    habilidad: 'resolver_problemas',
    content: 'Porcentaje',
    unit: 'Bases y variaciones porcentuales',
    cognitiveDemand: 'Relacionar un descuento con su base y recuperar valores desconocidos.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => ({ p: rng.int(12, 35) * 100, r: rng.int(2, 7) * 5, n: rng.int(2, 5) }),
  {
    pago: task(
      'aplicar el complemento de una tasa al precio',
      'El precio de una lámina es de {p} pesos. En la feria se le aplica un descuento del {r} %. ¿Cuántos pesos se pagan por ella?',
      'En la caja de una librería figura un precio de {p} pesos por lámina. Una promoción devuelve en el acto {r} pesos por cada cien gastados, en proporción al importe. ¿Cuánto queda pagado por una lámina, en pesos, después de la devolución?',
      ({ p, r }) => (p * (100 - r)) / 100,
      ({ p, r }) => {
        const d = (p * r) / 100;
        return [
          { p, r },
          p - d,
          `El ahorro es ${r} % de ${p}, es decir, ${d} pesos. El pago es ${p} − ${d} = ${p - d} pesos.`,
          [
            [d, 'Entrega el ahorro.'],
            [p + d, 'Aplica un aumento.'],
            [p - r, 'Resta la tasa como si fuera un monto en pesos.'],
          ],
        ];
      },
    ),
    original: task(
      'invertir una rebaja a partir del precio final',
      'En una liquidación, un atril cuesta {f} pesos después de rebajar su precio en un {r} %. ¿Cuál era el precio del atril, en pesos, antes de la liquidación?',
      'La boleta de un atril indica un pago de {f} pesos. El comercio había descontado {r} pesos por cada cien del valor de etiqueta, proporcionalmente al precio. ¿Qué cantidad en pesos figuraba en la etiqueta?',
      ({ f, r }) => (100 * f) / (100 - r),
      ({ p, r }) => {
        const d = (p * r) / 100,
          f = p - d;
        return [
          { f, r },
          p,
          `El precio rebajado representa el ${100 - r} % del original. Al dividir ${f} por ${100 - r} y multiplicar por 100 se obtienen ${p} pesos.`,
          [
            [f, 'Repite el precio rebajado.'],
            [d, 'Entrega el monto de la rebaja.'],
            [f + r, 'Suma el porcentaje como un monto en pesos.'],
          ],
        ];
      },
    ),
    tasa: task(
      'expresar una diferencia relativa en porcentaje',
      'Una encuadernación que costaba {p} pesos ahora cuesta {f} pesos. ¿Qué porcentaje del precio anterior representa la disminución?',
      'Un presupuesto de encuadernación pasó de {p} pesos por ejemplar a {f} pesos por ejemplar. Por cada cien pesos de la cotización inicial, ¿cuántos pesos se ahorran ahora?',
      ({ p, f }) => (100 * (p - f)) / p,
      ({ p, r }) => {
        const f = p - (p * r) / 100;
        return [
          { p, f },
          r,
          `La disminución es de ${p - f} pesos. Al dividirla por el precio anterior de ${p} pesos y multiplicar por 100 se obtiene ${r} %.`,
          [
            [100 - r, 'Calcula el porcentaje que se sigue pagando.'],
            [100 + r, 'Interpreta la rebaja como un índice de aumento.'],
            [p - f, 'Usa la disminución absoluta como porcentaje.'],
          ],
        ];
      },
    ),
    lote: task(
      'acumular el ahorro porcentual sobre varias unidades',
      'Una agrupación compra {n} cuadernos iguales, de {p} pesos cada uno. Se descuenta el {r} % de la compra. ¿De cuántos pesos es el ahorro total?',
      'La biblioteca encarga {n} cuadernos a {p} pesos por unidad. Por convenio recibe un reintegro de {r} pesos por cada cien facturados, proporcional al importe. ¿Qué suma en pesos recibe de vuelta?',
      ({ n, p, r }) => (n * p * r) / 100,
      ({ n, p, r }) => {
        const d = (p * r) / 100;
        return [
          { n, p, r },
          n * d,
          `Por cuaderno se ahorran ${d} pesos. El ahorro en ${n} cuadernos es ${n * d} pesos.`,
          [
            [d, 'Cuenta la rebaja de un solo cuaderno.'],
            [n * (p - d), 'Informa el pago total.'],
            [n * p, 'Entrega el precio total antes de descontar.'],
          ],
        ];
      },
    ),
    sucesivas: task(
      'componer una rebaja porcentual y un cupón fijo',
      'Para una compra de {p} pesos se aplica primero una rebaja del {r} % y después un cupón que descuenta {c} pesos. ¿Cuál es el pago final en pesos?',
      'Un vale de {c} pesos se usa al pagar un artículo de {p} pesos. Antes de usar el vale, la tienda descuenta {r} pesos por cada cien del precio de lista. ¿Con cuántos pesos en efectivo se completa el pago?',
      ({ p, r, c }) => p - (p * r) / 100 - c,
      ({ p, r, n }) => {
        const c = n * 100,
          d = (p * r) / 100;
        return [
          { p, r, c },
          p - d - c,
          `La primera rebaja deja ${p - d} pesos. Al restar el cupón de ${c} pesos se pagan ${p - d - c} pesos.`,
          [
            [p - d, 'Omite el cupón.'],
            [p - c, 'Omite la rebaja porcentual.'],
            [((p - c) * (100 - r)) / 100, 'Invierte el orden de las dos rebajas.'],
          ],
        ];
      },
    ),
  },
);

const powers = family(
  {
    familyId: 'm1-exponentes',
    eje: 'numeros',
    habilidad: 'argumentar',
    content: 'Potencias y raíces enésimas',
    unit: 'Propiedades de las potencias',
    cognitiveDemand:
      'Examinar una justificación sobre exponentes mediante factores, condiciones o contraejemplos.',
    representations: ['simbólica', 'verbal'],
    dificultad: 3,
  },
  (rng) => ({ a: rng.int(4, 8), b: rng.int(2, 3), k: rng.int(2, 5) }),
  {
    factores: task(
      'refutar el producto de exponentes contando factores',
      'Elena sostiene que para expresar $2^{{a}} × 2^{{b}}$ como una potencia de 2 se multiplican los exponentes. Si se escribe el producto completo como una fila de factores iguales a 2, ¿cuántos factores permiten comprobar su afirmación?',
      'Una cuadrícula tiene $2^{{a}}$ filas y $2^{{b}}$ columnas. Tomás propone multiplicar ambos exponentes para escribir el número de casillas como potencia de dos. ¿Qué exponente obtiene al contar correctamente las casillas?',
      ({ a, b }) => a + b,
      ({ a, b }) => [
        { a, b },
        a + b,
        `Al multiplicar las dos potencias se reúnen ${a} factores iguales a 2 de la primera y ${b} de la segunda. El producto tiene ${a + b} factores iguales a 2, por lo que su exponente es ${a + b}.`,
        [
          [a * b, 'Multiplica los exponentes.'],
          [a - b, 'Usa la regla del cociente.'],
          [2 * (a + b), 'Cuenta el valor de cada factor dos veces.'],
        ],
      ],
    ),
    cancelacion: task(
      'contar los factores que sobreviven a una cancelación',
      'Al simplificar $3^{{a}} ÷ 3^{{b}}$, un alumno propone dividir los exponentes. Para comprobarlo se cancelan todos los factores del denominador con factores del numerador. ¿Cuántos factores iguales a 3 quedan en el numerador?',
      'Un archivo tiene $3^{{a}}$ registros que se reparten por igual entre $3^{{b}}$ carpetas. Paula cree que basta dividir los exponentes. Al escribir la cantidad por carpeta como potencia de tres, ¿cuál es el exponente correcto?',
      ({ a, b }) => a - b,
      ({ a, b }) => [
        { a: a * b, b },
        a * b - b,
        `Hay ${a * b} factores arriba. Se cancelan ${b} pares, así que quedan ${a * b - b} factores arriba, y dividir los exponentes daría ${a}.`,
        [
          [a, 'Divide los exponentes.'],
          [a * b + b, 'Suma los exponentes como en un producto.'],
          [a * b, 'No cancela factores.'],
        ],
      ],
    ),
    brecha: task(
      'cuantificar el error al sumar exponentes en una potencia de potencia',
      'Para reducir $(5^{{a}})^{{b}}$, un grupo propone sumar los dos exponentes. ¿En cuántas unidades supera el exponente correcto al que propone el grupo?',
      'Un mosaico tiene $(5^{{a}})^{{b}}$ celdas. Una etiqueta indica por error que el exponente en base cinco es la suma de los dos exponentes escritos. ¿Cuántas unidades faltan en el exponente de la etiqueta?',
      ({ a, b }) => a * b - a - b,
      ({ a, b }) => [
        { a, b },
        a * b - a - b,
        `La potencia externa repite ${b} veces un bloque de ${a} factores. El exponente es ${a * b}, frente al valor propuesto de ${a + b}. La diferencia es ${a * b - a - b}.`,
        [
          [a * b, 'Entrega el exponente correcto sin compararlo.'],
          [a + b, 'Entrega el exponente propuesto.'],
          [a - b, 'Compara los exponentes originales.'],
        ],
      ],
    ),
    contraejemplo: task(
      'evaluar una falsa distributividad en un contraejemplo',
      'Se afirma que el cuadrado de una suma es la suma de los cuadrados. Al ensayar con los sumandos {a} y {b}, ¿en cuánto supera el cuadrado de la suma a la suma de sus cuadrados?',
      'En un cuadrado de lado {a} + {b} centímetros se marcan dos cuadrados sin superposición, de lados {a} y {b} centímetros. ¿Cuántos centímetros cuadrados quedan fuera de los dos cuadrados marcados?',
      ({ a, b }) => (a + b) ** 2 - a * a - b * b,
      ({ a, b }) => [
        { a, b },
        2 * a * b,
        `El desarrollo del cuadrado contiene dos productos cruzados. Cada uno vale ${a * b}, por lo que la diferencia es ${2 * a * b}.`,
        [
          [a * b, 'Cuenta un único producto cruzado.'],
          [(a + b) ** 2, 'Calcula solo el cuadrado de la suma.'],
          [a * a + b * b, 'Calcula solo la suma de cuadrados.'],
        ],
      ],
    ),
    condicion: task(
      'establecer el umbral de un exponente mediante potencias consecutivas',
      'En un debate se propone que $2^n$ supera a {v} desde cierto exponente entero no negativo en adelante. ¿Cuál es el menor valor de $n$ que hace verdadera la desigualdad estricta?',
      'Una cerradura admite claves de n posiciones, con dos posibilidades independientes por posición. Si debe admitir más de {v} claves distintas, ¿qué longitud mínima puede tener cada clave?',
      ({ v }) => {
        if (v < 1) return NaN;
        let n = 0;
        while (2 ** n <= v) n++;
        return n;
      },
      ({ a, k }) => [
        { v: 2 ** a + k },
        a + 1,
        `Como ${2 ** a} ≤ ${2 ** a + k} < ${2 ** (a + 1)} y las potencias de 2 crecen, el primer exponente que sirve es ${a + 1}.`,
        [
          [a, 'Elige la última potencia que aún no supera el umbral.'],
          [a + 2, 'Omite la primera potencia que supera el umbral.'],
          [2 ** (a + 1), 'Entrega la potencia en lugar de su exponente.'],
        ],
      ],
    ),
  },
);

const sharing = family(
  {
    familyId: 'm1-trabajo',
    eje: 'algebra_y_funciones',
    habilidad: 'modelar',
    content: 'Proporcionalidad',
    unit: 'Proporcionalidad inversa',
    cognitiveDemand: 'Conservar el trabajo total al cambiar la cantidad de equipos y el tiempo.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => ({ a: rng.int(2, 5), b: rng.int(2, 4), c: rng.int(5, 9) }),
  {
    tiempo: task(
      'predecir la duración al ampliar los recursos',
      'Un trabajo divisible ocupa {m} máquinas durante {t} horas. Todas trabajan al mismo ritmo constante. Si desde el comienzo se utilizan {n} máquinas iguales, ¿cuántas horas dura el mismo trabajo?',
      'Un depósito se llena en {t*60} minutos con {m} bombas iguales funcionando al mismo tiempo. Si se vacía y se ponen en marcha {n} bombas del mismo caudal constante, ¿cuántas horas tardará en llenarse?',
      ({ m, t, n }) => (m * t) / n,
      ({ a, b, c }) => [
        { m: a, t: b * c, n: a * b },
        c,
        `La carga es ${a * b * c} horas-máquina. Al repartirla entre ${a * b} máquinas se requieren ${c} horas.`,
        [
          [b * b * c, 'Supone proporcionalidad directa entre tiempo y máquinas.'],
          [b * c, 'Conserva el tiempo pese al aumento de máquinas.'],
          [a * b * c, 'Da las horas-máquina del trabajo entero.'],
        ],
      ],
    ),
    refuerzo: task(
      'calcular el refuerzo para alcanzar un plazo',
      'Con {m} copiadoras iguales se completa un pedido en {t} horas. Para entregarlo en {h} horas trabajando todas desde el inicio al mismo ritmo, ¿cuántas copiadoras adicionales deben incorporarse?',
      'Un centro de copiado tiene {m} equipos que juntos tardan {t} horas en un pedido. El cliente acorta el plazo a {h*60} minutos. Si todos los equipos rinden igual y empiezan juntos, ¿cuántos hay que conseguir además de los disponibles?',
      ({ m, t, h }) => (m * t) / h - m,
      ({ a, b, c }) => [
        { m: a, t: b * c, h: c },
        a * (b - 1),
        `Se necesitan ${a * b * c} horas-copiadora. En ${c} horas hacen falta ${a * b} copiadoras en total. Como ya hay ${a}, se incorporan ${a * (b - 1)}.`,
        [
          [a * b, 'Entrega la dotación total.'],
          [a * b * c, 'Confunde carga con cantidad de copiadoras.'],
          [b * c - c, 'Usa el ahorro de horas como refuerzo.'],
          [b, 'Entrega el factor de ampliación.'],
        ],
      ],
    ),
    turno: task(
      'repartir la carga restante después de una interrupción',
      'Un lote requiere {w} horas-máquina. Primero operan {m} máquinas durante {h} horas. ¿Cuántas horas más necesitan {n} máquinas iguales para completar lo que falta, al mismo ritmo?',
      'La orden de fabricación asigna {w} horas-máquina a una pieza. Ya trabajaron {m} tornos, cada uno durante {h*60} minutos. Si se emplean {n} tornos del mismo rendimiento en lo que falta, ¿cuántas horas de trabajo simultáneo quedan?',
      ({ w, m, h, n }) => (w - m * h) / n,
      ({ a, b, c }) => [
        { w: a * b + (a + 1) * c, m: a, h: b, n: a + 1 },
        c,
        `El primer turno aporta ${a * b} horas-máquina. Quedan ${(a + 1) * c}, que entre ${a + 1} máquinas toman ${c} horas.`,
        [
          [c + b, 'Incluye las horas ya transcurridas.'],
          [(a + 1) * c, 'Entrega el trabajo pendiente antes de repartirlo.'],
          [a * b, 'Confunde el trabajo ya realizado con el tiempo restante.'],
          [a * b + (a + 1) * c, 'Entrega la carga original.'],
        ],
      ],
    ),
    volumen: task(
      'reconstruir la carga a partir del cambio de duración',
      'Tres impresoras iguales terminan un tiraje {s} horas antes que dos impresoras. Si todas imprimen a la misma velocidad constante, ¿cuántas horas necesitaría una sola impresora para ese tiraje?',
      'Una imprenta cambia de dos impresoras a tres del mismo rendimiento. En el mismo pedido la diferencia entre ambos plazos es de {s*60} minutos. ¿Cuántas horas ocuparía ese pedido en una impresora sola?',
      ({ s }) => 6 * s,
      ({ a, c }) => [
        { s: a + c },
        6 * (a + c),
        `Si una impresora tarda T horas, la diferencia es T/2 − T/3 = T/6. Así, T = 6 × ${a + c} = ${6 * (a + c)} horas.`,
        [
          [2 * (a + c), 'Multiplica el ahorro solo por la dotación menor.'],
          [3 * (a + c), 'Multiplica el ahorro solo por la dotación mayor.'],
          [5 * (a + c), 'Suma las dotaciones en vez de restar tiempos.'],
        ],
      ],
    ),
    capacidad: task(
      'comparar la producción de dos turnos con un patrón de trabajo',
      'Un taller completa un pedido con {m} máquinas funcionando {t} horas. Para pedidos idénticos, ¿cuántos pedidos completos puede producir con {n} máquinas durante {h} horas si se mantiene la productividad?',
      'La imprenta usó {m} equipos durante {t} horas para una edición. Dispone ahora de {n} equipos iguales durante {h*60} minutos, con igual rendimiento y posibilidad de repartir el trabajo. ¿Cuántas ediciones completas del mismo tamaño puede imprimir?',
      ({ m, t, n, h }) => Math.floor((n * h) / (m * t)),
      ({ a, b, c }) => [
        { m: a, t: c, n: a * b, h: 2 * c },
        2 * b,
        `El número de máquinas se multiplica por ${b} y la duración por 2. La capacidad crece a ${2 * b} pedidos.`,
        [
          [b, 'Considera solo el cambio en las máquinas.'],
          [2, 'Considera solo la extensión del turno.'],
          [a * b * 2 * c, 'Cuenta horas-máquina sin dividir por el trabajo de un pedido.'],
          [2 * b + 1, 'Cuenta un pedido adicional sin tiempo disponible.'],
        ],
      ],
    ),
  },
);

const affine = family(
  {
    familyId: 'm1-tarifas',
    eje: 'algebra_y_funciones',
    habilidad: 'modelar',
    content: 'Función lineal y afín',
    unit: 'Función afín',
    cognitiveDemand: 'Distinguir el cargo fijo y el aporte por unidad al reconstruir una tarifa.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => ({ f: rng.int(8, 20) * 100, r: rng.int(3, 9) * 50, n: rng.int(3, 9) }),
  {
    presupuesto: task(
      'evaluar una función afín a una cantidad dada',
      'Arrendar una grabadora cuesta {f} pesos por la entrega y {r} pesos por hora de uso. ¿Cuántos pesos cuesta arrendarla durante {n} horas?',
      'Para emitir un concierto se alquila una grabadora por {n*60} minutos. La factura suma {f} pesos de despacho y una tarifa proporcional al uso de {r} pesos por hora. ¿Cuántos pesos se facturan en total?',
      ({ f, r, n }) => f + r * n,
      ({ f, r, n }) => [
        { f, r, n },
        f + r * n,
        `Las horas cuestan ${n * r} pesos. Al agregar el cargo único de ${f}, el total es ${f + r * n} pesos.`,
        [
          [r * n, 'Omite el cargo fijo.'],
          [(f + r) * n, 'Cobra la entrega en cada hora.'],
          [f + r, 'Solo cobra una hora.'],
        ],
      ],
    ),
    cargo: task(
      'separar el término fijo de un cobro observado',
      'Por editar {n} pistas de audio se cobraron {t} pesos. La tarifa incluye un cargo fijo más {r} pesos por pista. ¿Cuál es el cargo fijo en pesos?',
      'Una factura por {n} pistas asciende a {t} pesos. El estudio cobra la sesión de apertura una sola vez y el procesamiento a razón de {r*2} pesos por cada dos pistas, proporcionalmente a su número. ¿Cuántos pesos corresponden a la apertura?',
      ({ n, t, r }) => t - n * r,
      ({ f, r, n }) => [
        { n, t: f + n * r, r },
        f,
        `Las ${n} pistas aportan ${n * r} pesos. Al restarlos de ${f + n * r}, quedan ${f} pesos de cargo fijo.`,
        [
          [n * r, 'Entrega el costo variable.'],
          [f + (n - 1) * r, 'Descuenta solo una pista.'],
          [f + 2 * n * r, 'Suma el costo variable al total.'],
        ],
      ],
    ),
    pendiente: task(
      'obtener la tasa desde dos cotizaciones',
      'Una encuadernadora usa un cargo fijo y un mismo precio por cuadernillo. Cotiza {n} cuadernillos en {a} pesos y {m} cuadernillos en {b} pesos. ¿Cuál es el precio por cuadernillo, en pesos?',
      'En el tarifario afín de una imprenta aparecen los pares (cantidad de cuadernillos, cobro en pesos) ({n}, {a}) y ({m}, {b}). ¿En cuántos pesos sube el cobro al agregar un cuadernillo?',
      ({ n, a, m, b }) => (b - a) / (m - n),
      ({ f, r, n }) => [
        { n, a: f + n * r, m: n + 3, b: f + (n + 3) * r },
        r,
        `El cargo fijo desaparece al restar las cotizaciones. La diferencia de ${3 * r} pesos corresponde a 3 cuadernillos, de modo que cada uno cuesta ${r} pesos.`,
        [
          [3 * r, 'Da el aumento total del precio.'],
          [f, 'Entrega el cargo fijo.'],
          [r * 9, 'Multiplica la diferencia de precios por la diferencia de cantidades.'],
        ],
      ],
    ),
    alcance: task(
      'invertir la tarifa para determinar unidades enteras asequibles',
      'Para instalar sensores se pagan {f} pesos por la visita y {r} pesos por sensor. Con un presupuesto de {p} pesos, ¿cuántos sensores completos se pueden instalar como máximo?',
      'Un instalador presupuesta {r*2} pesos por cada par de sensores, proporcionalmente a la cantidad. Añade {f} pesos de traslado. Si el cliente puede gastar hasta {p} pesos, ¿cuál es el mayor número entero de sensores que puede encargar?',
      ({ f, r, p }) => Math.floor((p - f) / r),
      ({ f, r, n }) => [
        { f, r, p: f + n * r + 10 },
        n,
        `Después de la visita quedan ${n * r + 10} pesos. Alcanzan para ${n} sensores y sobran 10 pesos, menos que el precio de otro.`,
        [
          [n + 1, 'Redondea el cociente hacia arriba.'],
          [Math.floor((f + n * r + 10) / r), 'Omite el costo de la visita.'],
          [n - 1, 'Descuenta un sensor pese al saldo disponible.'],
          [n * r + 10, 'Entrega el dinero disponible como cantidad de sensores.'],
        ],
      ],
    ),
    cruce: task(
      'igualar dos reglas afines de cobro',
      'El taller Norte cobra {a} pesos de preparación y {p} pesos por copia. El taller Sur cobra {b} pesos de preparación y {q} pesos por copia. ¿Con cuántas copias cuestan lo mismo ambos pedidos?',
      'Para x copias, los presupuestos en pesos son $N(x)={a}+{p}x$ y $S(x)={b}+{q}x$ en los talleres Norte y Sur. ¿Qué valor de x haría indiferente escoger uno u otro taller por precio?',
      ({ a, p, b, q }) => (b - a) / (p - q),
      ({ f, r, n }) => [
        { a: f, p: 2 * r, b: f + n * r, q: r },
        n,
        `Sur cobra ${n * r} pesos más por preparar, pero ahorra ${r} por copia. La diferencia se compensa con ${n * r} ÷ ${r} = ${n} copias.`,
        [
          [n * r, 'Entrega la diferencia entre cargos fijos.'],
          [r, 'Entrega la diferencia por copia.'],
          [2 * n, 'Duplica el punto de igualdad al usar la mitad del ahorro real.'],
        ],
      ],
    ),
  },
);

const balances = family(
  {
    familyId: 'm1-balances',
    eje: 'algebra_y_funciones',
    habilidad: 'modelar',
    content: 'Sistemas de ecuaciones lineales (2×2)',
    unit: 'Balances simultáneos',
    cognitiveDemand: 'Relacionar dos observaciones y eliminar una incógnita para recuperar la otra.',
    representations: ['verbal', 'numérica'],
    dificultad: 4,
  },
  (rng) => ({ a: rng.int(4, 8), b: rng.int(9, 15), c: rng.int(2, 4) }),
  {
    mezcla: task(
      'recuperar una frecuencia a partir de dos balances',
      'Un vivero despacha {n} cajas de plantas. Cada caja chica contiene 2 plantas y cada caja grande contiene 5. Si en total salen {t} plantas, ¿cuántas cajas grandes despacha?',
      'La guía de despacho de un vivero registra {t} plantas en {n} cajas llenas. Los únicos formatos son cajas de un par de plantas y cajas de cinco. ¿Cuántas etiquetas del formato de cinco se necesitan?',
      ({ n, t }) => {
        const large = (t - 2 * n) / 3;
        if (Number.isInteger(large) && large >= 0 && large <= n) return large;
      },
      ({ a, b }) => [
        { n: a + b, t: 2 * a + 5 * b },
        b,
        `Si todas las cajas fueran chicas, habría ${2 * (a + b)} plantas. Las ${3 * b} plantas adicionales se explican por 3 plantas más en cada una de ${b} cajas grandes.`,
        [
          [a, 'Da el número de cajas chicas.'],
          [a + b, 'Cuenta las cajas de ambos tamaños.'],
          [3 * b, 'Cuenta las plantas adicionales sin agruparlas de tres en tres.'],
        ],
      ],
    ),
    precio: task(
      'eliminar un precio al restar dos combinaciones',
      'Una cafetería vende dos panes y un jugo por {s} pesos. Cinco panes y un jugo cuestan {t} pesos. Los productos tienen precios unitarios fijos. ¿Cuántos pesos cuesta el jugo?',
      'El menú pequeño de una cafetería incluye un jugo y dos panes por {s} pesos. El grande conserva el jugo y trae cinco panes por {t} pesos. Cada menú cuesta la suma de sus productos a precio individual. ¿Cuánto se pagaría por el jugo solo, en pesos?',
      ({ s, t }) => s - (2 * (t - s)) / 3,
      ({ a, b }) => [
        { s: 200 * a + 100 * b, t: 500 * a + 100 * b },
        100 * b,
        `La diferencia de ${300 * a} pesos es el precio de tres panes. Cada pan cuesta ${100 * a} pesos. Al restar dos panes de la primera compra quedan ${100 * b} pesos para el jugo.`,
        [
          [100 * a, 'Entrega el precio de un pan.'],
          [300 * a, 'Entrega la diferencia entre las dos compras.'],
          [100 * (a + b), 'Descuenta un solo pan a la primera compra.'],
        ],
      ],
    ),
    diferencia: task(
      'reconstruir el total desde una diferencia y un balance ponderado',
      'En una encomienda hay {d} paquetes chicos más que grandes. Los chicos pesan 2 kg y los grandes pesan 6 kg. La masa conjunta es de {t} kg. ¿Cuántos paquetes hay en total?',
      'Una balanza registra {t*1000} gramos de carga. Todos los paquetes pesan dos o seis kilogramos y hay {d} paquetes más de dos kilos que de seis. ¿Cuántos paquetes se pusieron en la balanza?',
      ({ d, t }) => (2 * (t - 2 * d)) / 8 + d,
      ({ a, b }) => [
        { d: a, t: 8 * b + 2 * a },
        2 * b + a,
        `Los ${a} chicos excedentes pesan ${2 * a} kg. El resto se agrupa en pares de un chico y un grande de 8 kg. Hay ${b} pares y, por tanto, ${2 * b + a} paquetes.`,
        [
          [b, 'Da solo el número de paquetes grandes.'],
          [a + b, 'Cuenta solo los chicos.'],
          [2 * b, 'Omite los chicos excedentes.'],
        ],
      ],
    ),
    combinacion: task(
      'obtener una combinación nueva a partir de dos presupuestos',
      'Una ficha azul y dos verdes valen juntas {u} puntos. Dos azules y una verde valen {v} puntos. ¿Cuántos puntos suman una ficha azul y una verde?',
      'En un juego, el valor de una azul y dos verdes es {u} puntos. Al intercambiar los colores de esas tres fichas el valor cambia a {v} puntos. Si cada color tiene valor fijo, ¿cuánto vale una pareja con ambos colores?',
      ({ u, v }) => (u + v) / 3,
      ({ a, b }) => [
        { u: a + 2 * b, v: 2 * a + b },
        a + b,
        `Al reunir los dos grupos se obtienen tres fichas de cada color y ${3 * (a + b)} puntos. Un par formado por una azul y una verde vale la tercera parte, ${a + b} puntos.`,
        [
          [3 * (a + b), 'Suma los grupos sin repartirlos.'],
          [b - a, 'Resta los dos grupos.'],
          [a, 'Entrega solo el valor de la ficha azul.'],
        ],
      ],
    ),
    transferencia: task(
      'restaurar una distribución previa a una transferencia',
      'Dos estantes guardan en total {t} carpetas. Al mover {k} carpetas del primero al segundo, ambos quedan con la misma cantidad. ¿Cuántas carpetas tenía inicialmente el primer estante?',
      'En un archivo de {t} carpetas, la primera repisa tiene {k*2} carpetas más que la segunda. Se quiere igualarlas trasladando carpetas de la primera a la segunda. ¿Cuántas carpetas hay en la primera antes del traslado?',
      ({ t, k }) => t / 2 + k,
      ({ b, c }) => [
        { t: 2 * b, k: c },
        b + c,
        `Después del traslado hay ${b} carpetas en cada estante. El primero entregó ${c}, así que comenzó con ${b + c}.`,
        [
          [b, 'Responde con la cantidad posterior al traslado.'],
          [b - c, 'Reconstruye la cantidad inicial del segundo estante.'],
          [b + 2 * c, 'Agrega el doble del traslado al punto de equilibrio.'],
        ],
      ],
    ),
  },
);

const triangles = family(
  {
    familyId: 'm1-triangulos',
    eje: 'geometria',
    habilidad: 'resolver_problemas',
    content: 'Figuras geométricas',
    unit: 'Triángulos rectángulos',
    cognitiveDemand: 'Determinar longitudes y medidas derivadas mediante el teorema de Pitágoras.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => {
    const triples = [
      [3, 4, 5],
      [5, 12, 13],
      [8, 15, 17],
      [7, 24, 25],
    ];
    const [x, y, z] = triples[rng.int(0, 3)],
      k = 2 * rng.int(1, 4);
    return { a: k * x, b: k * y, h: k * z };
  },
  {
    diagonal: task(
      'calcular la distancia directa entre esquinas opuestas',
      'Una bandeja rectangular mide {a} cm de ancho y {b} cm de largo. ¿Cuántos centímetros mide el segmento que une dos esquinas opuestas de la bandeja?',
      'Para reforzar un marco rectangular se coloca una barra entre esquinas opuestas. La carpintera anota los lados del marco en distintas unidades, {a*10} mm y {b} cm. ¿Cuántos centímetros mide la barra?',
      ({ a, b }) => Math.sqrt(a * a + b * b),
      ({ a, b, h }) => [
        { a, b },
        h,
        `La diagonal es la hipotenusa: su cuadrado es ${a}² + ${b}² = ${h * h}. Al extraer la raíz resulta ${h} cm.`,
        [
          [a + b, 'Sigue el borde en vez del segmento directo.'],
          [h * h, 'Entrega el cuadrado de la diagonal.'],
          [b - a, 'Usa la diferencia entre lados en lugar del teorema.'],
        ],
      ],
    ),
    altura: task(
      'recuperar un cateto a partir de la hipotenusa',
      'Una cuerda recta de {h} m une la punta de un mástil vertical con una estaca en terreno horizontal. La estaca está a {b} m del pie del mástil. ¿Cuántos metros mide el mástil?',
      'Un cable tenso de {h} metros une la punta de un poste vertical al suelo horizontal. La separación horizontal entre anclajes es de {b*100} centímetros. ¿Cuál es la altura del anclaje superior, en metros?',
      ({ h, b }) => Math.sqrt(h * h - b * b),
      ({ a, b, h }) => [
        { h, b },
        a,
        `La cuerda es la hipotenusa. El cuadrado de la altura es ${h * h} − ${b * b} = ${a * a}, de donde la altura es ${a} m.`,
        [
          [h - b, 'Resta las longitudes en vez de sus cuadrados.'],
          [a * a, 'Entrega el cuadrado de la altura.'],
          [b, 'Intercambia la altura con la distancia horizontal.'],
        ],
      ],
    ),
    superficie: task(
      'hallar un cateto para evaluar el área triangular',
      'Un retazo triangular tiene un ángulo recto, hipotenusa de {h} cm y un cateto de {a} cm. ¿Cuántos centímetros cuadrados de tela contiene?',
      'Para cortar una escuadra triangular rectángula, se marca el borde mayor de {h} cm y uno de los bordes cortos de {a*10} mm. ¿Qué área en centímetros cuadrados tendrá la escuadra?',
      ({ h, a }) => (a * Math.sqrt(h * h - a * a)) / 2,
      ({ a, b, h }) => [
        { h, a },
        (a * b) / 2,
        `El otro cateto mide √(${h}² − ${a}²) = ${b} cm. El área triangular es ${a} × ${b} ÷ 2 = ${(a * b) / 2} cm².`,
        [
          [a * b, 'Usa el área del rectángulo de iguales catetos.'],
          [(a * h) / 2, 'Usa la hipotenusa como altura perpendicular.'],
          [b, 'Entrega solo el cateto auxiliar.'],
        ],
      ],
    ),
    borde: task(
      'reconstruir la hipotenusa para completar un contorno',
      'Una pieza de madera tiene forma de triángulo rectángulo y sus lados perpendiculares miden {a} cm y {b} cm. Se cubren sus tres bordes con una cinta. ¿Cuántos centímetros de cinta se necesitan sin solapar los extremos?',
      'Una moldura debe rodear los tres lados de un triángulo rectángulo. Los catetos del plano miden {a*10} y {b*10} milímetros. ¿Cuántos centímetros de moldura se requieren para una vuelta completa?',
      ({ a, b }) => a + b + Math.sqrt(a * a + b * b),
      ({ a, b, h }) => [
        { a, b },
        a + b + h,
        `El tercer borde mide √(${a}² + ${b}²) = ${h} cm. Los tres bordes suman ${a + b + h} cm.`,
        [
          [a + b, 'Omite la hipotenusa.'],
          [h, 'Entrega solo la hipotenusa.'],
          [2 * (a + b), 'Calcula el perímetro del rectángulo.'],
        ],
      ],
    ),
    ahorro: task(
      'comparar el recorrido diagonal con el recorrido por dos bordes',
      'Para cruzar un patio rectangular se puede caminar por dos bordes consecutivos de {a} m y {b} m o seguir la diagonal entre los mismos extremos. ¿Cuántos metros se ahorran al tomar la diagonal?',
      'Un robot puede llegar al vértice opuesto de un rectángulo por sus lados o en línea recta. La planta del recinto mide {a} metros por {b*100} centímetros. ¿En cuántos metros se acorta el recorrido al ir en línea recta?',
      ({ a, b }) => a + b - Math.sqrt(a * a + b * b),
      ({ a, b, h }) => [
        { a, b },
        a + b - h,
        `Por los bordes se recorren ${a + b} m. La diagonal mide √(${a}² + ${b}²) = ${h} m, por lo que se ahorran ${a + b - h} m.`,
        [
          [a + b, 'Entrega el recorrido por los bordes.'],
          [h, 'Entrega el recorrido diagonal.'],
          [b - a, 'Compara un borde con el otro.'],
        ],
      ],
    ),
  },
);

const boxes = family(
  {
    familyId: 'm1-prismas',
    eje: 'geometria',
    habilidad: 'modelar',
    content: 'Cuerpos geométricos',
    unit: 'Volumen de prismas rectos',
    cognitiveDemand: 'Relacionar dimensiones, capacidad y cambio de nivel de un prisma rectangular.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => ({ a: rng.int(4, 9), b: rng.int(10, 18), c: rng.int(3, 7), k: rng.int(2, 4) }),
  {
    volumen: task(
      'multiplicar dimensiones interiores para obtener capacidad',
      'El interior de un cajón tiene forma de prisma rectangular de {a} cm de ancho, {b} cm de largo y {h} cm de alto. ¿Cuál es su capacidad en centímetros cúbicos?',
      'Una muestra sólida tiene sección rectangular de {a} cm por {b} cm a lo largo de un espesor uniforme de {h*10} mm. ¿Qué volumen ocupa, en centímetros cúbicos?',
      ({ a, b, h }) => a * b * h,
      ({ a, b, c }) => [
        { a, b, h: c },
        a * b * c,
        `Cada capa de un centímetro ocupa ${a * b} cm³. Las ${c} capas ocupan ${a * b * c} cm³.`,
        [
          [a * b, 'Calcula solo la base.'],
          [a + b + c, 'Suma las tres dimensiones.'],
          [2 * (a * b + b * c + a * c), 'Calcula el área superficial.'],
        ],
      ],
    ),
    arista: task(
      'dividir el volumen por el área transversal',
      'Una urna con forma de prisma rectangular tiene un volumen interior de {v} cm³. Su base interior mide {a} cm por {b} cm. ¿Cuántos centímetros mide la altura interior?',
      'Un recipiente de paredes verticales contiene {v} mililitros al llenarse hasta el borde. Su fondo rectangular interior mide {a} cm por {b} cm. Sabiendo que un mililitro ocupa un centímetro cúbico, ¿qué altura interior tiene en centímetros?',
      ({ v, a, b }) => v / (a * b),
      ({ a, b, c }) => [
        { v: a * b * c, a, b },
        c,
        `La base mide ${a * b} cm². Como ${a * b * c} ÷ ${a * b} = ${c}, la altura es de ${c} cm.`,
        [
          [a * c, 'Divide el volumen solo por el largo.'],
          [b * c, 'Divide solo por el ancho.'],
          [a * b, 'Entrega la superficie de la base.'],
        ],
      ],
    ),
    llenado: task(
      'medir el volumen del espacio que todavía queda libre',
      'Una pecera rectangular tiene una base interior de {a} cm por {b} cm y una altura útil de {h} cm. El agua alcanza {l} cm de altura. ¿Cuántos centímetros cúbicos más admite antes de llegar a la altura útil?',
      'Un acuario de base rectangular de {a} por {b} centímetros admite una columna de agua de {h} cm. La sonda actual indica {l*10} mm de profundidad. ¿Cuántos mililitros se pueden agregar, si cada mililitro ocupa un centímetro cúbico?',
      ({ a, b, h, l }) => a * b * (h - l),
      ({ a, b, c, k }) => [
        { a, b, h: c + k, l: c },
        a * b * k,
        `La altura sin llenar es ${k} cm. Multiplicada por la base de ${a * b} cm² da ${a * b * k} cm³ libres.`,
        [
          [a * b * c, 'Calcula el volumen ya ocupado.'],
          [a * b * (c + k), 'Entrega la capacidad total.'],
          [a * b, 'Entrega el volumen correspondiente a solo un centímetro de altura.'],
        ],
      ],
    ),
    cubos: task(
      'contar cubos enteros por fila, columna y capa',
      'Se guardan cubos de {k} cm de arista en una caja de dimensiones interiores {l} cm, {w} cm y {h} cm. Se alinean las aristas con las de la caja y se apilan los cubos en filas y capas. ¿Cuántos cubos enteros caben como máximo?',
      'Se embalan dados cúbicos de {k*10} mm de arista. El espacio disponible mide {l} cm por {w} cm por {h} cm. Si las caras de los dados han de quedar paralelas a las paredes, ¿cuántos dados caben en el embalaje?',
      ({ k, l, w, h }) => Math.floor(l / k) * Math.floor(w / k) * Math.floor(h / k),
      ({ a, b, c, k }) => {
        const l = a * k + 1,
          w = b * k + 1,
          h = c * k + 1;
        return [
          { k, l, w, h },
          a * b * c,
          `En una fila caben ${a} cubos de ${k} cm. Hay ${b} filas por capa y ${c} capas. El total es ${a} × ${b} × ${c} = ${a * b * c} cubos.`,
          [
            [
              Math.floor((l * w * h) / k ** 3),
              'Agrupa el volumen sobrante de distintas franjas como si fuera espacio contiguo.',
            ],
            [a * b, 'Cuenta una sola capa.'],
            [(a + 1) * (b + 1) * (c + 1), 'Redondea hacia arriba la cantidad de cubos en cada dirección.'],
          ],
        ];
      },
    ),
    trasvasije: task(
      'conservar el volumen entre dos recipientes de diferentes bases',
      'Se pasa toda el agua de un depósito prismático de base horizontal de {u} cm² a otro vacío de base horizontal de {v} cm². Ambos tienen paredes verticales. En el primero el agua alcanzaba {h} cm. ¿A cuántos centímetros llega en el segundo, si cabe toda?',
      'Un líquido forma una columna de {h*10} milímetros sobre un fondo de {u} centímetros cuadrados. Se vierte sin pérdidas en un recipiente vacío de fondo de {v} centímetros cuadrados. Ambas secciones son constantes y ambos fondos, horizontales. ¿Qué profundidad en centímetros tendrá allí?',
      ({ u, v, h }) => (u * h) / v,
      ({ a, b, c, k }) => [
        { u: a * b, v: a * b * k, h: c * k },
        c,
        `La segunda base tiene ${k} veces el área de la primera. Con el mismo volumen, la altura pasa de ${c * k} cm a ${c * k} ÷ ${k} = ${c} cm.`,
        [
          [c * k, 'Mantiene la altura original.'],
          [c * k * k, 'Aumenta la altura en la misma proporción que la base.'],
          [a * b * c * k, 'Entrega el volumen transferido.'],
        ],
      ],
    ),
  },
);

const positions = family(
  {
    familyId: 'm1-posiciones',
    eje: 'probabilidad_y_estadistica',
    habilidad: 'representar',
    content: 'Medidas de posición',
    unit: 'Cuartiles y percentiles',
    cognitiveDemand: 'Interpretar posiciones y distancias en una distribución ordenada.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => ({ a: rng.int(4, 12), b: rng.int(2, 5), c: rng.int(6, 10) }),
  {
    cuartil: task(
      'ordenar observaciones y tomar la mediana de la mitad inferior',
      'Se registraron ocho tiempos en minutos: {f}, {a}, {d}, {h}, {b}, {g}, {c} y {e}. Si el primer cuartil se define como la mediana de los cuatro tiempos menores, ¿cuál es su valor en minutos?',
      'Una carrera corta dejó los tiempos {a}, {h}, {c}, {e}, {d}, {b}, {g} y {f} minutos. Se ordenan y se separan en dos mitades iguales. ¿Cuál es la mediana en minutos del grupo más rápido?',
      (values) => {
        const sorted = Object.values(values).sort((x, y) => x - y);
        return (sorted[1] + sorted[2]) / 2;
      },
      ({ a, b }) => {
        const step = 2 * b;
        return [
          {
            a,
            b: a + step,
            c: a + 2 * step,
            d: a + 3 * step,
            e: a + 4 * step,
            f: a + 5 * step,
            g: a + 6 * step,
            h: a + 7 * step,
          },
          a + 3 * b,
          `Los cuatro menores son ${a}, ${a + step}, ${a + 2 * step} y ${a + 3 * step}. Los dos centrales de esa mitad promedian ${a + 3 * b} minutos.`,
          [
            [a + step, 'Toma solo el segundo dato ordenado.'],
            [a + 7 * b, 'Calcula la mediana del conjunto completo.'],
            [a + 11 * b, 'Calcula la mediana de la mitad superior.'],
          ],
        ];
      },
    ),
    amplitud: task(
      'leer las posiciones que delimitan la mitad central',
      'Un resumen de distancias, en metros, informa mínimo {l}, primer cuartil {q}, mediana {m}, tercer cuartil {u} y máximo {h}. ¿Cuántos metros mide el intervalo entre los cuartiles primero y tercero?',
      'Un diagrama de caja muestra distancias en centímetros. Los bigotes llegan a {l*100} y {h*100}, la caja va de {q*100} a {u*100} y la mediana se sitúa en {m*100}. ¿Cuál es el ancho de la caja expresado en metros?',
      ({ q, u }) => u - q,
      ({ a, b, c }) => [
        { l: a, q: a + b, m: a + b + c, u: a + b + c + 2 * b, h: a + b + c + 2 * b + 1 },
        c + 2 * b,
        `El intervalo entre cuartiles mide ${a + b + c + 2 * b} − ${a + b} = ${c + 2 * b} m.`,
        [
          [c + 3 * b + 1, 'Usa el máximo y el mínimo.'],
          [c, 'Calcula la distancia del primer cuartil a la mediana.'],
          [2 * b, 'Calcula la distancia de la mediana al tercer cuartil.'],
        ],
      ],
    ),
    faltante: task(
      'recuperar un cuartil desde el ancho central y el extremo superior',
      'En una medición de longitudes, el tercer cuartil vale {u} cm y el rango intercuartílico es de {w} cm. ¿Cuál es el primer cuartil en centímetros?',
      'El borde derecho de una caja en un gráfico de longitudes corresponde a {u} cm y la caja abarca {w*10} milímetros. ¿En qué valor en centímetros está su borde izquierdo, que representa el primer cuartil?',
      ({ u, w }) => u - w,
      ({ a, b, c }) => [
        { u: a + b + c, w: b + c },
        a,
        `El rango es la diferencia entre ambos cuartiles. Por ello el inferior vale ${a + b + c} − ${b + c} = ${a} cm.`,
        [
          [a + 2 * (b + c), 'Suma el rango al cuartil superior.'],
          [b + c, 'Repite el rango.'],
          [a + b + c, 'Repite el extremo superior.'],
        ],
      ],
    ),
    percentil: task(
      'localizar un percentil entre frecuencias acumuladas',
      'En una escala de desempeño, {a} personas obtuvieron 1 punto, {b} personas obtuvieron 2 puntos y {c} personas obtuvieron 3 puntos. El percentil 75 es el dato en la posición que resulta de multiplicar el total por 0,75 y redondear hacia arriba, ordenando de menor a mayor. ¿Cuántos puntos corresponden a ese percentil?',
      'En una evaluación, {a} estudiantes lograron un punto, {b} lograron dos y {c} lograron tres. En la lista ordenada de menor a mayor puntaje se busca la primera posición que alcanza al menos tres cuartos del total. ¿Qué puntaje tiene la persona en esa posición?',
      ({ a, b, c }) => {
        const rank = Math.ceil((3 * (a + b + c)) / 4);
        return rank <= a ? 1 : rank <= a + b ? 2 : 3;
      },
      ({ a, b, c }) => {
        const total = 4 * (a + c),
          rank = 3 * (a + c),
          first = b;
        const inMiddle = a % 2 === 0;
        const middle = rank - first + (inMiddle ? 1 : -1);
        const score = inMiddle ? 2 : 3;
        return [
          { a: first, b: middle, c: total - first - middle },
          score,
          `Hay ${total} personas y se busca la posición ${rank}. Las primeras ${first} obtuvieron un punto y hasta la posición ${first + middle} se obtuvieron a lo sumo dos. La posición solicitada corresponde a ${score} puntos.`,
          [
            [1, 'Elige el menor puntaje sin acumular las frecuencias.'],
            [inMiddle ? 3 : 2, 'Ubica el percentil al otro lado del límite entre las dos categorías superiores.'],
            [rank, 'Entrega la posición en lugar de los puntos.'],
          ],
        ];
      },
    ),
    comparacion: task(
      'calcular y comparar dos rangos intercuartílicos',
      'Los cuartiles primero y tercero de los tiempos del turno de mañana son {a} y {b} minutos. En el de tarde son {c} y {d} minutos. ¿Por cuántos minutos supera el rango intercuartílico de la tarde al de la mañana?',
      'En una estación, la caja de los tiempos matinales se extiende de {a} a {b} minutos y la vespertina de {c} a {d} minutos. Sus bordes representan los cuartiles inferior y superior. ¿Qué diferencia en minutos hay al restar el ancho matinal del vespertino?',
      ({ a, b, c, d }) => d - c - (b - a),
      ({ a, b, c }) => [
        { a, b: a + c, c: a + b, d: a + b + c + 2 * b },
        2 * b,
        `La amplitud de mañana es ${c} minutos y la de tarde ${c + 2 * b}. La diferencia es ${2 * b} minutos.`,
        [
          [c + 2 * b, 'Entrega el rango de la tarde.'],
          [c, 'Entrega el rango de la mañana.'],
          [3 * b, 'Compara solo los terceros cuartiles.'],
          [b, 'Compara solo los primeros cuartiles.'],
        ],
      ],
    ),
  },
);

const lotteries = family(
  {
    familyId: 'm1-sorteos',
    eje: 'probabilidad_y_estadistica',
    habilidad: 'resolver_problemas',
    content: 'Reglas de las probabilidades',
    unit: 'Probabilidades en espacios equiprobables',
    cognitiveDemand: 'Contar casos y combinar eventos con sus probabilidades exactas.',
    representations: ['verbal', 'numérica'],
    dificultad: 3,
  },
  (rng) => ({ a: rng.int(2, 8), b: rng.int(2, 7), k: rng.int(2, 5) }),
  {
    opuesto: task(
      'convertir el evento complementario en porcentaje',
      'Una tómbola contiene 20 fichas idénticas al tacto. De ellas, {a} tienen una estrella y las demás tienen una luna. Se extrae una ficha al azar. ¿Cuál es la probabilidad, expresada como porcentaje, de sacar una luna?',
      'Hay dos bandejas de diez fichas cada una. En total, {a} llevan estrella y todas las otras, luna. Se juntan y se elige una de las veinte con igual probabilidad. ¿Qué porcentaje de probabilidad corresponde a la luna?',
      ({ a }) => (a <= 20 ? 100 - 5 * a : NaN),
      ({ a }) => [
        { a },
        100 - 5 * a,
        `Hay ${20 - a} lunas entre 20 fichas. La fracción ${20 - a}/20 equivale a ${100 - 5 * a} %.`,
        [
          [5 * a, 'Calcula la probabilidad de estrella.'],
          [20 - a, 'Entrega el recuento de lunas.'],
          [a, 'Entrega el recuento de estrellas.'],
        ],
      ],
    ),
    union: task(
      'sumar casos disjuntos y normalizar por el total',
      'Un dispensador elige al azar una de 50 tarjetas. Hay {a} con una ola, {b} con una nube y el resto con un sol. Cada tarjeta lleva un solo símbolo. ¿Cuál es, en porcentaje, la probabilidad de que salga una ola o una nube?',
      'Para premiar a visitantes se mezclan cinco mazos de diez tarjetas cada uno. Cada tarjeta muestra un único símbolo. Del conjunto, {a} tarjetas muestran una ola y {b} una nube. Las demás muestran un sol. Si cada tarjeta es equiprobable, ¿qué porcentaje de probabilidad tiene sacar una premiada cuando se premian olas y nubes?',
      ({ a, b }) => (a + b <= 50 ? 2 * (a + b) : NaN),
      ({ a, b, k }) => [
        { a, b: b + k },
        2 * (a + b + k),
        `Los dos grupos no se solapan y reúnen ${a + b + k} tarjetas. Sobre 50, esto representa ${2 * (a + b + k)} %.`,
        [
          [a + b + k, 'Entrega los casos favorables.'],
          [2 * a, 'Considera solo las olas.'],
          [100 - 2 * (a + b + k), 'Calcula la probabilidad del sol.'],
        ],
      ],
    ),
    independencia: task(
      'multiplicar las probabilidades de dos sorteos independientes',
      'Una máquina elige una de diez luces con igual probabilidad y {a} de ellas son verdes. De manera independiente, otra máquina elige una de diez señales equiprobables y {b} son agudas. ¿Qué porcentaje de probabilidad hay de obtener a la vez luz verde y señal aguda?',
      'Dos ruletas independientes tienen diez sectores equiprobables cada una. La primera cuenta con {a} sectores que encienden una luz verde y la segunda con {b} sectores que activan una señal aguda. ¿En qué porcentaje de las parejas de sectores se cumplen ambas condiciones?',
      ({ a, b }) => (a <= 10 && b <= 10 ? a * b : NaN),
      ({ a, b }) => [
        { a, b },
        a * b,
        `Cada uno de los 100 pares de resultados tiene la misma probabilidad. Hay ${a} × ${b} = ${a * b} pares favorables, es decir, ${a * b} %.`,
        [
          [10 * a, 'Considera solo la luz.'],
          [10 * b, 'Considera solo la señal.'],
          [a + b, 'Suma los recuentos en vez de formar pares.'],
          [100 - a * b, 'Calcula el complemento del evento conjunto.'],
        ],
      ],
    ),
    recuento: task(
      'reconstruir el tamaño del espacio muestral',
      'En una caja de papeletas equiprobables, {a} llevan la letra M. La probabilidad de obtener M es exactamente el {p} %. ¿Cuántas papeletas hay en total?',
      'Una tómbola elige papeletas con iguales posibilidades. En el informe se indica que M sale {p} veces por cada cien extracciones en términos de probabilidad. Si existen {a} papeletas M, ¿cuál es el tamaño de la colección completa?',
      ({ a, p }) => (p <= 100 ? (a * 100) / p : NaN),
      ({ a, k }) => [
        { a: a * k, p: 5 * a },
        20 * k,
        `La fracción ${a * k}/total debe ser ${5 * a}/100. Entonces el total es ${a * k} × 100 ÷ ${5 * a} = ${20 * k}.`,
        [
          [a * k, 'Da solo las papeletas favorables.'],
          [(20 - a) * k, 'Entrega el recuento de las demás papeletas.'],
          [5 * a, 'Confunde porcentaje con tamaño total.'],
          [100 * k, 'Supone una papeleta por cada punto porcentual antes de escalar.'],
        ],
      ],
    ),
    modificacion: task(
      'determinar cuántos casos añadir para alcanzar una probabilidad',
      'Una bolsa contiene {a} bolas blancas y {b} negras. Se agregarán solamente bolas blancas, todas igualmente probables al extraer una al azar. ¿Cuántas bolas se deben agregar para que la probabilidad de obtener una blanca sea exactamente la mitad?',
      'Un sorteo usa {a} bolas blancas y {b} negras. Solo se pueden añadir blancas. ¿Cuántas hay que incorporar para que apostar por cualquiera de los dos colores ofrezca la misma probabilidad de ganar al extraer una bola al azar?',
      ({ a, b }) => (b >= a ? b - a : NaN),
      ({ a, b, k }) => [
        { a, b: a + b + k },
        b + k,
        `Para que la probabilidad sea un medio, ambos colores deben quedar en igual cantidad. Faltan ${a + b + k} − ${a} = ${b + k} bolas blancas.`,
        [
          [a + b + k, 'Da la cantidad final de blancas.'],
          [2 * a + b + k, 'Entrega el total inicial de bolas.'],
          [2 * (b + k), 'Duplica la diferencia entre colores.'],
        ],
      ],
    ),
  },
);

export const families = [
  levels,
  rebates,
  powers,
  sharing,
  affine,
  balances,
  triangles,
  boxes,
  positions,
  lotteries,
];
