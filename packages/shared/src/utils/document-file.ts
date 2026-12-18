import { DOCUMENT_MIME_TYPES } from '../types/document.js';

/**
 * Qué es un archivo que alguien eligió para subir, sin confiar sólo en
 * `file.type`.
 *
 * El MIME lo pone el sistema operativo, no el archivo, y no es igual en todos
 * lados: Windows lo saca del registro (una PC sin visor de WebP lo deja vacío),
 * Android lo deja vacío o en `application/octet-stream` para lo que viene de
 * Drive o de "Archivos", iOS lo deja vacío para algunos archivos de iCloud, y
 * hay navegadores que todavía mandan alias viejos (`image/pjpeg`, `image/jpg`).
 * Validar con `includes(file.type)` rechazaba un PDF o una foto perfectamente
 * válidos según en qué computadora o teléfono se eligieran.
 */

const EXTENSION_TO_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'application/x-pdf': 'application/pdf',
  'application/acrobat': 'application/pdf',
};

const HEIC_EXTENSIONS = new Set(['heic', 'heif']);
const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']);

/**
 * Para el `accept` del `<input type="file">`: los MIME y además las
 * extensiones. Con sólo MIME, el selector de Windows y algunos de Android
 * esconden un PDF o un .jpg cuyo tipo el sistema no conoce.
 */
export const DOCUMENT_ACCEPT = [
  ...DOCUMENT_MIME_TYPES,
  ...Object.keys(EXTENSION_TO_MIME).map((extension) => `.${extension}`),
].join(',');

function extensionOf(fileName: string | undefined): string {
  if (!fileName) return '';
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot + 1).trim().toLowerCase();
}

/**
 * El MIME de `DOCUMENT_MIME_TYPES` que le corresponde al archivo, o `null` si
 * no es un formato aceptado. Gana el MIME declarado si es uno aceptado (o un
 * alias suyo); si viene vacío o genérico, decide la extensión.
 */
export function resolveDocumentMimeType(file: { type?: string; name?: string }): string | null {
  const declared = (file.type ?? '').trim().toLowerCase();
  const normalized = MIME_ALIASES[declared] ?? declared;
  if (DOCUMENT_MIME_TYPES.includes(normalized)) return normalized;

  // Un tipo concreto y distinto (un .docx, un video) no se "arregla" por el
  // nombre: sólo se recurre a la extensión cuando el sistema no dijo nada útil.
  const unknown = normalized === '' || normalized === 'application/octet-stream';
  if (!unknown) return null;

  return EXTENSION_TO_MIME[extensionOf(file.name)] ?? null;
}

/**
 * Una foto HEIC/HEIF (el formato de la cámara del iPhone). No la aceptamos
 * —Chrome y Windows no la abren—, pero merece un aviso propio: quien la eligió
 * no sabe que "una foto" puede no ser una imagen .jpg.
 */
export function isHeicFile(file: { type?: string; name?: string }): boolean {
  const declared = (file.type ?? '').trim().toLowerCase();
  return HEIC_MIME_TYPES.has(declared) || HEIC_EXTENSIONS.has(extensionOf(file.name));
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

const PDF_MARKER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
/** La especificación de PDF admite basura antes del encabezado, dentro del primer KB. */
const PDF_SEARCH_WINDOW = 1024;

/**
 * El formato real del archivo según sus primeros bytes, o `null` si no es uno
 * de `DOCUMENT_MIME_TYPES`. Para el servidor: el `Content-Type` de la parte
 * multipart es el mismo `file.type` del navegador, con los mismos problemas.
 */
export function sniffDocumentMimeType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // RIFF....WEBP
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  const lastOffset = Math.min(bytes.length, PDF_SEARCH_WINDOW) - PDF_MARKER.length;
  for (let offset = 0; offset <= lastOffset; offset += 1) {
    if (startsWith(bytes, PDF_MARKER, offset)) return 'application/pdf';
  }
  return null;
}

/** Si los primeros bytes son de un HEIC/HEIF (`....ftypheic`, `mif1`, …). */
export function sniffIsHeic(bytes: Uint8Array): boolean {
  if (!startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4)) return false; // ftyp
  const brand = String.fromCharCode(...Array.from(bytes.slice(8, 12)));
  return ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand);
}
