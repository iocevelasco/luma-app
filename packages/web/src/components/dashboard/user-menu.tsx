import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/lib/routes';
import { useAuth } from '@/providers/auth-provider';

/**
 * El avatar lleva a la cuenta: Mi cuenta, Configuración, Suscripción y
 * Cuéntanos son pestañas de esa pantalla, junto con la papelera y el cierre de
 * sesión (`AccountHubLayout`).
 */
export function UserMenu() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const initials = (user?.name ?? user?.email ?? '?').slice(0, 2).toUpperCase();

  return (
    <Button asChild variant="ghost" size="icon">
      <Link to={ROUTES.ACCOUNT_SETTINGS} aria-label={t('account.hub.avatarLabel')} data-testid="user-menu">
        <Avatar className="size-8">
          {user?.picture && <AvatarImage src={user.picture} alt="" />}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      </Link>
    </Button>
  );
}
