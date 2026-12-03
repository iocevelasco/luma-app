import type { Activity, ActivityEvidencePhoto } from '@luma/shared';

/** Una foto de avance con la tarea de la que sale: es lo que le da contexto. */
export interface GalleryPhoto extends ActivityEvidencePhoto {
  activityId: string;
  activityName: string;
  specialty?: Activity['specialty'];
}

/**
 * Las fotos de avance de toda la obra, de la más nueva a la más vieja.
 *
 * La galería no es una entidad: es la evidencia de las tareas puesta en fila.
 * Qué fotos llegan ya lo resolvió la API (el cliente sólo recibe las visibles),
 * así que acá no se filtra por visibilidad.
 */
export function galleryPhotos(activities: readonly Activity[]): GalleryPhoto[] {
  return activities
    .flatMap((activity) =>
      activity.evidence.map((photo) => ({
        ...photo,
        activityId: activity.id,
        activityName: activity.name,
        specialty: activity.specialty,
      })),
    )
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}
