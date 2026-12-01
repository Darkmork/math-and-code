// Integer and reduced-fraction alternatives keep all fifty questions exact.
function fraction(numerator, denominator) {
  if (![numerator, denominator].every(Number.isSafeInteger) || denominator === 0) return undefined;
  let a = Math.abs(numerator);
  let b = Math.abs(denominator);
  while (b) [a, b] = [b, a % b];
  const n = numerator / a * Math.sign(denominator);
  const d = Math.abs(denominator) / a;
  return d === 1 ? String(n) : n + '/' + d;
}

function parseAnswer(text) {
  if (typeof text !== 'string' || !/^-?\d{1,10}(?:\/[1-9]\d{0,9})?$/u.test(text)) return;
  const [n, d = 1] = text.split('/');
  return fraction(Number(n), Number(d));
}

function candidate(values, answer, resolution, ...errors) {
  return { values, answer, resolution, errors };
}

// A "#" captures one integer in the exact published sentence. Updating the
// wording updates the grammar, while the proof below still reads only visible data.
function variant(mode, structure, template, draw, derive) {
  const quote = part => Array.from(part, char => '\\^$.*+?()[]{}|'.includes(char) ? '\\' + char : char).join('');
  const pattern = new RegExp('^' + template.split('#').map(quote).join('(-?\\d{1,6})') + '$', 'u');
  return { mode, structure, template, pattern, draw, derive };
}

function defineFamily(metadata, variants) {
  return {
    version: 1, prueba: 'M2', representations: ['verbal', 'numérica'], ...metadata,
    modes: variants.map(v => v.mode),
    generate(mode, rng) {
      const v = variants.find(entry => entry.mode === mode);
      if (!v) return { rejected: true, reason: 'Modo desconocido' };
      const k = rng.int(2, 5);
      const j = rng.int(2, 4);
      const { values, answer, resolution, errors } = v.draw(k, j);
      let index = 0;
      const stem = v.template.replaceAll('#', () => String(values[index++]));
      const distractors = errors.map(([value, errorId, rationale]) => ({ text: String(value), errorId, rationale }));
      const alternatives = [String(answer), ...distractors.map(d => d.text)].map(parseAnswer);
      if (index !== values.length || alternatives.includes(undefined) || new Set(alternatives).size !== 4) {
        return { rejected: true, reason: 'Parámetros con alternativas equivalentes o fuera del dominio' };
      }
      return { params: { k, j }, stem, answer: String(answer), resolution, distractors, structure: v.structure };
    },
    verifyVisible({ stem, data, options }) {
      const unknown = { decision: 'undetermined', derivedKeys: [], evidence: 'El contenido visible excede la gramática de esta familia.' };
      if (typeof stem !== 'string' || (data !== undefined && data !== '')) return unknown;
      const v = variants.find(entry => entry.pattern.test(stem));
      if (!v || !Array.isArray(options) || options.length !== 4) return unknown;
      const values = v.pattern.exec(stem).slice(1).map(Number);
      if (values.some(value => value <= 0)) return unknown;
      const expected = parseAnswer(String(v.derive(...values)));
      const normalized = options.map(option => parseAnswer(option?.text));
      if (expected === undefined || normalized.includes(undefined)) return unknown;
      const derivedKeys = options.filter((_, index) => normalized[index] === expected).map(option => option.key);
      const validKeys = Array.from('ABCD').every(key => options.some(option => option.key === key));
      return {
        decision: validKeys && derivedKeys.length === 1 && new Set(normalized).size === 4 ? 'proved' : 'invalid',
        derivedKeys, evidence: 'Resultado exacto reconstruido desde el enunciado: ' + expected + '.',
      };
    },
  };
}

const finance = defineFamily({
  familyId: 'm2-movimientos-de-saldo', eje: 'numeros', habilidad: 'modelar', dificultad: 3,
  unit: 'Factores de variación de un saldo', content: 'matemática financiera',
  cognitiveDemand: 'Traducir movimientos sucesivos a factores y reconstruir la cantidad solicitada.',
}, [
  variant('saldo-anterior', 'Invertir una retención porcentual sobre el importe bruto',
    'Por cada 100 pesos de una liquidación se retienen 20 pesos. Una ilustradora recibió # pesos líquidos. ¿A cuántos pesos ascendía la liquidación antes de la retención?',
    k => {
      const gross = 5000 * k, net = gross * 4 / 5;
      return candidate([net], gross, 'El abono corresponde a cuatro quintos del importe bruto. Al multiplicarlo por 5/4 se obtienen ' + gross + ' pesos.',
        [net * 6 / 5, 'recargo-sobre-neto', 'Agrega el 20 % del abono líquido.'],
        [net * 4 / 5, 'repite-retencion', 'Descuenta el 20 % una segunda vez.'],
        [net * 5, 'confunde-parte', 'Interpreta el líquido como la quinta parte retenida.']);
    }, net => fraction(net * 100, 80)),
  variant('cargo-fijo', 'Aislar el cargo fijo después de una comisión proporcional',
    'Una feria procesó ventas por # pesos. El servicio de pago restó el 10 % de las ventas y luego un cargo fijo. La feria recibió # pesos. ¿De cuántos pesos fue el cargo fijo?',
    (k, j) => {
      const sales = 10000 * k, fee = 100 * j, net = 9 * sales / 10 - fee;
      return candidate([sales, net], fee, 'Después de la comisión quedan ' + (sales * 9 / 10) + ' pesos. La diferencia con el depósito es el cargo fijo.',
        [sales - net, 'suma-cargos', 'Atribuye ambas deducciones al cargo fijo.'],
        [sales / 10, 'solo-comision', 'Calcula únicamente la comisión porcentual.'],
        [fraction(sales - net, 10), 'tasa-sobre-diferencia', 'Toma el 10 % de la diferencia total.']);
    }, (sales, net) => 9 * sales >= 10 * net ? fraction(9 * sales - 10 * net, 10) : undefined),
  variant('interes-compuesto', 'Capitalizar dos intereses sucesivos',
    'Se depositan # pesos en una cuenta que abona un 10 % de interés anual sobre el saldo al inicio de cada año. Sin otros movimientos, ¿cuántos pesos hay justo después del segundo abono?',
    k => {
      const capital = 10000 * k;
      return candidate([capital], capital * 121 / 100, 'El primer abono lleva el saldo a ' + capital * 11 / 10 + ' pesos. El segundo multiplica ese saldo por 11/10.',
        [capital * 12 / 10, 'interes-simple', 'Calcula los dos intereses sobre el capital inicial.'],
        [capital * 11 / 10, 'un-solo-abono', 'Considera un solo año.'],
        [capital * 21 / 100, 'solo-intereses', 'Entrega solo los intereses acumulados.']);
    }, capital => fraction(capital * 11 * 11, 100)),
  variant('descuento-equivalente', 'Obtener la tasa equivalente de dos rebajas',
    'Un comercio reduce primero el precio de un producto en un 20 % y luego rebaja en un # % el precio ya reducido. ¿Qué porcentaje único del precio original se descontó en total?',
    k => {
      const rate = 5 * k, total = 20 + 4 * rate / 5;
      return candidate([rate], total, 'De cada 100 pesos quedan 80 después de la primera rebaja. La segunda descuenta ' + 4 * rate / 5 + ' pesos de esos 80.',
        [20 + rate, 'suma-tasas', 'Aplica ambas tasas al precio original.'],
        [100 - total, 'saldo-porcentual', 'Entrega el porcentaje pagado.'],
        [rate / 5, 'multiplica-tasas', 'Multiplica directamente las fracciones descontadas.']);
    }, rate => rate <= 100 ? fraction(10000 - 80 * (100 - rate), 100) : undefined),
  variant('tasa-restitucion', 'Calcular la tasa de recuperación sobre una base disminuida',
    'Una cooperativa disponía de # pesos. Tras pagar materiales le quedan # pesos. ¿Qué porcentaje del saldo actual debe añadir para volver al monto anterior?',
    (k, j) => {
      const net = 10000 * k, rate = 10 * j, difference = net * rate / 100, capital = net + difference;
      return candidate([capital, net], rate, 'La diferencia es ' + difference + ' pesos. Dividirla por el saldo actual y multiplicar por 100 da ' + rate + ' %.',
        [fraction(100 * difference, capital), 'base-inicial', 'Divide la diferencia por el monto anterior.'],
        [fraction(100 * net, capital), 'porcion-restante', 'Calcula cuánto queda como porcentaje del saldo inicial.'],
        [100 + rate, 'indice-total', 'Incluye en el porcentaje los fondos ya disponibles.']);
    }, (capital, net) => capital >= net ? fraction(100 * (capital - net), net) : undefined),
]);

