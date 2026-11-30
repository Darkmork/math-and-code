import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { landingContent } from './landing-content';
import { openWhatsAppWithConfirmation } from './whatsapp';
import { trackEvent } from '../services/analytics';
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
          <a className="site-brand" href="#inicio" aria-label="Profesor Gangale, inicio"><BrandLogo /></a>
          <nav aria-label="Navegación principal">
            <a href="#aprendizaje">Qué aprenderás</a><a href="#m1">M1</a><a href={landingContent.actions.m2}>M2</a><a href="#metodo">Método</a><a href="#otras-clases">Otras clases</a><a href="#contacto">Contacto</a>
          </nav>
          <div className="site-nav-actions">
            {user ? <><Link to={user.role === 'teacher' ? '/admin' : '/student'} className="nav-access">Ir a mi panel</Link><button type="button" onClick={logout}>Salir</button></> : <Link to={landingContent.actions.login} className="nav-access">Ingresar</Link>}
          </div>
        </div>
      </header>

      <main>
        <section id="inicio" className="home-hero">
          <div className="home-hero-copy">
            <span className="home-kicker">Preparación PAES M1 + M2 · con Jorge Gangale</span>
            <h1>Aprende matemática <span>a tu ritmo.</span></h1>
            <p>Una preparación PAES estructurada: cada guía continúa el aprendizaje de la anterior, con el acompañamiento de un profesor que lleva 25 años enseñando.</p>
            <div className="home-hero-actions">
              <WhatsAppLink className="home-button home-button-primary">Hablar con Jorge <Arrow /></WhatsAppLink>
              <Link className="home-button home-button-secondary" to={landingContent.actions.practice}>Probar 5 ejercicios</Link>
            </div>
            <div className="home-hero-trust" aria-label="Datos del programa">
              <span><strong>25 años</strong> enseñando</span>
              <span><strong>3.280</strong> ejercicios</span>
              <span><strong>M1 + M2</strong> plan completo</span>
            </div>
          </div>
          <div className="product-preview" aria-label="Vista previa del aula de práctica">
            <div className="product-preview-bar"><BrandLogo compact tone="light" className="preview-brand" /><span>Tu plan de estudio</span><span className="preview-streak">Acceso alumno</span></div>
            <div className="preview-score"><div><span>Progreso de esta semana</span><strong>12/20</strong></div><div className="preview-line"><i /></div></div>
            <PreviewGuide number="M1" title="Ecuaciones y sistemas" detail="Guía actual de la secuencia" score="76%" active />
            <PreviewGuide number="M1" title="Función lineal y afín" detail="Siguiente guía de la secuencia" score="61%" />
            <PreviewGuide number="M2" title="Logaritmos" detail="Se trabaja al llegar a esta etapa" score="—" />
            <span className="preview-note">Cada etapa construye los conocimientos necesarios para la que sigue.</span>
          </div>
        </section>

        <section className="home-proof" aria-label="Resumen de contenidos">
          <div><strong>21</strong><span>guías M1</span></div><div><strong>1.260</strong><span>ejercicios M1</span></div><div><strong>60</strong><span>ejercicios por guía</span></div><div><strong>4</strong><span>ejes PAES</span></div>
        </section>

        <section id="aprendizaje" className="home-section home-learning">
          <header className="home-section-heading"><span className="home-kicker">Tu viaje por las matemáticas</span><h2>Cuatro etapas. Un solo recorrido.</h2><p>Comienza entendiendo los números y avanza paso a paso hasta interpretar datos, azar y decisiones del mundo real.</p></header>
          <div className="math-journey">
            <svg className="journey-route" viewBox="0 0 1200 390" preserveAspectRatio="none" aria-hidden="true">
              <path className="journey-route-shadow" d="M80 245 C210 55 335 70 438 188 S665 355 760 205 S945 38 1120 160" />
              <path className="journey-route-line" d="M80 245 C210 55 335 70 438 188 S665 355 760 205 S945 38 1120 160" />
            </svg>
            {landingContent.m1.axes.map((axis, index) => (
              <article className={`journey-stop journey-stop-${index + 1}`} key={axis.name}>
                <div className="journey-art"><span>0{index + 1}</span></div>
                <div className="journey-copy">
                  <span>Etapa 0{index + 1}</span>
                  <h3>{axis.name}</h3>
                  <p>{journeyDescriptions[index]}</p>
                  <small>{axis.topics}</small>
                </div>
              </article>
            ))}
            <div className="journey-destination"><span>Meta</span><strong>Comprender, modelar<br />y resolver la PAES</strong></div>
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
          <div><span className="home-kicker">Competencia Matemática 2</span><h2>M2 completa: 34 guías disponibles.</h2><p>Todo el programa está habilitado: {landingContent.m2.exercises.toLocaleString('es-CL')} ejercicios distribuidos entre contenidos compartidos con M1 y unidades propias de M2.</p></div>
          <span className="m2-status">{landingContent.m2.status}</span>
        </section>

        <section className="study-plan-section">
          <header className="home-section-heading"><span className="home-kicker">Preparación durante todo el año</span><h2>Estudia por tema. Entrena como en la prueba.</h2><p>Combina práctica enfocada con ensayos periódicos para llegar a la PAES con método, ritmo y experiencia real.</p></header>
          <div className="study-plan-grid">
            <article><span>01</span><h3>Guías por tema</h3><p>Refuerza contenidos específicos con material organizado para estudiar lo que más necesitas.</p></article>
            <article><span>02</span><h3>Ensayos mensuales</h3><p>Mide tu avance cada mes y detecta a tiempo los contenidos que debes volver a trabajar.</p></article>
            <article><span>03</span><h3>Desde octubre, uno semanal</h3><p>En la recta final aumentamos el ritmo con un ensayo nuevo cada semana.</p></article>
          </div>
        </section>

        <section id="metodo" className="home-section method-section">
          <header className="home-section-heading"><span className="home-kicker">Una secuencia para construir aprendizaje</span><h2>Cada guía prepara la siguiente.</h2><p>{landingContent.method.principle}</p></header>
          <ol className="method-grid">{landingContent.method.steps.map((step, index) => <Method key={step.title} n={`0${index + 1}`} title={step.title}>{step.description}</Method>)}</ol>
        </section>

        <section className="access-section">
          <div className="access-copy"><span className="home-kicker">Prueba antes de entrar</span><h2>Hoy puedes empezar con cinco.</h2><p>La muestra pública cambia cada 24 horas. Te dice si acertaste, pero protege la clave y el desarrollo de cada problema.</p><Link className="home-button home-button-primary" to={landingContent.actions.practice}>Abrir práctica de hoy <Arrow /></Link></div>
          <div className="access-comparison"><div><span>Muestra diaria</span><strong>5 ejercicios</strong><p>Sin cuenta · corrección simple</p></div><div className="is-full"><span>Acceso alumno</span><strong>3.280 ejercicios</strong><p>55 guías temáticas + 8 integradoras · métricas · continuidad</p></div></div>
        </section>

        <section id="profesor" className="teacher-section">
          <div className="teacher-monogram" aria-hidden="true">JG</div>
          <div><span className="home-kicker">Acompañamiento real</span><h2>25 años enseñando a pensar en matemáticas.</h2><p>Soy Jorge Gangale. Construí esta plataforma para que cada estudiante tenga una ruta clara, mucha práctica y una forma honesta de ver su progreso.</p></div>
          <WhatsAppLink className="teacher-link">Conversemos <Arrow /></WhatsAppLink>
        </section>

        <section id="otras-clases" className="other-classes-section">
          <header className="home-section-heading"><span className="home-kicker">Más formas de aprender</span><h2>También te acompaño fuera de la PAES.</h2><p>Clases personalizadas para reforzar el colegio, avanzar en la universidad o desarrollar herramientas útiles para estudiar y trabajar.</p></header>
          <div className="other-classes-grid">
            {landingContent.otherClasses.map((item, index) => <article key={item.name}><div className={`class-visual class-visual-${index + 1}`} aria-hidden="true"><span>{item.symbol}</span><i /></div><span className="class-number">0{index + 1}</span><h3>{item.name}</h3><p>{item.description}</p><WhatsAppLink href={`${WHATSAPP}${encodeURIComponent(` — ${item.name}`)}`}>Consultar <Arrow /></WhatsAppLink></article>)}
          </div>
        </section>

        <ContactSection />

        <section className="final-cta"><span>Tu próximo ejercicio puede ser el que ordene todo.</span><h2>Empieza hoy.</h2><div><Link className="home-button home-button-light" to={landingContent.actions.practice}>Practicar gratis</Link><WhatsAppLink className="home-button home-button-outline">Consultar acceso</WhatsAppLink></div></section>
      </main>
      <footer className="home-footer"><span>© {CURRENT_YEAR} Jorge Gangale</span><span>Preparación PAES Matemática · Santiago, Chile</span><Link to={landingContent.actions.login}>Acceso alumnos</Link></footer>
    </div>
  );
}

