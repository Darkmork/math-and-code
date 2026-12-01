# Motor de figuras SVG para ítems PAES

El módulo `scripts/paes-svg-assets.mjs` genera figuras estáticas a partir de datos matemáticos en JavaScript. Cada función también está disponible mediante `renderSvgAsset(tipo, datos)`. El resultado contiene `svg`, una cadena XML autocontenida, y `verification`, un objeto serializable con los datos y las magnitudes calculadas. Cada figura admite `title` y `desc` en español. El nombre y la descripción alternativos pueden ajustarse al enunciado.

```js
import { triangle } from './scripts/paes-svg-assets.mjs';

const { svg, verification } = triangle({
  vertices: [[0, 0], [4, 0], [0, 3]],
  labels: ['A', 'B', 'C'],
  unit: 'cm',
});
// verification.sideLengths es [4, 5, 3]. verification.area es 6.
```

| Función | Datos de entrada | Qué permite verificar |
| --- | --- | --- |
| `numberLine` | `domain`, `step` opcional, `points: [{value, label}]` | Coordenada horizontal de cada marca y graduación |
| `coordinatePlane`, `scatterPlot` | `xDomain`, `yDomain`, `points: [[x,y], …]`, pasos opcionales `xStep`, `yStep` | Coordenadas matemáticas y píxeles con igual escala en ambos ejes |
| `functionPlot` | Ambos dominios, `coefficients` en potencias decrecientes y campos opcionales `points`, `xStep`, `yStep`, `xUnit`, `yUnit` | Coeficientes, tramos visibles de la poligonal y puntos marcados con coordenadas matemáticas y de pantalla |
| `barChart` | `bars: [{label,value}, …]` | Línea de cero y altura de cada barra, incluidas frecuencias cero y magnitudes negativas |
| `boxPlot` | `summary: [mínimo,Q1,mediana,Q3,máximo]`, `domain` y `step` opcionales | Posición horizontal de los cinco estadísticos, incluidos empates |
| `triangle`, `polygon` | `vertices` en orden perimetral, `labels`, `unit` y `showMeasures` opcionales | Longitudes de lados, área, vértices matemáticos y proyectados |
| `circle`, `chord` | `radius`, `unit` opcional y `chordAngles` (obligatorio en `chord`) | Radio y, para una cuerda, extremos cartesianos y longitud |
| `rectangularPrism` | `length`, `width`, `height`, `unit` opcional | Volumen, superficie y ocho vértices en perspectiva caballera con profundidad reducida a la mitad |
| `probabilityTree` | `root` con `label`, `children` y una `probability` condicional por hijo | Ruta y producto de probabilidades hasta cada hoja |

Los dominios son pares crecientes. Los ángulos se expresan en grados antihorarios desde el semieje horizontal positivo. El gráfico de una función polinómica usa 256 intervalos de muestreo y recorta la poligonal al rango vertical. Las longitudes calculadas en polígonos llevan el signo ≈ si se redondean a cuatro cifras significativas. El objeto de verificación conserva la precisión numérica del cálculo.

## Hoja de contacto

Desde la raíz del repositorio se puede crear una vista local de las doce figuras con este comando.

```sh
node scripts/paes-svg-assets.mjs --demo > /tmp/paes-svg-contacto.html
```

La CLI escribe HTML en la salida estándar. La revisión en Chromium con gstack incluyó las doce figuras, las graduaciones de ambos ejes, la colocación de medidas y las aristas ocultas del prisma.

## Verificación

- Desarrollo guiado por pruebas. Las primeras 43 pruebas fallaron con el módulo vacío y pasaron con la implementación. Otras tres detectaron problemas de legibilidad y exposición de la descripción alternativa y pasaron después de los ajustes.
- `npm test -- scripts/paes-svg-assets.test.mjs` pasó las 46 pruebas del motor. Incluyen lectura del XML renderizado, geometría, recorte de ramas, accesibilidad, escape de texto, datos inválidos y CLI.
- `npm test` pasó 675 pruebas y omitió 10 en la ejecución conjunta. La primera corrida coincidió con una edición de la matriz y falló en `cumple el esquema y numera los cupos en cuatro bloques consecutivos` por la ausencia temporal de `specId`. La siguiente corrida pasó.
- `npm run lint` terminó con las dos advertencias preexistentes de React en `AuthContext.tsx` y `DailyChallenge.tsx`.
- `npm run build` terminó correctamente. Vite informó que el fragmento de Firebase supera los 500 kB.

## Integración de marcas en gráficos de funciones

`functionPlot` dibuja las marcas sobre la curva y conserva su orden en `verification.points`. Cada marca tiene las coordenadas originales en `value` y las coordenadas en píxeles en `screen`. El motor rechaza marcas fuera de los dominios, coordenadas inválidas y puntos ajenos al polinomio. La comparación admite el error de redondeo de la evaluación de Horner, incluso cerca de una raíz. Las unidades opcionales aparecen junto al nombre del eje correspondiente.

Se comprobaron los ejemplos M1-35, M1-37 y M1-39 con sus datos de especificación. Las marcas obtenidas fueron respectivamente (0, 5) y (2, 9), (1, 7) y (3, 13), y el vértice (3, 4). Fallaron ocho pruebas antes del cambio y pasaron las 54 pruebas específicas después del ajuste. El caso de cancelación en una raíz decimal también se verificó primero en rojo. La suite completa pasó 684 pruebas con 10 omitidas. El lint y el build terminaron con las advertencias previas descritas arriba.
