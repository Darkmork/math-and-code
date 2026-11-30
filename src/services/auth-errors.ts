const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': 'El email ya está registrado.',
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/wrong-password': 'Email o contraseña incorrectos.',
  'auth/user-not-found': 'Email o contraseña incorrectos.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/invalid-email': 'Ingresa un email válido.',
  'auth/missing-email': 'Ingresa tu email.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento y vuelve a intentarlo.',
  'auth/network-request-failed': 'No pudimos conectar con el servidor. Revisa tu conexión.',
  'auth/profile-not-found': 'La cuenta no tiene un perfil habilitado.',
  'permission-denied': 'No tienes permisos para realizar esta acción.',
  'firestore/permission-denied': 'No tienes permisos para realizar esta acción.',
};

export function getAuthErrorMessage(error: unknown): string {
  const code = getAuthErrorCode(error);
  if (code) {
    return AUTH_ERROR_MESSAGES[code] ?? 'No pudimos completar la operación. Inténtalo nuevamente.';
  }

  return 'No pudimos completar la operación. Inténtalo nuevamente.';
}

export function getAuthErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return null;
}
