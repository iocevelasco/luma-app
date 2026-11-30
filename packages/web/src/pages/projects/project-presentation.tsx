import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import type { Activity, Capability, ClientVisibilityFlag, PaymentScheduleStatus } from '@luma/shared';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Camera,
  FileText,
  Home,
  Lock,
  Mail,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AppLogo } from '@/components/app-logo';
import { ActivityStatusBadge } from '@/components/common/activity-status-badge';
import {
  ListSection,
  RowCard,
  RowCardBody,
  RowCardDate,
  RowCardEnd,
  RowCardList,
} from '@/components/common/row-card-list';
import { GalleryLightbox } from '@/components/projects/project-gallery-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAllActivities } from '@/hooks/activities/use-activity-queries';
import { useProjectDocuments } from '@/hooks/documents/use-document-queries';
import { usePaymentSchedule } from '@/hooks/finance/use-finance-queries';
import { useMilestones } from '@/hooks/milestones/use-milestone-queries';
import { useProject } from '@/hooks/projects/use-project-queries';
import { useDateLocale } from '@/hooks/use-date-locale';
import { fromDayKey } from '@/lib/day-key';
import { formatMoney } from '@/lib/format-money';
import { galleryPhotos, type GalleryPhoto } from '@/lib/project-gallery';
import { projectDetailPath, projectDocumentsPath } from '@/lib/routes';
import { isOpenTask, weightedProgress } from '@/lib/task-board';

/**
 * La obra presentada al cliente: una página clara y aparte del panel, para
 * mostrar cómo viene sin la operación de todos los días.
 *
 * No es pública: se entra con la cuenta, y cada vista sale de las mismas
 * capacidades que ya resolvió la API (`project.capabilities`). Lo que el rol no
 * puede leer no se pide; lo que el gerente le cerró al cliente aparece como
 * algo que se le puede pedir. Gastos no se ofrece a propósito: con cobros y
 * gastos el margen sale de una resta (ver "Plata" en CLAUDE.md).
 *
 * Varias vistas y no una página larga: Inicio resume, y el detalle de cada
 * cosa vive en su pestaña (`?vista=`).
 */

type View = 'inicio' | 'avance' | 'cronograma' | 'pagos' | 'documentos';

const VIEW_ICON: Record<View, LucideIcon> = {
  inicio: Home,
  avance: Camera,
  cronograma: CalendarDays,
  pagos: Wallet,
  documentos: FileText,
};

/** Qué capacidad abre cada vista. Inicio y Avance son de todos los que ven la obra. */
const VIEW_CAPABILITY: Record<View, Capability> = {
  inicio: 'project.read',
  avance: 'activity.read',
  cronograma: 'activity.read',
  pagos: 'payment.read',
  documentos: 'document.read',
};

/**
 * Secciones que el gerente puede abrirle al cliente desde la obra y que por eso
 * se pueden pedir. Gastos queda afuera a propósito.
 *
 * Se ofrece sólo si el interruptor de la obra está cerrado **y** quien mira no
 * la puede leer: así le aparece al cliente y no a un arquitecto, que no ve
 * plata por su rol y no tiene nada que pedir — sin preguntar por el rol.
 */
const REQUESTABLE: ReadonlyArray<{
  key: 'providers' | 'purchases' | 'payments';
  capability: Capability;
  flag: ClientVisibilityFlag;
}> = [
  { key: 'payments', capability: 'payment.read', flag: 'paymentsVisibleToClient' },
  { key: 'purchases', capability: 'material.read', flag: 'purchasesVisibleToClient' },
  { key: 'providers', capability: 'provider.read', flag: 'providersVisibleToClient' },
];

const SCHEDULE_TONE: Record<PaymentScheduleStatus, 'neutral' | 'info' | 'success' | 'danger'> = {
  pendiente: 'neutral',
  parcial: 'info',
  cobrado: 'success',
  vencido: 'danger',
};

function isView(value: string | null, views: readonly View[]): value is View {
  return value !== null && (views as readonly string[]).includes(value);
}

/** Un número grande con su rótulo y, si lleva a algún lado, la flecha. */
function StatTile({
  value,
  label,
  onOpen,
  openLabel,
}: {
  value: ReactNode;
  label: string;
  onOpen?: () => void;
  openLabel?: string;
}) {
  return (
    <div className="relative flex min-h-32 flex-col justify-between gap-4 rounded-2xl bg-card p-5 shadow-surface">
      {onOpen && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute right-3 top-3"
          onClick={onOpen}
          aria-label={openLabel}
        >
          <ArrowUpRight className="size-4" />
        </Button>
      )}
      <p className="text-3xl tabular-nums">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-base">{children}</h2>
      {action}
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground shadow-surface">{children}</p>;
}

