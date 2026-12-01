# PAES Generator 100/30 Implementation Plan

> **For agentic workers:** implement in parallel only across disjoint family packs; integrate through the generator contract.

**Goal:** Producir y validar 100 borradores PAES en menos de 1.800 segundos.

**Spec:** `docs/superpowers/specs/2026-11-30-paes-generator-100-design.md`

## Global Constraints

- Diez familias M1 y diez M2; cinco variantes por familia.
- Contenido original; corpus local usado solo para patrones abstractos.
- Salida `DRAFT/READY_FOR_REVIEW`, nunca aprobación automática.
- Sin escritura automática en Obsidian o Firebase.
- Semilla reproducible y benchmark real de extremo a extremo.

### Task 1: Contrato y motor

- Crear contrato de familia, RNG determinista, plan de cinco formas, generación canónica, export portable, auditoría global y CLI.
- Probar 100 identidades, cobertura, reproducibilidad, claves únicas, rechazo de colisiones y salida incompleta bloqueada.

### Task 2: Diez familias M1

- Implementar diez familias numéricas/algebraicas/geométricas/estadísticas con solución y distractores programables.
- Probar cinco variantes sustantivas por familia y clave reconstruible.

### Task 3: Diez familias M2

- Implementar diez familias avanzadas programables, evitando figuras en esta primera versión.
- Probar cinco variantes sustantivas por familia y escalamiento de casos no demostrables.

### Task 4: Integración y benchmark

- Generar una corrida completa de 100, ejecutar validadores y duplicados, medir etapas y verificar 100 bundles.
- Documentar resultados reales, pendientes de revisión y comando reproducible.
