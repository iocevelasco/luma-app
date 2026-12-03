import { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import type { ProjectCustomSpecialty } from '@luma/shared';
import { Camera, ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  useAllActivities,
  useSetEvidenceVisibility,
} from '@/hooks/activities/use-activity-queries';
import { specialtyLabelFor } from '@/hooks/activities/use-specialty-label';
import { useDateLocale } from '@/hooks/use-date-locale';
import { galleryPhotos, type GalleryPhoto } from '@/lib/project-gallery';
import { projectActivitiesPath } from '@/lib/routes';
import { cn } from '@/lib/utils';

/**
 * Cuántas fotos entran en el carrusel. Es una vista del avance, no el archivo
 * entero: las de cada tarea siguen en Trabajo.
 */
const GALLERY_LIMIT = 20;

/** "Electricidad · 12 nov 2026": la línea 2 de cada foto, en el mismo orden siempre. */
function usePhotoMeta(customSpecialties: readonly ProjectCustomSpecialty[] | undefined) {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  return (photo: GalleryPhoto) =>
    [
      photo.specialty ? specialtyLabelFor(photo.specialty, customSpecialties, t) : null,
      format(new Date(photo.uploadedAt), 'PP', { locale: dateLocale }),
    ]
      .filter(Boolean)
      .join(' · ');
}

/** El botón del ojo: muestra u oculta la foto al cliente. Sólo con `activity.evidence.publish`. */
function VisibilityToggle({ projectId, photo }: { projectId: string; photo: GalleryPhoto }) {
  const { t } = useTranslation();
  const setVisibility = useSetEvidenceVisibility(projectId);
  const visible = photo.visibleToClient;
  const label = t(visible ? 'gallery.hideFromClient' : 'gallery.showToClient');

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={setVisibility.isPending}
      onClick={() =>
        setVisibility.mutate({
          activityId: photo.activityId,
          evidenceId: photo.id,
          visibleToClient: !visible,
        })
      }
    >
      {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      {label}
    </Button>
  );
}

/**
 * La foto en grande, con la tarea de la que sale. Se recorre con las flechas
 * del diálogo o del teclado, y quien puede publicar decide desde acá si el
 * cliente la ve.
 */
export function GalleryLightbox({
  projectId,
  photos,
  index,
  onIndexChange,
  onClose,
  canPublish,
  customSpecialties,
}: {
  projectId: string;
  photos: GalleryPhoto[];
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  canPublish: boolean;
  customSpecialties: readonly ProjectCustomSpecialty[] | undefined;
}) {
  const { t } = useTranslation();
  const meta = usePhotoMeta(customSpecialties);
  const photo = index === null ? undefined : photos[index];
  const hasPrev = index !== null && index > 0;
  const hasNext = index !== null && index < photos.length - 1;

  const go = (delta: number) => {
    if (index === null) return;
    const next = index + delta;
    if (next >= 0 && next < photos.length) onIndexChange(next);
  };

  // Las flechas del teclado se escuchan en `window` y no en el diálogo: los
  // botones de React Aria cortan la propagación del teclado, y con el foco en
  // "Ocultar al cliente" la flecha no llegaba.
  const goRef = useRef(go);
  goRef.current = go;
  const open = index !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') goRef.current(-1);
      if (event.key === 'ArrowRight') goRef.current(1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  return (
    <Dialog open={Boolean(photo)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-4xl">
        {photo && (
          <div className="flex flex-col gap-4">
            <div className="relative overflow-hidden rounded-2xl bg-secondary">
              <img
                src={photo.url}
                alt={photo.activityName}
                className="max-h-[70dvh] w-full object-contain"
              />
              {hasPrev && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute left-3 top-1/2 -translate-y-1/2"
                  onClick={() => go(-1)}
                  aria-label={t('gallery.previous')}
                >
                  <ChevronLeft className="size-4" />
                </Button>
              )}
              {hasNext && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute right-3 top-1/2 -translate-y-1/2"
                  onClick={() => go(1)}
                  aria-label={t('gallery.next')}
                >
                  <ChevronRight className="size-4" />
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <DialogTitle className="font-sans text-base font-normal">
                  {photo.activityName}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {meta(photo)} · {t('gallery.position', { current: index! + 1, total: photos.length })}
                </DialogDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canPublish && !photo.visibleToClient && (
                  <Badge variant="warning">{t('gallery.hiddenBadge')}</Badge>
                )}
                {canPublish && <VisibilityToggle projectId={projectId} photo={photo} />}
                <Button variant="ghost" size="sm" asChild>
                  <Link to={projectActivitiesPath(projectId, 'list')}>{t('gallery.viewTask')}</Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Avance en fotos: la evidencia de las tareas puesta en un carrusel, la más
 * nueva primero. Toca una foto y se abre en grande.
 *
 * El cliente ve sólo las fotos marcadas; eso lo resuelve la API, no esta
 * tarjeta. Quien puede publicar las ve todas y las ocultas llevan su marca.
 *
 * Carrusel con `scroll-snap` nativo y no una librería: se desliza con el dedo
 * en iOS sin código, y las flechas sólo mueven el scroll.
 */
export function ProjectGalleryCard({
  projectId,
  canPublish,
  customSpecialties,
}: {
  projectId: string;
  canPublish: boolean;
  customSpecialties: readonly ProjectCustomSpecialty[] | undefined;
}) {
  const { t } = useTranslation();
  const { data } = useAllActivities(projectId);
  const meta = usePhotoMeta(customSpecialties);
  const trackRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const photos = useMemo(
    () => galleryPhotos(data?.activities ?? []).slice(0, GALLERY_LIMIT),
    [data],
  );
  const hiddenCount = canPublish ? photos.filter((photo) => !photo.visibleToClient).length : 0;
  // Si una foto se borró mientras la tarjeta estaba abierta, el índice no puede quedar afuera.
  const active = Math.min(current, Math.max(photos.length - 1, 0));

  const scrollTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
  };

  const onScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    setCurrent(Math.round(track.scrollLeft / track.clientWidth));
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-brand">
            <Camera className="size-4" />
          </div>
          <CardTitle className="text-base">{t('gallery.title')}</CardTitle>
        </div>
        {photos.length > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {active + 1} / {photos.length}
          </span>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!data ? null : photos.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t(canPublish ? 'gallery.emptyTeam' : 'gallery.emptyClient')}
          </p>
        ) : (
          <>
            <div className="relative">
              <div
                ref={trackRef}
                onScroll={onScroll}
                className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setOpenIndex(index)}
                    className="relative w-full shrink-0 snap-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-label={t('gallery.open', { name: photo.activityName })}
                  >
                    <img
                      src={photo.url}
                      alt=""
                      loading={index === 0 ? 'eager' : 'lazy'}
                      className={cn(
                        'aspect-[4/3] w-full bg-secondary object-cover',
                        canPublish && !photo.visibleToClient && 'opacity-60',
                      )}
                    />
                    {canPublish && !photo.visibleToClient && (
                      <Badge variant="warning" className="absolute left-3 top-3">
                        <EyeOff />
                        {t('gallery.hiddenBadge')}
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
              {active > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  className="absolute left-2 top-1/2 -translate-y-1/2"
                  onClick={() => scrollTo(active - 1)}
                  aria-label={t('gallery.previous')}
                >
                  <ChevronLeft className="size-4" />
                </Button>
              )}
              {active < photos.length - 1 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  className="absolute right-2 top-1/2 -translate-y-1/2"
                  onClick={() => scrollTo(active + 1)}
                  aria-label={t('gallery.next')}
                >
                  <ChevronRight className="size-4" />
                </Button>
              )}
            </div>

            {photos[active] && (
              <div className="min-w-0">
                <p className="truncate text-sm">{photos[active].activityName}</p>
                <p className="truncate text-xs text-muted-foreground">{meta(photos[active])}</p>
              </div>
            )}

            {hiddenCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('gallery.hiddenCount', { count: hiddenCount })}
              </p>
            )}
          </>
        )}
      </CardContent>

      <GalleryLightbox
        projectId={projectId}
        photos={photos}
        index={openIndex}
        onIndexChange={setOpenIndex}
        onClose={() => setOpenIndex(null)}
        canPublish={canPublish}
        customSpecialties={customSpecialties}
      />
    </Card>
  );
}
