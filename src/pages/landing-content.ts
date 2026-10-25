export const landingContent = {
  m1: {
    guides: 21,
    exercises: 1260,
    axes: [
      { name: 'Números', exercises: 300, guides: 5, topics: 'Enteros, racionales, porcentajes, potencias y raíces' },
      { name: 'Álgebra y funciones', exercises: 420, guides: 7, topics: 'Proporcionalidad, ecuaciones, inecuaciones y funciones' },
      { name: 'Geometría', exercises: 360, guides: 6, topics: 'Triángulos, áreas, cuerpos, transformaciones y semejanza' },
      { name: 'Probabilidad y estadística', exercises: 180, guides: 3, topics: 'Gráficos, medidas de posición y probabilidades' },
    ],
  },
  m2: { status: 'En preparación', publicExercises: 8 },
  demre: {
    label: 'Programa alineado con el temario oficial DEMRE',
    url: 'https://demre.cl/publicaciones/2027/2027-26-03-19-temario-paes-regular-m1',
  },
  otherClasses: [
    { name: 'Enseñanza media', description: 'Nivelación, tareas y preparación de pruebas desde 7.º básico a IV medio.', symbol: 'x²' },
    { name: 'Álgebra y cálculo universitario', description: 'Límites, derivadas, integrales, álgebra lineal y estadística.', symbol: '∫' },
    { name: 'Programación Python', description: 'Pensamiento lógico, estructuras de datos y proyectos desde cero.', symbol: '</>' },
    { name: 'Excel aplicado', description: 'Fórmulas, tablas dinámicas, gráficos y automatización para el trabajo.', symbol: 'Σ' },
  ],
  actions: { practice: '/practica-gratis', login: '/login' },
} as const;
