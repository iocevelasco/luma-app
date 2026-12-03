import { describe, expect, it } from 'vitest';
import type { Activity } from '@luma/shared';
import { galleryPhotos } from './project-gallery';

function activity(id: string, evidence: Array<[string, string]>): Activity {
  return {
    id,
    projectId: 'p1',
    name: `Tarea ${id}`,
    startDate: '2026-11-01',
    endDate: '2026-11-05',
    responsible: { name: 'Ana' },
    status: 'en_curso',
    specialty: 'electricidad',
    evidence: evidence.map(([photoId, uploadedAt]) => ({
      id: photoId,
      url: `https://x/${photoId}.jpg`,
      uploadedBy: 'u1',
      uploadedAt,
      visibleToClient: true,
    })),
    createdBy: 'u1',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  } as Activity;
}

describe('galleryPhotos', () => {
  it('junta las fotos de todas las tareas, de la más nueva a la más vieja', () => {
    const photos = galleryPhotos([
      activity('a', [['a1', '2026-11-02T10:00:00.000Z']]),
      activity('b', [
        ['b1', '2026-11-03T10:00:00.000Z'],
        ['b2', '2026-11-01T10:00:00.000Z'],
      ]),
    ]);

    expect(photos.map((photo) => photo.id)).toEqual(['b1', 'a1', 'b2']);
  });

  it('cada foto lleva la tarea y el rubro de donde sale', () => {
    const [photo] = galleryPhotos([activity('a', [['a1', '2026-11-02T10:00:00.000Z']])]);

    expect(photo).toMatchObject({
      activityId: 'a',
      activityName: 'Tarea a',
      specialty: 'electricidad',
    });
  });

  it('sin fotos devuelve una lista vacía', () => {
    expect(galleryPhotos([activity('a', [])])).toEqual([]);
  });
});