/**
 * Lo que el gerente no le abrió al cliente, con un correo armado para pedirlo.
 * Sin backend: el correo sale de la casilla de quien lo pide, y el gerente
 * decide desde la ficha de la obra como siempre.
 */
function RequestAccessCard({
  locked,
  managerEmail,
  managerName,
  projectName,
}: {
  locked: ReadonlyArray<(typeof REQUESTABLE)[number]['key']>;
  managerEmail?: string;
  managerName?: string;
  projectName: string;
}) {
  const { t } = useTranslation();
  if (locked.length === 0) return null;

  const sections = locked.map((key) => t(`presentation.requestable.${key}`));
  const mailto = managerEmail
    ? `mailto:${managerEmail}?subject=${encodeURIComponent(
        t('presentation.request.subject', { project: projectName }),
      )}&body=${encodeURIComponent(
        t('presentation.request.body', { project: projectName, sections: sections.join(', ') }),
      )}`
    : undefined;

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-border bg-card/60 p-5 sm:flex-row sm:items-center">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
        <Lock className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm">{t('presentation.request.title')}</p>
        <p className="text-xs text-muted-foreground">
          {t('presentation.request.hint', {
            sections: sections.join(' · '),
            manager: managerName ?? t('presentation.request.managerFallback'),
          })}
        </p>
      </div>
      {mailto && (
        <Button variant="outline" size="sm" asChild>
          <a href={mailto}>
            <Mail className="size-4" />
            {t('presentation.request.action')}
          </a>
        </Button>
      )}
    </div>
  );
}

