# Motor de borradores PAES

El motor genera cinco formas de diez M1 y diez M2. Cada familia aporta un modo distinto a cada forma. La semilla, la versión y los dos subflujos SHA-256 permiten reconstruir los datos visibles y la permutación de las alternativas. Cada forma distribuye cinco claves A, B, C y D. La dificultad es editorial provisional y la confianza inicial es 0,5. Los tiempos de cupo son 75 segundos más 15 segundos por nivel y 15 segundos adicionales para M2.

Los archivos principales son `scripts/paes-generator.mjs` y `scripts/paes-generate-100.mjs`. El motor acepta el campo de rechazo como mensaje o como `{rejected:true,reason}`. Los tres distractores deben aportar un identificador de error distinto y una justificación. Se exige una sola clave reconstruida por la familia a partir del enunciado y las alternativas.

## Ejecución y comprobación

```sh
node scripts/paes-generate-100.mjs --seed muestra --run-id muestra
node scripts/paes-generate-100.mjs --verify paes-generated/muestra
```

Se puede repetir `--corpus <export.json>` y `--reference-corpus <referencias.json>`. El primer argumento añade un export canónico a los cinco preflights. El segundo añade un arreglo privado de referencias con `itemId`, `version`, `stem` y el campo opcional `data`. Su huella y ubicación se conservan para repetir el análisis en el equipo local. El archivo debe seguir disponible al ejecutar la comprobación. El benchmark comunica los tamaños de ambos corpus. `--out <directorio>` cambia el directorio padre de las corridas.

Se generan el plan, las trazas, una nota y un export por cupo, cinco blueprints, manifiestos y preflights y un benchmark. Los cinco preflights consideran también los otros 80 ejercicios y los exports externos. El verificador vuelve a exportar las notas, reproduce los intentos y las claves, verifica los hashes y coteja la cobertura y los resultados de auditoría. Una carpeta temporal y un bloqueo exclusivo protegen la publicación del run. Un destino existente se conserva. La revisión editorial y la preparación de los packs tienen plazos propios.

## Pruebas

Ocho pruebas en `scripts/paes-generator.test.mjs` y `scripts/paes-generate-100.test.mjs` pasaron. Se comprobaron los fallos antes de implementar los controles. Las pruebas cubren veinte familias de control, cien identidades, cuotas de clave, variantes, semilla y reintentos, distractores equivalentes, evidencia visible, alteración de notas y trazas, un manifiesto incompleto, un preflight ausente y resultados de benchmark inconsistentes. Oxlint terminó sin observaciones en los cuatro archivos.

En la primera ejecución completa de Vitest pasaron 570 pruebas y se omitieron diez. Cinco pruebas de los packs M1/M2 fallaron durante la escritura simultánea de sus módulos, cuando aún faltaban las exportaciones. La corrida cronometrada con los packs definitivos corresponde a la integración.
