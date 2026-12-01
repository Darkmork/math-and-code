# Paquete M1 de familias paramétricas

El módulo `paes-agents/families/m1.mjs` exporta diez familias de versión 1. Cada familia aporta cinco tareas, con una respuesta entera en la unidad que solicita el enunciado. Las dimensiones, las dotaciones, los precios y los recuentos se generan de modo que las operaciones sean exactas.

| Eje | Familias | Modos |
| --- | --- | ---: |
| Números | Lecturas con signo, rebajas, razonamiento con exponentes | 15 |
| Álgebra y funciones | Distribución del trabajo, tarifas afines, balances simultáneos | 15 |
| Geometría | Triángulos rectángulos, prismas rectangulares | 10 |
| Probabilidad y estadística | Cuartiles y percentiles, sorteos equiprobables | 10 |

Cada modo incluye su enunciado original, una resolución numérica en español y alternativas asociadas a errores de procedimiento. Cuando dos errores producen el mismo valor, se prueban los errores restantes del modo. Si quedan menos de tres, se rechaza ese sorteo. El verificador recibe únicamente el texto y las alternativas entregados al estudiante. Reconoce la gramática completa del modo, extrae sus datos y calcula la clave con una regla propia. Un enunciado ajeno a la gramática requiere revisión.

## Verificación

Las pruebas de contrato fallaron inicialmente por la ausencia de las diez familias. Cuatro pruebas de regresión adicionales fallaron antes de implementar la agrupación TeX de exponentes de varias cifras, la variación de categoría del percentil, el rechazo de un recuento imposible y la tarea de empaque de cubos.

- `npm test -- scripts/paes-families-m1.test.ts` comprueba siete casos. Uno de ellos recorre los 50 modos con 24 semillas, 1.200 candidatos aceptados, y rota la clave por las cuatro letras. También intenta duplicar la clave, añadir datos y cambiar la consigna.
- Una comprobación independiente con el RNG del motor y `findDuplicates` aceptó los 50 ítems en cada una de las semillas `m1-1` a `m1-5`. Los reintentos totales por semilla fueron 1, 2, 3, 0 y 0. La comparación se hizo entre los 50 candidatos M1 de cada corrida.
- La suite del repositorio durante la integración registró 582 pruebas aprobadas y 10 omitidas. El linter de los dos archivos nuevos pasó.

El currículo M1 de admisión 2027 y el catálogo de estructuras abstractas se consultaron en el repositorio. La corrección editorial, la calibración con estudiantes y el cotejo global con el corpus corresponden a etapas posteriores.
