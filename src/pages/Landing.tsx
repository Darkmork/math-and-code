import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './landing.css';

export default function Landing() {
  const { user, logout } = useAuth();

  return (
    <div className="landing">
      <header className="hero-header">
        <div className="logo">
          <img src="/logo.png" alt="Math & Code" />
          <span>Math & Code</span>
        </div>
        <nav>
          {!user ? (
            <>
              <a href="#about">Sobre Mí</a>
              <a href="#contact">Contacto</a>
              <Link to="/login" className="btn-nav">Iniciar Sesión</Link>
            </>
          ) : (
            <>
              {user.role === 'teacher' && <Link to="/admin">Panel Profesor</Link>}
              {user.role === 'student' && <Link to="/student">Mis Exámenes</Link>}
              <button onClick={logout} className="btn-logout">Cerrar Sesión</button>
            </>
          )}
        </nav>
      </header>

      <section className="hero">
        <div className="hero-content">
          <h1>Bienvenido a Math & Code</h1>
          <p>Clases particulares de matemática y preparación PAES personalizada.</p>
          {user && <Link to={user.role === 'teacher' ? '/admin' : '/student'} className="cta">Ir al Panel</Link>}
        </div>
      </section>

      <section id="about" className="section">
        <h2>Sobre Mí</h2>
        <p>Soy Jorge Gangale, profesor de matemática con más de 20 años de experiencia.</p>
      </section>

      <section id="contact" className="section">
        <h2>Contacto</h2>
        <p>Email: jorge.gangale&#64;gmail.com · Tel: +569 8362 0169</p>
      </section>

      <footer className="footer">
        <p>&copy; 2025 Jorge Gangale. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}
