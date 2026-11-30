import { auth } from './firebase';

export function guidePdfPath(guideId: string): string {
  return `/api/guides/${encodeURIComponent(guideId)}/pdf`;
}

export async function downloadGuidePdf(guideId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Debes iniciar sesión para descargar la guía.');

  const response = await fetch(guidePdfPath(guideId), {
    headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error ?? 'No fue posible descargar la guía.');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `JGPAES-${guideId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
