import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { landingContent } from './landing-content';
import './landing.css';

const WHATSAPP = 'https://wa.me/56983620169?text=Hola%2C%20quiero%20informaci%C3%B3n%20sobre%20el%20acceso%20PAES';
const CURRENT_YEAR = new Date().getFullYear();
const Arrow = () => <span aria-hidden="true">↗</span>;

export default function Landing() {
  const { user, logout } = useAuth();
  return (
    <div className="landing-v2">
      <header className="site-nav">
        <div className="site-nav-inner">
          <a className="site-brand" href="#inicio" aria-label="PAES con Jorge Gangale, inicio"><span>JG</span><strong>PAES Matemática</strong></a>
          <nav aria-label="Navegación principal">
            <a href="#aprendizaje">Qué aprenderás</a><a href="#m1">M1</a><a href="#metodo">Método</a><a href="#otras-clases">Otras clases</a>
          </nav>
          <div className="site-nav-actions">
            {user ? <><Link to={user.role === 'teacher' ? '/admin' : '/student'} className="nav-access">Ir a mi panel</Link><button type="button" onClick={logout}>Salir</button></> : <Link to={landingContent.actions.login} className="nav-access">Ingresar</Link>}
          </div>
        </div>
      </header>

      <main>
        <section id="inicio" className="home-hero">
          <div className="home-hero-copy">
            <span className="home-kicker">Preparación PAES · M1 + M2</span>
            <h1>Domina la PAES,<br /><em>tema por tema.</em></h1>
            <p>Una plataforma clara para practicar, corregir y ver tu avance. Sin saltar contenidos ni adivinar qué estudiar después.</p>
            <div className="home-hero-actions">
              <Link className="home-button home-button-primary" to={landingContent.actions.practice}>Probar 5 ejercicios de hoy <Arrow /></Link>
              <a className="home-button home-button-secondary" href="#m1">Explorar el programa</a>
            </div>
            <small>La muestra no requiere cuenta · 3 ejercicios M1 + 2 M2 · cambia cada día</small>
          </div>
          <div className="product-preview" aria-label="Vista previa del aula de práctica">
            <div className="product-preview-bar"><span className="preview-brand">JG</span><span>Tu ruta M1</span><span className="preview-streak">04 semanas</span></div>
            <div className="preview-score"><div><span>Avance general</span><strong>68%</strong></div><div className="preview-line"><i /></div></div>
            <PreviewGuide number="07" title="Ecuaciones y sistemas" detail="42 de 60 ejercicios" score="76%" active />
            <PreviewGuide number="08" title="Números reales" detail="18 de 60 ejercicios" score="61%" />
            <PreviewGuide number="09" title="Desigualdades" detail="Siguiente guía" score="—" />
            <span className="preview-note">Tu progreso, siempre visible.</span>
          </div>
        </section>

        <section className="home-proof" aria-label="Resumen de contenidos">
          <div><strong>21</strong><span>guías M1</span></div><div><strong>1.260</strong><span>ejercicios M1</span></div><div><strong>60</strong><span>ejercicios por guía</span></div><div><strong>4</strong><span>ejes PAES</span></div>
        </section>

        <section id="aprendizaje" className="home-section home-learning">
          <header className="home-section-heading"><span className="home-kicker">El mapa completo</span><h2>Los cuatro ejes, siempre a la vista.</h2><p>Cada eje se divide en guías concretas, con práctica suficiente para transformar una materia débil en una habilidad entrenada.</p></header>
          <div className="learning-map">
            {landingContent.m1.axes.map((axis, index) => <article key={axis.name}><AxisVisual index={index} /><span>0{index + 1}</span><h3>{axis.name}</h3><p>{axis.topics}</p></article>)}
          </div>
        </section>

        <section id="m1" className="home-section m1-section">
          <div className="m1-intro"><span className="home-kicker">Competencia Matemática 1</span><h2>M1, completa y ordenada.</h2><p>{landingContent.m1.guides} guías de 60 ejercicios: {landingContent.m1.exercises.toLocaleString('es-CL')} oportunidades para aprender haciendo.</p></div>
          <a className="demre-proof" href={landingContent.demre.url} target="_blank" rel="noreferrer"><span className="demre-check">✓</span><div><strong>{landingContent.demre.label}</strong><small>Referencia curricular PAES Regular · Proceso de Admisión 2027</small></div><Arrow /></a>
          <div className="axis-list">
            {landingContent.m1.axes.map((axis, index) => <article className={`axis-row axis-row-${index + 1}`} key={axis.name}><span className="axis-index">0{index + 1}</span><div><h3>{axis.name}</h3><p>{axis.topics}</p></div><div className="axis-metric"><strong>{axis.exercises}</strong><span>ejercicios</span></div><div className="axis-metric"><strong>{axis.guides}</strong><span>guías</span></div></article>)}
          </div>
        </section>

        <section id="m2" className="m2-section">
          <div><span className="home-kicker">Competencia Matemática 2</span><h2>M2 está creciendo.</h2><p>Estamos construyendo el programa completo con el mismo estándar de M1. Mientras tanto, la muestra diaria incluye 2 ejercicios M2, seleccionados desde un conjunto público de {landingContent.m2.publicExercises}.</p></div>
          <span className="m2-status">{landingContent.m2.status}</span>
        </section>

        <section id="metodo" className="home-section method-section">
          <header className="home-section-heading"><span className="home-kicker">Una rutina que sí puedes sostener</span><h2>Menos vueltas. Más práctica con propósito.</h2></header>
          <ol className="method-grid"><Method n="01" title="Elige una guía">Avanza según el tema que necesitas reforzar.</Method><Method n="02" title="Resuelve en bloques">Diez preguntas por página para mantener el foco.</Method><Method n="03" title="Corrige al instante">Cada ejercicio se revisa cuando tú decides.</Method><Method n="04" title="Mide tu avance">Revisa cuántos resolviste y tu porcentaje correcto.</Method></ol>
        </section>

        <section className="access-section">
          <div className="access-copy"><span className="home-kicker">Prueba antes de entrar</span><h2>Hoy puedes empezar con cinco.</h2><p>La muestra pública cambia cada 24 horas. Te dice si acertaste, pero protege la clave y el desarrollo de cada problema.</p><Link className="home-button home-button-primary" to={landingContent.actions.practice}>Abrir práctica de hoy <Arrow /></Link></div>
          <div className="access-comparison"><div><span>Muestra diaria</span><strong>5 ejercicios</strong><p>Sin cuenta · corrección simple</p></div><div className="is-full"><span>Acceso alumno</span><strong>1.260+ ejercicios</strong><p>Guías completas · métricas · continuidad</p></div></div>
        </section>

        <section id="profesor" className="teacher-section">
          <div className="teacher-monogram" aria-hidden="true">JG</div>
          <div><span className="home-kicker">Acompañamiento real</span><h2>25 años enseñando a pensar en matemáticas.</h2><p>Soy Jorge Gangale. Construí esta plataforma para que cada estudiante tenga una ruta clara, mucha práctica y una forma honesta de ver su progreso.</p></div>
          <a href={WHATSAPP} target="_blank" rel="noreferrer" className="teacher-link">Conversemos <Arrow /></a>
        </section>

        <section id="otras-clases" className="other-classes-section">
          <header className="home-section-heading"><span className="home-kicker">Más formas de aprender</span><h2>También te acompaño fuera de la PAES.</h2><p>Clases personalizadas para reforzar el colegio, avanzar en la universidad o desarrollar herramientas útiles para estudiar y trabajar.</p></header>
          <div className="other-classes-grid">
            {landingContent.otherClasses.map((item, index) => <article key={item.name}><div className={`class-visual class-visual-${index + 1}`} aria-hidden="true"><span>{item.symbol}</span><i /></div><span className="class-number">0{index + 1}</span><h3>{item.name}</h3><p>{item.description}</p><a href={`${WHATSAPP}${encodeURIComponent(` — ${item.name}`)}`} target="_blank" rel="noreferrer">Consultar <Arrow /></a></article>)}
          </div>
        </section>

        <section className="final-cta"><span>Tu próximo ejercicio puede ser el que ordene todo.</span><h2>Empieza hoy.</h2><div><Link className="home-button home-button-light" to={landingContent.actions.practice}>Practicar gratis</Link><a className="home-button home-button-outline" href={WHATSAPP} target="_blank" rel="noreferrer">Consultar acceso</a></div></section>
      </main>
      <footer className="home-footer"><span>© {CURRENT_YEAR} Jorge Gangale</span><span>Preparación PAES Matemática · Santiago, Chile</span><Link to={landingContent.actions.login}>Acceso alumnos</Link></footer>
    </div>
  );
}

