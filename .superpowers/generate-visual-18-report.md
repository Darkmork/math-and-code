# Generación de los 18 ítems visuales M1

La corrida final `m1-visual-18-v2` completó los 18 cupos visuales del blueprint de Admisión 2027. Cada ítem usa el ejemplo numérico de su ficha, cuatro alternativas distintas y la clave que fija el cupo. Los 18 registros conservan estado editorial `DRAFT`. La dificultad y el tiempo son estimaciones editoriales.

| Eje | Cupos |
| --- | --- |
| Números | 02 y 06 |
| Álgebra y funciones | 35, 37 y 39 |
| Geometría | 42, 43, 44, 46, 48, 49, 50, 51 y 52 |
| Probabilidad y estadística | 53, 55, 59 y 63 |

## Resultados de la corrida

- [Hoja de contacto](/Users/jorgegangale/.local/share/paes-generator/visual-65/m1-visual-18-v2/contact-sheet.html)
- [Manifiesto de 18 ítems](/Users/jorgegangale/.local/share/paes-generator/visual-65/m1-visual-18-v2/manifest.json)
- [Ejemplo de una nota canónica con su figura](/Users/jorgegangale/.local/share/paes-generator/visual-65/m1-visual-18-v2/items/m1-visual-07/m1-visual-07.md)

El SHA-256 del manifiesto final es `efba8573dcd04e1113cd0c5a0274f5bd180d61ea5bed07205408bd8d83112de7`. Las rutas de sus entradas son relativas a la raíz de la corrida. Cada carpeta de ítem contiene una nota Markdown, su figura en `assets/<itemId>.svg`, el export JSON que incluye los bytes de la figura y la traza matemática. La traza conserva los parámetros reconstruidos, los datos del motor, las medidas verificables, la solución, la clave, los valores de los tres errores y los hashes. El código distingue el hash canónico del bundle del hash de los bytes del archivo JSON.

## Generación y comprobación

Desde el repositorio, el comando siguiente crea otra copia con un identificador nuevo.

```sh
node scripts/paes-generate-visual-items.mjs \
  --out ~/.local/share/paes-generator/visual-65 \
  --run-id m1-visual-replica
```

La publicación usa una carpeta temporal, relee y verifica sus archivos y la renombra al terminar. Reutilizar un identificador ocupado conserva la corrida existente. Para comprobar una carpeta ya producida con esta versión del código, se puede invocar el verificador directamente.

```sh
node --input-type=module -e 'import {verifyVisualRun} from "./scripts/paes-generate-visual-items.mjs"; console.log(verifyVisualRun(process.argv[1]).count)' \
  ~/.local/share/paes-generator/visual-65/m1-visual-18-v2
```

El generador contrasta blueprint, ficha y currículo. Reconstruye las respuestas leyendo las coordenadas, dimensiones, frecuencias, cuartiles o probabilidades del motor y las cantidades del enunciado. Comprueba que los cuatro valores coincidan en orden con la ficha y coloca la solución en la letra asignada. Valida el esquema del ItemRecord, las transiciones NEED → BRIEF → DRAFT, el Markdown y los bytes del SVG. La comprobación de disco reconstruye la traza, el export, los hashes y la hoja de contacto.

## Revisión y pruebas

- Chromium cargó 18 figuras y 54 enlaces locales en la hoja de contacto. La vista a 375 píxeles mantuvo las 18 figuras dentro del ancho disponible. La inspección reveló dos interferencias de rótulos en la pieza con recorte M1-43 y el árbol M1-63 de la primera corrida. La versión final separa la letra D de las medidas del recorte y sitúa cada probabilidad fuera de su rama. Se verificaron ambas correcciones en capturas.
- Las 27 pruebas del generador comprueban los 18 cupos, la lectura tras mover la carpeta, la detección de archivos alterados, los desacuerdos entre figura, enunciado y respuesta, y la protección de las corridas existentes. Dos pruebas adicionales del motor cubren las correcciones de rotulado.
- `npm test` pasó 733 pruebas y omitió 10. `npm run lint` terminó con dos avisos preexistentes de React en AuthContext y DailyChallenge. `npm run build` completó con el aviso de tamaño del fragmento de Firebase.
