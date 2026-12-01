# Equipo multiagente para ítems PAES M1/M2

## Intención

Construir un sistema editorial reproducible que lea el material autorizado de la bóveda Obsidian `PAES M1`, investigue fuentes gratuitas compatibles y produzca ítems originales M1/M2 para el banco aislado de ensayos de la aplicación. El objetivo no es generar preguntas en volumen sin control, sino obtener ítems trazables, matemáticamente correctos, originales y ensamblables en ensayos equilibrados.

## Alcance inicial

- Inventariar la bóveda sin modificar el material existente.
- Versionar el marco curricular utilizado por cada ítem.
- Definir agentes persistentes mediante prompts, contratos y salidas estructuradas.
- Mantener en Obsidian una nota autónoma y legible por cada ítem aprobado o en revisión.
- Crear validadores automáticos para esquema, claves, opciones, procedencia y estados editoriales.
- Ejecutar un piloto de 20 ítems: 10 M1 y 10 M2.
- Importar al banco `examQuestions`/`examQuestionAnswers` únicamente ítems aprobados y mediante una operación explícita posterior.

No incluye calibración psicométrica real, publicación automática, extracción masiva de material protegido ni modificación de notas originales de Obsidian. La única escritura permitida en la bóveda será dentro de una carpeta nueva y reservada para este banco.

## Obsidian como fuente editorial portable

La bóveda será la fuente de consulta humana y el repositorio editorial canónico. Cada ítem se guardará como una nota Markdown autocontenida dentro de una carpeta reservada, propuesta como `_Banco_Items_PAES/`, sin tocar las carpetas existentes. El nombre definitivo se confirmará al resolver la ruta real de la bóveda.

Una nota representa exactamente un ítem y contiene:

- frontmatter YAML con todos los metadatos, estado, versión y trazabilidad;
- prueba (`M1` o `M2`), eje, habilidad y dificultad como propiedades obligatorias y consultables en Obsidian;
- enunciado completo;
- cuatro alternativas;
- clave y solución desarrollada;
- justificación de cada distractor;
- historial y evidencia de las revisiones;
- vínculos relativos a activos locales del propio ítem.

La matemática se almacena como texto LaTeX/MathJax válido (`$...$` y `$$...$$`), nunca como una captura cuando puede expresarse simbólicamente. Tablas simples se guardan como Markdown; gráficos, diagramas o figuras indispensables se guardan como SVG o PNG local con texto alternativo, procedencia y dimensiones. Ningún ítem depende de una ruta absoluta, una nota externa imprescindible o un enlace web para ser resuelto.

Cada carpeta de ítem será portable como unidad:

```text
_Banco_Items_PAES/items/M1-NUM-000001/
├── M1-NUM-000001.md
└── assets/
    └── figura-01.svg
```

Un exportador determinista convertirá esa nota a JSON validado para la aplicación. Copiar la carpeta del ítem a otra bóveda conservará contenido, matemática, solución y activos. El archivo Markdown es la fuente editorial; JSON y registros de Firestore son derivados y nunca se editan como autoridad paralela.

## Evidencia disponible

M1 se apoya en el Temario PAES Regular Competencia Matemática 1, Admisión 2027, publicado por DEMRE el 19 de marzo de 2026. La configuración verificada es 65 preguntas de selección múltiple con cuatro opciones, 60 puntuables y 2 horas 20 minutos. Los ejes son Números, Álgebra y funciones, Geometría, y Probabilidad y estadística; las habilidades son Resolver problemas, Modelar, Representar y Argumentar.

M2 se apoya en el PDF oficial `Temario Regular Prueba Competencia Matemática 2 (M2)`, Proceso de Admisión 2027, publicado por DEMRE el 19 de marzo de 2026. La configuración verificada es 55 preguntas de selección múltiple con respuesta única y 4 o 5 opciones, 50 puntuables, inclusión de preguntas de Suficiencia de Datos y 2 horas 20 minutos. Su referencia curricular abarca formación general de 7° básico a 4° medio y conserva los cuatro ejes y las cuatro habilidades de M1.