function exactLog(base, value) {
  if (base < 2 || value < 1) return;
  let power = 1, exponent = 0;
  while (power < value) { power *= base; exponent++; }
  if (power === value) return exponent;
}

const logarithms = defineFamily({
  familyId: 'm2-escalas-logaritmicas', eje: 'numeros', habilidad: 'resolver_problemas', dificultad: 3,
  unit: 'Relación entre potencias y logaritmos', content: 'logaritmos',
  cognitiveDemand: 'Usar las propiedades de los logaritmos para recuperar exponentes, bases o argumentos.',
}, [
  variant('producto', 'Reducir una suma de logaritmos con la misma base',
    'En una planilla se suman el logaritmo en base 2 de # y el logaritmo en base 2 de #. ¿Qué valor entrega la suma?',
    (k, j) => candidate([2 ** (k + 2), 2 ** j], k + 2 + j, 'Los argumentos son potencias de 2 con exponentes ' + (k + 2) + ' y ' + j + '. Se suman ambos exponentes.',
      [(k + 2) * j, 'producto-exponentes', 'Multiplica los exponentes.'],
      [k + 2 - j, 'aplica-cociente', 'Resta el segundo exponente.'],
      [k + 2, 'omite-segundo', 'Evalúa solo el primer logaritmo.']),
    (a, b) => exactLog(2, a * b)),
  variant('base-desconocida', 'Invertir la definición para hallar la base positiva',
    'El logaritmo de # en una base b mayor que 1 vale 3. ¿Cuál es el valor de b?',
    k => candidate([k ** 3], k, 'La base satisface b³ = ' + k ** 3 + '. Su raíz cúbica es ' + k + '.',
      [k ** 2, 'cuadrado', 'Recupera el cuadrado de la base.'],
      [k ** 3, 'argumento', 'Confunde la base con el argumento.'],
      [3 * k, 'triplica-raiz', 'Multiplica la raíz por el exponente.']),
    value => { const root = Math.round(Math.cbrt(value)); if (root > 1 && root ** 3 === value) return root; }),
  variant('argumento-recorrido', 'Recuperar un argumento tras un desplazamiento logarítmico',
    'En una escala que asigna a cada cantidad positiva x su logaritmo en base 3, la marca inicial corresponde a # unidades. Si la lectura aumenta en 2, ¿a cuántas unidades corresponde la nueva marca?',
    k => candidate([3 ** k], 3 ** (k + 2), 'Una unidad de la escala triplica la cantidad. Dos unidades la multiplican por 9.',
      [3 ** k + 2, 'incremento-lineal', 'Suma dos a la cantidad.'],
      [3 ** (k + 1), 'un-salto', 'Cuenta solo una unidad de la escala.'],
      [2 * 3 ** k, 'duplica', 'Duplica la cantidad por el aumento de dos marcas.']),
    value => value > 0 ? value * 9 : undefined),
  variant('exponente-negativo', 'Determinar el logaritmo de un recíproco',
    '¿Qué exponente real debe llevar la base # para obtener la fracción 1/#?',
    (k, j) => candidate([k, k ** (j + 1)], -(j + 1), 'El denominador es la base elevada a ' + (j + 1) + '. El recíproco cambia el signo del exponente.',
      [j + 1, 'olvida-reciproco', 'Usa el exponente del denominador.'],
      [fraction(1, j + 1), 'invierte-exponente', 'Toma el recíproco del exponente positivo.'],
      [fraction(-1, j + 1), 'raiz-inversa', 'Confunde el recíproco con una raíz del recíproco.']),
    (b, denominator) => -exactLog(b, denominator)),
  variant('cambio-de-base', 'Comparar potencias mediante cambio de base',
    'Para calcular el logaritmo en base # de #, se escriben ambos números como potencias de 2. ¿Qué valor exacto se obtiene?',
    (k, j) => {
      const a = k + j + 1, b = j;
      return candidate([2 ** b, 2 ** a], fraction(a, b), 'Si x es el logaritmo pedido, entonces 2 elevado a ' + b + 'x es 2 elevado a ' + a + '. Se igualan los exponentes.',
        [fraction(b, a), 'invierte-cambio', 'Invierte el cociente de exponentes.'],
        [a - b, 'resta-exponentes', 'Calcula el exponente del cociente de los argumentos.'],
        [a + b, 'suma-exponentes', 'Calcula el exponente del producto de los argumentos.']);
    }, (b, value) => fraction(exactLog(2, value), exactLog(2, b))),
]);

