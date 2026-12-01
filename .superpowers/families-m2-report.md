# Familias M2 para cinco formas de práctica

El catálogo entrega diez familias originales con cinco modos cada una. Los enunciados describen toda la información necesaria en texto. Cada distractor tiene un valor calculado, un identificador de error y una explicación. La clasificación curricular corresponde a la versión local de admisión 2027 y la dificultad es editorial provisional.

| Eje | Familia | Trabajo que cambia entre modos |
| --- | --- | --- |
| Números | Movimientos de saldo | Recuperar ingreso bruto, aislar un cargo fijo, capitalizar intereses, combinar descuentos, calcular una restitución |
| Números | Escalas logarítmicas | Sumar logaritmos, recuperar la base, desplazar la lectura, interpretar un recíproco, cambiar de base |
| Álgebra y funciones | Actualización exponencial | Localizar el primer cruce estricto, inferir un factor, reconstruir el inicio, aislar un componente fijo, inferir la duración de un intervalo |
| Álgebra y funciones | Ciclo de una señal | Obtener amplitud, período, primer cruce, nivel medio o coeficiente angular con distintos datos |
| Álgebra y funciones | Compatibilidad de rectas | Forzar incompatibilidad, imponer coincidencia, contar parámetros regulares, certificar contradicción, verificar la abscisa común |
| Geometría | Homotecia en coordenadas | Calcular imagen, preimagen, centro, razón dirigida o área transformada |
| Geometría | Productos en circunferencia | Resolver intersección de cuerdas, tangente, tramo interior de secante, radio o distancia del centro a la cuerda |
| Probabilidad y estadística | Dispersión de mediciones | Escalar varianza, invertir una recodificación, calcular dispersión de dos niveles, transformar el rango, incorporar un dato igual a la media |
| Probabilidad y estadística | Selecciones con restricciones | Cumplir cupos, excluir una pareja, exigir al menos un integrante experimentado, distinguir un cargo, fijar una pista obligatoria |
| Probabilidad y estadística | Selección condicionada | Restringir el universo, invertir la condición, recuperar una frecuencia, imponer independencia, actualizar tras una extracción |

## Verificación

El verificador reconoce la redacción completa, extrae números del enunciado servido y aplica la derivación específica del modo. Busca el resultado exacto entre las opciones ya permutadas y detecta fracciones equivalentes. Las expresiones ajenas a la gramática, datos adicionales o logaritmos fuera del dominio demostrado se devuelven como `undetermined` para revisión. Las opciones coincidentes reciben `invalid`.

La prueba `npx vitest run scripts/paes-families-m2.test.ts scripts/paes-generator.test.mjs` pasó los diez casos. El barrido exhaustivo de los sorteos de parámetros de la versión 1 recorrió 600 combinaciones. Obtuvo 591 candidatos admisibles y nueve rechazos por coincidencia de alternativas. Una prueba adicional con las semillas «uno», «dos», «tres», «cuatro» y «cinco» completó 250 cupos M2 por el generador del core, comparando cada borrador con los anteriores de su corrida. El mayor número de reintentos fue uno. Oxlint terminó sin hallazgos para el módulo y sus pruebas.

El cotejo de esta tarea usó borradores M2 de la misma corrida. El benchmark de 100 cupos con exportaciones, revisión del corpus externo y preflights corresponde a la integración. La aceptación matemática automática solo cubre la gramática implementada. La revisión pedagógica y editorial de cada borrador sigue pendiente.
