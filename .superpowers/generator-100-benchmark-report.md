# Benchmark del generador PAES 100/30

El 30 de noviembre de 2026, la corrida `integracion-100-20261130-02` generó **100 borradores en 12,683 s** frente a una meta de 1.800 s. La ejecución completa, desde la extracción de referencias hasta el término de un segundo proceso de verificación, tomó **19,609 s de reloj** en Node v22.23.2. Los 100 ítems quedaron en `DRAFT` y las cinco formas en `READY_FOR_REVIEW`.

## Tiempos medidos

| Etapa | Segundos |
| --- | ---: |
| Adaptador de referencias, proceso completo | 0,567 |
| Preparación del plan y lectura del corpus | 0,033 |
| Generación, escritura y exportación | 6,475 |
| Auditoría interna | 6,176 |
| Total interno en benchmark.json | 12,683 |
| CLI de generación, proceso completo | 12,789 |
| CLI independiente con --verify, proceso completo | 6,252 |

Los tres procesos se ejecutaron consecutivamente. Las cifras por etapa están redondeadas. La preparación de las familias y el trabajo editorial tienen plazos separados.

## Alcance y descartes

El adaptador leyó 3.607 archivos Markdown. Reconoció 3.521 fichas individuales y 255 preguntas de miniensayos, eliminó una identidad repetida y 285 repeticiones de texto y conservó **3.490 referencias** (2.241 M1 y 1.249 M2). Extrajo el texto anterior a las alternativas de los formatos reconocidos, con los datos cuando están rotulados. La comparación cubre el texto extraído. Las figuras y el contenido de los PDF requieren otro método de comparación. Los bundles canónicos M1-02 y M2-05 elevaron el corpus externo a 3.492 registros. El JSON privado de referencias tiene SHA-256 `97e51bbf7c190ad9ad2705cc61f89c3f737733fff60f131c03b5bcc3a9b50827`.

Cada forma contiene diez M1, diez M2 y cinco claves de cada letra. Las 20 familias abarcan cinco modos cada una. Hubo 103 intentos para cubrir los 100 cupos. Pasaron 97 en el primero y tres en el segundo. Al reproducir los tres sorteos descartados, las familias informaron coincidencia entre alternativas en los modos presupuesto de `m1-tarifas`, amplitud de `m1-posiciones` y brecha de `m1-exponentes`. Hubo cero descartes por similitud en esta semilla.

La comprobación independiente reexportó las 100 notas, contrastó los bundles y trazas, reconstruyó las claves y repitió las auditorías. Los cinco preflights registraron cero errores y cero opciones sin comprobar. Hay 25 ítems M2 de dificultad alta para revisión completa y diez cupos de muestra para auditoría profunda, con dos coincidencias entre ambos grupos. La revisión editorial y la aprobación de los 100 ítems siguen pendientes.

Una primera corrida con la misma semilla completó los 100 cupos en 12,764 s internos. Antes de la corrida definitiva se ajustó el adaptador para retirar de cinco referencias una etiqueta editorial de pregunta piloto. Las dos corridas utilizaron el mismo motor y los mismos umbrales.

## Artefactos y reproducción

La corrida medida está en `~/.local/share/paes-generator/benchmark-100-20261130/integracion-100-20261130-02/`. Contiene el benchmark, el plan con las huellas de los insumos, las trazas, los preflights y las cinco carpetas de formas. El JSON de referencias está en `references-02.json` en la carpeta padre. La verificación requiere conservar ese archivo. Obsidian se consultó en modo de lectura. Toda la salida de la corrida quedó en el almacenamiento local privado.

Para repetir en un directorio nuevo desde la raíz del repositorio, con la misma semilla y un identificador distinto:

```sh
vault="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Obsidian/PAES/M1/PAES M1"
parent="$HOME/.local/share/paes-generator"
mkdir -p "$parent"
work=$(mktemp -d "$parent/repeticion.XXXXXX")
run=integracion-repetida
node scripts/paes-reference-corpus.mjs --vault "$vault" --output "$work/references.json"
node scripts/paes-generate-100.mjs --seed paes-100-20261130 --run-id "$run" \
  --out "$work" --reference-corpus "$work/references.json" \
  --corpus "$vault/_Banco_Items_PAES/M1/M1-02/M1-02.json" \
  --corpus "$vault/_Banco_Items_PAES/M2/M2-05/M2-05.json"
node scripts/paes-generate-100.mjs --verify "$work/$run"
```

## Verificación del repositorio

`npm test` pasó con 584 pruebas y diez omitidas en tres suites. Los dos tests nuevos usan fichas y miniensayos sintéticos. `npm run lint` terminó con dos advertencias existentes en AuthContext y DailyChallenge. `npm run build` terminó correctamente con el aviso de Vite sobre el tamaño del chunk de Firebase.
