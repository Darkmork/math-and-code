# Diseño — dos ítems piloto PAES

## Intención

Crear dos ejemplos originales que prueben de extremo a extremo el banco PAES recién implementado y puedan abrirse posteriormente en Obsidian con matemática LaTeX real.

## Alcance aprobado

- `M1-02`: M1, Números, Modelar, dificultad 2, clave objetivo B, 105 segundos.
- `M2-05`: M2, Álgebra y funciones, Representar, dificultad 5, clave objetivo C, 165 segundos.
- Currículo `admision-2027` y fuentes DEMRE usadas solo como referencia curricular.
- Cada nota incluye enunciado, datos, cuatro alternativas, clave, solución y análisis de distractores.
- Autores y revisores son distintos; los ítems deben pasar esquema, digest, portabilidad y detección de duplicados.
- Destino: namespace reservado `_Banco_Items_PAES/` dentro de la bóveda PAES M1 resuelta de forma segura.

## No objetivos

- No copiar, transcribir ni adaptar preguntas oficiales DEMRE.
- No publicar en Firebase ni incorporar los ítems a un ensayo público.
- No completar los otros 18 cupos del piloto.

## Enfoque

Se crearán primero bundles canónicos fuera de la bóveda, se revisarán de forma independiente y solo los artefactos aprobados se copiarán al namespace reservado mediante vista previa y commit explícito. Se eligieron dos niveles y ejes distintos para probar tanto un caso accesible como uno avanzado.

## Éxito

Dos notas Markdown autocontenidas y sus exportaciones portables validan sin errores, mantienen su hash canónico, no presentan duplicidad entre sí ni con el corpus disponible, y quedan legibles desde Obsidian.

## Producción rápida v1

Los dos encargos forman un lote de dos cupos. La meta aspiracional de un ítem por minuto por agente orienta la producción. Cada ítem pasa por controles automáticos y una revisión integral independiente. M1-02 sigue la vía ordinaria salvo incidencias. M2-05 recibe la revisión completa por su dificultad 5. El coordinador escala también fallos, ambigüedad y casos especiales. Un auditor independiente revisa en profundidad uno de los dos cupos, elegido de forma determinista al abrir el lote. El cierre exige ambos exports, las actas vigentes y PASS para ese alcance. [Modo rápido v1](../../../paes-agents/fast-production.md)