const growth = defineFamily({
  familyId: 'm2-actualizacion-exponencial', eje: 'algebra_y_funciones', habilidad: 'modelar', dificultad: 4,
  unit: 'Actualizaciones discretas', content: 'funciones potencia, exponencial y logarítmica',
  cognitiveDemand: 'Vincular razones multiplicativas, intervalos discretos y niveles observados.',
}, [
  variant('umbral-estricto', 'Encontrar el primer cruce estricto en tiempo discreto',
    'Un tablero parte con # puntos y duplica su puntaje al término de cada intervalo de # minutos. Entre actualizaciones el puntaje se mantiene. ¿Cuántos minutos transcurren hasta que el puntaje supera por primera vez los # puntos?',
    (k, j) => {
      const period = j + 2, threshold = 5 * k * 2 ** j;
      return candidate([5 * k, period, threshold], (j + 1) * period, 'Tras ' + j + ' intervalos el tablero iguala el umbral. Lo supera al terminar el intervalo siguiente.',
        [j * period, 'igualdad-incluida', 'Cuenta la igualdad como superación.'],
        [j + 1, 'cuenta-intervalos', 'Entrega intervalos en lugar de minutos.'],
        [(j + 2) * period, 'espera-adicional', 'Añade otro intervalo después del primer cruce.']);
    }, (initial, period, threshold) => {
      if (initial <= 0 || period <= 0 || threshold < 0) return;
      let time = 0;
      for (let level = initial; level <= threshold; level *= 2) time += period;
      return time;
    }),
  variant('factor', 'Inferir una razón por dos actualizaciones observadas',
    'Un archivo se expande al aplicar repetidamente la misma regla multiplicativa. Antes de aplicarla ocupa # bloques y después de aplicarla dos veces ocupa # bloques. ¿Por qué factor positivo se multiplica su tamaño en cada aplicación?',
    (k, j) => candidate([10 * j, 10 * j * k ** 2], k, 'El cociente entre tamaños da el cuadrado del factor. Su raíz positiva es ' + k + '.',
      [k ** 2, 'factor-total', 'Entrega el factor de dos aplicaciones.'],
      [fraction(k ** 2, 2), 'parte-factor', 'Divide el factor acumulado por dos.'],
      [fraction(1, k), 'factor-inverso', 'Invierte el factor de expansión.']),
    (initial, final) => { const q = Math.round(Math.sqrt(final / initial)); if (initial > 0 && q > 0 && initial * q ** 2 === final) return q; }),
  variant('retroceder', 'Reconstruir el valor inicial de una reducción periódica',
    'Al cerrar cada ronda de un juego se conserva la mitad de las fichas del fondo común. Tras # rondas quedan # fichas. ¿Con cuántas fichas comenzó el juego?',
    (k, j) => candidate([j, 8 * k], 8 * k * 2 ** j, 'Para deshacer cada ronda se duplica la cantidad. Se duplica el saldo final ' + j + ' veces.',
      [fraction(8 * k, 2 ** j), 'reduce-otra-vez', 'Aplica las reducciones al saldo final.'],
      [16 * k, 'una-ronda', 'Deshace una sola reducción.'],
      [8 * k * (2 ** j - 1), 'solo-perdidas', 'Entrega la cantidad total retirada.']),
    (rounds, final) => rounds >= 0 && rounds <= 24 && final >= 0 ? final * 2 ** rounds : undefined),
  variant('nivel-fijo', 'Distinguir componente constante y componente que se duplica',
    'El total que muestra un marcador es la suma de una parte fija y una parte que se duplica en cada turno. En dos turnos consecutivos el total pasa de # a # unidades. ¿Cuántas unidades aporta la parte fija?',
    (k, j) => {
      const fixed = 5 * k, variable = 11 * j;
      return candidate([fixed + variable, fixed + 2 * variable], fixed, 'La diferencia entre lecturas equivale a la parte variable inicial. Se resta esa diferencia de la primera lectura.',
        [variable, 'parte-variable', 'Entrega la parte variable inicial.'],
        [2 * variable, 'variable-final', 'Entrega la parte variable en el segundo turno.'],
        [fraction(fixed + 2 * variable, 2), 'divide-total', 'Divide por dos la lectura final completa.']);
    }, (a, b) => a > 0 && b > a && b < 2 * a ? 2 * a - b : undefined),
  variant('intervalo', 'Inferir el tiempo entre saltos de una evolución exponencial',
    'Una animación empieza con # teselas y triplica su cantidad a intervalos regulares. A los # segundos termina una actualización y se cuentan # teselas. ¿Cuántos segundos dura cada intervalo?',
    (k, j) => {
      const initial = 2 * k, period = k + 5;
      return candidate([initial, j * period, initial * 3 ** j], period, 'La razón entre cantidades es 3 elevado a ' + j + '. Se divide el tiempo observado por ese número de actualizaciones.',
        [j, 'numero-saltos', 'Entrega la cantidad de actualizaciones.'],
        [j * period, 'tiempo-total', 'Entrega la duración de toda la animación.'],
        [fraction(j * period, 3 ** j), 'divide-por-crecimiento', 'Divide el tiempo por la razón de crecimiento total.']);
    }, (initial, time, final) => initial > 0 && time > 0 ? fraction(time, exactLog(3, final / initial)) : undefined),
]);

