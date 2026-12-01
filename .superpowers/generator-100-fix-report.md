# Generador PAES 100/30 — correcciones y segunda tanda

El 30 de noviembre de 2026 se generaron dos tandas de 100 borradores. La primera tardó 11,807 segundos contra 3.492 referencias locales. La segunda tardó 19,288 segundos contra esas referencias y los 100 bundles de la primera. Un proceso independiente de `--verify` comprobó cada tanda. Las diez formas llegaron a `READY_FOR_REVIEW`, con sus 200 ítems en `DRAFT`, cero errores de preflight y cero opciones sin comprobar. La revisión editorial sigue pendiente.

## Repetición entre semillas

La línea de base es `b517e7e`. Se reconstruyeron los sorteos del motor anterior con la semilla `paes-100-20261130-repeticion`, frente a los ítems del benchmark guardado con `paes-100-20261130`. Para cada cupo bastó comparar con el ítem anterior de la misma familia y modo. En 3.200 intentos, la familia rechazó 101 sorteos, el detector encontró 2.846 coincidencias de plantilla numérica y otras 253 de texto exacto. Los 100 cupos agotaron sus 32 intentos.

La versión 2 incorpora dos ediciones escritas para cada uno de los 100 modos. Según el problema, la segunda edición exige convertir unidades, inferir un dato a partir de una relación, interpretar una fórmula o aplicar el modelo a otro contexto. Por ejemplo, en la lámpara se puede dar el recorrido entre extremos para que el estudiante deduzca la amplitud. Cada gramática lee el enunciado publicado y reconstruye los datos usados en la prueba matemática. La edición utilizada queda en `params.edition` de la traza.

La primera tanda utilizó 41 primeras ediciones y 59 segundas. En la segunda, cada uno de los 100 cupos utilizó la edición opuesta a la de su equivalente anterior. La primera tanda requirió 103 intentos y la segunda 224. El cupo más costoso de la segunda pasó en el noveno intento. Se mantuvieron el límite de 32 intentos y todas las reglas de `findDuplicates`. Con ambas ediciones incorporadas al corpus, una tercera tanda completa de estas mismas familias requerirá ampliar el catálogo.

## Correcciones matemáticas y de control

- En el coro de la forma 1, cada asistente pertenece a exactamente una de las dos voces enumeradas. Las dos ediciones delimitan el universo de asistentes. En la lámpara de la forma 4, el enunciado especifica el mínimo de la función o el mínimo durante un ciclo completo. Las pruebas rechazan el texto ambiguo y reconstruyen la clave desde las condiciones explícitas.
- En la mezcla de cajas, la frecuencia de cajas grandes debe ser un entero entre cero y el total de cajas. Con dos cajas y trece plantas el resultado algebraico sería tres cajas grandes y se rechaza. Las pruebas cubren también una frecuencia negativa, una fraccionaria y ambos límites válidos.
- El plan permuta las 20 claves con Fisher–Yates en un flujo SHA-256 independiente por semilla y forma. Cada forma conserva cinco A, cinco B, cinco C y cinco D. La prueba con cuatro semillas reproduce cada plan y obtiene 20 secuencias diferentes.
- La verificación del benchmark exige la meta de 1.800 segundos, las tres etapas previstas, duraciones finitas y no negativas, y concordancia entre el total, la suma de las etapas y el indicador de cumplimiento. Exactamente 1.800 segundos queda fuera de la meta estricta. Los límites de etapa usan el mismo reloj monótono. La comprobación detecta incoherencias internas en las cifras guardadas.

## Segunda revisión de los enunciados

- En la preimagen de la homotecia se especifican el sentido positivo del eje vertical y la ubicación del centro y de la imagen por encima del eje horizontal. En la prueba, el centro está en +10 cm y la imagen en +13 cm. La preimagen debe estar en +19 cm. Retirar la orientación de la imagen deja la pregunta sin demostrar.
- La liquidación de la artesana incluye las ventas y el depósito correspondientes a una sola jornada. En la prueba, tras la comisión quedan 18.000 pesos y se depositan 17.700, lo que fija la cuota en 300 pesos. Sin el número de jornadas, ese saldo también sería compatible con dos cuotas de 150 pesos.
- En los cinco mazos, cada tarjeta muestra un único símbolo. Con cuatro olas y cinco nubes hay nueve tarjetas premiadas de cincuenta, lo que corresponde al 18 %. La prueba retira la exclusividad y comprueba que el verificador deja de certificar la respuesta.
- En las dos redacciones sobre potencias, la resolución cuenta los factores de dos en el producto. Para una cuadrícula de 16 filas y cuatro columnas, el estudiante identifica seis factores en las 64 casillas totales.

Se compararon los 200 registros exportados con los de `8fc785a` usando las mismas semillas. Excluido el historial de generación, cambiaron tres enunciados de la forma 2 y la resolución de potencias de la forma 1 en ambas tandas. Las claves y las alternativas coincidieron en los 200 ítems. Los cuatro procesos independientes volvieron a generar y verificar los archivos con los nuevos hashes de las familias.

## Tiempos medidos

| Etapa, segundos | Base histórica | Primera tanda | Segunda tanda |
| --- | ---: | ---: | ---: |
| Referencias externas | 3.492 | 3.492 | 3.592 |
| Preparación | 0,033 | 0,034 | 0,111 |
| Generación y exportación | 6,475 | 5,789 | 12,778 |
| Auditoría interna | 6,176 | 5,984 | 6,399 |
| Total interno | 12,683 | 11,807 | 19,288 |
| CLI de generación, reloj externo | 12,789 | 11,906 | 19,389 |
| CLI independiente con --verify | 6,252 | 6,177 | 6,656 |

Los cuatro procesos nuevos corrieron en secuencia con Node v22.23.2 y las semillas anteriores. Se reutilizaron el JSON privado de 3.490 referencias con SHA-256 `97e51bbf7c190ad9ad2705cc61f89c3f737733fff60f131c03b5bcc3a9b50827` y las dos copias locales de los bundles canónicos M1-02 y M2-05. La preparación excluye la extracción histórica del corpus.

La regresión de integración también genera dos tandas reales con las semillas `primera-edicion` y `segunda-edicion`. Pasa los 100 bundles de la primera como corpus a la segunda, verifica los artefactos y exige cambio de edición en todos los cupos.

## Artefactos y comprobación

Las corridas definitivas, los resultados independientes y los tiempos externos están bajo `~/.local/share/paes-generator/benchmark-100-fix-064lxlj6/`. Para repetir la comprobación desde la raíz del repositorio con esta versión del motor:

```sh
work="$HOME/.local/share/paes-generator/benchmark-100-fix-064lxlj6"
node scripts/paes-generate-100.mjs --verify "$work/primera"
node scripts/paes-generate-100.mjs --verify "$work/segunda"
```

Las 30 pruebas focalizadas de familias, motor y CLI pasaron. `npm test` pasó con 595 pruebas y diez omitidas en las tres suites condicionadas por sus entornos. `npm run lint` terminó con las dos advertencias anteriores en AuthContext y DailyChallenge. `npm run build` terminó con el aviso anterior de Vite por el tamaño del chunk de Firebase. La corrida utilizó archivos privados locales y no realizó publicaciones.
