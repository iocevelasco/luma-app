import type {
  ActivityCrewResponse,
  ActivityListResponse,
  ActivityResponse,
  ApiResponse,
  CreateActivityInput,
  UpdateActivityInput,
} from '@luma/shared';
import { apiClient } from '@/lib/api-client';

/** Capa 1: mismo patrón que `src/api/projects.ts` — nunca lo importa un componente. */

async function unwrap<T>(request: Promise<ApiResponse<T>>): Promise<T> {
  const response = await request;
  if (!response.success || response.data === undefined) {
    throw new Error(response.error ?? 'Respuesta inesperada de la API');
  }
  return response.data;
}

export const activitiesApi = {
  list: (projectId: string, range?: { from: string; to: string }) => {
    const query = range ? `?from=${range.from}&to=${range.to}` : '';
    return unwrap<ActivityListResponse>(
      apiClient.get(`/api/projects/${projectId}/activities${query}`),
    );
  },

  create: (projectId: string, payload: CreateActivityInput) =>
    unwrap<ActivityResponse>(
      apiClient.post(`/api/projects/${projectId}/activities`, payload),
    ),

  update: (projectId: string, activityId: string, payload: UpdateActivityInput) =>
    unwrap<ActivityResponse>(
      apiClient.patch(`/api/projects/${projectId}/activities/${activityId}`, payload),
    ),

  /** Cuadrilla fija de la actividad: quiénes se esperan todos los días. */
  listCrew: (projectId: string, activityId: string) =>
    unwrap<ActivityCrewResponse>(
      apiClient.get(`/api/projects/${projectId}/activities/${activityId}/crew`),
    ),

  assignCrew: (projectId: string, activityId: string, crewMemberId: string) =>
    unwrap<{ crewMember: ActivityCrewResponse['crew'][number] }>(
      apiClient.post(`/api/projects/${projectId}/activities/${activityId}/crew`, { crewMemberId }),
    ),

  unassignCrew: (projectId: string, activityId: string, crewMemberId: string) =>
    unwrap<{ crewMemberId: string }>(
      apiClient.delete(
        `/api/projects/${projectId}/activities/${activityId}/crew/${crewMemberId}`,
      ),
    ),

  /** El supervisor devuelve el trabajo con un motivo; vuelve a `en_curso`. */
  reject: (projectId: string, activityId: string, reason: string) =>
    unwrap<ActivityResponse>(
      apiClient.post(`/api/projects/${projectId}/activities/${activityId}/reject`, { reason }),
    ),

  remove: (projectId: string, activityId: string) =>
    unwrap<{ activityId: string }>(
      apiClient.delete(`/api/projects/${projectId}/activities/${activityId}`),
    ),

  uploadEvidence: (projectId: string, activityId: string, file: File) => {
    const formData = new FormData();
    formData.append('photo', file);
    return unwrap<ActivityResponse>(
      apiClient.post(`/api/projects/${projectId}/activities/${activityId}/evidence`, formData),
    );
  },

  removeEvidence: (projectId: string, activityId: string, evidenceId: string) =>
    unwrap<ActivityResponse>(
      apiClient.delete(`/api/projects/${projectId}/activities/${activityId}/evidence/${evidenceId}`),
    ),

  setEvidenceVisibility: (
    projectId: string,
    activityId: string,
    evidenceId: string,
    visibleToClient: boolean,
  ) =>
    unwrap<ActivityResponse>(
      apiClient.patch(
        `/api/projects/${projectId}/activities/${activityId}/evidence/${evidenceId}`,
        { visibleToClient },
      ),
    ),
};
