import { describe, expect, it, vi } from 'vitest';
import { openWhatsAppWithConfirmation } from './whatsapp';

describe('WhatsApp exit confirmation', () => {
  it('does not leave the page when the visitor cancels', () => {
    const open = vi.fn();

    const accepted = openWhatsAppWithConfirmation(() => false, open, 'https://wa.me/56983620169');

    expect(accepted).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it('opens WhatsApp in a new tab after the visitor accepts', () => {
    const open = vi.fn();

    const accepted = openWhatsAppWithConfirmation(() => true, open, 'https://wa.me/56983620169');

    expect(accepted).toBe(true);
    expect(open).toHaveBeenCalledWith('https://wa.me/56983620169', '_blank', 'noopener,noreferrer');
  });
});
