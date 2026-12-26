import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

/**
 * Cubre lo que no puede vivir en Zod: validación del tipo de archivo (por sus
 * bytes, no por lo que dice el navegador), el 503 explícito cuando el storage
 * no está configurado o no guardó el archivo (en vez de un 500 opaco),
 * que el archivo se borre del bucket junto con el documento, y que la `key`
 * interna nunca salga en una respuesta. Mismo patrón de mocking que
 * `activity-evidence.controller.spec.ts`.
 */
vi.mock('../../models/ProjectDocument.js', () => ({
  ProjectDocument: {
    find: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    findByIdAndDelete: vi.fn(),
  },
}));
vi.mock('../../models/User.js', () => ({
  User: { find: vi.fn(), findById: vi.fn() },
}));
vi.mock('../../services/storage.service.js', () => ({
  StorageNotConfiguredError: class StorageNotConfiguredError extends Error {},
  uploadProjectDocument: vi.fn(),
  deleteObject: vi.fn(),
  signObjectUrlOrNull: vi.fn(),
  openObject: vi.fn(),
}));

const { ProjectDocument } = await import('../../models/ProjectDocument.js');
const { User } = await import('../../models/User.js');
const {
  uploadProjectDocument,
  deleteObject,
  signObjectUrlOrNull,
  openObject,
  StorageNotConfiguredError,
} = await import('../../services/storage.service.js');
const {
  createProjectDocument,
  deleteProjectDocument,
  getProjectDocumentFile,
  listProjectDocuments,
  updateProjectDocument,
} = await import('../../controllers/document.controller.js');

function mockRes(): Response {
  const res = {} as Response;
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

function fakeDoc(overrides: Record<string, unknown> = {}) {
  const doc = {
    _id: 'doc-1',
    project: 'project-1',
    category: 'permiso_edificio',
    title: 'Permiso de la torre',
    space: undefined,
    notes: undefined,
    key: 'documents/project-1/abc.pdf',
    fileName: 'permiso.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1024,
    uploadedBy: 'user-1',
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    updatedAt: new Date('2026-09-01T10:00:00.000Z'),
    set: vi.fn(),
    save: vi.fn(),
    ...overrides,
  };
  return doc;
}

/** Los primeros bytes de cada formato: el tipo se decide por ellos. */
const PDF_BYTES = Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n');
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
const HEIC_BYTES = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from('ftypheic'),
  Buffer.alloc(8),
]);

function upload(
  file: { mimetype: string; originalname: string; buffer: Buffer },
  body: Record<string, string> = {},
): Request {
  return {
    user: { sub: 'user-1' },
    project: { _id: 'project-1' },
    file: { size: 1024, ...file },
    body: { category: 'permiso_edificio', title: 'Permiso de la torre', ...body },
  } as unknown as Request;
}

function pdfUpload(body: Record<string, string> = {}): Request {
  return upload({ mimetype: 'application/pdf', originalname: 'permiso.pdf', buffer: PDF_BYTES }, body);
}

