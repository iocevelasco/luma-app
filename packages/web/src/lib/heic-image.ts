import { isHeicFile } from '@luma/shared';

/**
 * Una foto HEIC/HEIF (la cámara del iPhone, o un Samsung con HEIF activado),
 * pasada a JPG en el navegador cuando el navegador sabe abrirla (Safari sí;
 * Chrome y Firefox no). No la aceptamos tal cual: Chrome y Windows no la
 * muestran, y quien la mira después no podría verla.
 *
 * - No es HEIC → `{ ok: true, file }` sin tocarla.
 * - HEIC que se pudo convertir → `{ ok: true, file }` con el JPG.
 * - HEIC que este navegador no abre → `{ ok: false }`: se avisa con
 *   `HEIC_ERROR_KEY` en vez del "formato no soportado" genérico.
 */
export type HeicResult = { ok: true; file: File } | { ok: false };

export const HEIC_ERROR_KEY = 'common.heicPhoto';

const JPEG_QUALITY = 0.9;

function jpegName(name: string): string {
  const base = name.replace(/\.(heic|heif)$/i, '');
  return `${base || 'foto'}.jpg`;
}

async function decodeToJpeg(file: File): Promise<Blob | null> {
  if (typeof window.createImageBitmap !== 'function') return null;
  const bitmap = await window.createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  } finally {
    if (typeof bitmap.close === 'function') bitmap.close();
  }
}

export async function convertHeicIfNeeded(file: File): Promise<HeicResult> {
  if (!isHeicFile(file)) return { ok: true, file };
  try {
    const jpeg = await decodeToJpeg(file);
    if (!jpeg) return { ok: false };
    return { ok: true, file: new File([jpeg], jpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified }) };
  } catch {
    return { ok: false };
  }
}