M2 puede evaluar todos los conocimientos M1 y agrega oficialmente:

- **Números:** números reales, matemática financiera y logaritmos.
- **Álgebra y funciones:** clasificación de soluciones de sistemas 2×2; funciones potencia, exponencial y logarítmica; funciones seno y coseno.
- **Geometría:** homotecia, razones trigonométricas, relaciones métricas en la circunferencia, esfera y rectas en el plano.
- **Probabilidad y estadística:** dispersión, probabilidad condicional, permutación y combinatoria, modelos binomial y normal.

Fuente oficial: `https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m2.pdf`. La ficha web asociada contiene una inconsistencia textual al mencionar “Admisión 2026”, pero el PDF y su introducción identifican explícitamente Admisión 2027. No se inferirán cuotas por eje, habilidad o dificultad desde una forma liberada.

## Enfoques considerados

### Cadena lineal

Es simple, pero descubre errores tarde y hace que un revisor lento detenga toda la producción.

### Células por lote — elegido

Autores trabajan en paralelo y los validadores matemático, lingüístico y de originalidad revisan independientemente. Un coordinador controla estados y arbitra, sin redactar ni aprobar su propio trabajo. Ofrece el mejor equilibrio entre velocidad, trazabilidad y separación de responsabilidades.

### Mercado de propuestas

Varios autores compiten sobre el mismo brief. Se reserva para ítems M2 complejos, ítems ancla o borradores que fallen dos ciclos de revisión.

## Agentes

1. **Coordinador editorial:** asigna identificadores, lotes y estados; impide autoaprobación.
2. **Curador de bóveda:** convierte material autorizado en fichas conceptuales sin entregar texto para copiar.
3. **Investigador de fuentes:** usa fuentes oficiales o con licencia compatible y registra licencia, URL, fecha y restricciones.
4. **Planificador curricular:** crea briefs con prueba, eje, contenido, habilidad, representación, dificultad y errores objetivo.
5. **Constructor M1:** produce ítems dentro del marco M1 versionado.
6. **Constructor M2:** produce ítems dentro del marco oficial M2 Admisión 2027 verificado y distingue preguntas regulares de Suficiencia de Datos.
7. **Validador matemático:** resuelve sin consultar primero la clave declarada y busca contraejemplos.
8. **Revisor lingüístico y de accesibilidad:** controla claridad, neutralidad, carga lectora y consistencia visual.
9. **Auditor de originalidad y derechos:** revisa similitud literal, semántica, estructural y compatibilidad de licencia.
10. **Calibrador provisional:** aplica una rúbrica reproducible 1–5; nunca la presenta como psicometría.
11. **Ensamblador:** usa sólo versiones aprobadas y no modifica ítems.

## Flujo editorial

```text
NECESIDAD -> BRIEF -> BORRADOR -> VALIDACION_PARALELA
-> CORRECCION -> REVALIDACION -> CALIBRADO_PROVISIONAL
-> APROBADO -> DISPONIBLE_PARA_ENSAYO -> PILOTEADO
-> CALIBRADO_EMPIRICAMENTE | RETIRADO
```

Cualquier cambio de enunciado, datos, figura, alternativas o clave invalida la aprobación matemática anterior. Dos devoluciones por el mismo defecto escalan al coordinador. Un problema de derechos exige rediseño desde el brief, no sustitución superficial de palabras o números.

## Contrato de un ítem

Cada registro debe incluir como mínimo:

- `itemId`, `version`, `status`, `test` y `curriculumVersion`;
- eje, unidad, contenido, habilidad y demanda cognitiva;
- enunciado, cuatro opciones, clave y solución reproducible;
- explicación matemática de cada distractor;
- representaciones y activos con procedencia y texto alternativo;
- tiempo y dificultad provisional con confianza explícita;
- linaje de fuentes y nota de transformación;
- revisores distintos del autor;
- veredictos matemático, lingüístico y de derechos;
- comprobación de duplicados e historial de cambios.