const waves = defineFamily({
  familyId: 'm2-ciclo-de-una-senal', eje: 'algebra_y_funciones', habilidad: 'representar', dificultad: 3,
  unit: 'Lecturas de una señal sinusoidal', content: 'funciones seno y coseno',
  cognitiveDemand: 'Traducir rasgos de la oscilación a parámetros o lecturas de una señal.',
}, [
  variant('amplitud', 'Recuperar amplitud de dos extremos',
    'La posición de un carro oscila según una función seno. Su posición mínima es # cm y su posición máxima es # cm. ¿Cuál es la amplitud de esta oscilación, en centímetros?',
    (k, j) => {
      const min = 10 * k, amp = j + 2;
      return candidate([min, min + 2 * amp], amp, 'La separación entre extremos es ' + 2 * amp + ' cm. La amplitud es la mitad.',
        [2 * amp, 'recorrido-completo', 'Usa la distancia entre extremos.'],
        [min + amp, 'eje-medio', 'Calcula el nivel medio.'],
        [min + 2 * amp, 'extremo-superior', 'Identifica la amplitud con el máximo.']);
    }, (low, high) => high > low ? fraction(high - low, 2) : undefined),
  variant('periodo', 'Deducir período de un mínimo y el máximo siguiente',
    'Un sensor registra el mínimo de una señal sinusoidal en el segundo # y el máximo inmediatamente siguiente en el segundo #. ¿Cuál es el período de la señal, en segundos?',
    (k, j) => {
      const half = 4 * k, start = j;
      return candidate([start, start + half], 2 * half, 'Del mínimo al máximo siguiente transcurre medio período. Duplicar la diferencia de tiempos da el período.',
        [half, 'medio-ciclo', 'Entrega la duración de la subida.'],
        [start + half, 'instante-maximo', 'Usa el instante del máximo como duración.'],
        [half / 2, 'divide-en-dos', 'Vuelve a dividir el medio período por dos.']);
    }, (a, b) => b > a ? 2 * (b - a) : undefined),
  variant('cruce-central', 'Localizar el primer cruce descendente desde el máximo',
    'Una boya comienza en su altura máxima y describe un movimiento sinusoidal con un período de # segundos. ¿Cuántos segundos tarda en pasar por primera vez por la altura media?',
    k => candidate([8 * k], 2 * k, 'El tramo del máximo al nivel medio corresponde a un cuarto de ciclo.',
      [4 * k, 'hasta-minimo', 'Espera hasta el mínimo.'], [6 * k, 'cruce-ascendente', 'Selecciona el segundo cruce.'],
      [8 * k, 'ciclo-entero', 'Espera el regreso al máximo.']),
    period => period > 0 ? fraction(period, 4) : undefined),
  variant('nivel-medio', 'Encontrar la traslación vertical desde amplitud y mínimo',
    'La intensidad de una lámpara sigue el modelo d + A sen(t), con A positivo y t en radianes. El mínimo observado es # unidades y la amplitud es # unidades. ¿Qué valor tiene d?',
    (k, j) => candidate([10 * k, j], 10 * k + j, 'En el mínimo, el seno vale −1. Por ello d es la suma del mínimo y la amplitud.',
      [10 * k - j, 'resta-amplitud', 'Desplaza el mínimo hacia abajo.'],
      [10 * k + 2 * j, 'hasta-maximo', 'Calcula la intensidad máxima.'], [10 * k, 'sin-traslacion', 'Usa directamente el mínimo.']),
    (min, amplitude) => amplitude > 0 ? min + amplitude : undefined),
  variant('frecuencia-angular', 'Convertir el número de ciclos en coeficiente angular',
    'Un generador completa # oscilaciones en # segundos. Su salida sigue el modelo sen(cπt), con t en segundos, c positivo y el ángulo en radianes. ¿Qué valor tiene c?',
    (k, j) => {
      const period = 2 * j + 2;
      return candidate([k, k * period], fraction(2, period), 'Cada ciclo requiere un ángulo de 2π. En un segundo se completan 1/' + period + ' ciclos, de modo que c = 2/' + period + '.',
        [fraction(1, period), 'omite-dos', 'Usa π radianes por ciclo.'],
        [period / 2, 'invierte-coeficiente', 'Invierte el coeficiente angular.'], [period, 'periodo', 'Entrega la duración de un ciclo.']);
    }, (cycles, seconds) => cycles > 0 && seconds > 0 ? fraction(2 * cycles, seconds) : undefined),
]);

const systems = defineFamily({
  familyId: 'm2-compatibilidad-de-rectas', eje: 'algebra_y_funciones', habilidad: 'argumentar', dificultad: 4,
  unit: 'Compatibilidad de ecuaciones lineales', content: 'clasificación de soluciones de sistemas 2×2',
  cognitiveDemand: 'Contrastar proporcionalidad de coeficientes, términos independientes y testigos de consistencia.',
}, [
  variant('paralelas', 'Anular el determinante y descartar coincidencia por el término independiente',
    'Se consideran las ecuaciones x + #y = 1 y #x + ty = 0. ¿Para qué valor de t queda el sistema sin solución?',
    (k, j) => candidate([k, j], k * j, 'Al multiplicar la primera ecuación por ' + j + ', su lado izquierdo coincide con el segundo para t = ' + k * j + '. Los lados derechos difieren.',
      [k, 'iguala-y', 'Iguala directamente los coeficientes de y.'], [0, 'copia-termino', 'Copia el término independiente nulo.'],
      [-k * j, 'cambia-signo', 'Usa el opuesto del coeficiente proporcional.']),
    (b, m) => m !== 0 ? b * m : undefined),
  variant('coincidentes', 'Determinar el término independiente para identidad de rectas',
    'Un estudiante asegura que x + 2y = # y #x + #y = s tienen infinitas soluciones comunes. ¿Cuál debe ser el valor de s para que la afirmación sea cierta?',
    (k, j) => candidate([k + 3, j, 2 * j], (k + 3) * j, 'Ambos coeficientes de la segunda ecuación son ' + j + ' veces los de la primera. El término independiente debe seguir la misma proporción.',
      [k + 3, 'conserva-constante', 'Mantiene el primer término independiente.'],
      [2 * j * (k + 3), 'factor-equivocado', 'Usa el coeficiente completo de y como factor.'],
      [0, 'confunde-homogeneidad', 'Cree que la coincidencia requiere un término independiente nulo.']),
    (c, a, b) => a !== 0 && b === 2 * a ? a * c : undefined),
  variant('cuantos-parametros', 'Excluir el parámetro singular de un intervalo entero',
    'El parámetro t recorre todos los enteros desde 0 hasta #, inclusive. Para el sistema x + y = 1 y #x + ty = 2, ¿cuántos valores distintos de t producen una solución única?',
    (k, j) => {
      const top = 4 * k + j;
      return candidate([top, j], top, 'Hay ' + (top + 1) + ' enteros admisibles. El determinante t − ' + j + ' solo se anula una vez.',
        [top + 1, 'incluye-singular', 'Cuenta incluso el parámetro con determinante nulo.'],
        [top - 1, 'omite-cero', 'Omite el cero antes de excluir el parámetro singular.'],
        [1, 'cuenta-excluidos', 'Cuenta los parámetros singulares.']);
    }, (top, a) => top >= 0 ? top + 1 - Number(a >= 0 && a <= top) : undefined),
  variant('testigo-incompatible', 'Exhibir una contradicción por eliminación',
    'Se quiere demostrar que x + y = # y #x + #y = # son incompatibles. Al restar de la segunda ecuación el múltiplo de la primera que elimina x, se obtiene 0 = r. ¿Qué valor tiene r?',
    (k, j) => {
      const c = k + 4, diff = j + 1, d = j * c + diff;
      return candidate([c, j, j, d], diff, 'Se resta ' + j + ' veces la primera igualdad. Los términos de la izquierda se cancelan y en la derecha queda ' + d + ' − ' + j * c + '.',
        [-diff, 'invierte-resta', 'Resta las ecuaciones en el orden opuesto.'],
        [d - c, 'omite-factor', 'Resta el término independiente sin multiplicarlo.'],
        [0, 'cancela-derechas', 'Supone que los términos independientes también se cancelan.']);
    }, (c, a, b, d) => a === b && d !== a * c ? d - a * c : undefined),
  variant('testigo-comun', 'Validar la unicidad y reconstruir una coordenada del punto común',
    'Dos cotizaciones obedecen a y = #x + 1 e y = #x + #. Las pendientes difieren, por lo que hay un solo punto común. ¿Qué abscisa verifica simultáneamente las dos ecuaciones?',
    (k, j) => {
      const a = j + 3, b = j, d = 1 + 3 * k;
      return candidate([a, b, d], k, 'Igualando ambas expresiones de y se obtiene 3x = ' + (d - 1) + '. La abscisa es ' + k + '.',
        [d - 1, 'omite-pendientes', 'Calcula solo la diferencia de interceptos.'],
        [a * k + 1, 'coordenada-y', 'Entrega la ordenada del punto común.'], [-k, 'invierte-signo', 'Invierte solo una de las diferencias.']);
    }, (a, b, d) => fraction(d - 1, a - b)),
]);

