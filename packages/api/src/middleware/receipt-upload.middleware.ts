import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { DOCUMENT_MAX_BYTES, sniffDocumentMimeType, sniffIsHeic } from '@luma/shared';

/**
 * Subida de un comprobante (factura o remito). La comparten el alta de gasto
 * de Finanzas y la carga de facturas de Compras: es el mismo archivo, con el
 * mismo límite y los mismos formatos, y dos copias terminan divergiendo.
 *
 * En memoria: el archivo va directo al media-service, nunca toca el disco.
 */
export const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: DOCUMENT_MAX_BYTES },
});

/** Formatos aceptados y la extensión con la que se guarda cada uno. */
export const RECEIPT_MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * El tipo real de un comprobante subido y la extensión con que se guarda, o
 * `null` si no es un PDF ni una imagen aceptada.
 *
 * Se decide por los primeros bytes, no por `file.mimetype`: ese es el
 * `Content-Type` que puso el navegador, que en Windows, Android o iCloud puede
 * venir vacío, como `application/octet-stream` o con un alias viejo
 * (`image/pjpeg`), y rechazaba facturas válidas. Los bytes no dependen del
 * sistema operativo y además no se pueden disfrazar renombrando el archivo.
 */
export function resolveReceiptType(
  file: Pick<Express.Multer.File, 'buffer'>,
): { contentType: string; extension: string } | null {
  const contentType = sniffDocumentMimeType(file.buffer);
  if (!contentType) return null;
  const extension = RECEIPT_MIME_TO_EXTENSION[contentType];
  return extension ? { contentType, extension } : null;
}

/** Por qué se rechazó un comprobante, dicho para quien lo eligió. */
export function unsupportedReceiptMessage(file: Pick<Express.Multer.File, 'buffer'>): string {
  return sniffIsHeic(file.buffer)
    ? 'Esa foto está en formato HEIC. Elígela desde Fotos o expórtala como JPG y vuelve a subirla.'
    : 'Comprobante no soportado. Sube un PDF o una imagen .jpg, .png o .webp.';
}

export function handleReceiptUploadError(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof multer.MulterError) {
    return res
      .status(400)
      .json({ success: false, error: 'El comprobante es demasiado grande (máximo 20MB)' });
  }
  next(err);
}
