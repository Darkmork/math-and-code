# Plan de trabajo — Banco editorial y motor de ensayos

> Profesor Gangale · Versión 1.0 · 30 de noviembre de 2026

## 1. Objetivo

Construir un banco editorial exclusivo para ensayos, separado del banco de 3.280
ejercicios de las guías, capaz de:

1. proteger claves y resoluciones;
2. catalogar cada pregunta por contenido, habilidad y dificultad;
3. crear ensayos fijos, temáticos, diagnósticos y personalizados;
4. controlar cuántas preguntas nuevas y repetidas contiene cada ensayo;
5. registrar en qué ensayos fue usada cada pregunta;
6. generar versiones reproducibles, revisables y publicables;
7. entregar métricas útiles para alumnos y profesor.

Las preguntas de las guías pertenecen al trabajo secuencial de clases y quedan fuera
del motor de ensayos. El primer objetivo comercial es que el profesor pueda crear y publicar un ensayo
sin editar código, sabiendo exactamente su cobertura, dificultad y porcentaje de
preguntas nuevas.

## 2. Principios del producto

- **La pregunta es el activo principal.** No se publica ni modifica sin trazabilidad.
- **La clave nunca llega al navegador antes de corregir.** Toda corrección se hace en servidor.
- **Ensayo fijo y práctica adaptativa son productos distintos.** Un ensayo comparable usa
  las mismas preguntas para todos sus participantes; una práctica puede personalizarse.
- **La dificultad se mide y también se revisa.** Parte con una estimación editorial y se
  recalibra con resultados reales.
- **Repetir no siempre es malo.** La repetición se configura deliberadamente y queda registrada.
- **Toda generación es reproducible.** Se guarda la plantilla, la semilla y la versión del banco.
- **Nada generado se publica automáticamente.** Primero se crea un borrador y el profesor aprueba.

## 3. Resultado cuantitativo esperado

### Al finalizar la primera versión

- 100% de las claves fuera de los documentos legibles por alumnos.
- 100% del banco exclusivo de ensayos auditado estructuralmente.
- 100% con eje, tema, habilidad y banda de dificultad válidos, o marcadas explícitamente
  como `needs_review`.
- 0 ensayos publicados con una cantidad distinta de la configurada.
- 0 preguntas duplicadas dentro del mismo ensayo.
- 100% de los ensayos con porcentaje de preguntas nuevas y repetidas visible.
- 100% de las preguntas con contador de usos y fecha de último uso.
- Generación de un borrador de ensayo en menos de 10 segundos.
- Historial reproducible de cada versión publicada.

### Indicadores del preuniversitario

- ensayos iniciados y terminados;
- tasa de finalización;
- promedio y mediana de aciertos;
- dificultad real por pregunta;
- rendimiento por eje, tema y habilidad;
- preguntas nunca utilizadas;
- preguntas sobreutilizadas;
- cobertura del banco por nivel y tema;
- diferencia de desempeño entre ensayos consecutivos.

## 4. Tipos de ensayo

| Tipo | Uso | Composición |
|---|---|---|
| Completo M1 | Simulación periódica | Cobertura de los cuatro ejes y duración configurada |
| Completo M2 | Simulación periódica | Cobertura de los cuatro ejes y contenidos propios de M2 |
| Temático | Reforzar una unidad | Uno o varios temas, capítulos o habilidades |
| Por eje | Diagnóstico amplio | Números, Álgebra y Funciones, Geometría o Probabilidad y Estadística |
| Diagnóstico | Detectar brechas | Muestra equilibrada de habilidades; no se usa como ranking |
| Nivelación | Inicio del proceso | Mayor proporción de preguntas fáciles e intermedias |
| Avanzado | Preparación final | Mayor proporción de preguntas intermedias y difíciles |
| Personalizado | Necesidad puntual | Selección manual o reglas elegidas por el profesor |

Los ensayos oficiales del preuniversitario serán fijos. Todos los alumnos que rindan una
publicación determinada recibirán la misma versión. Más adelante se puede añadir práctica
adaptativa como una función separada.

