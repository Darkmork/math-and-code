export function openWhatsAppWithConfirmation(
  confirmExit: (message: string) => boolean,
  openWindow: (url: string, target: string, features: string) => unknown,
  url: string,
) {
  const accepted = confirmExit('Saldrás de esta página y se abrirá WhatsApp para continuar la conversación. ¿Deseas continuar?');
  if (!accepted) return false;
  openWindow(url, '_blank', 'noopener,noreferrer');
  return true;
}
