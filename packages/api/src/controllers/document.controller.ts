import { pipeline } from 'node:stream/promises';
import type { NextFunction, Request, Response } from 'express';
import {
  createProjectDocumentSchema,
  sniffDocumentMimeType,
  sniffIsHeic,
  updateProjectDocumentSchema,
  type ProjectDocument as ProjectDocumentDTO,
} from '@luma/shared';
import { STORAGE_CONFIG } from '../config/app.config.js';
import { ProjectDocument, type IProjectDocument } from '../models/ProjectDocument.js';
import { User } from '../models/User.js';
import { badRequest, notFound, serviceUnavailable, unauthenticated } from '../utils/errors.js';
import type { IProject } from '../models/Project.js';
import {
  deleteObject,
  openObject,
  signObjectUrlOrNull,
  StorageNotConfiguredError,
  uploadProjectDocument,
} from '../services/storage.service.js';

/**
 * Formatos aceptados. Los permisos y planos llegan en PDF; los renders, como
 * imagen. Un `.dwg` de AutoCAD no está en la lista: el navegador no lo puede
 * mostrar, así que serviría sólo para descargar, y nadie lo pidió todavía.
 */
const DOCUMENT_MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const STORAGE_NOT_CONFIGURED =
  'La carga de documentación todavía no está configurada en este entorno.';

/**
 * El tipo real del archivo y la extensión con que se guarda, o `null` si no es
 * un PDF ni una imagen aceptada.
 *
 * Se decide por los primeros bytes y no por `file.mimetype`, que es el
 * `Content-Type` que puso el navegador: en Windows, Android o iCloud llega
 * vacío o como `application/octet-stream`, y un render .jpg válido se
 * rechazaba según desde qué equipo se eligiera. Mismo criterio que los
 * comprobantes (`receipt-upload.middleware.ts`).
 */
function resolveDocumentType(buffer: Buffer): { contentType: string; extension: string } | null {
  const contentType = sniffDocumentMimeType(buffer);
  const extension = contentType ? DOCUMENT_MIME_TO_EXTENSION[contentType] : undefined;
  return contentType && extension ? { contentType, extension } : null;
}

/**
 * Lo que se le dice a quien sube cuando el media-service no guardó el archivo.
 * El detalle (un 413, un `fetch failed`) va al log: hacia afuera sólo sirve
 * saber que el archivo no quedó y que se puede volver a intentar.
 */
function storageUploadError(error: unknown) {
  if (error instanceof StorageNotConfiguredError) return serviceUnavailable(STORAGE_NOT_CONFIGURED);
  console.error('❌ [DOCUMENT] el media-service no guardó el archivo:', error);
  return serviceUnavailable('No pudimos guardar el archivo. Vuelve a intentarlo en un momento.');
}

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

/**
 * Firma la `key` al vuelo y resuelve quién lo subió. La `key` interna nunca
 * sale en la respuesta: es la ruta real en el bucket y no le sirve a nadie
 * del lado del navegador.
 *
 * Una firma que falla (el media-service caído o lento) deja ese documento sin
 * `url` en vez de lanzar: con `Promise.all` sobre la lista, una sola firma
 * volteaba la Documentación entera con un 500. Y en el alta, el documento ya
 * quedó guardado: un 500 ahí invitaba a subirlo de nuevo y duplicarlo.
 *
 * `uploaderName` se pasa desde afuera para que el listado resuelva todos los
 * nombres en una consulta en vez de una por documento.
 */
