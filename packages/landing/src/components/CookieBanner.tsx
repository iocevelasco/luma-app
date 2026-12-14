import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ANALYTICS_CONSENT_EVENT,
  isAnalyticsEnabled,
  readAnalyticsConsent,
  setAnalyticsConsent,
} from '@shared/analytics/ga';
import { CTA_OUTLINE, CTA_PRIMARY } from '../lib/cta';
import { landingHref } from '../lib/paths';
import { cn } from '../lib/utils';

/**
 * Aviso de cookies de medición. Aparece mientras la persona no eligió y sólo si
 * GA está configurado. Aceptar y rechazar pesan lo mismo: rechazar no puede
 * costar más que aceptar. "Preferencias de cookies" en el pie lo vuelve a abrir.
 */
export function CookieBanner() {
  const { t } = useTranslation();
  // Cerrado en el primer render: el HTML prerenderizado no lo trae.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setOpen(isAnalyticsEnabled() && readAnalyticsConsent() === null);
    sync();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync);
  }, []);

  if (!open) return null;

  return (
    <section
      role="region"
      aria-label={t('cookies.label')}
      className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-2xl flex-col gap-4 rounded-3xl border border-border bg-card p-5 text-foreground shadow-lg sm:bottom-6 sm:flex-row sm:items-center"
    >
      <p className="text-sm text-muted-foreground">
        {t('cookies.message')}{' '}
        <a href={landingHref('privacidad')} className="text-foreground underline underline-offset-4 hover:text-primary">
          {t('cookies.policy')}
        </a>
      </p>
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={() => setAnalyticsConsent('denied')} className={cn(CTA_OUTLINE, 'h-10 px-5 text-sm')}>
          {t('cookies.reject')}
        </button>
        <button type="button" onClick={() => setAnalyticsConsent('granted')} className={cn(CTA_PRIMARY, 'h-10 px-5 text-sm')}>
          {t('cookies.accept')}
        </button>
      </div>
    </section>
  );
}