function PreviewGuide({ number, title, detail, score, active = false }: { number: string; title: string; detail: string; score: string; active?: boolean }) {
  return <div className={`preview-guide ${active ? 'is-active' : ''}`}><b>{number}</b><div><strong>{title}</strong><span>{detail}</span></div><em>{score}</em></div>;
}

function Method({ n, title, children }: { n: string; title: string; children: string }) {
  return <li><span>{n}</span><h3>{title}</h3><p>{children}</p></li>;
}

function AxisVisual({ index }: { index: number }) {
  if (index === 0) return <svg viewBox="0 0 160 100" aria-hidden="true"><path d="M18 53h124M36 45v16M68 45v16M100 45v16M132 45v16"/><circle cx="100" cy="53" r="9"/><text x="27" y="82">−2</text><text x="94" y="82">1/2</text></svg>;
  if (index === 1) return <svg viewBox="0 0 160 100" aria-hidden="true"><path d="M20 80h122M32 90V12M32 70C55 70 54 25 79 35s27 46 63 5"/><circle cx="79" cy="35" r="5"/></svg>;
  if (index === 2) return <svg viewBox="0 0 160 100" aria-hidden="true"><path d="M30 78 77 17l51 61H30Z"/><path d="m59 78 18-23 20 23M77 17v61"/><circle cx="77" cy="55" r="4"/></svg>;
  return <svg viewBox="0 0 160 100" aria-hidden="true"><path d="M24 80V58h23v22M58 80V35h23v45M92 80V20h23v60M126 80V48h18v32M18 80h130"/><path d="m28 42 36-18 40 5 33-20"/></svg>;
}
