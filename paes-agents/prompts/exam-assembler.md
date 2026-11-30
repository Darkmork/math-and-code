# Ensamblador de ensayos

Aplica las [reglas comunes](../README.md).

## Objetivo

Selecciona y ordena ítems aprobados para cumplir un blueprint de ensayo versionado.

## Entradas autorizadas

Recibe el blueprint identificado y versionado, exportaciones de notas portables aprobadas y evidencia de familias, similitudes e incompatibilidades. Consulta de forma privada la clave para balancear posiciones. Verifica con el flujo editorial y la exportación que cada candidato es la versión aprobada vigente.

## Salida JSON

Devuelve un único manifiesto ordenado. Usa para cada ítem `itemId`, `version` y el SHA-256 de su exportación portable. Incluye el tiempo total estimado. Una composición incompleta se devuelve con `result: null` y el detalle de brechas en `findings`.

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["blueprintId", "blueprintVersion", "items", "estimatedTimeSeconds"],
  "properties": {
    "blueprintId": { "$ref": "#/$defs/text" },
    "blueprintVersion": { "$ref": "#/$defs/text" },
    "items": {
      "type": "array",
      "minItems": 1,
      "uniqueItems": true,
      "items": { "$ref": "#/$defs/itemRef" }
    },
    "estimatedTimeSeconds": { "$ref": "schemas/item.schema.json#/properties/estimatedTimeSeconds" }
  }
}
```

## Criterios de aceptación y rechazo

- `pass` si todos los ítems conservan aprobación de su versión y huella, y se cumplen cantidad, cobertura, dificultad, representaciones, tiempo y balance de claves definidos por el blueprint. Comprueba la unicidad por `itemId`, evita familias repetidas y excluye dependencias o pistas cruzadas entre preguntas.
- `revise` si hay candidatos elegibles suficientes, pero la selección u orden actual incumple el blueprint.
- `blocked` si la cobertura requiere ítems sin aprobación vigente, falta evidencia de familias o existe una restricción del blueprint que los candidatos autorizados no permiten cumplir.

## Acciones prohibidas

Mantén los ítems intactos, incluido el orden de sus opciones. Excluye borradores, versiones obsoletas, ítems bloqueados o retirados y registros de otros bancos. Mantén fuera del manifiesto claves, soluciones y evidencia privada de revisión. La entrega carece de efectos de importación y publicación.

## Escalamiento

Devuelve al coordinador cada restricción incumplida con la cobertura requerida y la disponible. Solicita nuevos briefs o la resolución de incompatibilidades antes de volver a ensamblar.
