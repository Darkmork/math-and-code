export interface ContactSubmission {
  name: string;
  email: string;
  subject: string;
  message: string;
  isSpam: boolean;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseContactSubmission(value: unknown): ContactSubmission {
  const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const name = clean(body.name);
  const email = clean(body.email).toLowerCase();
  const subject = clean(body.subject) || 'Consulta desde jgangale.cl';
  const message = clean(body.message);
  const company = clean(body.company);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (name.length < 2 || name.length > 80 || !validEmail || email.length > 160
    || subject.length > 120 || message.length < 10 || message.length > 2000) {
    throw new Error('invalid-contact');
  }

  return { name, email, subject, message, isSpam: company.length > 0 };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  })[character] ?? character);
}

export function buildContactEmail(contact: ContactSubmission) {
  const safeName = escapeHtml(contact.name);
  const safeEmail = escapeHtml(contact.email);
  const safeMessage = escapeHtml(contact.message).replace(/\n/g, '<br>');
  return {
    from: 'JGPAES <contacto@jgangale.cl>',
    to: ['jorge.gangale@gmail.com'],
    reply_to: contact.email,
    subject: `[JGPAES] ${contact.subject}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#1f2f29">
      <h1 style="font-size:22px">Nueva consulta desde jgangale.cl</h1>
      <p><strong>Nombre:</strong> ${safeName}</p>
      <p><strong>Correo:</strong> ${safeEmail}</p>
      <div style="margin-top:24px;padding:20px;background:#f3f7f4;border-radius:10px;line-height:1.6">${safeMessage}</div>
      <p style="margin-top:24px;color:#647269;font-size:12px">Responde este correo para contestar directamente a ${safeName}.</p>
    </div>`,
  };
}
