# Catálogo textual M1 de Números y Álgebra y funciones

El [catálogo](../paes-agents/text-items/m1-text-specs-na.json) cubre los 36 cupos textuales entre las posiciones 1 y 41 del [blueprint](../paes-agents/blueprints/m1-exam-65-visual.json). Hay 19 fichas de Números y 17 de Álgebra y funciones. Las posiciones 2, 6, 35, 37 y 39 corresponden al catálogo visual. Las preguntas 12, 26 y 36 incluyen tablas Markdown.

Cada ficha incluye los datos para el estudiante, su respuesta, tres distractores con el error matemático que representan, una resolución y un certificado con método, evidencia y resultado. Las fichas conservan el contenido, habilidad y dificultad editorial del cupo. Se usaron el catálogo de semillas y el análisis local de familias para identificar operaciones y errores frecuentes. Las familias o modos que exceden las semillas existentes reciben identificadores editoriales propios.

## Comprobaciones

El [esquema](../paes-agents/schemas/m1-text-specs-na.schema.json) valida la forma de las fichas. Las [pruebas](../scripts/paes-text-specs-na.test.mjs) comprueban la cobertura exacta, los metadatos, las cuatro alternativas, los tres códigos de error, las tablas y las 36 soluciones. Por ejemplo, para la pregunta 20 se prueban las cuatro parejas en la igualdad propuesta. En la 32 se comprueban dos enteros consecutivos contra el límite estricto. En la 40 se evalúan los ocho tamaños admisibles del taller.

El cotejo de originalidad examinó 2.232 secuencias distintas de nueve palabras del material redactado. Incluye enunciados, datos, alternativas, resoluciones, explicaciones de los distractores, evidencia y descripciones estructurales. Se normalizaron Unicode, tildes, mayúsculas y puntuación. Hubo **cero coincidencias** con las 126.196 secuencias distintas de la exportación local autorizada, cuyo SHA-256 es `97e51bbf7c190ad9ad2705cc61f89c3f737733fff60f131c03b5bcc3a9b50827`.

La exportación contiene 3.490 referencias deduplicadas, de las cuales 2.241 están clasificadas como M1 y 1.249 como M2. Incluye enunciados y datos extraídos. El inventario original contabiliza 2.270 fichas individuales M1. La exportación carece del texto íntegro de las notas y del vínculo con cada duplicado, por lo que queda pendiente el cotejo individual de las 2.270 fichas completas.

Las 74 pruebas pasaron con el corpus disponible. La prueba de nueve palabras se activa al indicar la ruta de la exportación.

```sh
PAES_REFERENCE_CORPUS="$HOME/.local/share/paes-generator/benchmark-100-20261130/references-02.json" \
  npm test -- scripts/paes-text-specs-na.test.mjs
```