async function toDocumentDTO(
  doc: IProjectDocument,
  uploaderName: string,
): Promise<ProjectDocumentDTO> {
  return {
    id: String(doc._id),
    projectId: String(doc.project),
    category: doc.category,
    space: doc.space || undefined,
    title: doc.title,
    notes: doc.notes || undefined,
    fileName: doc.fileName,
    contentType: doc.contentType,
    sizeBytes: doc.sizeBytes,
    url: await signObjectUrlOrNull(doc.key),
    uploadedBy: String(doc.uploadedBy),
    uploadedByName: uploaderName,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/** Nombre de cada persona que subió algo, en una sola consulta. */
async function uploaderNames(docs: IProjectDocument[]): Promise<Map<string, string>> {
  const ids = [...new Set(docs.map((doc) => String(doc.uploadedBy)))];
  const users = await User.find({ _id: { $in: ids } }).select('name');

  return new Map(users.map((user) => [String(user._id), user.name]));
}

/** Requiere `requireProjectAccess` + el `requireCapability(...)` que declara el router antes. */
export async function listProjectDocuments(req: Request, res: Response) {
  try {
    const project = req.project as IProject;

    const docs = await ProjectDocument.find({ project: project._id }).sort({
      category: 1,
      createdAt: -1,
    });

    const names = await uploaderNames(docs);
    const documents = await Promise.all(
      docs.map((doc) => toDocumentDTO(doc, names.get(String(doc.uploadedBy)) ?? '')),
    );

    return res.json({
      success: true,
      data: { documents, uploadsEnabled: STORAGE_CONFIG.ENABLED },
    });
  } catch (error) {
    console.error('❌ [DOCUMENT] listProjectDocuments:', error);
    return res.status(500).json({ success: false, error: errMsg(error) });
  }
}

/**
 * Requiere `requireProjectAccess` + el `requireCapability(...)` que declara el router antes.
 * Multipart con un único campo `file` (`upload.single('file')` en la ruta);
 * el resto de la ficha viaja como campos de texto del mismo form.
 *
 * Lanza: la ruta lo envuelve en `wrapAsync` y el `errorHandler` arma la respuesta.
 */
export async function createProjectDocument(req: Request, res: Response) {
  if (!req.user) throw unauthenticated();

  const file = req.file;
  if (!file) throw badRequest('Falta el archivo.');

  const type = resolveDocumentType(file.buffer);
  if (!type) {
    throw badRequest(
      sniffIsHeic(file.buffer)
        ? 'Esa foto está en formato HEIC. Elígela desde Fotos o expórtala como JPG y vuelve a subirla.'
        : 'Formato no soportado. Sube un PDF o una imagen .jpg, .png o .webp.',
    );
  }

  // Antes de subir: validar después deja basura en el bucket cada vez que
  // alguien manda un título vacío.
  const parsed = createProjectDocumentSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Datos inválidos.', parsed.error.issues);

  const project = req.project as IProject;

  let key: string;
  try {
    ({ key } = await uploadProjectDocument({
      projectId: String(project._id),
      buffer: file.buffer,
      contentType: type.contentType,
      extension: type.extension,
    }));
  } catch (error) {
    throw storageUploadError(error);
  }

  let doc: IProjectDocument;
  try {
    doc = await ProjectDocument.create({
      project: project._id,
      ...parsed.data,
      key,
      // `originalname` llega del navegador: se guarda como etiqueta para que
      // la persona reconozca lo que subió, nunca como ruta — el nombre real en
      // el bucket es un uuid.
      fileName: file.originalname,
      contentType: type.contentType,
      sizeBytes: file.size,
      uploadedBy: req.user.sub,
    });
  } catch (error) {
    // Sin ficha nadie lo vería ni lo purgaría: el archivo se borra del bucket.
    await deleteObject(key).catch((cleanup: unknown) =>
      console.error('❌ [DOCUMENT] no se pudo borrar el archivo huérfano:', cleanup),
    );
    throw error;
  }

  const uploader = await User.findById(req.user.sub).select('name');

  return res
    .status(201)
    .json({ success: true, data: { document: await toDocumentDTO(doc, uploader?.name ?? '') } });
}

/**
 * Requiere `requireProjectAccess` + el `requireCapability(...)` que declara el router antes.
 * Edita la ficha, nunca el archivo: "cargar actualización de planos" es un
 * documento nuevo que convive con el viejo, no un reemplazo que borra la
 * versión anterior sin dejar rastro.
 */
export async function updateProjectDocument(req: Request, res: Response) {
  try {
    const parsed = updateProjectDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ success: false, error: 'Datos inválidos', details: parsed.error.issues });
    }

    const project = req.project as IProject;
    const doc = await ProjectDocument.findOne({
      _id: req.params.documentId,
      project: project._id,
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: 'Documento no encontrado' });
    }

    doc.set(parsed.data);
    await doc.save();

    const uploader = await User.findById(doc.uploadedBy).select('name');

    return res.json({
      success: true,
      data: { document: await toDocumentDTO(doc, uploader?.name ?? '') },
    });
  } catch (error) {
    console.error('❌ [DOCUMENT] updateProjectDocument:', error);
    return res.status(500).json({ success: false, error: errMsg(error) });
  }
}

/**
 * Requiere `requireProjectAccess` + el `requireCapability(...)` que declara el router antes.
 * Borrado DURO, y el archivo se va del bucket en el mismo paso: sin eso, cada
 * documento borrado deja un objeto huérfano pagándose solo para siempre.
 */
export async function deleteProjectDocument(req: Request, res: Response) {
  try {
    const project = req.project as IProject;
    const doc = await ProjectDocument.findOne({
      _id: req.params.documentId,
      project: project._id,
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: 'Documento no encontrado' });
    }

    await deleteObject(doc.key);
    await ProjectDocument.findByIdAndDelete(doc._id);

    return res.json({ success: true, data: { documentId: String(doc._id) } });
  } catch (error) {
    console.error('❌ [DOCUMENT] deleteProjectDocument:', error);
    return res.status(500).json({ success: false, error: errMsg(error) });
  }
}

/**
 * Requiere `requireProjectAccess` + `requireCapability('document.read')`. Los
 * bytes del archivo, servidos por la API, para la vista previa. La URL firmada
 * no sirve ahí: el servicio de archivos la entrega con
 * `Content-Security-Policy: sandbox`, y con esa cabecera el navegador no abre un
 * PDF dentro de un `<iframe>`. Pasa por el mismo permiso que el listado.
 */
export async function getProjectDocumentFile(req: Request, res: Response, next: NextFunction) {
  try {
    const project = req.project as IProject;
    const doc = await ProjectDocument.findOne({
      _id: req.params.documentId,
      project: project._id,
    });
    if (!doc) throw notFound('Documento no encontrado.');

    let file;
    try {
      file = await openObject(doc.key);
    } catch (error) {
      if (error instanceof StorageNotConfiguredError) {
        throw serviceUnavailable(STORAGE_NOT_CONFIGURED);
      }
      throw error;
    }
    if (!file) throw notFound('Ese documento ya no tiene archivo.');

    // Siempre es el mismo archivo (un documento no se reemplaza, se sube otro),
    // pero puede dejar de ser visible: nada de compartir la copia entre personas.
    res.set('Cache-Control', 'private, max-age=3600');
    // Lo subió una persona: que el navegador no lo "adivine" como otra cosa.
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(doc.contentType);
    if (file.contentLength) res.set('Content-Length', String(file.contentLength));

    try {
      await pipeline(file.stream, res);
    } catch (error) {
      // Ya salieron las cabeceras: no se puede responder un error en JSON.
      if (res.headersSent) {
        res.destroy();
        return;
      }
      throw error;
    }
  } catch (error) {
    next(error);
  }
}
