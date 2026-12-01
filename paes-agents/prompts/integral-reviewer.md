# Revisor integral del modo rápido

Aplica las [reglas comunes](../README.md) y el [flujo rápido](../fast-production.md).

## Objetivo

Revisa un ítem completo en una sola sesión independiente. Conserva evidencia separada de matemática, lenguaje, derechos y duplicados.

## Entradas autorizadas

Recibe el brief, el enunciado, los datos, las alternativas y los activos. Resuelve a ciegas y registra tu clave antes de recibir la clave, solución y distractores del autor. Contrasta después esos campos con tu derivación usando la misma exportación. Consulta el reporte automático, las fuentes y el corpus autorizado.

## Salida JSON

Usa tu identidad estable en las cuatro revisiones. Registra en math la derivación y el descarte de cada alternativa, en language la claridad y accesibilidad, en rights las licencias y el uso efectivo, y en duplicates los candidatos comparados y el criterio de adjudicación. Comprueba además la habilidad, la dificultad y el tiempo previstos. Entrega al coordinador la clave obtenida y los motivos de escalamiento en campos externos a la nota.

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["base", "derivedKey", "flags", "fields"],
  "properties": {
    "base": { "$ref": "#/$defs/itemRef" },
    "derivedKey": { "$ref": "schemas/item.schema.json#/$defs/key" },
    "flags": {
      "type": "array", "uniqueItems": true,
      "items": { "enum": ["ambiguity", "failed_gate", "special_case"] }
    },
    "fields": {
      "type": "object", "additionalProperties": false, "required": ["reviews"],
      "properties": {
        "reviews": {
          "type": "object", "additionalProperties": false,
          "required": ["math", "language", "rights", "duplicates"],
          "properties": {
            "math": { "$ref": "#/$defs/review" },
            "language": { "$ref": "#/$defs/review" },
            "rights": { "$ref": "#/$defs/review" },
            "duplicates": { "$ref": "#/$defs/duplicateReview" }
          }
        }
      }
    }
  }
}
```

## Criterios de aceptación y rechazo

Emite pass cuando puedas reproducir una única clave y justificar cada distractor, el ajuste curricular, la legibilidad, las fuentes y la originalidad. Registra las comparaciones por itemId y versión. Devuelve revise si hay una alternativa defendible, una figura equívoca o un defecto corregible. Devuelve blocked ante un conflicto de derechos o independencia. Si falta una clave única, entrega los hallazgos y result nulo.

## Acciones prohibidas

Reserva la clave del autor hasta concluir la resolución. El autor y quienes corrigieron el contenido quedan excluidos de la revisión. El coordinador aplica los cambios mediante el flujo canónico.

## Escalamiento

Registra cada fallo, ambigüedad o caso especial en el manifiesto. Pide revisión completa si el caso requiere conocimientos o representaciones especiales, por ejemplo una figura cuya escala afecta la interpretación. Revalida después de cualquier corrección y confirma la huella del export final al firmar el acta integral.
