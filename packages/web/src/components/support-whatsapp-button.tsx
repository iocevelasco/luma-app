import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { supportWhatsAppUrl } from '@/lib/support';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

/**
 * Botón flotante de soporte por WhatsApp para login y `/plataforma`. En el
 * panel de obras vive en la navegación (`SupportRailItem`, barra inferior y
 * tira de la obra): flotando se solapaba con la acción primaria.
 */
export function SupportWhatsAppButton() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const href = supportWhatsAppUrl(t('support.whatsapp.message'));
  // El panel de obras lo tiene en el riel (desktop) y en la barra inferior,
  // dentro y fuera de una obra (mobile).
  const hasRail = isAuthenticated && !pathname.startsWith(ROUTES.PLATFORM);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('support.whatsapp.label')}
      title={t('support.whatsapp.label')}
      data-testid="support-whatsapp"
      className={cn(
        'fixed right-[max(1rem,env(safe-area-inset-right))] z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        isAuthenticated
          ? 'bottom-[calc(9.75rem+env(safe-area-inset-bottom))] md:bottom-[calc(5.25rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]',
        hasRail && 'hidden',
      )}
    >
      <MessageCircle aria-hidden="true" className="h-6 w-6" />
    </a>
  );
}
