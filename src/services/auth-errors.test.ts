import { describe, expect, it } from 'vitest';
import { getAuthErrorCode, getAuthErrorMessage } from './auth-errors';

describe('getAuthErrorMessage', () => {
  it.each([
    ['auth/email-already-in-use', 'El email ya está registrado.'],
    ['auth/invalid-credential', 'Email o contraseña incorrectos.'],
    ['auth/wrong-password', 'Email o contraseña incorrectos.'],
    ['auth/user-not-found', 'Email o contraseña incorrectos.'],
    ['auth/weak-password', 'La contraseña debe tener al menos 6 caracteres.'],
    ['auth/invalid-email', 'Ingresa un email válido.'],
    ['auth/too-many-requests', 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'],
    ['auth/network-request-failed', 'No pudimos conectar con el servidor. Revisa tu conexión.'],
    ['auth/profile-not-found', 'La cuenta no tiene un perfil habilitado.'],
    ['permission-denied', 'No tienes permisos para realizar esta acción.'],
  ])('maps %s to a Spanish message', (code, message) => {
    expect(getAuthErrorMessage({ code })).toBe(message);
  });

  it('returns a safe fallback for unknown failures', () => {
    expect(getAuthErrorMessage(new Error('internal detail'))).toBe(
      'No pudimos completar la operación. Inténtalo nuevamente.',
    );
  });
});

describe('getAuthErrorCode', () => {
  it('extracts a Firebase error code without relying on the message text', () => {
    expect(getAuthErrorCode({ code: 'auth/email-already-in-use' })).toBe('auth/email-already-in-use');
  });

  it('returns null for ordinary errors', () => {
    expect(getAuthErrorCode(new Error('email already exists somewhere in the message'))).toBeNull();
  });
});