const homothety = defineFamily({
  familyId: 'm2-homotecia-en-coordenadas', eje: 'geometria', habilidad: 'representar', dificultad: 3,
  unit: 'Razones dirigidas y escalas', content: 'homotecia',
  cognitiveDemand: 'Reconstruir elementos de una homotecia a partir de coordenadas, longitudes o áreas.',
}, [
  variant('imagen', 'Calcular la abscisa imagen con razón negativa y centro desplazado',
    'Una homotecia de centro (#, 0) y razón −2 transforma el punto (#, 0) en P. ¿Cuál es la abscisa de P?',
    (k, j) => {
      const c = 10 * k, p = c + j;
      return candidate([c, p], c - 2 * j, 'El desplazamiento desde el centro es ' + j + '. La imagen se ubica al otro lado, a distancia ' + 2 * j + ' del centro.',
        [-2 * p, 'centro-origen', 'Multiplica la abscisa por la razón sin desplazar el origen.'],
        [c + 2 * j, 'ignora-signo', 'Amplía en el sentido original.'], [-2 * j, 'omite-centro', 'Entrega el desplazamiento como coordenada.']);
    }, (c, p) => 3 * c - 2 * p),
  variant('preimagen', 'Invertir una reducción respecto de un centro conocido',
    'Una homotecia con centro de ordenada # y razón 1/3 lleva un punto Q a una imagen de ordenada #. ¿Cuál era la ordenada de Q?',
    (k, j) => {
      const c = 5 * k, image = c + j;
      return candidate([c, image], c + 3 * j, 'La diferencia con la ordenada del centro se triplica al invertir la reducción. Se suma el resultado al centro.',
        [3 * image, 'centro-cero', 'Triplica directamente la ordenada de la imagen.'],
        [fraction(3 * c + j, 3), 'repite-reduccion', 'Aplica otra vez la razón 1/3.'], [3 * j, 'solo-desplazamiento', 'Entrega la separación con el centro.']);
    }, (c, image) => 3 * image - 2 * c),
  variant('centro', 'Recuperar el centro fijo desde una correspondencia y razón',
    'Una ampliación de razón 2 envía el punto (#, 0) al punto (#, 0). ¿Cuál es la abscisa del centro de la homotecia?',
    (k, j) => {
      const c = k + 7, p = c + j;
      return candidate([p, c + 2 * j], c, 'Del punto original a su imagen se avanza ' + j + ' unidades. Retroceder esa distancia desde el punto original localiza el centro.',
        [j, 'distancia', 'Entrega la distancia entre el punto y su imagen.'], [p, 'centro-preimagen', 'Identifica el centro con el punto original.'],
        [fraction(2 * c + 3 * j, 2), 'punto-medio', 'Ubica el centro a mitad de camino entre ambos puntos.']);
    }, (p, image) => 2 * p - image),
  variant('razon-dirigida', 'Construir el cociente de posiciones relativas al centro',
    'Sobre un eje orientado, una homotecia tiene centro en #. El punto de coordenada # se transforma en el de coordenada #. ¿Cuál es la razón con signo de esta homotecia?',
    (k, j) => {
      const c = 6 * k, p = c + j, image = c - k * j;
      return candidate([c, p, image], -k, 'Los desplazamientos desde el centro tienen sentidos contrarios. Su cociente, imagen sobre original, es −' + k + '.',
        [k, 'valor-absoluto', 'Ignora el cambio de sentido.'], [fraction(-1, k), 'invierte-cociente', 'Divide el desplazamiento original por el de la imagen.'],
        [fraction(image, p), 'cociente-global', 'Divide las coordenadas medidas desde el origen.']);
    }, (c, p, image) => fraction(image - c, p - c)),
  variant('area-desde-lados', 'Convertir una razón de longitudes en una razón de áreas',
    'Una placa triangular de área # cm² se amplía por homotecia. Un lado de # cm pasa a medir # cm. ¿Cuál es el área de la placa ampliada, en cm²?',
    (k, j) => {
      const area = 8 * j, side = j + 1;
      return candidate([area, side, side * k], area * k ** 2, 'La razón entre lados es ' + k + '. La base y la altura se multiplican por esa razón, así que el área se multiplica por ' + k ** 2 + '.',
        [area * k, 'factor-lineal', 'Aplica al área el factor de longitudes.'], [area * k ** 3, 'factor-volumen', 'Eleva el factor al cubo.'],
        [fraction(area, k ** 2), 'area-inversa', 'Usa la reducción inversa.']);
    }, (area, side, image) => area > 0 && side > 0 && image > side ? fraction(area * image ** 2, side ** 2) : undefined),
]);

function exactRoot(square) {
  const root = Math.round(Math.sqrt(square));
  if (root >= 0 && root * root === square) return root;
}

