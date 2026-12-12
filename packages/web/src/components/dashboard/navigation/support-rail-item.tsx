import { Headset } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { supportWhatsAppUrl } from '@/lib/support';

/** Soporte por WhatsApp, al pie del riel lateral (desktop). Abre el chat en otra pestaña. */
export function SupportRailItem() {
  const { t } = useTranslation();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={supportWhatsAppUrl(t('support.whatsapp.message'))}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="support-whatsapp"
          className="mt-auto flex w-full flex-col items-center gap-1 rounded-md px-1 py-2 text-primary transition-colors hover:bg-secondary"
        >
          <Headset className="size-5 shrink-0" />
          <span className="w-full truncate text-center text-2xs leading-tight">
            {t('support.whatsapp.rail')}
          </span>
        </a>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} className="max-w-64 px-3 py-2 text-left break-normal">
        <p className="text-sm">{t('support.whatsapp.hint')}</p>
      </TooltipContent>
    </Tooltip>
  );
}
