# Ensayo visual M1 de 65 preguntas

La forma `m1-visual-65-20261201` reúne 47 preguntas textuales y las 18 preguntas ilustradas de la corrida `m1-visual-18-v2`. Los registros están en estado editorial `DRAFT` para revisión. El cuadernillo muestra los enunciados, los datos, las figuras y cuatro alternativas por pregunta. Las claves y los enlaces a las soluciones están en un archivo separado. [Cuadernillo](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201/Ensayo.md) · [Claves](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201/Claves.md) · [Índice ilustrado](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201/contact-sheet.html) · [Manifiesto](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201/manifest.json)

| Eje | Posiciones | Textuales | Con figura | Total |
| --- | --- | ---: | ---: | ---: |
| Números | 1–21 | 19 | 2 | 21 |
| Álgebra y funciones | 22–41 | 17 | 3 | 20 |
| Geometría | 42–52 | 2 | 9 | 11 |
| Probabilidad y estadística | 53–65 | 9 | 4 | 13 |

La distribución de claves es A 17, B 16, C 16 y D 16. La forma cubre las 16 unidades del currículo M1 de Admisión 2027. Por habilidad hay 37 preguntas de resolver problemas, 8 de modelar, 13 de representar y 7 de argumentar. Los cinco niveles de dificultad editorial reúnen 7, 15, 24, 14 y 5 preguntas respectivamente.

## Integridad y originalidad

Cada posición coincide con el cupo de la matriz en número, identificador del cupo, eje, contenido, habilidad, dificultad, objetivo, representación, figura y clave. Los 65 ItemRecord pasan el esquema y el validador editorial del repositorio. El ensamblador compara la respuesta del certificado con la alternativa en la letra objetivo. Las pruebas matemáticas de los catálogos y los solvers visuales comprueban las respuestas.

La carpeta contiene 65 notas canónicas, 65 bundles JSON, 65 trazas y 18 SVG. En los ítems visuales esos cuatro archivos coinciden byte a byte con la corrida de origen. Cada export se comprueba contra la nota y los archivos de su carpeta. Las figuras se enlazan respecto de la nota en la ficha y respecto de la raíz en el cuadernillo. Se puede trasladar el directorio completo.

El detector `findDuplicates` devolvió cero coincidencias en 2.080 pares internos y en 226.850 comparaciones contra las 3.490 referencias de la exportación local. La huella SHA-256 de la exportación es `97e51bbf7c190ad9ad2705cc61f89c3f737733fff60f131c03b5bcc3a9b50827`. La revisión pedagógica y la calibración con respuestas de estudiantes siguen pendientes.

## Reproducción local

Desde la raíz del repositorio, la primera orden construye una copia con un identificador nuevo. La segunda reconstruye las expectativas desde las fichas y el corpus y las coteja con los archivos publicados.

```sh
paes_local="$HOME/.local/share/paes-generator"
figuras="$paes_local/visual-65/m1-visual-18-v2"
referencias="$paes_local/benchmark-100-20261130/references-02.json"
destino="$paes_local/ensayos-m1"

node scripts/paes-build-visual-exam-65.mjs \
  --visual-run "$figuras" --references "$referencias" \
  --out "$destino" --exam-id m1-visual-65-replica

node scripts/paes-build-visual-exam-65.mjs \
  --visual-run "$figuras" --references "$referencias" \
  --verify "$destino/m1-visual-65-20261201"
```

El ensamblador comprueba los archivos en una carpeta temporal antes de publicarlos mediante un renombrado. Rechaza claves incoherentes, opciones equivalentes detectadas, asignaciones repetidas, referencias vacías y destinos ocupados. La verificación también detecta alteraciones en el cuadernillo, la hoja de claves, el índice y los archivos individuales.

## Verificación de la copia entregada

La forma se generó con los catálogos de los commits `f7dc70d` y `f517db5`. Un segundo proceso ejecutó `--verify` en el directorio definitivo y reprodujo los 65 registros y las cifras de duplicidad. El SHA-256 de su manifiesto es `25adaefb78f13550fafbd8c64499100a541cffe21e97f41edf283409cf0c1b98`.

Chromium, mediante gstack `/browse`, cargó las 18 figuras y las 65 tarjetas del índice. Sus 197 enlaces locales respondieron con HTTP 200. A 375 píxeles el contenido ocupó el ancho disponible y todas las imágenes quedaron dentro de la pantalla.

Las 10 pruebas del ensamblador cubren el ciclo completo, traslado, reutilización exacta de los archivos visuales, detección de alteraciones, concordancia con el blueprint, clave del certificado y rechazo de duplicados. La suite completa, ejecutada con `PAES_REFERENCE_CORPUS` apuntando a la exportación local, pasó 841 pruebas y omitió 10. Oxlint terminó con los dos avisos preexistentes de React en AuthContext y DailyChallenge. El build de producción terminó con el aviso de tamaño del fragmento de Firebase.
