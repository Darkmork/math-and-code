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
  actions: { practice: '/practica-gratis', login: '/login' },
} as const;
