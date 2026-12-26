import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { CreateProjectDocumentInput, ProjectDocumentListResponse } from '@luma/shared';
import { documentsApi } from '@/api/documents';
import { errorMessage } from '@/lib/error-message';
import { QueryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';

export type DocumentUpload = CreateProjectDocumentInput & { file: File };

export interface DocumentUploadProgress {
  /** Los que ya terminaron, bien o mal. */
  done: number;
  total: number;
}

interface Tally {
  total: number;
  done: number;
  uploaded: number;
  failures: Array<{ name: string; error: unknown }>;
}

const emptyTally = (): Tally => ({ total: 0, done: 0, uploaded: 0, failures: [] });

/**
 * Capa 2 de las subidas del explorador de Documentación.
 *
 * La librería entrega cada archivo elegido por separado (un `create-file` por
 * archivo), pero la persona eligió varios de una vez. Antes cada uno era una
 * mutación suelta: nada en pantalla mientras subían —con la conexión de una
 * obra, minutos—, un aviso por archivo y una recarga de la lista por cada uno
 * (que firma una URL por documento), así que el "subido" llegaba con la
 * carpeta todavía vacía.
 *
 * Ahora van en fila, de a uno: el progreso es real ("Subiendo 2 de 5…") y cada
 * archivo aparece en su carpeta apenas termina, con lo que devolvió la API, sin
 * esperar la recarga. Un aviso y una sola recarga por tanda. Un archivo que se
 * elige mientras otros suben se suma a la misma tanda.
 */
export function useDocumentUploads(projectId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<DocumentUploadProgress | null>(null);
  const queue = useRef<DocumentUpload[]>([]);
  const tally = useRef<Tally>(emptyTally());
  const draining = useRef(false);

  const { mutateAsync } = useMutation({
    mutationFn: ({ file, ...payload }: DocumentUpload) =>
      documentsApi.create(projectId, payload, file),
    onSuccess: ({ document }) => {
      queryClient.setQueryData<ProjectDocumentListResponse>(
        [QueryKeys.projectDocuments, projectId],
        (current) =>
          current && {
            ...current,
            documents: [document, ...current.documents.filter((doc) => doc.id !== document.id)],
          },
      );
    },
  });

  const finish = useCallback(() => {
    const { uploaded, failures } = tally.current;
    tally.current = emptyTally();
    setProgress(null);
    // Una sola recarga al final, para traer lo que haya cambiado mientras tanto.
    void queryClient.invalidateQueries({ queryKey: [QueryKeys.projectDocuments, projectId] });

    if (uploaded > 0) toast.success(t('document.upload.done', { count: uploaded }));
    if (failures.length > 0) {
      const [first] = failures;
      toast.error(
        t('document.upload.failed', {
          count: failures.length,
          name: first.name,
          names: failures.map((failure) => failure.name).join(', '),
          reason: errorMessage(first.error, t) ?? t('errors.internal'),
        }),
      );
    }
  }, [projectId, queryClient, t]);

  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      for (let next = queue.current.shift(); next; next = queue.current.shift()) {
        try {
          await mutateAsync(next);
          tally.current.uploaded += 1;
        } catch (error) {
          tally.current.failures.push({ name: next.file.name, error });
        }
        tally.current.done += 1;
        setProgress({ done: tally.current.done, total: tally.current.total });
      }
    } finally {
      draining.current = false;
    }
    finish();
  }, [mutateAsync, finish]);

  const upload = useCallback(
    (item: DocumentUpload) => {
      queue.current.push(item);
      tally.current.total += 1;
      setProgress({ done: tally.current.done, total: tally.current.total });
      void drain();
    },
    [drain],
  );

  // Cerrar o recargar la pestaña corta la subida: el único aviso posible ahí
  // es el nativo. Navegar dentro de la app no la corta.
  const uploading = progress !== null;
  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Chrome viejo y Safari todavía lo piden para mostrar el aviso.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  return { upload, progress };
}
