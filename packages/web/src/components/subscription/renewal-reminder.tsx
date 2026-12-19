import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useCurrentUser } from '@/hooks/auth/use-auth-queries';
import { useCurrentProjectId } from '@/hooks/projects/use-current-project-id';
import { useMySubscription } from '@/hooks/subscription/use-subscription-queries';
import { hasSeenTour, TOUR_SEEN_EVENT } from '@/lib/onboarding-seen';
import { ROUTES } from '@/lib/routes';

/**
 * `sessionStorage` y no `localStorage`: sobrevive a recargar la página (no se repite al
 * apretar F5) pero no a cerrar la pestaña o la app. Así sale una vez cada vez que la
 * persona vuelve a abrir Luma.
 */
const storageKey = (userId: string) => `luma.renewalReminder:${userId}`;

function alreadyShown(userId: string): boolean {
  try {
    return window.sessionStorage.getItem(storageKey(userId)) !== null;
  } catch {
    // Sin storage (bloqueado, modo privado estricto): mejor no mostrarlo que mostrarlo en
    // cada navegación.
    return true;
  }
}

function markShown(userId: string): void {
  try {
    window.sessionStorage.setItem(storageKey(userId), new Date().toISOString());
  } catch {
    /* sin almacenamiento: no hay nada que recordar */
  }
}

/**
 * El recordatorio de renovar cuando MI suscripción venció. Reemplaza al cartel rojo fijo
 * arriba de cada pantalla: un aviso por apertura, con tono de recordatorio y no de error,
 * y después la persona trabaja tranquila (en solo lectura).
 *
 * No sale en la pantalla de Suscripción (ahí ya está el estado), con los Términos
 * pendientes (`TermsGate` va primero), mientras el recorrido de bienvenida de esta pantalla
 * esté por mostrarse (dos capas modales se tapaban; sale apenas se cierra el recorrido) ni
 * bajo Playwright: una capa modal voltearía los E2E, igual que el recorrido.
 */
export function RenewalReminder() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { data: userData } = useCurrentUser();
  const { data: subscription } = useMySubscription();
  const projectId = useCurrentProjectId();
  const [open, setOpen] = useState(false);
  // Sube cuando el recorrido se marca como visto: vuelve a evaluar `tourPending` sin
  // esperar a que la persona navegue.
  const [tourTick, setTourTick] = useState(0);
  useEffect(() => {
    const onSeen = () => setTourTick((n) => n + 1);
    window.addEventListener(TOUR_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(TOUR_SEEN_EVENT, onSeen);
  }, []);

  const user = userData?.user;
  const userId = user?.id;
  const expired = subscription?.status === 'vencida';
  // Las mismas pantallas que abren el recorrido (`OnboardingTour`): inicio y una obra,
  // menos sus formularios de alta, donde el recorrido no sale.
  const isForm = pathname.endsWith('/nuevo') || pathname.endsWith('/nueva');
  const tourPending = Boolean(
    userId &&
      ((pathname === ROUTES.ADMIN && !hasSeenTour('home', userId)) ||
        (projectId && !isForm && !hasSeenTour('project', userId))),
  );
  const blocked =
    tourPending ||
    pathname === ROUTES.SUBSCRIPTION ||
    user?.terms_pending === true ||
    (typeof navigator !== 'undefined' && navigator.webdriver);

  useEffect(() => {
    if (!userId || !expired || blocked || alreadyShown(userId)) return;
    markShown(userId);
    setOpen(true);
  }, [userId, expired, blocked, tourTick]);

  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
        <img
          src={`${import.meta.env.BASE_URL}subscription/renovar-suscripcion.webp`}
          alt={t('subscription.reminder.imageAlt')}
          width={800}
          height={500}
          decoding="async"
          className="aspect-[8/5] w-full bg-secondary object-cover"
        />
        <div className="flex flex-col gap-5 p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-xl font-normal">
              {firstName
                ? t('subscription.reminder.title', { name: firstName })
                : t('subscription.reminder.titleAnonymous')}
            </DialogTitle>
            {/* Con `SUBSCRIPTION_READ_ONLY` apagado (stage, local) sigue pudiendo escribir:
                ahí no se le dice que está en solo lectura. */}
            <DialogDescription>
              {t(subscription?.canWrite ? 'subscription.reminder.bodyCanWrite' : 'subscription.reminder.body')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('subscription.reminder.later')}
            </Button>
            <Button asChild>
              <Link to={ROUTES.SUBSCRIPTION} onClick={() => setOpen(false)}>
                {t('subscription.reminder.renew')}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
