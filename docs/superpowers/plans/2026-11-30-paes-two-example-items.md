# Two PAES Example Items Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear, revisar, validar y guardar en Obsidian un ítem M1-02 y un ítem M2-05 originales.

**Architecture:** Dos autores producen notas canónicas separadas; revisores distintos verifican matemática y contrato. El coordinador genera bundles portables, ejecuta validadores y realiza una escritura explícita y aislada después del dry-run.

**Tech Stack:** Markdown/YAML, MathJax/LaTeX, Node.js, validadores `paes-*`, Obsidian.

**Spec:** `docs/superpowers/specs/2026-11-30-paes-two-example-items-design.md`

## Global Constraints

- No reproducir ni adaptar ítems oficiales DEMRE.
- Currículo `admision-2027`.
- No escribir en Firebase ni publicar en el banco de ensayos.
- Resolver la bóveda de forma segura y escribir solo en `_Banco_Items_PAES/`.
- Autor y revisor deben ser identidades diferentes.

## Review Focus

- Exactitud matemática y unicidad de una sola clave.
- Correspondencia exacta con slot, eje, habilidad, dificultad y clave objetivo.
- Distractores plausibles basados en errores distinguibles.
- Digest vigente y exportación portable verificable.
- Ausencia de similitud no resuelta con el otro ítem y el corpus disponible.

---

### Task 1: Autoría y revisión del ítem M1-02

**Files:**
- Create: staging temporal `M1-02.md` y bundle exportado.

**Interfaces:**
- Consumes: slot `M1-02`, plantilla canónica y registros curriculares.
- Produces: nota aprobada y export portable verificable.

- [ ] Redactar un ítem original de Números/Modelar, dificultad 2, cuatro opciones y clave B.
- [ ] Validar el esquema y comprobar que el fallo inicial corresponda al estado sin revisión.
- [ ] Encargar revisión matemática y editorial a un agente distinto del autor.
- [ ] Incorporar el veredicto, historial y digest vigentes.
- [ ] Ejecutar validación canónica, portabilidad y duplicados hasta obtener PASS.

### Task 2: Autoría y revisión del ítem M2-05

**Files:**
- Create: staging temporal `M2-05.md` y bundle exportado.

**Interfaces:**
- Consumes: slot `M2-05`, plantilla canónica y registros curriculares.
- Produces: nota aprobada y export portable verificable.

- [ ] Redactar un ítem original de Álgebra y funciones/Representar, dificultad 5, cuatro opciones y clave C.
- [ ] Validar el esquema y comprobar que el fallo inicial corresponda al estado sin revisión.
- [ ] Encargar revisión matemática y editorial a un agente distinto del autor.
- [ ] Incorporar el veredicto, historial y digest vigentes.
- [ ] Ejecutar validación canónica, portabilidad y duplicados hasta obtener PASS.

### Task 3: Auditoría conjunta y escritura en Obsidian

**Files:**
- Create: `<vault>/_Banco_Items_PAES/M1/M1-02/`
- Create: `<vault>/_Banco_Items_PAES/M2/M2-05/`

**Interfaces:**
- Consumes: los dos bundles aprobados.
- Produces: dos notas portables accesibles desde Obsidian.

- [ ] Ejecutar detección de duplicados cruzada y validar identidad `slotId`/`familyId`.
- [ ] Resolver la raíz real de la bóveda y mostrar un dry-run de las rutas exactas.
- [ ] Copiar únicamente los bundles aprobados al namespace reservado.
- [ ] Releer desde destino y verificar hashes, enlaces relativos y render matemático.
- [ ] Ejecutar las pruebas focales y `npm test`; registrar rutas finales sin publicar en Firebase.

## Self-review outcome

- Los dos ítems aprobados tienen tareas independientes y revisión separada.
- La escritura en Obsidian ocurre únicamente después de las validaciones.
- El plan no autoriza publicación ni creación de los otros 18 ítems.

### Aplicación del modo rápido v1 a las tareas 1–3

- [ ] Fijar el identificador del lote y los cupos M1-02 y M2-05 antes de repartir los briefs. Registrar el cupo seleccionado para la auditoría profunda del 10%, redondeada a un ítem.
- [ ] Ejecutar el preflight sobre cada entrega y encargar su revisión integral independiente con resolución ciega, evidencia por área y clave obtenida. El objetivo aspiracional es un ítem por minuto por agente.
- [ ] Tramitar la revisión completa de M2-05 por dificultad 5. Escalar M1-02 si se registra un fallo, ambigüedad o caso especial. Conservar las incidencias y revalidar las correcciones.
- [ ] Incorporar todas las actas vigentes y la auditoría profunda de la muestra. Repetir los controles y obtener PASS para los dos cupos antes de la escritura autorizada en la tarea 3. [Procedimiento y formato de manifiesto](../../../paes-agents/fast-production.md)
