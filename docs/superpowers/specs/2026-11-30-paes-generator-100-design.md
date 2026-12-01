# Diseño — generador PAES 100/30

## Objetivo

Generar 100 borradores PAES originales y portables en menos de 30 minutos a partir de 20 familias matemáticas revisables: diez M1 y diez M2, con cinco variantes sustantivas por familia.

## Principios

- La bóveda se consulta para extraer estructuras abstractas; no se copian textos, datos ni alternativas.
- Cada familia define parámetros, restricciones, solución exacta y distractores calculados.
- Cada variante debe tener una única clave y alternativas distintas después de normalizar.
- El generador produce notas canónicas `DRAFT`, exportaciones portables y trazas privadas reproducibles.
- Cinco formas contienen 20 ítems cada una; una familia aparece una vez por forma.
- El tiempo de generación se mide separado del tiempo de revisión y aprobación.
- El lote no se escribe en Obsidian ni Firebase automáticamente.

## Controles mínimos por ítem

- Esquema, currículo, metadatos y portabilidad.
- Solución exacta y clave reconstruida desde los datos visibles.
- Cuatro alternativas únicas y distractores asociados a errores definidos.
- Detección de duplicados entre los 100 y contra el corpus disponible.
- Identidades, familias, semillas y versiones reproducibles.

## Salida

`paes-generated/<runId>/` contiene cinco formas, 100 notas/bundles, manifiestos, trazas y `benchmark.json`. El estado exitoso es `READY_FOR_REVIEW`; la aprobación editorial usa el flujo rápido existente.