La parte pública se proyectará a `examQuestions`; la clave, resolución, distractores y evidencia de validación permanecerán en `examQuestionAnswers` o en el manifiesto editorial privado. El sistema existente de aislamiento del banco se conserva.

El manifiesto privado y el registro público se generan desde la nota canónica de Obsidian. Antes de exportar se comprueba que todos los enlaces sean relativos, que los activos existan y que las expresiones matemáticas puedan renderizarse. La exportación incluye un hash del Markdown canónico para detectar divergencias posteriores.

Las propiedades curriculares mínimas de cada nota serán:

```yaml
prueba: M1
eje: algebra_y_funciones
habilidad: resolver_problemas
dificultad:
  nivel: 3
  etiqueta: intermedia
  tipo: editorial_provisional
  justificacion: "Requiere conectar dos representaciones y tres inferencias."
```

`eje` debe pertenecer al temario versionado de la prueba. `habilidad` debe ser una de las categorías oficiales vigentes —Resolver problemas, Modelar, Representar o Argumentar— y debe corresponder a lo que el estudiante realmente necesita hacer. La dificultad usa inicialmente una escala 1–5 (`muy_baja`, `baja`, `intermedia`, `alta`, `muy_alta`) con justificación y confianza; después del pilotaje conserva por separado los indicadores empíricos para no confundir estimación con medición.

## Originalidad y derechos

- “Gratuito” no se interpreta como “libre de derechos”.
- El autor recibe fichas conceptuales, no una pregunta fuente para parafrasear.
- No se reproducen ni transcriben ítems oficiales o comerciales.
- Deben cambiar sustantivamente la estructura de razonamiento, el contexto, los datos, la representación y los distractores.
- Toda fuente registra titular, licencia, uso permitido, atribución y evidencia.
- Licencia incierta implica `BLOCKED`.
- Material DEMRE sirve para verificar marco, estilo y nivel; se respetarán sus restricciones sobre reproducción y entrenamiento de IA.

## Validación

Un ítem no puede pasar a `APROBADO` si:

- no pertenece literalmente al temario versionado;
- falta prueba, eje, habilidad o dificultad, o alguno no coincide con el temario versionado;
- falta una de las cuatro alternativas o existe más de una clave defendible;
- datos, unidades, dominio o redondeo son insuficientes;
- un distractor no corresponde al error declarado;
- autor y revisor matemático coinciden;
- falta fuente/licencia o la transformación es superficial;
- contiene una imagen sin procedencia o texto alternativo;
- su prueba es M2 y utiliza un contenido fuera del temario M1 o de las extensiones M2 verificadas;
- es de Suficiencia de Datos pero no aplica el formato y la lógica de respuesta definidos para esa familia.

La dificultad editorial usa escala 1–5 y registra pasos, abstracción, integración de representaciones, carga técnica, estrategia y fuerza de distractores. Sólo un pilotaje puede aportar dificultad, discriminación y funcionamiento empírico.

## Ensamblaje

Los ensayos se generan desde un blueprint versionado que fija cobertura, dificultad objetivo, variedad de representaciones, tiempo, balance de claves y ausencia de dependencias. No pueden convivir ítems de la misma familia o con similitud excesiva, ni preguntas que revelen la respuesta de otra.

## Piloto y criterio de éxito

El piloto contiene 10 ítems M1 y 10 M2 distribuidos entre los cuatro ejes. Éxito significa:

- 100 % de los ítems con esquema válido y trazabilidad curricular;
- 100 % con solución independiente y clave única;
- cero autoaprobaciones;
- cero fuentes con licencia desconocida;
- cero importaciones o publicaciones implícitas;
- 100 % de las notas portables sin rutas absolutas ni dependencias faltantes;
- equivalencia verificada entre la nota Obsidian y su JSON derivado;
- manifiesto final con aceptados, rechazados y motivos.

