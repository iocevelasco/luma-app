import { ACCOUNT_CLOSURE_REASONS, type AccountClosureReason } from '@luma/shared';
import { BadgePercent, UserX } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PasswordInput } from '@/components/auth/password-input';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { FormShell } from '@/components/common/form-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ResponsiveDialog } from '@/components/ui/responsive-dialog';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import {
  useAcceptRetention,
  useCloseAccount,
  useClosurePreview,
} from '@/hooks/auth/use-account-closure';
import { usePublicConfig } from '@/hooks/public-config/use-public-config';
import { errorMessage } from '@/lib/error-message';
import { toast } from '@/lib/toast';

type Step = 'offer' | 'confirm';

/**
 * Baja autoservicio. Si la API ofrece la retención, el primer paso es el
 * descuento; si no, va directo a confirmar con contraseña o Google, motivo y la
 * palabra de confirmación. Qué se ofrece lo resuelve la API.
 */
export function CloseAccountCard() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('account.closure.cardTitle')}</CardTitle>
        <CardDescription>{t('account.closure.cardBody')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <UserX aria-hidden />
          {t('account.closure.start')}
        </Button>
      </CardContent>
      {open && <CloseAccountDialog onClose={() => setOpen(false)} />}
    </Card>
  );
}

function CloseAccountDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const preview = useClosurePreview(true);
  const accept = useAcceptRetention();
  const close = useCloseAccount();
  const { data: config } = usePublicConfig();
  const clientId = config?.googleLogin?.clientId;

  const [step, setStep] = useState<Step | null>(null);
  const [reason, setReason] = useState<AccountClosureReason | undefined>();
  const [note, setNote] = useState('');
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');

  const data = preview.data;
  const current: Step = step ?? (data?.retentionOffer ? 'offer' : 'confirm');
  const confirmWord = t('account.closure.confirmWord');
  const wordOk = word.trim().toUpperCase() === confirmWord.toUpperCase();

  const submit = (credential?: { password?: string; googleCredential?: string }) => {
    close.mutate({
      ...credential,
      reason,
      ...(note.trim() ? { note: note.trim() } : {}),
      confirmed: true,
    });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!wordOk || !password) return;
    submit({ password });
  };

  const keep = () =>
    accept.mutate(undefined, {
      onSuccess: onClose,
      onError: (error) => toast.error(errorMessage(error, t) ?? t('errors.internal')),
    });

  return (
    <ResponsiveDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={
        current === 'offer' ? t('account.closure.offerTitle') : t('account.closure.confirmTitle')
      }
      description={
        current === 'offer' && data?.retentionOffer
          ? t('account.closure.offerBody', {
              percent: data.retentionOffer.percentOff,
              months: data.retentionOffer.months,
            })
          : undefined
      }
    >
      {preview.isLoading && (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}

      {preview.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(preview.error, t)}
        </p>
      )}

      {data && current === 'offer' && (
        <div className="flex flex-col gap-3">
          <Button type="button" onClick={keep} disabled={accept.isPending}>
            <BadgePercent aria-hidden />
            {t('account.closure.offerAccept', { percent: data.retentionOffer?.percentOff })}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep('confirm')}>
            {t('account.closure.offerDecline')}
          </Button>
        </div>
      )}

      {data && current === 'confirm' && (
        <ConfirmShell
          withPassword={data.hasPassword}
          onSubmit={onSubmit}
          onCancel={onClose}
          isSubmitting={close.isPending}
          error={close.error}
        >
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
            <li>{t('account.closure.consequenceSessions')}</li>
            {data.ownedProjects > 0 && (
              <li>{t('account.closure.consequenceProjects', { count: data.ownedProjects })}</li>
            )}
            <li>{t('account.closure.consequenceBilling')}</li>
            <li>{t('account.closure.consequenceReactivate', { days: data.retentionDays })}</li>
          </ul>

          <div className="flex flex-col gap-2">
            <Label>{t('account.closure.reasonLabel')}</Label>
            <RadioGroup value={reason} onValueChange={(v) => setReason(v as AccountClosureReason)}>
              {ACCOUNT_CLOSURE_REASONS.map((r) => (
                <RadioGroupItem key={r} value={r} className="text-sm">
                  {t(`account.closure.reasons.${r}`)}
                </RadioGroupItem>
              ))}
            </RadioGroup>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="closure-note">{t('account.closure.noteLabel')}</Label>
            <Textarea
              id="closure-note"
              className="text-base md:text-sm"
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="closure-word">
              {t('account.closure.wordLabel', { word: confirmWord })}
            </Label>
            <Input
              id="closure-word"
              className="text-base md:text-sm"
              autoCapitalize="characters"
              autoComplete="off"
              value={word}
              onChange={(event) => setWord(event.target.value)}
            />
          </div>

          {data.hasPassword ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="closure-password">{t('account.closure.passwordLabel')}</Label>
              <PasswordInput
                id="closure-password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          ) : !data.hasGoogle || !clientId ? (
            // Sin contraseña ni Google configurado no hay cómo probar quién es.
            <p role="alert" className="text-sm text-destructive">
              {t('account.closure.noMethod')}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{t('account.closure.googleHint')}</p>
              <GoogleSignInButton
                clientId={clientId}
                text="continue_with"
                disabled={!wordOk || close.isPending}
                onCredential={(googleCredential) => wordOk && submit({ googleCredential })}
              />
            </div>
          )}
          {!wordOk && word.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t('account.closure.wordMismatch', { word: confirmWord })}
            </p>
          )}
        </ConfirmShell>
      )}
    </ResponsiveDialog>
  );
}

/**
 * Con contraseña, el formulario de siempre con su botón de enviar. Sin
 * contraseña la confirmación es el botón de Google: no hay submit que no haga
 * nada, sólo cancelar y el aviso de la falla en el mismo lugar.
 */
function ConfirmShell({
  withPassword,
  onSubmit,
  onCancel,
  isSubmitting,
  error,
  children,
}: {
  withPassword: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  isSubmitting: boolean;
  error: unknown;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  if (withPassword) {
    return (
      <FormShell
        variant="embedded"
        onSubmit={onSubmit}
        submitLabel={t('account.closure.submit')}
        onCancel={onCancel}
        cancelLabel={t('common.cancel')}
        isSubmitting={isSubmitting}
        error={error}
      >
        {children}
      </FormShell>
    );
  }
  const message = error ? errorMessage(error, t) : null;
  return (
    <div className="flex flex-col gap-4">
      {children}
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  );
}
