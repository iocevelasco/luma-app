import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_ACCEPT,
  isHeicFile,
  resolveDocumentMimeType,
  sniffDocumentMimeType,
  sniffIsHeic,
} from './document-file.js';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new Uint8Array(Array.from(text, (char) => char.charCodeAt(0)));

describe('resolveDocumentMimeType', () => {
  it('acepta el MIME declarado cuando es uno de los formatos', () => {
    expect(resolveDocumentMimeType({ type: 'application/pdf', name: 'factura.pdf' })).toBe('application/pdf');
    expect(resolveDocumentMimeType({ type: 'image/png', name: 'x' })).toBe('image/png');
  });

  it('normaliza alias viejos de Windows y Android', () => {
    expect(resolveDocumentMimeType({ type: 'image/pjpeg', name: 'foto.jpg' })).toBe('image/jpeg');
    expect(resolveDocumentMimeType({ type: 'image/jpg', name: 'foto.jpg' })).toBe('image/jpeg');
    expect(resolveDocumentMimeType({ type: 'application/x-pdf', name: 'f.pdf' })).toBe('application/pdf');
  });

  it('con el tipo vacío o genérico decide la extensión (iCloud, Drive en Android)', () => {
    expect(resolveDocumentMimeType({ type: '', name: 'Factura 0012.PDF' })).toBe('application/pdf');
    expect(resolveDocumentMimeType({ type: 'application/octet-stream', name: 'foto.jpeg' })).toBe('image/jpeg');
    expect(resolveDocumentMimeType({ type: '', name: 'escaneo.webp' })).toBe('image/webp');
    expect(resolveDocumentMimeType({ type: '', name: 'IMG.jfif' })).toBe('image/jpeg');
  });

  it('no deja pasar otro formato por el nombre', () => {
    expect(resolveDocumentMimeType({ type: 'application/msword', name: 'factura.pdf' })).toBeNull();
    expect(resolveDocumentMimeType({ type: '', name: 'factura.docx' })).toBeNull();
    expect(resolveDocumentMimeType({ type: '', name: 'sin-extension' })).toBeNull();
    expect(resolveDocumentMimeType({ type: 'image/heic', name: 'IMG_0001.HEIC' })).toBeNull();
  });
});

describe('isHeicFile', () => {
  it('reconoce la foto del iPhone por tipo o por extensión', () => {
    expect(isHeicFile({ type: 'image/heic', name: 'a' })).toBe(true);
    expect(isHeicFile({ type: '', name: 'IMG_0001.HEIC' })).toBe(true);
    expect(isHeicFile({ type: 'image/jpeg', name: 'IMG_0001.jpg' })).toBe(false);
  });
});

describe('sniffDocumentMimeType', () => {
  it('reconoce los cuatro formatos por sus primeros bytes', () => {
    expect(sniffDocumentMimeType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffDocumentMimeType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffDocumentMimeType(ascii('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(sniffDocumentMimeType(ascii('%PDF-1.7\n'))).toBe('application/pdf');
  });

  it('encuentra el encabezado de un PDF con basura adelante', () => {
    expect(sniffDocumentMimeType(ascii('﻿\r\n%PDF-1.4'))).toBe('application/pdf');
  });

  it('rechaza lo que no es ninguno', () => {
    expect(sniffDocumentMimeType(ascii('PK\x03\x04 docx'))).toBeNull();
    expect(sniffDocumentMimeType(bytes())).toBeNull();
  });
});

describe('sniffIsHeic', () => {
  it('reconoce el ftyp de HEIC', () => {
    expect(sniffIsHeic(ascii('\0\0\0\x18ftypheic\0\0\0\0'))).toBe(true);
    expect(sniffIsHeic(ascii('\0\0\0\x18ftypmif1'))).toBe(true);
    expect(sniffIsHeic(ascii('\0\0\0\x18ftypisom'))).toBe(false);
  });
});

describe('DOCUMENT_ACCEPT', () => {
  it('lleva MIME y extensiones para los selectores de Windows y Android', () => {
    expect(DOCUMENT_ACCEPT).toContain('application/pdf');
    expect(DOCUMENT_ACCEPT).toContain('.pdf');
    expect(DOCUMENT_ACCEPT).toContain('.jpeg');
  });
});