const circle = defineFamily({
  familyId: 'm2-productos-en-circunferencia', eje: 'geometria', habilidad: 'resolver_problemas', dificultad: 4,
  unit: 'Cuerdas, secantes y tangentes', content: 'relaciones métricas en la circunferencia',
  cognitiveDemand: 'Identificar los segmentos pertinentes y resolver la relación métrica desde un punto.',
}, [
  variant('cuerdas', 'Despejar un tramo interior con el producto de cuerdas',
    'Dos cuerdas de una circunferencia se cortan dentro del círculo. El punto de corte divide una cuerda en tramos de # cm y # cm. Un tramo de la otra cuerda mide # cm. ¿Cuántos centímetros mide el tramo restante?',
    (k, j) => {
      const a = 3 * k, b = 2 * j, c = k;
      return candidate([a, b, c], 6 * j, 'Los productos de los dos tramos de cada cuerda coinciden. Se divide ' + (a * b) + ' por ' + c + '.',
        [a + b - c, 'suma-cuerdas', 'Iguala las longitudes totales de las cuerdas.'],
        [a * b, 'producto-sin-dividir', 'Entrega el producto de los segmentos.'],
        [fraction(a * c, b), 'cruza-parejas', 'Agrupa dos tramos de cuerdas distintas.']);
    }, (a, b, c) => Math.min(a, b, c) > 0 ? fraction(a * b, c) : undefined),
  variant('tangente', 'Tomar la raíz del producto exterior por secante completa',
    'Desde un punto exterior se trazan una tangente y una secante al mismo círculo. En la secante, la primera intersección está a # cm del punto exterior y la segunda a # cm de él. ¿Qué longitud tiene el segmento tangente, en centímetros?',
    (k, j) => {
      const near = k, far = k * (j + 1) ** 2, tangent = k * (j + 1);
      return candidate([near, far], tangent, 'El cuadrado de la tangente vale ' + near + ' × ' + far + '. La longitud es la raíz positiva de ese producto.',
        [far - near, 'tramo-interior', 'Entrega la longitud de la cuerda interior.'], [near * far, 'omite-raiz', 'Entrega el cuadrado de la tangente.'],
        [fraction(near + far, 2), 'media-aritmetica', 'Toma la media aritmética de las distancias.']);
    }, (a, b) => a > 0 && b > a ? exactRoot(a * b) : undefined),
  variant('tramo-interior', 'Restar el tramo exterior después de reconstruir la secante completa',
    'El segmento tangente desde P a una circunferencia mide # cm. Una secante desde P recorre # cm antes de entrar en el círculo. ¿Cuántos centímetros de esa secante quedan dentro del círculo?',
    (k, j) => {
      const tangent = k * (j + 1), outside = k, whole = k * (j + 1) ** 2;
      return candidate([tangent, outside], whole - outside, 'El producto del tramo exterior por la secante completa es el cuadrado de la tangente. La secante completa mide ' + whole + ' cm. Se resta el tramo exterior.',
        [whole, 'secante-completa', 'Omite descontar la parte exterior.'],
        [tangent - outside, 'resta-a-tangente', 'Resta la parte exterior a la tangente.'], [whole + outside, 'suma-exterior', 'Suma de nuevo la parte exterior.']);
    }, (t, a) => t > a && a > 0 ? fraction(t * t - a * a, a) : undefined),
  variant('radio', 'Relacionar radio y semicuerda por perpendicular desde el centro',
    'Una cuerda mide # cm. La distancia perpendicular desde el centro de la circunferencia hasta la cuerda es # cm. ¿Cuál es el radio de la circunferencia, en centímetros?',
    k => candidate([6 * k, 4 * k], 5 * k, 'La perpendicular desde el centro biseca la cuerda. Los catetos del triángulo rectángulo son ' + 3 * k + ' y ' + 4 * k + ' cm. El radio es su hipotenusa.',
      [7 * k, 'suma-catetos', 'Suma la semicuerda y la distancia al centro.'],
      [10 * k, 'diametro', 'Entrega el diámetro.'], [3 * k, 'semicuerda', 'Entrega la mitad de la cuerda.']),
    (chord, distance) => chord > 0 && distance >= 0 ? fraction(exactRoot(chord ** 2 + 4 * distance ** 2), 2) : undefined),
  variant('centro-a-cuerda', 'Recuperar la distancia al centro mediante diferencia de cuadrados',
    'Se corta un disco circular de radio # cm siguiendo una cuerda de # cm. ¿A qué distancia del centro, medida perpendicularmente en centímetros, se encuentra la línea del corte?',
    k => candidate([5 * k, 8 * k], 3 * k, 'La semicuerda mide ' + 4 * k + ' cm. Restar su cuadrado al cuadrado del radio da el cuadrado de la distancia.',
      [k, 'resta-lineal', 'Resta la semicuerda directamente del radio.'],
      [4 * k, 'semicuerda', 'Entrega la longitud de la semicuerda.'], [6 * k, 'doble-distancia', 'Duplica la distancia al centro.']),
    (r, chord) => r > 0 && chord > 0 && chord <= 2 * r ? fraction(exactRoot(4 * r ** 2 - chord ** 2), 2) : undefined),
]);

const dispersion = defineFamily({
  familyId: 'm2-dispersion-de-mediciones', eje: 'probabilidad_y_estadistica', habilidad: 'resolver_problemas', dificultad: 3,
  unit: 'Dispersión poblacional bajo transformaciones', content: 'dispersión',
  cognitiveDemand: 'Determinar qué diferencias respecto de la media conservan o modifican las transformaciones.',
}, [
  variant('varianza-transformada', 'Escalar la varianza por el cuadrado del cambio de unidad',
    'Un conjunto de lecturas tiene varianza poblacional #. Para calibrar el instrumento se reemplaza cada lectura x por #x + 1. ¿Cuál es la varianza poblacional de las lecturas calibradas?',
    (k, j) => candidate([k + 3, j], (k + 3) * j ** 2, 'El desplazamiento de una unidad también afecta a la media, así que desaparece en las desviaciones. Al elevarlas al cuadrado queda un factor ' + j ** 2 + '.',
      [(k + 3) * j, 'factor-lineal', 'Usa el factor de la desviación estándar.'],
      [(k + 3) * j ** 2 + 1, 'suma-desplazamiento', 'Traslada también la varianza.'],
      [k + 3, 'invariante-escala', 'Ignora el cambio de escala.']),
    (variance, scale) => variance >= 0 ? variance * scale ** 2 : undefined),
  variant('desviacion-original', 'Invertir un cambio de escala de signo negativo',
    'Los puntajes se recodifican mediante y = 100 − #x. La desviación estándar poblacional de los puntajes recodificados es #. ¿Cuál era la desviación estándar poblacional original?',
    (k, j) => candidate([j, k * j], k, 'Al reflejar y escalar los datos, las distancias a la media se multiplican por ' + j + '. Se divide la desviación observada por ese factor.',
      [k * j ** 2, 'escala-directa', 'Multiplica en vez de invertir la recodificación.'],
      [k * j, 'solo-traslada', 'Ignora la escala.'], [fraction(k, j), 'divide-por-cuadrado', 'Invierte el factor de la varianza.']),
    (a, sd) => a > 0 && sd >= 0 ? fraction(sd, a) : undefined),
  variant('varianza-por-pares', 'Calcular varianza de dos niveles equiprobables',
    'La mitad de las mediciones de un equipo vale # y la otra mitad vale #. Tomando todas las mediciones como población, ¿cuál es su varianza?',
    (k, j) => {
      const a = 5 * k, gap = 2 * (j + 1), dev = j + 1;
      return candidate([a, a + gap], dev ** 2, 'La media está en el punto medio. Cada medición dista ' + dev + ' unidades de ella. El promedio de las desviaciones cuadradas vale ' + dev ** 2 + '.',
        [dev, 'desviacion', 'Entrega la desviación estándar.'], [gap ** 2, 'rango-cuadrado', 'Eleva al cuadrado el rango completo.'],
        [2 * dev ** 2, 'suma-cuadrados', 'Suma ambos cuadrados sin promediarlos.']);
    }, (a, b) => fraction((a - b) ** 2, 4)),
  variant('rango-recodificado', 'Calcular amplitud de recorrido después de una reflexión',
    'Los registros de una estación varían entre # y #, ambos valores observados. Se publica en su lugar el índice 80 − 3x para cada registro x. ¿Cuál es el rango (máximo menos mínimo) de los índices publicados?',
    (k, j) => {
      const low = k, high = k + 4 * j, range = high - low;
      return candidate([low, high], 3 * range, 'El índice intercambia máximo y mínimo. La distancia entre sus extremos es tres veces el rango original.',
        [range, 'ignora-escala', 'Mantiene la distancia entre extremos.'], [9 * range, 'factor-cuadrado', 'Usa el factor de la varianza.'],
        [80 - 3 * low, 'solo-maximo', 'Entrega el índice máximo sin restar el mínimo.']);
    }, (min, max) => max >= min ? (80 - 3 * min) - (80 - 3 * max) : undefined),
  variant('incorporar-media', 'Actualizar el divisor al agregar un dato igual a la media',
    'Un archivo de # mediciones tiene varianza poblacional #. Se agrega una medición idéntica a la media de las anteriores. ¿Cuál es la varianza poblacional del archivo ampliado?',
    (k, j) => {
      const n = k + 2, original = (n + 1) * j;
      return candidate([n, original], n * j, 'La media permanece igual y la nueva desviación es cero. La suma de cuadrados sigue siendo ' + n * original + ', ahora repartida entre ' + (n + 1) + ' datos.',
        [original, 'mismo-divisor', 'Conserva también el divisor anterior.'], [fraction(original * (n + 1), n), 'invierte-divisores', 'Multiplica la varianza por el nuevo tamaño y divide por el anterior.'],
        [j, 'omite-n', 'Divide la varianza original por el nuevo tamaño.']);
    }, (n, variance) => n > 1 && variance >= 0 ? fraction(n * variance, n + 1) : undefined),
]);