## 5. Modelo de dificultad

### 5.1 Escala editorial

Cada pregunta tendrá dos campos:

- `difficultyLevel`: número de 1 a 5;
- `difficultyBand`: `easy`, `intermediate` o `hard`.

Conversión inicial:

| Nivel | Banda | Interpretación |
|---:|---|---|
| 1 | Fácil | Aplicación directa, un paso o reconocimiento |
| 2 | Fácil | Procedimiento rutinario con pocos pasos |
| 3 | Intermedia | Integra conceptos o requiere elegir estrategia |
| 4 | Difícil | Modelación, razonamiento o varios pasos dependientes |
| 5 | Difícil | Problema no rutinario, distractores fuertes o alta abstracción |

Además se guardará:

- `difficultySource`: `editorial`, `historical` o `mixed`;
- `difficultyConfidence`: valor entre 0 y 1;
- `estimatedSeconds`;
- `needsDifficultyReview`.

### 5.2 Calibración con uso real

Cuando una pregunta tenga al menos 30 respuestas válidas, se calcula:

- tasa de acierto;
- tasa de omisión;
- tiempo mediano;
- desempeño de cada distractor;
- diferencia de acierto entre alumnos de alto y bajo desempeño.

La aplicación no cambia automáticamente la clasificación editorial. Sugiere una nueva
dificultad para que el profesor la acepte o rechace.

### 5.3 Perfiles predeterminados de ensayo

| Perfil | Fáciles | Intermedias | Difíciles |
|---|---:|---:|---:|
| Nivelación | 50% | 40% | 10% |
| Progresivo | 40% | 45% | 15% |
| Estándar | 30% | 50% | 20% |
| Exigente | 20% | 45% | 35% |
| Avanzado | 10% | 40% | 50% |

El generador convierte porcentajes a cantidades enteras y muestra el ajuste antes de crear
el borrador. El profesor también puede indicar cantidades exactas.

## 6. Política de preguntas nuevas y repetidas

Cada plantilla tendrá un `reusePolicy`:

| Modo | Comportamiento |
|---|---|
| `new_only` | Solo preguntas nunca usadas en ensayos publicados |
| `prefer_new` | Completa primero con nuevas y repite solo si falta inventario |
| `mixed` | Respeta un porcentaje explícito de nuevas y repetidas |
| `allow_repeat` | Puede reutilizar sin una proporción fija, respetando límites |
| `repeat_only` | Usa preguntas ya publicadas para repasos o versiones paralelas |

Configuraciones adicionales:

- `targetNewPercent`;
- `maxUsageCount` por pregunta;
- `cooldownDays` desde su último ensayo;
- `excludeExamIds` para no repetir respecto de ensayos específicos;
- `excludeSeriesId` para evitar repetición dentro de una serie;
- `allowPreviouslyCorrectForStudent`, solo para práctica personalizada;
- lista de preguntas bloqueadas o incluidas manualmente.

Si el banco no alcanza para cumplir las reglas, el sistema no debe incumplirlas en silencio.
Debe mostrar un informe de déficit por eje, tema y dificultad, y ofrecer:

1. reducir la cantidad;
2. permitir repeticiones;
3. ampliar temas;
4. cambiar la distribución de dificultad.

## 7. Trazabilidad de uso

Cada pregunta mostrará en el banco:

- cantidad de ensayos publicados en que apareció;
- cantidad de borradores en que aparece;
- fecha de último uso;
- lista de ensayos recientes;
- veces respondida;
- porcentaje de acierto y omisión;
- estado: nunca usada, disponible, en enfriamiento, sobreutilizada o bloqueada.

No se guardará una lista ilimitada dentro del documento de la pregunta. Se utilizará una
colección de relaciones y campos agregados para consultas rápidas.

## 8. Modelo de datos propuesto

### 8.1 Contenido público y privado

`questions/{questionId}` conserva exclusivamente los ejercicios de las guías y nunca
es consultada por el generador de ensayos.

