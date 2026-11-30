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
  m2: { status: '34 de 34 disponibles', publicExercises: 8, guides: 34, exercises: 1620 },
  studyPlan: { thematicGuides: true, monthlyEssays: true, weeklyEssaysFrom: 'octubre' },
  method: {
    principle: 'El estudio PAES tiene una estructura progresiva: cada guía construye los conocimientos que necesitas para abordar la siguiente.',
    steps: [
      { title: 'Comienza por las bases', description: 'Parte por los contenidos fundamentales que sostienen el resto del programa PAES.' },
      { title: 'Sigue las guías en orden', description: 'Cada guía continúa el trabajo de la anterior y prepara los conocimientos de la siguiente.' },
      { title: 'Consolida cada etapa', description: 'Practica y comprende cada contenido antes de avanzar a una nueva unidad.' },
      { title: 'Integra lo aprendido', description: 'Los ensayos reúnen progresivamente los contenidos trabajados a lo largo de la secuencia.' },
    ],
  },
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
  actions: { practice: '/practica-gratis', login: '/login', m2: '#m2' },
} as const;