function WhatsAppLink({ children, className, href = WHATSAPP }: { children: React.ReactNode; className?: string; href?: string }) {
  return <a className={className} href={href} onClick={event => {
    event.preventDefault();
    void trackEvent('whatsapp_abierto', { ubicacion: window.location.pathname });
    openWhatsAppWithConfirmation(
      message => window.confirm(message),
      (url, target, features) => window.open(url, target, features),
      href,
    );
  }}>{children}</a>;
}

function ContactSection() {
  const [form, setForm] = useState({ name: '', email: '', subject: 'Preparación PAES', message: '', company: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const body = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(body.error || 'No fue posible enviar el mensaje.');
      setStatus('success');
      void trackEvent('formulario_enviado', { motivo: form.subject });
      setForm({ name: '', email: '', subject: 'Preparación PAES', message: '', company: '' });
    } catch (submitError) {
      setStatus('error');
      setError(submitError instanceof Error ? submitError.message : 'No fue posible enviar el mensaje.');
    }
  }

  return (
    <section id="contacto" className="contact-section">
      <div className="contact-copy">
        <span className="home-kicker">Conversemos</span>
        <h2>Cuéntame qué necesitas reforzar.</h2>
        <p>Escríbeme directamente. Revisaré tu mensaje y te responderé personalmente al correo que indiques.</p>
        <div className="contact-details">
          <span><strong>Correo</strong> jorge.gangale@gmail.com</span>
          <span><strong>WhatsApp</strong> +56 9 8362 0169</span>
        </div>
      </div>
      <form className="contact-form" onSubmit={handleSubmit}>
        <div className="contact-form-row">
          <label>Nombre<input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} /></label>
          <label>Correo<input required type="email" maxLength={160} autoComplete="email" value={form.email} onChange={event => setForm(current => ({ ...current, email: event.target.value }))} /></label>
        </div>
        <label>Motivo de la consulta
          <select value={form.subject} onChange={event => setForm(current => ({ ...current, subject: event.target.value }))}>
            <option>Preparación PAES</option><option>Acceso a la plataforma</option><option>Clases particulares</option><option>Otra consulta</option>
          </select>
        </label>
        <label>Mensaje<textarea required minLength={10} maxLength={2000} rows={6} value={form.message} onChange={event => setForm(current => ({ ...current, message: event.target.value }))} placeholder="Cuéntame brevemente el curso, la prueba o el contenido que quieres trabajar." /></label>
        <label className="contact-honeypot" aria-hidden="true">Empresa<input tabIndex={-1} autoComplete="off" value={form.company} onChange={event => setForm(current => ({ ...current, company: event.target.value }))} /></label>
        <div className="contact-form-footer">
          <span>Tu información se utilizará únicamente para responder esta consulta.</span>
          <button type="submit" disabled={status === 'sending'}>{status === 'sending' ? 'Enviando…' : 'Enviar mensaje'} <Arrow /></button>
        </div>
        <div className={`contact-status contact-status--${status}`} aria-live="polite">
          {status === 'success' && 'Mensaje enviado. Te responderé lo antes posible.'}
          {status === 'error' && error}
        </div>
      </form>
    </section>
  );
}

function PreviewGuide({ number, title, detail, score, active = false }: { number: string; title: string; detail: string; score: string; active?: boolean }) {
  return <div className={`preview-guide ${active ? 'is-active' : ''}`}><b>{number}</b><div><strong>{title}</strong><span>{detail}</span></div><em>{score}</em></div>;
}

function Method({ n, title, children }: { n: string; title: string; children: string }) {
  return <li><span>{n}</span><h3>{title}</h3><p>{children}</p></li>;
}

const journeyDescriptions = [
  'Construye una base firme para operar, comparar y reconocer patrones.',
  'Transforma relaciones en expresiones, ecuaciones y funciones.',
  'Aprende a leer formas, medidas y movimientos en el espacio.',
  'Convierte información y azar en conclusiones bien fundamentadas.',
];