`examQuestions/{questionId}` contendrá solamente:

```text
chapterId, level, axisId, topicId, skillId, text, options, images,
difficultyLevel, difficultyBand, estimatedSeconds, editorialStatus
```

`examQuestionAnswers/{questionId}` será privada y contendrá:

```text
correctKey, resolution, distractors, verificationStatus, verifiedAt, verifiedBy
```

Solo Cloud Functions y el profesor podrán leer `examQuestionAnswers`.

El banco inicial de ensayos se forma únicamente con contenido original aprobado.
Las preguntas oficiales DEMRE con estado `blocked-pending-permission` permanecen
excluidas hasta contar con autorización expresa. Nunca se completará inventario tomando
preguntas desde las guías.

### 8.2 Estadísticas agregadas

`questionStats/{questionId}`:

```text
publishedExamCount, draftExamCount, responseCount, correctCount, omittedCount,
medianResponseSeconds, lastUsedAt, lastPublishedExamId, suggestedDifficultyLevel
```

### 8.3 Plantillas

`examTemplates/{templateId}`:

```text
title, level, examType, status, totalQuestions, durationMinutes,
contentRules, difficultyRules, reusePolicy, publicationRules,
createdAt, updatedAt, createdBy
```

`contentRules` contiene cantidades o porcentajes por eje, capítulo, tema y habilidad.

### 8.4 Borradores y versiones

`examDrafts/{draftId}`:

```text
templateId, seed, bankVersion, questionIds, compositionSummary,
validationWarnings, status, createdAt, createdBy
```

`exams/{examId}` será una publicación inmutable:

```text
templateId, version, title, level, questionSnapshot, answerSnapshotId,
compositionSummary, seed, publishedAt, availableFrom, availableUntil,
durationMinutes, seriesId, status
```

Modificar un ensayo publicado crea una nueva versión; no altera los intentos anteriores.

### 8.5 Relación de uso

`examQuestionUsage/{examId_questionId}`:

```text
examId, questionId, templateId, examType, seriesId, version,
isRepeated, previousUsageCount, publishedAt
```

### 8.6 Intentos y respuestas

`examAttempts/{attemptId}`:

```text
examId, examVersion, studentId, startedAt, expiresAt, submittedAt,
answers, markedForReview, elapsedSeconds, status, resultId
```

Las claves no se guardan dentro del intento. `examResults/{resultId}` guarda el resultado
calculado por servidor y los agregados por eje, tema, habilidad y dificultad.

## 9. Asistente de creación en el administrador

La creación se realizará como un asistente de seis pasos.

### Paso 1 — Identidad

- nombre;
- M1 o M2;
- tipo de ensayo;
- serie o calendario;
- duración;
- cantidad total.

### Paso 2 — Cobertura

- distribución por eje;
- selección de capítulos;
- temas y habilidades incluidos;
- cantidades mínimas y máximas;
- preguntas obligatorias o excluidas.

La interfaz mostrará un gráfico y el inventario disponible para cada segmento.

### Paso 3 — Dificultad

- perfil predeterminado o distribución manual;
- cantidades fáciles, intermedias y difíciles;
- dificultad promedio esperada;
- tiempo estimado total.

### Paso 4 — Reutilización

- solamente nuevas;
- preferentemente nuevas;
- mezcla configurable;
- permitir repetidas;
- solamente repetidas;
- ensayos o series respecto de los cuales no debe repetir.

La pantalla debe anticipar: “48 nuevas, 12 repetidas; 80% de novedad”.

### Paso 5 — Generación y revisión

- generar con semilla;
- ver composición real;
- detectar duplicados;
- reemplazar una pregunta manteniendo sus restricciones;
- reordenar;
- bloquear preguntas elegidas;
- regenerar solamente un eje o nivel de dificultad;
- previsualizar como alumno;
- descargar borrador PDF.

### Paso 6 — Publicación

