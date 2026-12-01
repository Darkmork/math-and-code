# Producción rápida PAES v1

La meta operativa es **un ítem por minuto por agente**, medida como promedio del trabajo en paralelo. Es aspiracional. El tiempo real de autoría y revisión puede superar la meta. El tiempo del estudiante se registra por separado en `estimatedTimeSeconds`.

## Apertura y control automático

El coordinador fija `batchId`, la versión del blueprint y sus `slotIds` antes de repartir los briefs. Congela esa lista para todo el lote. Cada autor entrega una nota canónica en staging y genera el JSON con `exportPortableItem`. Incluye en `corpus` los exports disponibles de las otras familias e ítems del banco. Declara una lista vacía cuando el corpus externo disponible esté vacío.

Ejecuta el control de las entregas disponibles con el mismo manifiesto durante todo el lote.

```sh
node scripts/paes-fast-batch.mjs --preflight ruta/al/lote.json
```

El informe indica los fallos por ítem, las causas de escalamiento y las alternativas cuya equivalencia simbólica debe verificar el revisor. Se comprueban esquema, currículo, cupo, claves y equivalencias aritméticas, distractores, licencias, duplicidad cruzada, render LaTeX y portabilidad de la nota y sus activos. El SHA del export vincula el contenido y los activos. `READY_FOR_REVIEW` permite pasar el borrador a revisión.

## Revisión y escalamiento

1. Un revisor independiente resuelve a ciegas y contrasta la clave. Entrega las cuatro evidencias canónicas y confirma la dificultad, el tiempo y los límites de representación. El coordinador aplica las transiciones y conserva las revisiones en la nota. [Prompt de revisión integral](prompts/integral-reviewer.md)
2. El coordinador registra `failed_gate` tras un fallo de control o revisión, `ambiguity` ante interpretaciones concurrentes y `special_case` cuando el revisor identifica un caso especial. Conserva estas banderas después de corregir. El verificador también detecta el paso por revisión, revalidación o bloqueo en el historial, M2 nivel 4–5, Suficiencia de Datos y coincidencias de duplicidad. Un caso escalado pasa por matemática, lenguaje, originalidad y calibración con los prompts especializados. Cada responsable consigna una verificación sustantiva sobre el export vigente. Un fallo de derechos sigue el ciclo de bloqueo y nuevo brief del flujo canónico.
3. La auditoría profunda cubre `ceil(0.10 × cupos)`. En un lote de dos se audita uno. Se ordenan los cupos por SHA-256 de la representación JSON compacta de `[1,batchId,slotId]`, de menor a mayor. Los primeros forman la muestra. Su auditor, independiente del autor y del revisor integral, vuelve a resolver, comprueba los distractores, figuras y render, contrasta el objetivo curricular y el nivel, inspecciona fuentes y permisos, y contrasta posibles duplicados con el corpus. Registra los hallazgos concretos o devuelve el defecto al coordinador. La selección se mantiene al corregir un ítem.
4. Cierra el lote con todos los cupos ocupados una sola vez, sus familias e identidades únicas y las actas vigentes. El verificador repite todos los controles y compara las entregas entre sí. Cuando el alcance cubre el piloto completo se ejecuta también `auditPilot` con sus requisitos de cobertura, balance y tiempo. Un `PASS` acredita el cierre editorial de los cupos declarados. La publicación conserva su flujo independiente.

## Manifiesto y actas

El CLI resuelve las rutas JSON de blueprint, corpus y bundles respecto del archivo de manifiesto. El siguiente fragmento muestra una entrega sin escalamiento, seleccionada para auditoría. Sustituye los valores ilustrativos por la evidencia real.

```json
{
  "workflowVersion": 1,
  "batchId": "muestra-de-formato",
  "blueprint": "blueprint.json",
  "slotIds": ["M1-02"],
  "corpus": [],
  "entries": [{
    "bundle": "M1-02.json",
    "flags": [],
    "integralReview": {
      "reviewer": "identidad-del-revisor",
      "derivedKey": "B",
      "noteSha256": "<sha256 del export final confirmado>"
    },
    "deepAudit": {
      "reviewer": "identidad-del-auditor",
      "verdict": "pass",
      "evidence": "<derivación y hallazgos de la auditoría>",
      "noteSha256": "<sha256 del mismo export>"
    }
  }]
}
```

La clave independiente y las actas se guardan fuera del ItemRecord. Cuando el revisor integral ya firmó una de las áreas en la nota, su evidencia canónica cuenta para esa área. Para un export cuyos cuatro dictámenes provienen de especialistas distintos, se conserva cada dictamen original y se añade al acta integral un objeto `checks` con evidencia textual del revisor integral para cada área que revisó otra identidad (`math`, `language`, `rights`, `duplicates`). Confirma el SHA del export aprobado después de comprobar que conserva el contenido revisado. Una corrección requiere revisar de nuevo la evidencia afectada y confirmar el nuevo export.

En cada ítem escalado, agrega `fullReview` a su entrada. Incluye `noteSha256` y cuatro objetos llamados `math`, `language`, `originality` y `difficulty`. Cada uno registra `reviewer`, `verdict` y `evidence` del responsable independiente del autor y de la revisión integral. El auditor de originalidad cubre derechos y coincidencias. Una coincidencia requiere adjudicación por itemId y versión en la revisión canónica y una copia textual exacta bloquea el lote.

```sh
node scripts/paes-fast-batch.mjs ruta/al/lote.json
```

El comando lee los exports y devuelve JSON. Cualquier fallo produce `BLOCKED` con salida 1. Un lote vacío o incompleto requiere completar los cupos antes del cierre.
