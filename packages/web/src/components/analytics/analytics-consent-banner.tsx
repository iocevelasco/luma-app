import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ANALYTICS_CONSENT_EVENT,
  isAnalyticsEnabled,
  readAnalyticsConsent,
  setAnalyticsConsent,
} from '@shared/analytics/ga';
import { Button } from '@/components/ui/button';
import { landingLegalUrl } from '@/lib/landing-url';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

/**
 * Aviso de cookies de medición de la SPA. Comparte la elección con la landing
 * (mismo origen, `@shared/analytics/ga`): quien ya eligió en `/home` no lo ve.
 * Aceptar y rechazar pesan lo mismo. Con sesión sube por encima de la barra
 * inferior del móvil.
 */
export function AnalyticsConsentBanner() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const [open, setOpen] = useState(() => isAnalyticsEnabled() && readAnalyticsConsent() === null);

  useEffect(() => {
    const sync = () => setOpen(isAnalyticsEnabled() && readAnalyticsConsent() === null);
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync);
  }, []);

  if (!open) return null;

  return (
    <section
      role="region"
      aria-label={t('analyticsConsent.label')}
      data-testid="analytics-consent"
      className={cn(
        'fixed inset-x-4 z-50 mx-auto flex max-w-2xl flex-col gap-4 rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-lg sm:flex-row sm:items-center',
        isAuthenticated
          ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-4'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]',
      )}
    >
      <p className="text-sm text-muted-foreground">
        {t('analyticsConsent.message')}{' '}
        <a href={landingLegalUrl('privacidad')} className="text-foreground underline underline-offset-4">
          {t('analyticsConsent.policy')}
        </a>
      </p>
      <div className="flex shrink-0 gap-2">
        <Button variant="outline" onClick={() => setAnalyticsConsent('denied')}>
          {t('analyticsConsent.reject')}
        </Button>
        <Button onClick={() => setAnalyticsConsent('granted')}>{t('analyticsConsent.accept')}</Button>
      </div>
    </section>
  );
}