- fecha de apertura y cierre;
- alumnos o planes autorizados;
- intentos permitidos;
- mostrar o no resoluciones después de entregar;
- publicar ahora o programar.

## 10. Algoritmo de generación

1. Validar la plantilla.
2. Convertir porcentajes en cupos enteros.
3. Consultar candidatos por nivel, contenido y dificultad.
4. Excluir bloqueadas, inválidas, duplicadas y las impedidas por la política de uso.
5. Separar candidatas nuevas y repetidas.
6. Completar cada cupo según `reusePolicy`.
7. Aplicar diversidad: evitar variantes casi idénticas y exceso de una misma habilidad.
8. Ordenar el ensayo de acuerdo con la progresión configurada.
9. Guardar semilla, selección y resumen.
10. Ejecutar validaciones finales y dejar el ensayo en `draft`.

La selección debe utilizar un generador pseudoaleatorio con semilla, no `Math.random()`.
Misma plantilla, versión de banco y semilla deben producir la misma selección.

## 11. Validaciones obligatorias

Un borrador no puede publicarse si:

- tiene preguntas repetidas internamente;
- falta una clave privada;
- una clave no pertenece a las alternativas;
- falta enunciado o existen alternativas vacías;
- falta una imagen referenciada;
- no coincide la cantidad total;
- incumple cantidades mínimas por contenido;
- incumple la distribución de dificultad fuera de la tolerancia aprobada;
- contiene una pregunta en estado `needs_review` o `blocked`;
- no existe una versión inmutable de la selección.

Las advertencias no bloqueantes incluirán sobreutilización, dificultad con baja confianza,
tiempo estimado excesivo y escasez de preguntas nuevas.

## 12. Resultado para alumnos y profesor

### Alumno

- aciertos, errores y omisiones;
- tiempo utilizado;
- rendimiento por eje;
- rendimiento por dificultad;
- temas que debe reforzar;
- guía recomendada;
- comparación con sus propios ensayos anteriores.

No se mostrará “puntaje oficial”. Si se implementa una estimación, se llamará **indicador
de preparación** y tendrá su metodología documentada.

### Profesor

- tasa de inicio y finalización;
- promedio, mediana y dispersión;
- desempeño por eje, tema y habilidad;
- preguntas demasiado fáciles o difíciles;
- distractores que no funcionan;
- alumnos que requieren apoyo;
- comparación entre versiones y fechas.

## 13. Fases de implementación

### Fase 0 — Auditoría y decisiones de producto

Duración estimada: 3 a 5 días.

- conservar las 3.280 preguntas de las guías sin incorporarlas al generador;
- migrar y auditar el inventario original elegible a `examQuestions`;
- mantener fuera del banco toda pregunta DEMRE pendiente de permiso;
- auditar metadatos, resoluciones, imágenes y duplicados del banco de ensayos;
- medir inventario por eje, tema y dificultad;
- decidir cuándo se muestran las resoluciones;
- definir roles y política de acceso;
- fijar formatos iniciales de ensayo.

**Salida:** informe cuantitativo del banco y catálogo normalizado.

### Fase 1 — Seguridad de las respuestas

Duración estimada: 1 a 2 semanas.

- conservar `questionAnswers` como clave privada de las guías y crear
  `examQuestionAnswers` para el banco independiente de ensayos;
- migrar claves, resoluciones y distractores;
- eliminar `correctKey` de lecturas del alumno;
- implementar `checkGuideAnswer` server-side;
- actualizar reglas y pruebas;
- verificar que las claves no aparezcan en HTTP, React ni almacenamiento local.

**Salida:** banco protegido sin perder corrección individual.

### Fase 2 — Catálogo editorial y dificultad

Duración estimada: 1 a 2 semanas.

- normalizar ejes, temas y habilidades;
- convertir dificultad actual a niveles 1–5;
- añadir estado editorial;
- crear auditoría y edición masiva en admin;
- añadir filtros de cobertura, dificultad y uso;
- preparar detección exacta de duplicados.