function pairs(n) { return n * (n - 1) / 2; }

// Independent count by adjoining one distinguishable object at a time.
function choose(n, r) {
  if (n < 0 || n > 40 || r < 0 || r > n) return;
  const counts = Array(r + 1).fill(0);
  counts[0] = 1;
  for (let size = 1; size <= n; size++) {
    for (let wanted = Math.min(size, r); wanted > 0; wanted--) counts[wanted] += counts[wanted - 1];
  }
  return counts[r];
}

const selections = defineFamily({
  familyId: 'm2-selecciones-con-restricciones', eje: 'probabilidad_y_estadistica', habilidad: 'resolver_problemas', dificultad: 4,
  unit: 'Selecciones y asignación de cargos', content: 'permutación y combinatoria',
  cognitiveDemand: 'Determinar si corresponde ordenar, combinar, imponer cupos o descontar casos excluidos.',
}, [
  variant('cupos', 'Multiplicar elecciones independientes con cupos por grupo',
    'Para montar una exposición se eligen dos de # fotografías distintas y una de # ilustraciones distintas. Solo importa qué obras se eligen. ¿Cuántas selecciones son posibles?',
    (k, j) => {
      const photos = k + 3, drawings = j + 2;
      return candidate([photos, drawings], pairs(photos) * drawings, 'Hay ' + pairs(photos) + ' pares de fotografías. Cada par admite ' + drawings + ' ilustraciones.',
        [pairs(photos) + drawings, 'suma-grupos', 'Suma posibilidades que deben combinarse.'],
        [2 * pairs(photos) * drawings, 'ordena-fotos', 'Cuenta ambos órdenes de cada par de fotos.'],
        [photos * drawings, 'una-foto', 'Elige solo una fotografía.']);
    }, (n, m) => m > 0 ? choose(n, 2) * m : undefined),
  variant('pareja-excluida', 'Restar una pareja incompatible del conjunto de pares',
    'Una biblioteca elegirá dos de # títulos diferentes para una sesión de lectura. Hay dos títulos concretos que no pueden presentarse juntos. Si el orden es irrelevante, ¿cuántas parejas se pueden programar?',
    k => {
      const n = k + 4;
      return candidate([n], pairs(n) - 1, 'Hay ' + pairs(n) + ' parejas sin la restricción. Solo se retira la pareja incompatible.',
        [pairs(n), 'omite-restriccion', 'Cuenta también la pareja prohibida.'], [pairs(n - 2), 'excluye-ambos', 'Elimina por completo los dos títulos.'],
        [pairs(n) - 2, 'resta-titulos', 'Resta dos títulos como si fueran dos parejas.']);
    }, n => choose(n, 2) - 1),
  variant('al-menos-una', 'Contar el complemento de una selección sin preferentes',
    'En un taller hay # personas con experiencia y # principiantes. Se forma una dupla sin cargos. ¿Cuántas duplas contienen al menos una persona con experiencia?',
    (k, j) => {
      const experienced = k + 2, beginners = j + 3;
      return candidate([experienced, beginners], pairs(experienced) + experienced * beginners, 'Son válidas las duplas con dos personas experimentadas y las duplas mixtas. Los dos grupos de casos se suman.',
        [experienced * beginners, 'exactamente-una', 'Cuenta solo las duplas mixtas.'], [pairs(experienced), 'ambas', 'Exige experiencia a ambas personas.'],
        [pairs(experienced + beginners), 'sin-restriccion', 'Incluye también duplas de principiantes.']);
    }, (a, b) => a > 0 && b >= 2 ? choose(a + b, 2) - choose(b, 2) : undefined),
  variant('cargos', 'Distinguir un cargo individual y una pareja sin jerarquía',
    'De # integrantes se escoge una persona que coordine una feria y otras dos que colaboren en funciones idénticas. ¿Cuántos equipos distintos se pueden formar si importa quién coordina?',
    k => {
      const n = k + 3;
      return candidate([n], n * pairs(n - 1), 'Hay ' + n + ' maneras de asignar la coordinación y ' + pairs(n - 1) + ' maneras de escoger al resto sin jerarquía.',
        [n * (n - 1) * (n - 2), 'ordena-ayudantes', 'Distingue innecesariamente los dos cargos de colaboración.'],
        [n * (n - 1) * (n - 2) / 6, 'nadie-coordina', 'Cuenta tríos sin indicar la coordinación.'],
        [n * pairs(n), 'repite-persona', 'Incluye a quien coordina entre los posibles colaboradores.']);
    }, n => 3 * choose(n, 3)),
  variant('obligatoria', 'Fijar un integrante y reducir el tamaño de la selección',
    'Un programa de radio dispone de # pistas diferentes, entre ellas su cortina de apertura. Se eligen tres pistas distintas, incluida obligatoriamente la cortina. ¿Cuántos conjuntos de pistas pueden elegirse?',
    k => {
      const n = k + 4;
      return candidate([n], pairs(n - 1), 'Al fijar la cortina quedan dos pistas por elegir entre ' + (n - 1) + '. Se cuentan los pares sin orden.',
        [pairs(n), 'no-retira-cortina', 'Mantiene la cortina entre las pistas disponibles para los otros dos lugares.'],
        [2 * pairs(n - 1), 'ordena-pistas', 'Distingue órdenes de las dos pistas adicionales.'],
        [n - 1, 'solo-una-pista', 'Selecciona una sola pista adicional.']);
    }, n => choose(n - 1, 2)),
]);