function mockUserLookups(name = 'Gerente') {
  vi.mocked(User.findById).mockReturnValue({
    select: vi.fn().mockResolvedValue({ _id: 'user-1', name }),
  } as never);
  vi.mocked(User.find).mockReturnValue({
    select: vi.fn().mockResolvedValue([{ _id: 'user-1', name }]),
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUserLookups();
  vi.mocked(signObjectUrlOrNull).mockResolvedValue('https://bucket.example/firmada');
  vi.mocked(uploadProjectDocument).mockResolvedValue({ key: 'documents/project-1/abc.pdf' });
});

describe('createProjectDocument', () => {
  // Lanza: la ruta lo envuelve en `wrapAsync` y el `errorHandler` responde.

  it('400 si no vino archivo', async () => {
    const req = { ...pdfUpload(), file: undefined } as unknown as Request;

    await expect(createProjectDocument(req, mockRes())).rejects.toMatchObject({ status: 400 });
    expect(ProjectDocument.create).not.toHaveBeenCalled();
  });

  it('400 si el formato no está soportado', async () => {
    // Un .dwg de AutoCAD entra por acá: el navegador no lo puede mostrar, así
    // que el error tiene que ser explícito y no un archivo que nadie abre.
    const req = upload({
      mimetype: 'application/acad',
      originalname: 'planta.dwg',
      buffer: Buffer.from('AC1032'),
    });

    await expect(createProjectDocument(req, mockRes())).rejects.toMatchObject({ status: 400 });
    expect(uploadProjectDocument).not.toHaveBeenCalled();
  });

  it('decide el formato por los bytes: un .jpg sin tipo (Windows, Android) se guarda como JPEG', async () => {
    // El navegador manda `application/octet-stream` cuando el sistema no le
    // dice qué es el archivo. Antes eso era "formato no soportado".
    vi.mocked(ProjectDocument.create).mockResolvedValue(fakeDoc() as never);
    const req = upload(
      { mimetype: 'application/octet-stream', originalname: 'render-1.jpg', buffer: JPEG_BYTES },
      { category: 'render', title: 'Render 1' },
    );
    const res = mockRes();

    await createProjectDocument(req, res);

    expect(uploadProjectDocument).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: 'image/jpeg', extension: '.jpg' }),
    );
    expect(ProjectDocument.create).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: 'image/jpeg', fileName: 'render-1.jpg' }),
    );
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('un archivo que dice ser imagen pero no lo es se rechaza', async () => {
    const req = upload({ mimetype: 'image/jpeg', originalname: 'foto.jpg', buffer: Buffer.from('hola') });

    await expect(createProjectDocument(req, mockRes())).rejects.toMatchObject({ status: 400 });
    expect(uploadProjectDocument).not.toHaveBeenCalled();
  });

  it('una foto HEIC se rechaza con un mensaje que dice qué hacer', async () => {
    const req = upload({ mimetype: 'image/heic', originalname: 'IMG_0001.HEIC', buffer: HEIC_BYTES });

    await expect(createProjectDocument(req, mockRes())).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('HEIC'),
    });
  });

  it('400 si la categoría no es una de la matriz', async () => {
    await expect(
      createProjectDocument(pdfUpload({ category: 'contrato' }), mockRes()),
    ).rejects.toMatchObject({ status: 400 });
    expect(uploadProjectDocument).not.toHaveBeenCalled();
  });

  it('no sube nada al bucket si la ficha es inválida', async () => {
    // El orden importa: validar después de subir deja basura en el bucket
    // cada vez que alguien manda un título vacío.
    await expect(createProjectDocument(pdfUpload({ title: '   ' }), mockRes())).rejects.toThrow();
    expect(uploadProjectDocument).not.toHaveBeenCalled();
  });

  it('503 explícito si el storage no está configurado', async () => {
    vi.mocked(uploadProjectDocument).mockRejectedValue(new StorageNotConfiguredError());

    await expect(createProjectDocument(pdfUpload(), mockRes())).rejects.toMatchObject({
      status: 503,
    });
  });

  it('503 si el media-service no guardó el archivo, sin contar el detalle', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(uploadProjectDocument).mockRejectedValue(
      new Error('media-service: no se pudo subir el archivo (502): error al guardar el archivo'),
    );

    const error = await createProjectDocument(pdfUpload(), mockRes()).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 503 });
    expect((error as Error).message).not.toContain('media-service');
    expect(ProjectDocument.create).not.toHaveBeenCalled();
  });

  it('guarda y responde 201 sin exponer la key interna', async () => {
    vi.mocked(ProjectDocument.create).mockResolvedValue(fakeDoc() as never);
    const res = mockRes();

    await createProjectDocument(pdfUpload(), res);

    expect(res.status).toHaveBeenCalledWith(201);
    const payload = vi.mocked(res.json).mock.calls[0][0] as {
      data: { document: Record<string, unknown> };
    };
    expect(payload.data.document).not.toHaveProperty('key');
    expect(payload.data.document.url).toBe('https://bucket.example/firmada');
    expect(payload.data.document.uploadedByName).toBe('Gerente');
  });

  it('si la ficha no se guarda, borra el archivo ya subido (no queda huérfano)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(ProjectDocument.create).mockRejectedValue(new Error('mongo caído'));
    vi.mocked(deleteObject).mockResolvedValue(undefined as never);

    await expect(createProjectDocument(pdfUpload(), mockRes())).rejects.toThrow('mongo caído');
    expect(deleteObject).toHaveBeenCalledWith('documents/project-1/abc.pdf');
  });

  it('si la firma falla, el documento ya guardado sale igual (sin url), no un 500', async () => {
    // Un 500 acá invitaba a subirlo otra vez: el documento ya existía.
    vi.mocked(ProjectDocument.create).mockResolvedValue(fakeDoc() as never);
    vi.mocked(signObjectUrlOrNull).mockResolvedValue(null);
    const res = mockRes();

    await createProjectDocument(pdfUpload(), res);

    expect(res.status).toHaveBeenCalledWith(201);
    const payload = vi.mocked(res.json).mock.calls[0][0] as { data: { document: { url: unknown } } };
    expect(payload.data.document.url).toBeNull();
  });
});