**Salida:** 100% de preguntas válidas o explícitamente pendientes de revisión.

### Fase 3 — Motor de plantillas y borradores

Duración estimada: 2 a 3 semanas.

- crear colecciones y reglas;
- implementar el asistente de creación;
- desarrollar el generador con semilla;
- implementar políticas de preguntas nuevas y repetidas;
- mostrar déficit de inventario;
- crear reemplazo y regeneración parcial;
- guardar composición y uso.

**Salida:** el profesor genera y revisa ensayos sin publicarlos todavía.

### Fase 4 — Publicación y ejecución

Duración estimada: 2 a 3 semanas.

- publicar versiones inmutables;
- crear `/ensayos` y `/ensayos/:attemptId`;
- temporizador, autoguardado y marcado para revisión;
- corrección server-side;
- reanudación y finalización automática;
- resultados por eje, tema y dificultad;
- integrar el acceso desde el panel del alumno.

**Salida:** primer ensayo fijo completo, seguro y medible.

### Fase 5 — Métricas y calibración

Duración estimada: 1 a 2 semanas más acumulación de respuestas.

- estadísticas por pregunta;
- panel de uso y sobreutilización;
- sugerencias de recalibración;
- evolución individual;
- exportación CSV;
- embudo de ensayo iniciado, entregado y revisado.

**Salida:** decisiones editoriales sustentadas en resultados reales.

### Fase 6 — Práctica adaptativa

Solo después de estabilizar ensayos fijos.

- diagnóstico personalizado;
- prácticas de refuerzo;
- exclusión de preguntas dominadas;
- repetición espaciada;
- recomendación de guía siguiente.

La adaptación no alterará los ensayos usados para comparar alumnos.

## 14. Primera versión publicable

La primera entrega no necesita todos los formatos. Debe incluir:

- ensayo temático;
- ensayo completo M1;
- perfiles Nivelación, Estándar y Avanzado;
- modos `new_only`, `mixed` y `allow_repeat`;
- historial de uso por pregunta;
- borrador, revisión y publicación;
- corrección segura;
- resultado por eje y dificultad.

M2, calibración automática y práctica adaptativa pueden incorporarse después de validar M1.

## 15. Pruebas y criterios de aceptación

1. Una plantilla de 60 preguntas con 30%/50%/20% genera exactamente 18 fáciles,
   30 intermedias y 12 difíciles.
2. `new_only` no selecciona ninguna pregunta presente en un ensayo publicado.
3. `mixed` con 80% de novedad genera la proporción solicitada o bloquea explicando el déficit.
4. La misma semilla reproduce la misma selección y orden.
5. Ningún ensayo contiene el mismo `questionId` dos veces.
6. Reemplazar una pregunta conserva eje, tema y dificultad requeridos.
7. Publicar crea registros de uso para todas las preguntas.
8. Despublicar no borra el historial de uso.
9. Un alumno no puede leer `questionAnswers`, `examQuestions` ni `examQuestionAnswers`.
10. La respuesta HTTP anterior a la entrega no contiene claves ni resoluciones privadas.
11. Los resultados se pueden recalcular desde la versión del ensayo y las respuestas.
12. Un intento iniciado antes de una nueva versión sigue asociado a su versión original.

## 16. Funciones postergadas deliberadamente

- profesor virtual;
- OCR de hojas;
- acceso institucional y cursos;
- notificaciones push;
- puntajes de corte;
- ampliación a otras asignaturas.

Estas funciones no deben retrasar el motor de ensayos ni la protección del banco.

## 17. Orden recomendado de ejecución

1. Auditoría cuantitativa.
2. Protección de claves.
3. Normalización editorial y dificultad.
4. Registro de uso.
5. Plantillas.
6. Generación de borradores.
7. Revisión y publicación.
8. Ejecución por alumnos.
9. Métricas y calibración.
10. Adaptación y nuevas líneas de producto.

Este orden produce valor incremental y evita construir un generador sofisticado sobre datos
inseguros o inconsistentes.