const conditional = defineFamily({
  familyId: 'm2-seleccion-condicionada', eje: 'probabilidad_y_estadistica', habilidad: 'modelar', dificultad: 4,
  unit: 'Universos restringidos y dependencia', content: 'probabilidad condicional',
  cognitiveDemand: 'Precisar el universo de referencia y traducir una condición en un conteo o una probabilidad.',
}, [
  variant('universo-restringido', 'Restringir el denominador a participantes de una actividad',
    'Entre quienes asistieron al ensayo de un coro, # cantan en la primera voz y # en la segunda. Cada asistente canta en una sola voz. Otras # personas faltaron. Si se sortea a alguien entre los asistentes, ¿cuál es la probabilidad de que cante en la primera voz?',
    (k, j) => {
      const a = k + 2, b = j + 7, absent = k + 9;
      return candidate([a, b, absent], fraction(a, a + b), 'Se sortea entre ' + (a + b) + ' asistentes y ' + a + ' cumplen la condición pedida.',
        [fraction(a, a + b + absent), 'incluye-ausentes', 'Incluye a quienes faltaron en el universo.'],
        [fraction(b, a + b), 'complemento', 'Selecciona la probabilidad de la segunda voz.'],
        [fraction(a, b), 'razon-voces', 'Divide asistentes de la primera voz por los de la segunda.']);
    }, (a, b, absent) => Math.min(a, b, absent) >= 0 ? fraction(a, a + b) : undefined),
  variant('condicion-inversa', 'Recuperar la probabilidad inversa desde cupos y envíos',
    'Dos talleres enviaron muestras a una feria. El taller Norte envió #, de las cuales se seleccionó la mitad. El taller Sur envió #, de las cuales se seleccionó un tercio. Si se elige al azar una de las muestras seleccionadas, ¿cuál es la probabilidad de que provenga del Norte?',
    (k, j) => {
      const n = 2 * (k + 2), s = 3 * (j + 6), chosen = n / 2 + s / 3;
      return candidate([n, s], fraction(n / 2, chosen), 'El Norte aporta ' + n / 2 + ' de las ' + chosen + ' muestras seleccionadas. Solo esas muestras concurren al sorteo.',
        ['1/2', 'condicion-invertida', 'Entrega la fracción seleccionada dentro del Norte.'],
        [fraction(n, n + s), 'ignora-seleccion', 'Usa todas las muestras enviadas.'],
        [fraction(n / 2, n + s), 'interseccion', 'Divide las seleccionadas del Norte por todos los envíos.']);
    }, (n, s) => n > 0 && s > 0 && n % 2 === 0 && s % 3 === 0 ? fraction(3 * n, 3 * n + 2 * s) : undefined),
  variant('dato-faltante', 'Recuperar una frecuencia a partir de una probabilidad condicional',
    'Se escoge al azar una ficha entre las que tienen sello. De ellas, # son azules y el resto blancas. La probabilidad de que la elegida sea azul es 1/4. ¿Cuántas fichas blancas con sello hay?',
    k => candidate([k + 4], 3 * (k + 4), 'Una ficha azul por cada cuatro selladas implica tres blancas por cada azul.',
      [4 * (k + 4), 'total-selladas', 'Entrega todas las fichas con sello.'], [k + 4, 'igualdad-colores', 'Asigna igual frecuencia a ambos colores.'],
      [fraction(k + 4, 4), 'fraccion-de-azules', 'Toma un cuarto de las fichas azules.']),
    blue => blue > 0 ? blue / (1 / 4) - blue : undefined),
  variant('independencia', 'Imponer igualdad entre frecuencia global y frecuencia condicionada',
    'Una encuesta distingue dos barrios. En el primero, # de # hogares tienen bicicleta. En el segundo hay # hogares. Al sortear un hogar entre todos, tener bicicleta debe ser independiente del barrio. ¿Cuántos hogares del segundo barrio deben tener bicicleta?',
    (k, j) => {
      const first = 4 * k, second = 4 * (j + 6);
      return candidate([k, first, second], second / 4, 'La fracción de hogares con bicicleta debe ser la misma en ambos barrios. En el primero es un cuarto.',
        [k, 'iguala-cantidades', 'Iguala los conteos en vez de las proporciones.'], [3 * second / 4, 'complemento', 'Calcula los hogares sin bicicleta.'],
        [(first + second) / 4, 'ambos-barrios', 'Entrega el total de hogares con bicicleta en los dos barrios.']);
    }, (a, n, m) => n > 0 && m > 0 && a >= 0 && a <= n && (a * m) % n === 0 ? fraction(a * m, n) : undefined),
  variant('sin-reposicion', 'Actualizar el espacio muestral al observar una extracción',
    'Hay # tarjetas rojas y # verdes en una caja. Se extraen dos sucesivamente al azar sin reposición. Si la primera fue verde, ¿cuál es la probabilidad de que la segunda también sea verde?',
    (k, j) => {
      const red = k + 3, green = j + 8, n = red + green;
      return candidate([red, green], fraction(green - 1, n - 1), 'Después de observar la primera extracción quedan ' + (green - 1) + ' verdes entre ' + (n - 1) + ' tarjetas.',
        [fraction(green, n), 'con-reposicion', 'Usa la composición inicial.'], [fraction(green, n - 1), 'solo-total', 'Reduce el total sin retirar la verde.'],
        [fraction(green - 1, n), 'solo-verdes', 'Reduce el número de verdes y mantiene el total.']);
    }, (r, g) => r >= 0 && g >= 1 ? fraction(g - 1, r + g - 1) : undefined),
]);

export const families = [finance, logarithms, growth, waves, systems, homothety, circle, dispersion, selections, conditional];
