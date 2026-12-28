import type { AccountDeactivatedDetails } from '@luma/shared';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ResponsiveDialog } from '@/components/ui/responsive-dialog';
import { useReactivateAccount } from '@/hooks/auth/use-account-closure';
import { isApiError } from '@/lib/api-client';
import { errorMessage } from '@/lib/error-message';

/** Los datos del error `ACCOUNT_DEACTIVATED`, o `null` si es otro. */
export function deactivatedDetails(error: unknown): AccountDeactivatedDetails | null {
  if (!isApiError(error) || error.code !== 'ACCOUNT_DEACTIVATED') return null;
  const details = error.details as AccountDeactivatedDetails | undefined;
  return details?.reactivationToken ? details : null;
}

/** Quien se dio de baja y vuelve a entrar: se le ofrece reactivar la cuenta. */
export function ReactivateAccountDialog({ error, onClose }: { error: unknown; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const reactivate = useReactivateAccount();
  const details = deactivatedDetails(error);
  if (!details) return null;

  const until = new Date(details.purgeAt).toLocaleDateString(i18n.language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <ResponsiveDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={t('account.reactivate.title')}
      description={t('account.reactivate.body', { date: until })}
    >
      <div className="flex flex-col gap-3">
        {reactivate.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(reactivate.error, t)}
          </p>
        )}
        <Button
          type="button"
          disabled={reactivate.isPending}
          onClick={() => reactivate.mutate(details.reactivationToken)}
        >
          {t('account.reactivate.confirm')}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </ResponsiveDialog>
  );
}
