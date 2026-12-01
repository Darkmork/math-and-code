# Matriz visual para un ensayo M1 de 65 preguntas

La matriz distribuye 65 cupos en cuatro bloques y reserva 18 para preguntas cuya resolución requiere leer una figura. Cada cupo identifica la posición, el eje, la unidad curricular, la habilidad principal, la dificultad editorial, la tarea matemática, la representación, el tipo de figura y la clave objetivo. Los objetivos sirven para redactar ítems originales. En cada uno de los 18 cupos visuales, `specId` enlaza la ficha que define la tarea y el contrato de la figura. [Fichas visuales](../paes-agents/visual-items/m1-visual-specs.json)

| Posiciones | Eje | Cupos | Figuras | Posiciones con figura |
| --- | --- | ---: | ---: | --- |
| 1–21 | Números | 21 | 2 | 2, 6 |
| 22–41 | Álgebra y funciones | 20 | 3 | 35, 37, 39 |
| 42–52 | Geometría | 11 | 9 | 42–44, 46, 48–52 |
| 53–65 | Probabilidad y estadística | 13 | 4 | 53, 55, 59, 63 |

## Evidencia y decisiones editoriales

Se usaron los recuentos del análisis local de 33 formas M1 completas. La muestra reúne 2.145 fichas, de las cuales 713 son de Números, 649 de Álgebra, 372 de Geometría y 411 de Probabilidad y estadística. En el mismo orden, las medias por ensayo son 21,6 / 19,7 / 11,3 / 12,5. La composición de la nueva forma sigue esas medias. Las 17 formas de Moraleja tienen más peso en el agregado que las tres de DEMRE. El análisis local está registrado en `.superpowers/m1-exam-65-matrix.md`.

Las fichas registran 472 figuras, con una media de 14,3 por forma y un rango de 8 a 30. La cuota editorial de 18 permite reservar nueve tareas de Geometría para leer segmentos, caras, vértices o transformaciones. En los otros ejes la figura aporta la escala, la forma de una función, las frecuencias, los cuartiles o las ramas de un experimento. Los cupos 48 y 49 usan el renderer `scatterPlot` para ubicar puntos en el plano cartesiano y evaluar isometrías. Las tablas textuales se identifican mediante la representación tabular y se pueden componer directamente como tablas accesibles.

| Habilidad | Media en la muestra | Cupos |
| --- | ---: | ---: |
| Resolver problemas | 36,7 | 37 |
| Modelar | 6,0 | 8 |
| Representar | 15,4 | 13 |
| Argumentar | 6,9 | 7 |

Los cinco niveles de dificultad reciben respectivamente 7, 15, 24, 14 y 5 cupos. El nivel 1 prioriza lecturas u operaciones directas. Los niveles intermedios combinan representaciones o procedimientos. El nivel 5 exige reconstruir datos, integrar restricciones o evaluar una justificación. Solo una forma del corpus registraba el campo de dificultad, por lo que estos niveles requieren calibración con respuestas de estudiantes.

Las claves objetivo de la forma completa se reparten en 17 A, 16 B, 16 C y 16 D. La designación de las cinco preguntas de pilotaje queda para el ensamblaje. Para obtener 15 claves de cada letra entre las 60 puntuables se pueden elegir pilotos con dos A y una de cada otra letra.

## Cobertura curricular

Se usan las 16 unidades del catálogo M1 de admisión 2027. Cada cupo recibe una unidad principal y un objetivo específico. [Catálogo curricular](../paes-agents/curriculum/m1-admision-2027.json)

| Eje | Cupos por unidad principal |
| --- | --- |
| Números | Enteros y racionales 8 · Porcentaje 6 · Potencias y raíces 7 |
| Álgebra y funciones | Expresiones 4 · Proporcionalidad 3 · Ecuaciones e inecuaciones de primer grado 4 · Sistemas lineales 2 · Función lineal y afín 3 · Función cuadrática 4 |
| Geometría | Figuras geométricas 5 · Cuerpos geométricos 3 · Transformaciones isométricas 2 · Semejanza y proporcionalidad 1 |
| Probabilidad y estadística | Tablas y gráficos 5 · Medidas de posición 3 · Reglas de las probabilidades 5 |

## Verificación

Desde la raíz del repositorio, ejecutar `npm test -- scripts/paes-visual-blueprint.test.mjs`. La prueba valida la matriz contra su esquema JSON, coteja los contenidos con el catálogo curricular y comprueba secuencia, bloques, cuotas, claves y coherencia entre figura y representación. También exige correspondencia uno a uno con las 18 fichas visuales y coincidencia de sus tareas, tipos y metadatos curriculares. [Matriz](../paes-agents/blueprints/m1-exam-65-visual.json) · [Esquema](../paes-agents/schemas/m1-exam-65-visual.schema.json) · [Prueba](../scripts/paes-visual-blueprint.test.mjs)
