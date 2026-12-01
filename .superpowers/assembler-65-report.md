# Ensamblaje del ensayo M1 de 65 preguntas

El ensayo de prueba `m1-65-20261130` está en `~/.local/share/paes-generator/ensayos-m1/m1-65-20261130/`. Contiene 29 preguntas de la corrida `primera` y 36 de `segunda`. Las 65 conservan el estado editorial `DRAFT`. La carpeta se puede trasladar completa. `Ensayo.md` presenta enunciados, datos y alternativas, `Claves.md` enlaza cada respuesta con su ficha canónica, y `manifest.json` conserva orden, matriz, semilla, procedencia y huella de cada bundle.

| Dimensión | Distribución verificada en las notas |
| --- | --- |
| Ejes | Números 21, Álgebra y funciones 19, Geometría 12, Probabilidad y estadística 13 |
| Habilidades | Resolver problemas 27, Modelar 24, Representar 7, Argumentar 7 |
| Dificultad editorial | Nivel 1 · 0, nivel 2 · 7, nivel 3 · 51, nivel 4 · 7, nivel 5 · 0 |
| Claves | A 17, B 16, C 16, D 16 |
| Familias | 10 distintas, con un mínimo de 5 y un máximo de 7 preguntas |

La verificación independiente reexportó las 65 fichas, comprobó su huella contra el manifiesto y cotejó el Markdown con el bundle de origen. Verificó 65 identificadores y 65 ternas distintas de familia, modo y edición. `findDuplicates` devolvió cero coincidencias entre los 2.080 pares de la selección. Es un control de coincidencias textuales. La revisión pedagógica del ensayo sigue pendiente.

## Reproducción

Desde la raíz del repositorio, este comando crea una nueva copia temporal y mantiene intacta la corrida original. Requiere Node 22 y las dependencias del proyecto.

```sh
runs="$HOME/.local/share/paes-generator/benchmark-100-fix-064lxlj6"
salida=$(mktemp -d)
node scripts/paes-assemble-65.mjs \
  --run "$runs/primera" --run "$runs/segunda" \
  --matrix .superpowers/m1-exam-65-matrix.json \
  --out "$salida" --exam-id m1-65-20261130 --seed m1-65-20261130
```

El CLI comprueba los bundles, el Markdown fuente y la vinculación entre traza, cupo e ítem. Agrupa candidatos intercambiables, expresa las cuotas como sumas enteras acotadas y asigna variables individuales a los candidatos con conflictos. La propagación de cotas y la búsqueda exhaustiva resuelven todas las dimensiones a la vez. La semilla determina la prioridad de selección y el orden de las preguntas. El alcance de la matriz v1 son los borradores textuales M1 con cuatro alternativas del generador.

## Pruebas

Las siete pruebas del CLI cubren la exportación portable, las cuotas, la selección con alternativas en conflicto, la inviabilidad por duplicidad o por límite familiar, los totales inválidos, la protección de un vault a través de un enlace simbólico y los ítems regenerados. Una regresión específica comprueba que una nota fuente editada después de la exportación invalida la entrada.

Durante TDD se observaron las cuatro pruebas iniciales en rojo, el fallo por aceptar una nota modificada y el fallo por descartar una regeneración con nuevas fechas. Tras las correcciones, `npm test` pasó con 617 pruebas y 10 omitidas. Oxlint terminó sin observaciones en los dos archivos nuevos. Una segunda ejecución real con la misma semilla produjo un directorio idéntico, verificado mediante `diff -qr`.