describe('listProjectDocuments', () => {
  it('firma cada documento al vuelo y resuelve quién lo subió', async () => {
    vi.mocked(ProjectDocument.find).mockReturnValue({
      sort: vi.fn().mockResolvedValue([fakeDoc(), fakeDoc({ _id: 'doc-2' })]),
    } as never);
    const res = mockRes();

    await listProjectDocuments({ project: { _id: 'project-1' } } as unknown as Request, res);

    const payload = vi.mocked(res.json).mock.calls[0][0] as {
      data: { documents: Record<string, unknown>[]; uploadsEnabled: boolean };
    };
    expect(payload.data.documents).toHaveLength(2);
    expect(typeof payload.data.uploadsEnabled).toBe('boolean');
    expect(signObjectUrlOrNull).toHaveBeenCalledTimes(2);
    // Una sola consulta de usuarios para toda la lista, no una por documento.
    expect(User.find).toHaveBeenCalledTimes(1);
  });

  it('un documento que no se pudo firmar sale con url null, no rompe la lista', async () => {
    // `signObjectUrlOrNull` da `null` sin storage configurado y también si el
    // media-service falla: con la firma que lanza, un solo documento volteaba
    // la Documentación entera con un 500.
    vi.mocked(signObjectUrlOrNull).mockResolvedValue(null);
    vi.mocked(ProjectDocument.find).mockReturnValue({
      sort: vi.fn().mockResolvedValue([fakeDoc()]),
    } as never);
    const res = mockRes();

    await listProjectDocuments({ project: { _id: 'project-1' } } as unknown as Request, res);

    const payload = vi.mocked(res.json).mock.calls[0][0] as {
      data: { documents: { url: string | null }[] };
    };
    expect(payload.data.documents[0].url).toBeNull();
  });
});

describe('updateProjectDocument', () => {
  it('404 si el documento no es de esta obra', async () => {
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(null as never);
    const res = mockRes();

    await updateProjectDocument(
      {
        project: { _id: 'project-1' },
        params: { documentId: 'doc-9' },
        body: { title: 'Otro' },
      } as unknown as Request,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('400 si el body no trae ningún campo', async () => {
    const res = mockRes();

    await updateProjectDocument(
      {
        project: { _id: 'project-1' },
        params: { documentId: 'doc-1' },
        body: {},
      } as unknown as Request,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(ProjectDocument.findOne).not.toHaveBeenCalled();
  });

  it('edita la ficha y nunca toca el archivo', async () => {
    const doc = fakeDoc();
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(doc as never);
    const res = mockRes();

    await updateProjectDocument(
      {
        project: { _id: 'project-1' },
        params: { documentId: 'doc-1' },
        body: { title: 'Permiso actualizado' },
      } as unknown as Request,
      res,
    );

    expect(doc.set).toHaveBeenCalledWith({ title: 'Permiso actualizado' });
    expect(doc.save).toHaveBeenCalled();
    expect(uploadProjectDocument).not.toHaveBeenCalled();
    expect(deleteObject).not.toHaveBeenCalled();
  });
});

describe('deleteProjectDocument', () => {
  it('404 si el documento no es de esta obra', async () => {
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(null as never);
    const res = mockRes();

    await deleteProjectDocument(
      { project: { _id: 'project-1' }, params: { documentId: 'doc-9' } } as unknown as Request,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(404);
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('borra el archivo del bucket además del documento', async () => {
    // Sin esto cada borrado deja un objeto huérfano pagándose solo para siempre.
    const doc = fakeDoc();
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(doc as never);
    const res = mockRes();

    await deleteProjectDocument(
      { project: { _id: 'project-1' }, params: { documentId: 'doc-1' } } as unknown as Request,
      res,
    );

    expect(deleteObject).toHaveBeenCalledWith('documents/project-1/abc.pdf');
    expect(ProjectDocument.findByIdAndDelete).toHaveBeenCalledWith('doc-1');
  });
});

describe('getProjectDocumentFile', () => {
  const req = {
    project: { _id: 'project-1' },
    params: { documentId: 'doc-1' },
  } as unknown as Request;

  beforeEach(() => vi.clearAllMocks());

  it('un documento que no es de la obra termina en un 404 por el errorHandler', async () => {
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(null as never);
    const next = vi.fn();

    await getProjectDocumentFile(req, mockRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
    expect(openObject).not.toHaveBeenCalled();
  });

  it('sin storage configurado responde un 503 explícito', async () => {
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(fakeDoc() as never);
    vi.mocked(openObject).mockRejectedValue(new StorageNotConfiguredError());
    const next = vi.fn();

    await getProjectDocumentFile(req, mockRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 503 }));
  });

  it('busca el documento dentro de la obra y no filtra la key', async () => {
    vi.mocked(ProjectDocument.findOne).mockResolvedValue(fakeDoc() as never);
    vi.mocked(openObject).mockResolvedValue(null);

    await getProjectDocumentFile(req, mockRes(), vi.fn());

    expect(ProjectDocument.findOne).toHaveBeenCalledWith({
      _id: 'doc-1',
      project: 'project-1',
    });
  });
});
