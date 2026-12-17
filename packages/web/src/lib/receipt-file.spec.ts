import { describe, expect, it } from 'vitest';
import { DOCUMENT_MAX_BYTES } from '@luma/shared';
import { checkReceiptFile } from './receipt-file';

function fileOf(name: string, type: string, size = 10) {
  const file = new File(['x'.repeat(Math.min(size, 10))], name, { type });
  if (size > 10) Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('checkReceiptFile', () => {
  it('deja pasar un PDF tal cual', () => {
    const file = fileOf('factura.pdf', 'application/pdf');
    const result = checkReceiptFile(file);
    expect(result).toEqual({ ok: true, file });
  });

  it('acepta un PDF sin tipo (Windows, Android, iCloud) y le pone el tipo', () => {
    const result = checkReceiptFile(fileOf('Factura.PDF', ''));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.file.type).toBe('application/pdf');
      expect(result.file.name).toBe('Factura.PDF');
    }
  });

  it('normaliza image/pjpeg a image/jpeg', () => {
    const result = checkReceiptFile(fileOf('foto.jpg', 'image/pjpeg'));
    expect(result.ok && result.file.type).toBe('image/jpeg');
  });

  it('avisa aparte de una foto HEIC del iPhone', () => {
    expect(checkReceiptFile(fileOf('IMG_0001.HEIC', 'image/heic'))).toEqual({ ok: false, reason: 'heic' });
    expect(checkReceiptFile(fileOf('IMG_0001.heic', ''))).toEqual({ ok: false, reason: 'heic' });
  });

  it('rechaza otro formato y lo que pasa de 20MB', () => {
    expect(checkReceiptFile(fileOf('presupuesto.docx', ''))).toEqual({ ok: false, reason: 'type' });
    expect(checkReceiptFile(fileOf('plano.pdf', 'application/pdf', DOCUMENT_MAX_BYTES + 1))).toEqual({
      ok: false,
      reason: 'size',
    });
  });
});
