# Especificaciones visuales para los 18 cupos M1

El catálogo vincula cada cupo mediante `slotId` con una especificación identificada por `id`. Cada ficha declara el contenido del temario M1 de Admisión 2027, la habilidad, la dificultad editorial, los parámetros admisibles, la tarea, el cálculo exacto, tres errores y dos verificaciones del dibujo. Los niveles de dificultad son estimaciones editoriales pendientes de calibración con estudiantes.

| Cupo | Especificación | Figura | Decisión del estudiante |
| --- | --- | --- | --- |
| M1-02 | m1-visual-01 | numberLine | Obtener un desplazamiento con signo |
| M1-06 | m1-visual-02 | numberLine | Refutar una regla que confunde desplazamiento con aumento de distancia al cero |
| M1-35 | m1-visual-03 | functionPlot | Identificar la lectura inicial de un contador |
| M1-37 | m1-visual-04 | functionPlot | Proyectar un volumen a un minuto posterior al tramo dibujado |
| M1-39 | m1-visual-05 | functionPlot | Leer el instante en que se alcanza la menor temperatura |
| M1-42 | m1-visual-06 | triangle | Comparar dos recorridos entre los mismos vértices |
| M1-43 | m1-visual-07 | polygon | Determinar la fracción de una lámina que queda tras un recorte |
| M1-44 | m1-visual-08 | circle | Determinar cuánto aumenta el área al extender el radio |
| M1-46 | m1-visual-09 | rectangularPrism | Calcular el área de las cuatro paredes verticales |
| M1-48 | m1-visual-10 | scatterPlot | Obtener la abscisa de una marca reflejada |
| M1-49 | m1-visual-11 | scatterPlot | Aplicar dos veces la componente horizontal de una traslación |
| M1-50 | m1-visual-12 | rectangularPrism | Determinar el volumen entre dos niveles de llenado |
| M1-51 | m1-visual-13 | polygon | Identificar el borde contado dos veces al unir dos piezas |
| M1-52 | m1-visual-14 | triangle | Recuperar un lado homólogo usando perímetros |
| M1-53 | m1-visual-15 | barChart | Leer el recuento de la categoría más frecuente |
| M1-55 | m1-visual-16 | barChart | Pasar de cajas a fichas para hallar una proporción |
| M1-59 | m1-visual-17 | boxPlot | Medir la separación entre la mediana y el tercer cuartil |
| M1-63 | m1-visual-18 | probabilityTree | Sumar dos recorridos mutuamente excluyentes |

## Uso de los ejemplos

En cada ficha, `example.values` fija los parámetros y `example.assetData` contiene los argumentos del motor, con título y descripción accesible. `example.stem` expresa la pregunta para esos datos. `example.answer` y `example.distractorValues` son enteros o fracciones irreducibles en texto. Los tres valores siguen el orden de los errores descritos en `distractors`. La letra de respuesta corresponde al ensamblador del ensayo.

## Currículo y originalidad

La clasificación sigue `paes-agents/curriculum/m1-admision-2027.json`. Se consultaron los metadatos de las 2.270 fichas de preguntas de la bóveda M1. De ellas, 497 llevan la marca de figura. Las familias abstractas observadas incluyen lectura de escalas, reglas afines, transformaciones, medidas de cuerpos, cuartiles y composición de eventos. Los perfiles, series, contextos y parámetros del catálogo se diseñaron para estos cupos.

Se compararon los 257 segmentos distintos de nueve palabras consecutivas de los enunciados con el texto de las 2.270 notas, normalizando mayúsculas, acentos y puntuación. Se encontraron cero coincidencias. El alcance de esta comprobación es la coincidencia textual literal normalizada. La revisión pedagógica de cada variante y la inspección visual del dibujo corresponden a la etapa de producción.

## Verificación

`npm test -- scripts/paes-visual-item-specs.test.mjs scripts/paes-visual-blueprint.test.mjs` aprobó 33 pruebas. El contrato verifica las cuotas 2/3/9/4, las diez clases de figura, el esquema de datos de cada clase y el vínculo con los contenidos curriculares. Para las 107 combinaciones de parámetros, comprueba que la solución y los tres errores dan valores distintos. Para los 18 ejemplos, además, comprueba que esos cuatro valores coincidan en orden con los almacenados y que las coordenadas, longitudes, escalas o probabilidades del dibujo representen los parámetros elegidos.
