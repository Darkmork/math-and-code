# Ítem M2-05 aprobado, versión 1

El coordinador aprobó M2-05 tras la resolución independiente del revisor matemático ciego y la evaluación del revisor integral. El autor `autor-m2-05-fast` entregó el candidato inicial en `PARALLEL_REVIEW`. La nota y la exportación están en `staging/M2-05/`. La huella SHA-256 del paquete de partida es `a064355a2e1ff18e8853e2c3cfa1ae719b079982c4a2396b47f1ea8512766e24`. La nota presenta el registro de una señal mediante una tabla de aumentos y pide una expresión para el tiempo entre dos lecturas arbitrarias.

| Control del autor | Resultado |
| --- | --- |
| Cupo y currículo | Coincidencia con M2-05 y pilot-m2-05, Álgebra y funciones, Representar, nivel objetivo 5, 165 segundos, cuatro alternativas y clave C. Contenido presente en el currículo M2 verificado admision-2027. |
| Fuente | Registro demre-m2-admision-2027 verificado por validateSource, usado únicamente para seleccionar el contenido curricular. Enunciado, datos, soluciones y alternativas de creación propia. |
| Esquema y flujo | El candidato pasa JSON Schema 2020-12 y validateItem. Intentar la calibración en memoria produjo el rechazo esperado por ausencia de los cuatro dictámenes independientes. |
| Exportación | La nota pasó validatePortableItem. Su nueva exportación coincide íntegramente con el archivo JSON y verifyPortableExport validó su contenido y digest. |
| Alternativas y distractores | runItemValidation devolvió needs_review, sin errores. El comparador aritmético delega las cuatro expresiones simbólicas al revisor. Las cuatro expresiones dan tres minutos para el primer par de lecturas; para el segundo par solo C devuelve tres. |
| Búsqueda de duplicados | Cero coincidencias automáticas contra M1-02 y la plantilla canónica. La cobertura de este control se limita a esos dos registros del repositorio. |
| Pruebas focales | 273 pruebas aprobadas en paes-curriculum, paes-item-workflow, paes-item-validation y paes-obsidian-item. |

## Aprobación

El revisor matemático ciego obtuvo C y descartó A, B y D al usar las lecturas 15 y 33. El revisor integral emitió dictámenes favorables sobre lenguaje, derechos y duplicados tras cotejar 3.360 registros locales. Estimó una dificultad editorial de 11/12, correspondiente al nivel 5, con 165 segundos y confianza 0,7. La nota incorpora los cuatro dictámenes, la justificación de la calibración y la decisión de aprobación del coordinador.

| Comprobación sobre la versión aprobada | Resultado |
| --- | --- |
| Huella del contenido revisado | `fdd2379bb4754140c32449c850362b86a23fb61b5375b0a28d4accc0b8850b68` en las transiciones de calibración y aprobación |
| Huella de la exportación final | `7af1b0af08a6e7fd2da2aa3df19a8acd87efcdc0cf9de53d98cca4d3242880a4` |
| Validación canónica | validateItem con requireReviewedDigest y JSON Schema 2020-12 aprobaron la versión 1. Un cambio de prueba en el enunciado invalidó la huella en memoria. |
| Portabilidad | La nueva exportación coincide con el JSON guardado. validatePortableItem y verifyPortableExport verificaron nota, campos y huella. |
| Task 6 | Cero errores y cero coincidencias al contrastar con M1-02, la plantilla y 50 preguntas del volcado local. El estado automático needs_review identifica las cuatro fórmulas simbólicas. La revisión matemática ciega registrada en la nota resuelve su unicidad. |
