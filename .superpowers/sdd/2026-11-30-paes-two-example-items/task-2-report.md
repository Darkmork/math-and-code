# Candidato M2-05, versión 1

El autor `autor-m2-05-fast` entrega el candidato en `PARALLEL_REVIEW`. La nota y la exportación están en `staging/M2-05/`. La huella SHA-256 del paquete de partida es `a064355a2e1ff18e8853e2c3cfa1ae719b079982c4a2396b47f1ea8512766e24`. La nota presenta el registro de una señal mediante una tabla de aumentos y pide una expresión para el tiempo entre dos lecturas arbitrarias.

| Control del autor | Resultado |
| --- | --- |
| Cupo y currículo | Coincidencia con M2-05 y pilot-m2-05, Álgebra y funciones, Representar, nivel objetivo 5, 165 segundos, cuatro alternativas y clave C. Contenido presente en el currículo M2 verificado admision-2027. |
| Fuente | Registro demre-m2-admision-2027 verificado por validateSource, usado únicamente para seleccionar el contenido curricular. Enunciado, datos, soluciones y alternativas de creación propia. |
| Esquema y flujo | El candidato pasa JSON Schema 2020-12 y validateItem. Intentar la calibración en memoria produjo el rechazo esperado por ausencia de los cuatro dictámenes independientes. |
| Exportación | La nota pasó validatePortableItem. Su nueva exportación coincide íntegramente con el archivo JSON y verifyPortableExport validó su contenido y digest. |
| Alternativas y distractores | runItemValidation devolvió needs_review, sin errores. El comparador aritmético delega las cuatro expresiones simbólicas al revisor. Las cuatro expresiones dan tres minutos para el primer par de lecturas; para el segundo par solo C devuelve tres. |
| Búsqueda de duplicados | Cero coincidencias automáticas contra M1-02 y la plantilla canónica. La cobertura de este control se limita a esos dos registros del repositorio. |
| Pruebas focales | 273 pruebas aprobadas en paes-curriculum, paes-item-workflow, paes-item-validation y paes-obsidian-item. |

La dificultad y el tiempo son estimaciones editoriales del encargo. El candidato queda listo para que el revisor resuelva primero Enunciado, Datos y Alternativas y luego contraste la solución, clave, distractores y trazabilidad.
