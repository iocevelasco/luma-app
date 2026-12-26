import { useCallback, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Locale } from '@svar-ui/react-core';
import {
  Filemanager,
  Willow,
  getMenuOptions,
  type FilePreview,
  type IApi,
  type IFileMenuOption,
  type TContextMenuType,
} from '@svar-ui/react-filemanager';
import '@svar-ui/react-filemanager/all.css';
import { isSpaceScoped, type ProjectDocument } from '@luma/shared';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import {
  useDeleteProjectDocuments,
  useUpdateProjectDocuments,
} from '@/hooks/documents/use-document-queries';
import { useDocumentUploads } from '@/hooks/documents/use-document-uploads';
import { useGoogleDrive } from '@/hooks/documents/use-google-drive';
import { Badge } from '@/components/ui/badge';
import { errorMessage } from '@/lib/error-message';
import { checkReceiptFile } from '@/lib/receipt-file';
import { cn } from '@/lib/utils';
import '@/lib/svar-icons';
import {
  buildDocumentTree,
  checkSpaceName,
  documentPreviewUrl,
  documentsInSpace,
  pathSegment,
  planMove,
  titleFromName,
  type FolderRef,
} from './document-tree';
import { DocumentPreview } from './document-preview';

/**
 * Las palabras que `@svar-ui/react-filemanager` trae en inglés (no publica
 * castellano). La clave es el texto original de la librería; el valor, la clave
 * de i18n donde está traducido.
 */
const SVAR_WORDS: Array<[string, string]> = [
  ['My files', 'root'],
  ['Add New', 'addNew'],
  ['Ok', 'ok'],
  ['Cancel', 'cancel'],
  ['Delete files', 'deleteFiles'],
  ['Files', 'files'],
  ['Folder', 'folder'],
  ['Back to parent folder', 'backToParent'],
  ['Information', 'information'],
  ['Found', 'found'],
  ['Are you sure you want to delete these items:', 'confirmDelete'],
  ['Enter file name', 'enterFileName'],
  ['Enter folder name', 'enterFolderName'],
  ['Result', 'result'],
  ['Search', 'search'],
  ['Search results in', 'searchResultsIn'],
  ['Add new file', 'addFile'],
  ['Add new folder', 'addFolder'],
  ['Upload file', 'upload'],
  ['Size', 'size'],
  ['Name', 'name'],
  ['Type', 'type'],
  ['Date', 'date'],
  ['Rename', 'rename'],
  ['Cut', 'cut'],
  ['Delete', 'delete'],
  ['Copy', 'copy'],
  ['Paste', 'paste'],
  ['Download', 'download'],
  ['Count', 'count'],
  ['folder', 'folderLower'],
  ['folders', 'foldersLower'],
  ['file', 'fileLower'],
  ['files', 'filesLower'],
  ['Multiple files', 'multipleFiles'],
  ['multiple', 'multiple'],
  ['Preview', 'preview'],
  ['of', 'of'],
  ['used', 'used'],
  ['Select file or folder to view details', 'selectToView'],
  ['Looks like nothing is here', 'empty'],
  ['Unknown file', 'unknownFile'],
  ['A miniature file preview', 'miniature'],
];

/** Lo que el menú de la librería no debe ofrecer, con la razón en el comentario. */
const HIDDEN_MENU_IDS = new Set([
  // Copiar duplicaría el objeto en el bucket; un plano se sube de nuevo, no se clona.
  'copy',
  // Un archivo vacío no es un documento.
  'add-file',
]);

/** Lo único que se puede hacer con una carpeta de categoría: abrirla y subir adentro. */
const CATEGORY_FOLDER_HIDDEN_IDS = new Set(['rename', 'delete', 'move']);

/**
 * La grilla de la librería hace `focus()` sobre su contenedor en cada mousedown,
 * sin `preventScroll`. Si el explorador no entra entero en pantalla (una laptop,
 * con el aviso de la suscripción arriba), el navegador desplaza la página para
 * mostrarlo: la fila se corre bajo el puntero, el clic cae en otro lado y el
 * primer doble clic no abre la vista previa. Se anota dónde estaba cada
 * contenedor antes del mousedown y se lo devuelve ahí apenas la librería
 * terminó con el suyo, antes de que se pinte nada.
 */
