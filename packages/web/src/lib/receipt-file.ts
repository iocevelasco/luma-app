import { DOCUMENT_MAX_BYTES, isHeicFile, resolveDocumentMimeType } from '@luma/shared';

export type ReceiptFileCheck =
  | { ok: true; file: File }
  | { ok: false; reason: 'type' | 'heic' | 'size' };

/** La clave de i18n del motivo por el que un comprobante no se puede subir. */
export const RECEIPT_ERROR_KEY = {
  type: 'finance.errors.receiptType',
  heic: 'finance.errors.receiptHeic',
  size: 'finance.errors.receiptSize',
} as const;

/**
 * Valida un comprobante (factura, remito) antes de subirlo y lo deja listo
 * para el multipart.
 *
 * No confía sólo en `file.type`: en Windows, Android y algunos archivos de
 * iCloud viene vacío, genérico o con un alias viejo, y un PDF válido se
 * rechazaba según desde qué equipo se eligiera (`resolveDocumentMimeType`).
 * Si el tipo se resolvió por la extensión, se rearma el `File` con el tipo
 * correcto: así el `Content-Type` de la parte multipart también lo lleva. El
 * servidor igual decide por los bytes.
 *
 * Se valida acá además de en la API: subir 20MB para que el servidor diga que
 * no es desperdiciar la conexión de alguien que está en la obra.
 */
export function checkReceiptFile(file: File): ReceiptFileCheck {
  const mimeType = resolveDocumentMimeType(file);
  if (!mimeType) return { ok: false, reason: isHeicFile(file) ? 'heic' : 'type' };
  if (file.size > DOCUMENT_MAX_BYTES) return { ok: false, reason: 'size' };
  if (file.type === mimeType) return { ok: true, file };

  try {
    return { ok: true, file: new File([file], file.name, { type: mimeType, lastModified: file.lastModified }) };
  } catch {
    // Un navegador sin constructor de `File` sube el original: el servidor
    // reconoce el formato por su contenido.
    return { ok: true, file };
  }
}
