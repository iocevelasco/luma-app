import { format, parseISO } from 'date-fns';
import { AlertTriangle, ChevronRight, Hourglass, Lock, Receipt, Tag, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useCurrentProjectId } from '@/hooks/projects/use-current-project-id';
import { useProject } from '@/hooks/projects/use-project-queries';
import { useDateLocale } from '@/hooks/use-date-locale';
import { useMySubscription } from '@/hooks/subscription/use-subscription-queries';
import { ROUTES } from '@/lib/routes';
import { subscriptionNotice, type NoticeTone } from '@/lib/subscription';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

const TONE_CLASSES: Record<NoticeTone, string> = {
  info: 'border-info/40 bg-info/10',
  warning: 'border-warning/50 bg-warning/10',
  danger: 'border-destructive/50 bg-destructive/10',
};

const ICON_BY_KEY: Record<string, LucideIcon> = {
  trialEnding: Hourglass,
  inReview: Receipt,
  paymentFailed: AlertTriangle,
  expired: Lock,
  readOnlyProject: Lock,
  promo: Tag,
};

function NoticeBar({
  tone,
  icon: Icon,
  message,
  action,
}: {
  tone: NoticeTone;
  icon: LucideIcon;
  message: string;
  action?: { label: string; to: string };
}) {
  const iconNode = <Icon className={cn('size-4 shrink-0', tone === 'danger' && 'text-destructive')} />;
  const boxClass = cn('mb-4 flex items-center gap-3 rounded-2xl border text-sm', TONE_CLASSES[tone]);

  return (
    <>
      {/*
        Mobile: el aviso entero es el enlace, en una franja chica. Con el botón al lado el
        texto se partía en cuatro líneas y se comía 130px arriba de cada pantalla.
      */}
      {action ? (
        // `role="status"` va en el contenedor: puesto en el `<a>` le pisaba el rol de enlace
        // y un lector de pantalla no lo anunciaba como algo que se toca.
        <div role="status" className="md:hidden">
          <Link
            to={action.to}
            aria-label={`${message} ${action.label}`}
            className={cn(boxClass, 'px-3 py-2 text-xs')}
          >
            {iconNode}
            <span className="min-w-0 flex-1">{message}</span>
            <ChevronRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </div>
      ) : (
        <div role="status" className={cn(boxClass, 'px-3 py-2 text-xs md:hidden')}>
          {iconNode}
          <p className="min-w-0 flex-1">{message}</p>
        </div>
      )}
      <div role="status" className={cn(boxClass, 'flex-wrap px-4 py-3 max-md:hidden')}>
        {iconNode}
        <p className="min-w-0 flex-1">{message}</p>
        {action && (
          <Button asChild size="sm" variant="outline">
            <Link to={action.to}>{action.label}</Link>
          </Button>
        )}
      </div>
    </>
  );
}

/**
 * El aviso de la suscripción arriba de cada pantalla del panel.
 *
 * Dos avisos posibles, en este orden:
 * 1. El de MI suscripción (prueba que se termina, pago en revisión, cobro
 *    fallido), con el link a la pantalla de Suscripción. Vencida no va acá: es
 *    el modal de `RenewalReminder`.
 * 2. Dentro de una obra de otro que está en sólo lectura porque venció la
 *    suscripción de SU dueño: sin link, porque no es algo que yo pueda pagar.
 *
 * En la pantalla de Suscripción no se muestra: ahí el estado ya es el título.
 */
export function SubscriptionNotice() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { data: subscription } = useMySubscription();
  const projectId = useCurrentProjectId();
  const { data: projectData } = useProject(projectId);
  const locale = useDateLocale();

  if (pathname === ROUTES.SUBSCRIPTION) return null;

  const notice = subscriptionNotice(subscription);
  const project = projectData?.project;
  // ¿Es la obra de otro? Por identidad, no por rol: si es mía, el aviso de
  // mi suscripción vencida ya lo dice (y con el link para pagar).
  const foreignReadOnly = Boolean(project?.readOnly && project.createdBy !== user?.id);

  // Vencida no lleva cartel rojo: la avisa una vez por apertura `RenewalReminder`, como un
  // recordatorio. Sólo dentro de una obra MÍA en sólo lectura queda una franja neutra:
  // ahí faltan los botones de crear y editar, y sin ella no se entendía por qué.
  // `project.readOnly` lo resuelve la API: con `SUBSCRIPTION_READ_ONLY` apagado no sale.
  if (notice?.key === 'expired' && project?.readOnly && !foreignReadOnly) {
    return (
      <NoticeBar
        tone="info"
        icon={ICON_BY_KEY.expired!}
        message={t('subscription.notice.expired')}
        action={{ label: t('subscription.notice.action'), to: ROUTES.SUBSCRIPTION }}
      />
    );
  }

  if (notice && notice.key !== 'expired') {
    return (
      <NoticeBar
        tone={notice.tone}
        icon={ICON_BY_KEY[notice.key]!}
        message={t(`subscription.notice.${notice.key}`, {
          count: notice.count,
          date: notice.lastDay ? format(parseISO(notice.lastDay), 'd MMM', { locale }) : undefined,
        })}
        action={{ label: t('subscription.notice.action'), to: ROUTES.SUBSCRIPTION }}
      />
    );
  }

  if (foreignReadOnly) {
    return (
      <NoticeBar
        tone="info"
        icon={ICON_BY_KEY.readOnlyProject!}
        message={t('subscription.notice.readOnlyProject')}
      />
    );
  }

  return null;
}
