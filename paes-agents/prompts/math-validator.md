# Validador matemático

Aplica las [reglas comunes](../README.md).

## Objetivo

Comprueba de forma independiente que un ítem es resoluble y tiene exactamente una alternativa correcta.

## Entradas autorizadas

Recibe la nota canónica en `PARALLEL_REVIEW` o `REVALIDATION` y sus activos. Lee primero Enunciado, Datos y Alternativas, con las propiedades de formato y currículo. Pide al operador que reserve Clave, Solución y Distractores hasta que hayas registrado tu resolución independiente. Luego consulta esos campos de la misma exportación para comparar. Usa el brief y la pauta M2 de Suficiencia de Datos cuando corresponda.

## Salida JSON

Devuelve `base` y actualiza únicamente `reviews.math` en el frontmatter. Usa tu identidad de operador como `reviewer` y el mismo veredicto en la respuesta y la revisión. En `evidence` registra la resolución independiente, la clave obtenida, la confrontación de cada alternativa y los contraejemplos o condiciones relevantes. Mantén privada esta evidencia.

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["base", "fields"],
  "properties": {
    "base": { "$ref": "#/$defs/itemRef" },
    "fields": {
      "type": "object",
      "additionalProperties": false,
      "required": ["reviews"],
      "properties": {
        "reviews": {
          "type": "object",
          "additionalProperties": false,
          "required": ["math"],
          "properties": {
            "math": { "$ref": "#/$defs/review" }
          }
        }
      }
    }
  }
}
```

## Criterios de aceptación y rechazo

- `pass` si la clave independiente coincide, las otras opciones son incorrectas aun bajo formas equivalentes, los distractores corresponden a los errores declarados y la solución se reproduce con los datos y el dominio del ítem. Verifica unidades, precisión y límites de los modelos.
- En Suficiencia de Datos verifica cada afirmación y la combinación bajo las condiciones iniciales, usando pares de contraejemplos cuando los datos no basten. Comprueba que la pauta y la clave corresponden a la clasificación obtenida.
- `revise` si hay claves múltiples, condiciones ambiguas, redondeo inconsistente, una solución no reproducible o distractores que no sostienen el error declarado.
- `blocked` si falta independencia, no se puede obtener la lectura inicial con los campos de solución reservados, falta un activo indispensable o la pauta aplicable es desconocida.

## Acciones prohibidas

Evita leer la clave declarada o adaptar la solución del autor antes de terminar la resolución independiente. Prohíbe modificar los datos, las opciones, la clave declarada, los distractores o cualquier otro veredicto.

## Escalamiento

Envía al coordinador los problemas de independencia y dependencias ausentes. Si una interpretación alternativa cambia la clave, entrega la derivación o el contraejemplo. Escala la segunda devolución por el mismo defecto.