function useKeepScrollOnMouseDown() {
  const saved = useRef<Array<[Element, number, number]>>([]);
  const onMouseDownCapture = useCallback((event: MouseEvent<HTMLElement>) => {
    const positions: Array<[Element, number, number]> = [];
    for (let el = event.currentTarget.parentElement; el; el = el.parentElement) {
      positions.push([el, el.scrollTop, el.scrollLeft]);
    }
    saved.current = positions;
  }, []);
  const onMouseDown = useCallback(() => {
    for (const [el, top, left] of saved.current) {
      if (el.scrollTop !== top) el.scrollTop = top;
      if (el.scrollLeft !== left) el.scrollLeft = left;
    }
    saved.current = [];
  }, []);
  return { onMouseDownCapture, onMouseDown };
}

/** Los meses en el idioma de la persona ("26 dic 2026", no "26 Dec 2026"). */
function monthNames(language: string) {
  const names = (month: 'short' | 'long') => {
    const format = new Intl.DateTimeFormat(language, { month, timeZone: 'UTC' });
    // Algunos idiomas abrevian con punto ("dic."): la fecha ya lo separa con espacios.
    return Array.from({ length: 12 }, (_, index) =>
      format.format(new Date(Date.UTC(2026, index, 1))).replace('.', ''),
    );
  };
  return { monthShort: names('short'), monthFull: names('long') };
}

/** Por qué un archivo elegido no se sube (ver `checkReceiptFile`). */
const UPLOAD_ERROR_KEY = {
  type: 'document.errors.fileType',
  heic: 'document.errors.heic',
  size: 'document.errors.fileSize',
} as const;

interface DocumentFileManagerProps {
  projectId: string;
  documents: ProjectDocument[];
  canWrite: boolean;
  /** `false` cuando este entorno no puede guardar archivos: no se ofrece subir. */
  uploadsEnabled: boolean;
  /** Carpeta de categoría donde abrir el explorador (`?category=` del resumen de la obra). */
  initialCategory?: ProjectDocument['category'];
  className?: string;
}

/**
 * Explorador de la documentación de obra sobre `@svar-ui/react-filemanager`.
 *
 * No guarda estado propio del árbol: lo que ve la persona sale de `documents`
 * y cada acción de la librería se **intercepta y se cancela** (`return false`)
 * para llevarla a la API. Cuando la lista se recarga, el árbol se rearma solo.
 * Dejar que la librería aplique el cambio por su cuenta mostraría un archivo
 * movido que la API todavía no movió —o que rechazó—.
 *
 * Las carpetas son virtuales (ver `document-tree.ts`): mover es cambiar
 * `category` y `space`.
 */
