import { describe, expect, it } from 'vitest';
import { buildContactEmail, parseContactSubmission } from './contact.js';

describe('parseContactSubmission', () => {
  it('accepts and normalizes a valid contact submission', () => {
    expect(parseContactSubmission({
      name: '  Ana Pérez ',
      email: ' ANA@EXAMPLE.COM ',
      subject: ' Preparación M1 ',
      message: ' Quisiera conocer los horarios disponibles. ',
      company: '',
    })).toEqual({
      name: 'Ana Pérez',
      email: 'ana@example.com',
      subject: 'Preparación M1',
      message: 'Quisiera conocer los horarios disponibles.',
      isSpam: false,
    });
  });

  it('rejects malformed or incomplete submissions', () => {
    expect(() => parseContactSubmission({ name: 'A', email: 'mal', message: 'corto' })).toThrow('invalid-contact');
    expect(() => parseContactSubmission({ name: 'Ana', email: 'ana@example.com', message: 'x'.repeat(2001) })).toThrow('invalid-contact');
  });

  it('marks the honeypot field as spam without exposing the rule', () => {
    expect(parseContactSubmission({
      name: 'Bot válido',
      email: 'bot@example.com',
      message: 'Este mensaje tiene suficiente longitud.',
      company: 'Spam Ltda.',
    }).isSpam).toBe(true);
  });
});

describe('buildContactEmail', () => {
  it('escapes visitor content and uses the visitor address only as reply-to', () => {
    const email = buildContactEmail({
      name: '<Ana>',
      email: 'ana@example.com',
      subject: 'Consulta',
      message: '<script>alert(1)</script>\nGracias',
      isSpam: false,
    });
    expect(email.from).toBe('JGPAES <contacto@jgangale.cl>');
    expect(email.to).toEqual(['jorge.gangale@gmail.com']);
    expect(email.reply_to).toBe('ana@example.com');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).not.toContain('<script>');
  });
});
