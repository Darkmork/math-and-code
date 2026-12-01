# Catálogo de semillas abstractas PAES

El catálogo v1 reúne diez fichas M1 y diez M2. Cada ficha identifica una familia de versión 2, su eje y habilidad, y sus cinco modos implementados. Los cien vínculos se comprueban contra los módulos en el repositorio. Las decisiones de dificultad son variables de diseño editorial. La calibración de su efecto requiere resultados de aplicación.

Para redactar los descriptores se consultaron los dos informes de patrones del corpus, los módulos de familias y los registros curriculares locales. Las fichas describen relaciones matemáticas con etiquetas breves e identifican tareas, representaciones y errores. Cuando un informe emplea una consigna o una habilidad distinta para un patrón afín, la ficha sigue la implementación de la familia.

El registro de fuentes contiene los temarios DEMRE M1 y M2 con uso curricular. La procedencia del patrón remite a la familia del repositorio bajo la categoría `otros`. Los registros consultados carecen de respaldo para adjudicar una familia específica a Moraleja o Calafate. El catálogo conserva esa incertidumbre y excluye permisos inferidos, transcripciones, opciones, datos de problemas y rutas a fuentes privadas.

## Verificación

- Las pruebas de contrato y de semillas aprobaron 32 casos con `npm test -- scripts/paes-seed-cards.test.mjs scripts/paes-agent-contracts.test.ts`.
- La prueba de familias compara la versión, la clasificación, las representaciones y el conjunto de modos de cada implementación con su ficha. La de procedencia comprueba la referencia de cada prueba contra su currículo y sus usos registrados.
- Las pruebas de rechazo cubren vocabulario ajeno al catálogo, enunciados, alternativas, datos concretos, rutas, permisos de reproducción y pérdida de prohibiciones. Para ampliar el vocabulario, el descriptor debe incorporarse explícitamente al esquema.