export function DocumentFileManager({
  projectId,
  documents,
  canWrite,
  uploadsEnabled,
  initialCategory,
  className,
}: DocumentFileManagerProps) {
  const { t, i18n } = useTranslation();
  const keepScroll = useKeepScrollOnMouseDown();
  const uploads = useDocumentUploads(projectId);
  const updateDocuments = useUpdateProjectDocuments(projectId);
  const deleteDocuments = useDeleteProjectDocuments(projectId);
  const drive = useGoogleDrive(projectId);
  const apiRef = useRef<IApi | null>(null);

  // Espacios nuevos sin ningún archivo todavía: sólo existen en la pantalla.
  const [draftSpaces, setDraftSpaces] = useState<FolderRef[]>([]);
  // Qué documento se está viendo (doble clic). Es un id y no el objeto: la URL firmada se renueva con cada recarga.
  const [previewId, setPreviewId] = useState<string | null>(null);

  const categoryLabel = useCallback(
    (category: ProjectDocument['category']) => t(`document.category.${category}`),
    [t],
  );
  const tree = useMemo(
    () => buildDocumentTree(documents, draftSpaces, categoryLabel),
    [documents, draftSpaces, categoryLabel],
  );

  const words = useMemo(
    () => ({
      filemanager: Object.fromEntries(
        SVAR_WORDS.map(([original, key]) => [original, t(`document.fm.words.${key}`)]),
      ),
      // Los botones de los diálogos de la librería (confirmar un borrado) y los
      // meses de la columna Fecha salen de su base, no del explorador.
      core: { ok: t('document.fm.words.ok'), cancel: t('document.fm.words.cancel') },
      calendar: monthNames(i18n.language),
    }),
    [t, i18n.language],
  );

  // Los handlers se registran una vez (`init`); leen siempre lo último desde acá.
  const latest = useRef({
    tree,
    draftSpaces,
    upload: uploads.upload,
    updateDocuments,
    deleteDocuments,
    uploadsEnabled,
    drive,
    t,
  });
  latest.current = {
    tree,
    draftSpaces,
    upload: uploads.upload,
    updateDocuments,
    deleteDocuments,
    uploadsEnabled,
    drive,
    t,
  };

  // La librería congela `icons` y `previews` en el primer render. Leen el árbol
  // por el ref para que una URL firmada nueva (vence a la hora) se vea igual.
  const fileThumbnail = useCallback((file: FilePreview, size: 'sm' | 'md') => {
    if (!file.id || file.type !== 'file') return false;
    return documentPreviewUrl(latest.current.tree.files.get(file.id), size);
  }, []);
  const icons = useCallback(
    (file: FilePreview, size: 'big' | 'small') => fileThumbnail(file, size === 'small' ? 'sm' : 'md'),
    [fileThumbnail],
  );
  const previews = useCallback(
    (file: FilePreview, width: number) => {
      const url = fileThumbnail(file, width <= 200 ? 'sm' : 'md');
      return url || null;
    },
    [fileThumbnail],
  );

  /** La carpeta abierta y lo seleccionado en el panel activo, para las acciones de Drive. */
  const panelState = useCallback(() => {
    const state = apiRef.current?.getState();
    const panel = state?.panels?.[state.activePanel ?? 0];
    const { tree } = latest.current;
    return {
      folder: panel?.path ? tree.folders.get(panel.path) : undefined,
      selected: (panel?.selected ?? [])
        .map((id) => tree.files.get(String(id)))
        .filter((doc): doc is ProjectDocument => doc !== undefined),
    };
  }, []);

  /** Importar desde Drive a la carpeta abierta. Corre dentro del clic (ver `useGoogleDrive`). */
  const importFromDrive = useCallback(() => {
    const { folder } = panelState();
    if (!folder) {
      toast.error(latest.current.t('document.fm.errors.noUploadAtRoot'));
      return;
    }
    latest.current.drive.importInto({
      category: folder.category,
      space: folder.space,
      titleFor: (name) => titleFromName(name, name) || name,
    });
  }, [panelState]);

  /** Exportar a Drive lo seleccionado (o el archivo del menú contextual). */
  const exportToDrive = useCallback(
    (context?: { id?: string | number }) => {
      const { selected } = panelState();
      const clicked = context?.id ? latest.current.tree.files.get(String(context.id)) : undefined;
      const documents = selected.length > 0 ? selected : clicked ? [clicked] : [];
      latest.current.drive.exportDocuments(documents);
    },
    [panelState],
  );

  const handleInit = useCallback((api: IApi) => {
    apiRef.current = api;
    const fail = (key: string) => toast.error(latest.current.t(key));

    api.intercept('rename-file', ({ id, name }) => {
      const { tree, draftSpaces, updateDocuments, t } = latest.current;
      const doc = tree.files.get(id);

      if (doc) {
        const title = titleFromName(name, doc.fileName);
        if (title) updateDocuments.mutate([{ documentId: doc.id, title }]);
        return false;
      }

      const folder = tree.folders.get(id);
      // Las categorías son fijas; sólo un espacio se puede renombrar.
      if (!folder || folder.space === undefined) return false;
      const space = pathSegment(name);
      const check = checkSpaceName(tree, folder.category, space, folder.space);
      if (check !== 'ok') {
        if (check !== 'empty') toast.error(t(`document.fm.errors.space.${check}`));
        return false;
      }
      if (space === folder.space) return false;

      setDraftSpaces(
        draftSpaces.map((draft) =>
          draft.category === folder.category && draft.space === folder.space
            ? { ...draft, space }
            : draft,
        ),
      );
      const inside = documentsInSpace(tree, folder);
      if (inside.length > 0) {
        updateDocuments.mutate(inside.map((item) => ({ documentId: item.id, space })));
      }
      return false;
    });

    api.intercept('create-file', ({ file, parent }) => {
      try {
        const { tree, draftSpaces, upload: enqueue, uploadsEnabled: canUpload, t } = latest.current;
        const target = tree.folders.get(parent);

        if (!file) return false;

        if (!canUpload && file.type !== 'folder') {
          fail('document.uploadsDisabled');
          return false;
        }

        if (!target) {
          fail('document.fm.errors.noUploadAtRoot');
          return false;
        }

        if (file.type === 'folder') {
          if (target.space !== undefined || !isSpaceScoped(target.category)) {
            fail('document.fm.errors.foldersOnlyInPlans');
            return false;
          }
          // Sin barras: el nombre es parte de la ruta de la carpeta (ver `pathSegment`).
          const space = pathSegment(file.name);
          const check = checkSpaceName(tree, target.category, space);
          if (check !== 'ok') {
            if (check !== 'empty') toast.error(t(`document.fm.errors.space.${check}`));
            return false;
          }
          setDraftSpaces([...draftSpaces, { category: target.category, space }]);
          return false;
        }

        const picked = file.file;
        if (!picked) return false;
        // Mismas reglas que un comprobante (PDF o imagen, 20MB) y sin confiar
        // sólo en `file.type`: en Windows y Android un .jpg puede llegar sin tipo.
        const check = checkReceiptFile(picked);
        if (!check.ok) {
          fail(UPLOAD_ERROR_KEY[check.reason]);
          return false;
        }

        // A la fila de subidas: el progreso, el aviso y la recarga son por tanda.
        enqueue({
          category: target.category,
          space: target.space,
          title: titleFromName(picked.name, picked.name) || picked.name,
          notes: undefined,
          file: check.file,
        });
        return false;
      } catch (error) {
        const message = errorMessage(error, latest.current.t);
        toast.error(message ?? latest.current.t('document.fm.crashed'));
        return false;
      }
    });

    api.intercept('move-files', ({ ids, target }) => {
      const { tree, updateDocuments } = latest.current;
      const plan = planMove(tree, ids, target);

      if ('error' in plan) {
        fail(
          plan.error === 'root'
            ? 'document.fm.errors.noUploadAtRoot'
            : 'document.fm.errors.moveFolders',
        );
      } else if (plan.changes.length > 0) {
        updateDocuments.mutate(plan.changes);
      }
      return false;
    });

    api.intercept('copy-files', () => {
      fail('document.fm.errors.noCopy');
      return false;
    });

    api.intercept('delete-files', ({ ids }) => {
      const { tree, draftSpaces, deleteDocuments } = latest.current;
      const documentIds: string[] = [];
      const draftsToDrop: FolderRef[] = [];

      for (const id of ids) {
        const doc = tree.files.get(id);
        if (doc) {
          documentIds.push(doc.id);
          continue;
        }
        const folder = tree.folders.get(id);
        if (!folder || folder.space === undefined) {
          fail('document.fm.errors.noDeleteCategory');
          return false;
        }
        if (documentsInSpace(tree, folder).length > 0) {
          fail('document.fm.errors.folderNotEmpty');
          return false;
        }
        draftsToDrop.push(folder);
      }

      if (draftsToDrop.length > 0) {
        setDraftSpaces(
          draftSpaces.filter(
            (draft) =>
              !draftsToDrop.some(
                (gone) => gone.category === draft.category && gone.space === draft.space,
              ),
          ),
        );
      }
      if (documentIds.length > 0) deleteDocuments.mutate(documentIds);
      return false;
    });

    // Doble clic o Enter sobre un archivo: se abre la vista previa. Descargar
    // (menú o Ctrl+D) lo abre en otra pestaña.
    api.intercept('open-file', ({ id }) => {
      const doc = latest.current.tree.files.get(id);
      if (doc) setPreviewId(doc.id);
      return false;
    });
    api.intercept('download-file', ({ id }) => {
      const doc = latest.current.tree.files.get(id);
      if (!doc) return false;
      if (!doc.url) {
        fail('document.fm.errors.noUrl');
        return false;
      }
      // La URL está firmada y vence: se abre al momento, nunca se guarda.
      window.open(doc.url, '_blank', 'noopener,noreferrer');
      return false;
    });
  }, []);

  /*
   * La librería arma el menú al renderizar, no al abrirlo: no se puede decidir
   * por la carpeta abierta. Subir o crear una carpeta en la raíz o en un tipo
   * que no lo admite se rechaza al ejecutar la acción, con su aviso.
   */
  const driveAvailable = drive.available;
  const menuOptions = useCallback(
    (mode: TContextMenuType, item?: { id: string }): IFileMenuOption[] | false => {
      const { tree } = latest.current;
      const folder = item ? tree.folders.get(item.id) : undefined;

      const options: IFileMenuOption[] = getMenuOptions(mode).filter((option) => {
        if (!latest.current.uploadsEnabled && option.id === 'upload') return false;
        if (option.id && HIDDEN_MENU_IDS.has(String(option.id))) return false;
        // Una carpeta de tipo es fija: sólo se abre.
        if (mode === 'folder' && folder && folder.space === undefined) {
          return !CATEGORY_FOLDER_HIDDEN_IDS.has(String(option.id));
        }
        return true;
      });

      if (!driveAvailable) return options;
      // "Añadir" sólo se dibuja para quien puede subir (`readonly` lo esconde).
      // Importar de Drive es subir: sin subidas habilitadas, tampoco va.
      if (mode === 'add' && latest.current.uploadsEnabled) {
        options.push({
          id: 'drive-import',
          icon: 'luma-drive-import',
          text: t('document.drive.import'),
          handler: () => importFromDrive(),
        });
      }
      // Quien sólo lee exporta desde la vista previa: con `readonly` la librería
      // reemplaza este menú por el suyo.
      if (mode === 'file' || mode === 'multiselect') {
        options.push({
          id: 'drive-export',
          icon: 'luma-drive-export',
          text: t('document.drive.export'),
          handler: (event) => exportToDrive(event.context as { id?: string } | undefined),
        });
      }
      return options;
    },
    [driveAvailable, t, importFromDrive, exportToDrive],
  );

  // La raíz se ordena por `order` (el orden de `CATEGORY_ORDER`), no alfabético:
  // los permisos, que se buscan con urgencia, quedan arriba.
  const initialPath = initialCategory
    ? [...tree.folders.entries()].find(
        ([, folder]) => folder.category === initialCategory && folder.space === undefined,
      )?.[0]
    : undefined;

  // Lo que está en curso. "Subiendo 2 de 5" nombra el que va en camino: con la
  // conexión de una obra un render tarda, y sin esto la carpeta no se mueve.
  const status = uploads.progress
    ? t('document.upload.progress', {
        current: Math.min(uploads.progress.done + 1, uploads.progress.total),
        total: uploads.progress.total,
      })
    : drive.progress
      ? t(`document.drive.progress.${drive.progress.kind}`, {
          done: drive.progress.done,
          total: drive.progress.total,
        })
      : null;

  // Estable a propósito: la librería vuelve a aplicar `panels` cada vez que la
  // referencia cambia, y la persona saltaría a la raíz con cada recarga de la lista.
  const panels = useMemo(
    () => [{ path: initialPath ?? '/', _sorts: { '/': { key: 'order', order: 'asc' as const } } }],
    // Sólo importa la carpeta inicial, no el árbol que la contiene.
    [initialCategory],
  );

  return (
    <div
      className={cn(
        // Claro como el área de contenido del panel, y con la misma sombra que el resto de las superficies.
        'luma-filemanager relative min-h-0 min-w-0 overflow-hidden rounded-lg bg-card shadow-surface [&_.wx-theme]:h-full',
        className,
      )}
      {...keepScroll}
    >
      <Willow fonts={false}>
        {/* Sin `optional`: con él, la base en inglés le gana a estas palabras
            en lo que comparten (los botones, los meses). */}
        <Locale words={words}>
          <Filemanager
            data={tree.entities}
            readonly={!canWrite}
            mode="table"
            icons={icons}
            previews={previews}
            menuOptions={menuOptions}
            panels={panels}
            init={handleInit}
          />
        </Locale>
      </Willow>
      {status && (
        // Flota donde va la acción principal de una pantalla (`PageLayout`):
        // ésta no tiene. Abajo del explorador quedaba fuera de la vista: en una
        // laptop su borde cae bajo el pliegue y en mobile lo tapa la barra.
        <Badge
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 shadow-lg md:bottom-8"
        >
          <Loader2 className="animate-spin" aria-hidden />
          {status}
        </Badge>
      )}
      <DocumentPreview
        projectId={projectId}
        doc={documents.find((doc) => doc.id === previewId) ?? null}
        onClose={() => setPreviewId(null)}
        onExportToDrive={
          drive.available
            ? (doc) => {
                // El permiso se pide en este clic; la vista previa se cierra
                // para que su capa no tape el Picker de Google.
                drive.exportDocuments([doc]);
                setPreviewId(null);
              }
            : undefined
        }
        exportBusy={drive.busy}
      />
    </div>
  );
}
