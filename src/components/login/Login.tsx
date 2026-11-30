import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getAuthErrorMessage } from '../../services/auth-errors';
import { BrandLogo } from '../BrandLogo';
import { trackEvent } from '../../services/analytics';
import './login.css';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { login, resetPassword } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const profile = await login(email.trim(), password);
      void trackEvent('login_exitoso', { rol: profile.role });
      navigate(profile.role === 'teacher' ? '/admin' : '/student', { replace: true });
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword() {
    setError('');
    setMessage('');
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError('Ingresa tu email para recuperar la contraseña.');
      return;
    }

    setResetting(true);
    try {
      await resetPassword(normalizedEmail);
      setMessage('Te enviamos un enlace para restablecer tu contraseña.');
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err));
    } finally {
      setResetting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand" aria-label="Profesor Gangale">
        <Link className="login-brand__mark" to="/" aria-label="Volver al inicio">
          <BrandLogo tone="light" />
        </Link>
        <div className="login-brand__content">
          <p className="login-eyebrow">Tu espacio de aprendizaje</p>
          <h1>Las matemáticas se aprenden resolviendo.</h1>
          <p>Ingresa para continuar tus evaluaciones, revisar resultados y avanzar a tu ritmo.</p>
        </div>
        <div className="login-formula" aria-hidden="true"><span>x² + y²</span><span>∑ n</span><span>π</span></div>
      </section>

      <section className="login-panel">
        <form className="login-form" onSubmit={handleSubmit}>
          <Link className="login-back" to="/">← Volver al inicio</Link>
          <div className="login-heading">
            <p className="login-eyebrow">Bienvenido de vuelta</p>
            <h2>Inicia sesión</h2>
            <p>Usa las credenciales entregadas por tu profesor.</p>
          </div>
          {error && <p className="login-alert login-alert--error" role="alert">{error}</p>}
          {message && <p className="login-alert login-alert--success" role="status">{message}</p>}
          <div className="login-field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nombre@ejemplo.cl"
            autoComplete="email"
            disabled={submitting}
            required
          />
        </div>
          <div className="login-field">
            <label htmlFor="login-password">Contraseña</label>
            <div className="login-password">
              <input id="login-password" type={showPassword ? 'text' : 'password'} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                autoComplete="current-password" disabled={submitting} required />
              <button type="button" className="login-password__toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}>{showPassword ? 'Ocultar' : 'Ver'}</button>
            </div>
          </div>
          <button className="login-submit" type="submit" disabled={submitting || resetting}>
            {submitting ? 'Ingresando…' : 'Ingresar'}
          </button>
          <button className="login-reset" type="button" onClick={handleResetPassword}
            disabled={submitting || resetting}>
            {resetting ? 'Enviando enlace…' : '¿Olvidaste tu contraseña?'}
          </button>
        </form>
      </section>
    </main>
  );
}
