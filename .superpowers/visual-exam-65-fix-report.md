# Correcciones del ensayo visual M1 de 65 preguntas

La forma `m1-visual-65-20261201-v3` contiene 47 preguntas textuales y 18 ilustradas, todas en estado editorial `DRAFT`. Las figuras y sus ítems proceden de la corrida `m1-visual-18-v4`. [Cuadernillo](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201-v3/Ensayo.md) · [Claves](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201-v3/Claves.md) · [Índice ilustrado](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201-v3/contact-sheet.html) · [Manifiesto](/Users/jorgegangale/.local/share/paes-generator/ensayos-m1/m1-visual-65-20261201-v3/manifest.json)

| Pregunta | Corrección verificada en el cuadernillo |
| --- | --- |
| 32 | Pide la mayor cantidad de piezas completas. Ocho consumen 76 minutos, nueve consumen 84 y la décima alcanza el límite excluido de 92 minutos. La clave es B, 9 piezas. |
| 49 | Especifica la traslación de la marca inferior a la superior. La componente horizontal es 3. Dos aplicaciones desde la abscisa 2 llevan a 8, clave C. |
| 51 | Pide el exceso y su justificación. La clave es A. La figura rotula BC con 10 cm. La suma de perímetros incluye ese lado en ambas piezas, de modo que el exceso es 2 × 10 cm = 20 cm. C usa la misma razón con 24 cm, el doble de CD. D da 20 cm con una razón falsa acerca de AB. B descuenta una sola copia de BC. |

La comparación de los cuadernillos v2 y v3 detectó un único cambio en las 65 secciones, correspondiente a P51. Los 18 SVG y la hoja de claves coinciden byte a byte. El solver calcula las cantidades de P51 a partir de BC, CD y AB y las combina con las cuatro justificaciones. En los ejemplos paramétricos se exige que CD supere a BC para que el distractor de 24 cm siga representando una lectura distinta del diagrama cuando cambien las medidas.

## Legibilidad de las figuras

En P37, las escalas de minutos y litros aprovechan ambos ejes del gráfico. En P63, las columnas se ajustan a los nombres de los resultados y dejan entre ellas espacio para las probabilidades. El ajuste está en los SVG portables y se refleja tanto en el índice como en las figuras enlazadas por las fichas y el cuadernillo.

Chromium con gstack `/browse` midió el tamaño de fuente aplicado según la transformación del SVG al ancho real de la imagen. Los rótulos de P37 y P63 no presentaron intersecciones entre los límites de tinta de sus textos. Las cuatro vistas mantuvieron el ancho de página dentro del viewport.

| Vista | Etiquetas P37 | Ancho del trazado P37 | Etiquetas P63 |
| --- | ---: | ---: | ---: |
| Índice del ensayo, 375 × 812 | 11,16 px | 229,18 px | 11,10 px |
| Hoja de 18 figuras, 375 × 812 | 10,87 px | 223,22 px | 10,81 px |
| Índice del ensayo, 1280 × 800 | 13 px | 267 px | 13 px |
| Hoja de 18 figuras, 1280 × 800 | 13 px | 267 px | 13 px |

El índice cargó 65 tarjetas y 18 imágenes. Sus 197 enlaces respondieron con HTTP 200. La hoja de la corrida cargó 18 tarjetas y 18 imágenes, y sus 54 enlaces respondieron con HTTP 200. [P37 móvil](../output/paes-visual-65-v3/P37-movil.png) · [P63 móvil](../output/paes-visual-65-v3/P63-movil.png) · [P37 escritorio](../output/paes-visual-65-v3/P37-escritorio.png) · [P63 escritorio](../output/paes-visual-65-v3/P63-escritorio.png)

## Integridad y pruebas

El verificador reconstruyó la forma publicada y comprobó los bundles canónicos. Un segundo cotejo leyó los archivos y comprobó sus SHA-256 contra el manifiesto para las 65 notas, 65 bundles, 65 trazas y 18 figuras. Las cuatro clases de archivos de cada ítem visual coinciden byte a byte con la nueva corrida de origen. El detector de duplicados registró cero coincidencias en 2.080 pares internos y 226.850 comparaciones con 3.490 referencias locales.

| Manifiesto | SHA-256 del archivo |
| --- | --- |
| Ensayo completo | `20ea5517e3d064c0b8b8e6e89520c10af2bb6d30bbca55a6c65ef3ddb8a68c29` |
| Corrida visual | `029b9f029f9e05ec7b38953f498069b37207128057eaa1f1acdf36559f56f4c5` |

Con `PAES_REFERENCE_CORPUS` apuntando al corpus local, pasaron las 203 pruebas focalizadas de seis archivos. La suite completa pasó 844 pruebas y omitió 10. Oxlint terminó con los dos avisos preexistentes de React en AuthContext y DailyChallenge. El build de producción terminó con el aviso de tamaño del fragmento Firebase.

Esta orden repite la verificación desde la raíz del repositorio.

```sh
paes_local="$HOME/.local/share/paes-generator"
node scripts/paes-build-visual-exam-65.mjs \
  --visual-run "$paes_local/visual-65/m1-visual-18-v4" \
  --references "$paes_local/benchmark-100-20261130/references-02.json" \
  --verify "$paes_local/ensayos-m1/m1-visual-65-20261201-v3"
```
