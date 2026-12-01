# Geometría y Probabilidad y estadística del ensayo textual M1

El catálogo contiene los 11 cupos sin figura de estos ejes en el blueprint de 65 preguntas. Los cuatro cupos de representación tabular incluyen su tabla en el campo visible `data`. Cada ficha aporta una respuesta, tres distractores con su error matemático, una resolución y un certificado que explicita método, evidencia y respuesta obtenida.

| Cupo | Decisión del estudiante | Resultado |
| --- | --- | --- |
| M1-45 | Recuperar la altura de un trapecio | 15 cm |
| M1-47 | Modelar la capacidad útil con un margen de llenado | C = 0,72(h − 3) litros |
| M1-54 | Completar una frecuencia absoluta | 13 registros |
| M1-56 | Ponderar valores por el número de cuadernos | 1,4 hojas por cuaderno |
| M1-57 | Contrastar proporciones de entrega en dos talleres | Costa 40 %, Centro 60 % |
| M1-58 | Ordenar tiempos y obtener la mediana | 17 min |
| M1-60 | Interpretar dos rangos percentiles | Inés ocupa la posición relativa superior |
| M1-61 | Contar múltiplos en un intervalo cerrado | 5/18 |
| M1-62 | Modelar una unión de etiquetas disjuntas | c + t |
| M1-64 | Usar el complemento en tres ensayos independientes | 98/125 |
| M1-65 | Completar una tabla y calcular una unión con solapamiento | 7/10 |

La clasificación y la dificultad editorial proceden de los slots del blueprint. Las familias y modos describen las estructuras concretas de las fichas. Se usaron como referencia los patrones matemáticos de las semillas, incluidos prismas, posiciones y sorteos. Las tablas, redacciones y alternativas se elaboraron para estos cupos.

## Verificación

Las 24 pruebas aprobaron con la exportación privada del corpus disponible. Cubren el esquema, la cobertura exacta, la clasificación individual, alternativas distintas, certificados y los once cálculos o argumentos a partir de los datos visibles. Para repetir la comparación en una máquina con la exportación disponible, ejecutar desde la raíz del repositorio

```sh
PAES_REFERENCE_CORPUS="$HOME/.local/share/paes-generator/benchmark-100-20261130/references-02.json" npm test -- scripts/paes-text-specs-gp.test.mjs
```

Se compararon 445 secuencias distintas de nueve palabras de los enunciados con sus datos y 61 secuencias distintas de las alternativas, frente al enunciado y datos de las 3.490 referencias exportadas. Hubo cero coincidencias en las 506 secuencias. La comparación normaliza mayúsculas, diacríticos y puntuación. Su alcance es textual y depende del contenido de la exportación, cuya huella SHA-256 es `97e51bbf7c190ad9ad2705cc61f89c3f737733fff60f131c03b5bcc3a9b50827`.