/** Grilla de fotos que abre la vista en grande. */
function PhotoGrid({
  photos,
  onOpen,
  limit,
}: {
  photos: GalleryPhoto[];
  onOpen: (index: number) => void;
  limit?: number;
}) {
  const { t } = useTranslation();
  const shown = limit ? photos.slice(0, limit) : photos;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {shown.map((photo, index) => (
        <li key={photo.id}>
          <button
            type="button"
            onClick={() => onOpen(index)}
            className="block w-full overflow-hidden rounded-2xl bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('gallery.open', { name: photo.activityName })}
          >
            <img
              src={photo.url}
              alt=""
              loading="lazy"
              className="aspect-[4/3] w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

function TaskRow({ task }: { task: Activity }) {
  const dateLocale = useDateLocale();
  const range = `${format(fromDayKey(task.startDate), 'd MMM', { locale: dateLocale })} – ${format(
    fromDayKey(task.endDate),
    'd MMM',
    { locale: dateLocale },
  )}`;
  return (
    <RowCard>
      <RowCardDate date={fromDayKey(task.startDate)} locale={dateLocale} />
      <RowCardBody title={task.name} meta={range} />
      <RowCardEnd>
        <ActivityStatusBadge status={task.status} endDate={task.endDate} />
      </RowCardEnd>
    </RowCard>
  );
}

export function ProjectPresentationPage() {
  const { t, i18n } = useTranslation();
  const dateLocale = useDateLocale();
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const { data, isLoading, isError } = useProject(projectId);
  const capabilities = useMemo(
    () => new Set<Capability>(data?.project.capabilities ?? []),
    [data],
  );
  const can = (capability: Capability) => capabilities.has(capability);

  // Cada query se pide sólo si el rol la puede leer: un 403 no es un estado
  // que la página tenga que mostrar.
  const { data: activitiesData } = useAllActivities(can('activity.read') ? projectId : undefined);
  const { data: milestonesData } = useMilestones(can('milestone.read') ? projectId : undefined);
  const { data: scheduleData } = usePaymentSchedule(can('payment.read') ? projectId : undefined);
  const { data: documentsData } = useProjectDocuments(can('document.read') ? projectId : undefined);

  // Página clara de punta a punta, también los portales (el diálogo de fotos).
  useEffect(() => {
    document.body.classList.add('surface-light');
    return () => document.body.classList.remove('surface-light');
  }, []);

  const activities = useMemo(() => activitiesData?.activities ?? [], [activitiesData]);
  const photos = useMemo(() => galleryPhotos(activities), [activities]);
  const progress = useMemo(() => weightedProgress(activities), [activities]);

  if (isError) {
    return (
      <div className="surface-light flex min-h-dvh items-center justify-center bg-background p-6 text-sm text-muted-foreground">
        {t('presentation.error')}
      </div>
    );
  }
  if (isLoading || !data || !projectId) {
    return (
      <div className="surface-light flex min-h-dvh items-center justify-center bg-background p-6 text-sm text-muted-foreground">
        {t('common.loading')}
      </div>
    );
  }

  const { project, members } = data;
  const views = (Object.keys(VIEW_CAPABILITY) as View[]).filter((view) => can(VIEW_CAPABILITY[view]));
  const requestedView = searchParams.get('vista');
  const view: View = isView(requestedView, views) ? requestedView : 'inicio';
  const goTo = (next: View) => {
    setSearchParams(next === 'inicio' ? {} : { vista: next }, { replace: false });
    window.scrollTo({ top: 0 });
  };

  const manager = members.find((member) => member.role === 'gerente');
  const locked = REQUESTABLE.filter((item) => !project[item.flag] && !can(item.capability)).map(
    (item) => item.key,
  );
  const canPublish = can('activity.evidence.publish');

  const visibleTasks = activities.filter((task) => task.status !== 'cancelada');
  const today = format(new Date(), 'yyyy-MM-dd');
  const upcoming = visibleTasks
    .filter((task) => isOpenTask(task.status))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 3);
  const inProgress = visibleTasks.filter((task) => isOpenTask(task.status) && task.startDate <= today);
  const next = visibleTasks.filter((task) => isOpenTask(task.status) && task.startDate > today);
  const done = visibleTasks.filter((task) => task.status === 'completada');
  const summary = scheduleData?.summary;
  const milestones = [...(milestonesData?.milestones ?? [])].sort((a, b) =>
    b.occurredOn.localeCompare(a.occurredOn),
  );
  const documents = [...(documentsData?.documents ?? [])].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const money = (amount: number) => formatMoney(amount, project.currency, i18n.language);

  return (
    <div className="surface-light min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <AppLogo size="sm" />
          <Button variant="ghost" size="sm" asChild>
            <Link to={projectDetailPath(project.id)}>
              <ArrowLeft className="size-4" />
              {t('presentation.backToPanel')}
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-16 pt-8 sm:px-6">
        <div className="flex flex-col gap-2">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('presentation.eyebrow')}
          </p>
          <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{project.name}</h1>
          {project.location && <p className="text-sm text-muted-foreground">{project.location}</p>}
        </div>

        {views.length > 1 && (
          <Tabs value={view} onValueChange={(value) => goTo(value as View)}>
            <TabsList className="max-w-full overflow-x-auto">
              {views.map((item) => (
                <TabsTrigger key={item} value={item} icon={VIEW_ICON[item]}>
                  {t(`presentation.views.${item}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}

        {view === 'inicio' && (
          <div className="flex flex-col gap-8">
            {photos[0] && (
              <button
                type="button"
                onClick={() => setOpenIndex(0)}
                className="group relative block overflow-hidden rounded-3xl bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t('gallery.open', { name: photos[0].activityName })}
              >
                <img
                  src={photos[0].url}
                  alt=""
                  className="aspect-[4/3] w-full object-cover sm:aspect-[21/9] transition-transform duration-500 group-hover:scale-[1.01]"
                />
                <span className="absolute bottom-4 left-4 rounded-full bg-card/90 px-3 py-1 text-xs text-card-foreground">
                  {t('presentation.latestPhoto', {
                    date: format(new Date(photos[0].uploadedAt), 'PP', { locale: dateLocale }),
                  })}
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col">
              <StatTile value={`${progress.percent}%`} label={t('presentation.stats.progress')} />
              <StatTile
                value={format(fromDayKey(project.estimatedEndDate), 'd MMM', { locale: dateLocale })}
                label={t('presentation.stats.delivery')}
              />
              {can('activity.read') && (
                <StatTile
                  value={photos.length}
                  label={t('presentation.stats.photos')}
                  onOpen={() => goTo('avance')}
                  openLabel={t('presentation.views.avance')}
                />
              )}
              {summary && (
                <StatTile
                  value={money(summary.paidTotal)}
                  label={t('presentation.stats.paid')}
                  onOpen={() => goTo('pagos')}
                  openLabel={t('presentation.views.pagos')}
                />
              )}
            </div>

            <Card>
              <CardContent className="flex flex-col gap-3 pt-6">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm">{t('presentation.stats.progress')}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('project.dashboard.progressCount', {
                      completed: progress.completed,
                      total: progress.total,
                    })}
                  </p>
                </div>
                <Progress value={progress.percent} />
              </CardContent>
            </Card>

            {can('activity.read') && (
              <section className="flex flex-col gap-3">
                <SectionTitle
                  action={
                    <Button variant="ghost" size="sm" onClick={() => goTo('cronograma')}>
                      {t('presentation.seeSchedule')}
                    </Button>
                  }
                >
                  {t('presentation.upcoming')}
                </SectionTitle>
                {upcoming.length === 0 ? (
                  <EmptyNote>{t('presentation.noUpcoming')}</EmptyNote>
                ) : (
                  <RowCardList>
                    {upcoming.map((task) => (
                      <TaskRow key={task.id} task={task} />
                    ))}
                  </RowCardList>
                )}
              </section>
            )}

            <RequestAccessCard
              locked={locked}
              managerEmail={manager?.email}
              managerName={manager?.name}
              projectName={project.name}
            />
          </div>
        )}

        {view === 'avance' && (
          <div className="flex flex-col gap-8">
            <section className="flex flex-col gap-3">
              <SectionTitle>{t('gallery.title')}</SectionTitle>
              {photos.length === 0 ? (
                <EmptyNote>{t('gallery.emptyClient')}</EmptyNote>
              ) : (
                <PhotoGrid photos={photos} onOpen={setOpenIndex} />
              )}
            </section>

            {can('milestone.read') && (
              <section className="flex flex-col gap-3">
                <SectionTitle>{t('presentation.news')}</SectionTitle>
                {milestones.length === 0 ? (
                  <EmptyNote>{t('presentation.noNews')}</EmptyNote>
                ) : (
                  <RowCardList>
                    {milestones.slice(0, 10).map((milestone) => (
                      <RowCard key={milestone.id}>
                        <RowCardDate date={fromDayKey(milestone.occurredOn)} locale={dateLocale} />
                        <RowCardBody
                          title={milestone.title}
                          meta={milestone.activityName ?? milestone.reportedByName}
                        />
                      </RowCard>
                    ))}
                  </RowCardList>
                )}
              </section>
            )}
          </div>
        )}

        {view === 'cronograma' && (
          <div className="flex flex-col gap-8">
            {visibleTasks.length === 0 && <EmptyNote>{t('presentation.noTasks')}</EmptyNote>}
            {[
              { key: 'inProgress', items: inProgress },
              { key: 'next', items: next },
              { key: 'done', items: done },
            ]
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <ListSection
                  key={group.key}
                  label={t(`presentation.schedule.${group.key}`)}
                  meta={group.items.length}
                >
                  <RowCardList>
                    {[...group.items]
                      .sort((a, b) => a.startDate.localeCompare(b.startDate))
                      .map((task) => (
                        <TaskRow key={task.id} task={task} />
                      ))}
                  </RowCardList>
                </ListSection>
              ))}
          </div>
        )}

        {view === 'pagos' && (
          <div className="flex flex-col gap-8">
            {summary && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatTile value={money(summary.scheduledTotal)} label={t('presentation.payments.agreed')} />
                <StatTile value={money(summary.paidTotal)} label={t('presentation.payments.paid')} />
                <StatTile value={money(summary.pendingTotal)} label={t('presentation.payments.pending')} />
              </div>
            )}
            {summary?.nextDue && (
              <p className="text-sm text-muted-foreground">
                {t('presentation.payments.nextDue', {
                  concept: summary.nextDue.concept,
                  amount: money(summary.nextDue.amount),
                  date: format(fromDayKey(summary.nextDue.dueOn), 'PP', { locale: dateLocale }),
                })}
              </p>
            )}
            {(scheduleData?.items ?? []).length === 0 ? (
              <EmptyNote>{t('presentation.payments.empty')}</EmptyNote>
            ) : (
              <ListSection label={t('presentation.payments.schedule')}>
                <RowCardList>
                  {scheduleData!.items.map((item) => (
                    <RowCard key={item.id}>
                      <RowCardDate date={fromDayKey(item.dueOn)} locale={dateLocale} />
                      <RowCardBody
                        title={item.concept}
                        meta={t('presentation.payments.paidOf', {
                          paid: money(item.paidAmount),
                          total: money(item.scheduledAmount),
                        })}
                      />
                      <RowCardEnd>
                        <Badge variant={SCHEDULE_TONE[item.status]}>
                          {t(`finance.status.${item.status}`)}
                        </Badge>
                      </RowCardEnd>
                    </RowCard>
                  ))}
                </RowCardList>
              </ListSection>
            )}
          </div>
        )}

        {view === 'documentos' && (
          <div className="flex flex-col gap-3">
            {documents.length === 0 ? (
              <EmptyNote>{t('presentation.documents.empty')}</EmptyNote>
            ) : (
              <RowCardList>
                {documents.map((document) => (
                  <RowCard key={document.id}>
                    <RowCardBody
                      title={document.title}
                      meta={[
                        t(`document.category.${document.category}`),
                        document.space,
                        format(new Date(document.createdAt), 'PP', { locale: dateLocale }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    />
                  </RowCard>
                ))}
              </RowCardList>
            )}
            {documents.length > 0 && (
              <Button variant="ghost" size="sm" className="self-start" asChild>
                <Link to={projectDocumentsPath(project.id)}>{t('presentation.documents.open')}</Link>
              </Button>
            )}
          </div>
        )}
      </main>

      <GalleryLightbox
        projectId={project.id}
        photos={photos}
        index={openIndex}
        onIndexChange={setOpenIndex}
        onClose={() => setOpenIndex(null)}
        canPublish={canPublish}
        customSpecialties={project.customSpecialties}
      />
    </div>
  );
}

export default ProjectPresentationPage;
