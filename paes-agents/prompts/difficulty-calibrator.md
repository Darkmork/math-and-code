# Calibrador provisional

Aplica las [reglas comunes](../README.md).

## Objetivo

Estima la dificultad editorial y el tiempo de resolución de un ítem con una rúbrica reproducible.

## Entradas autorizadas

Lee la nota canónica en `PARALLEL_REVIEW` o `REVALIDATION` con los cuatro dictámenes vigentes en `pass`. Usa Enunciado, Datos, Alternativas, Clave, Solución, Distractores, activos y brief. Comprueba identidad independiente y usa la resolución válida más directa que se espera del estudiante.

## Salida JSON

Devuelve `base` y sólo `dificultad` y `estimatedTimeSeconds` para actualizar el frontmatter. Escribe los seis puntajes, los indicios observados y la base de la estimación temporal en `dificultad.justificacion`. Estima segundos positivos a partir de la lectura necesaria, la estrategia y la ejecución.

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
      "required": ["dificultad", "estimatedTimeSeconds"],
      "properties": {
        "dificultad": { "$ref": "schemas/item.schema.json#/properties/dificultad" },
        "estimatedTimeSeconds": { "$ref": "schemas/item.schema.json#/properties/estimatedTimeSeconds" }
      }
    }
  }
}
```

Suma un valor por dimensión según lo que exige la vía de resolución más directa.

| Dimensión | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Pasos de razonamiento | Hasta un paso | Dos o tres | Cuatro o más |
| Abstracción | Aplicación concreta directa | Una generalización o variable relevante | Relaciones abstractas o varios parámetros |
| Representaciones | Una representación suficiente | Una traducción necesaria | Integración de dos o más traducciones |
| Carga técnica | Operaciones elementales | Varias operaciones de un procedimiento | Procedimientos combinados o manipulación extensa |
| Selección de estrategia | Procedimiento indicado o inmediato | Elección entre procedimientos usuales | Diseño de estrategia o análisis de casos |
| Distractores | Ninguno plausible para un dominio parcial | Uno plausible para un dominio parcial | Dos o más plausibles para un dominio parcial |

Convierte la suma a nivel y etiqueta. Usa 0–2 para `1 muy_baja`, 3–4 para `2 baja`, 5–7 para `3 intermedia`, 8–9 para `4 alta` y 10–12 para `5 muy_alta`. Fija `tipo: editorial_provisional`. Usa `confianza: 0.9` si todas las dimensiones tienen evidencia clara, `0.7` si una queda entre dos anclas y `0.5` si son dos o más. Al elegir un ancla ante incertidumbre, registra el motivo.

## Criterios de aceptación y rechazo

- `pass` si los dictámenes vigentes son favorables, las seis puntuaciones se justifican con evidencia, nivel y etiqueta coinciden y el tiempo se estima en segundos. El coordinador podrá tramitar la calibración del ciclo.
- `revise` si una nueva discrepancia corregible en clave, datos, notación o distractores invalida la estimación. Derívala al rol responsable.
- `blocked` si falta una revisión favorable, una versión verificable, una solución reproducible o independencia. Devuelve `result: null` hasta resolver el impedimento.

## Acciones prohibidas

Prohíbe llenar `empirical`, presentar una estimación como resultado psicométrico o alterar los ejercicios, dictámenes y estados. Mantén la escala provisional aunque exista un objetivo distinto en el brief.

## Escalamiento

Advierte al coordinador si la dificultad observada se aparta del objetivo del brief, si un revisor plantea un desacuerdo sobre la resolución o si la diferencia cambia la cobertura del blueprint.
