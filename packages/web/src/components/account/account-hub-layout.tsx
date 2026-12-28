import { CreditCard, Landmark, LogOut, MessageSquareHeart, Settings, Trash2, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLogout } from '@/hooks/auth/use-auth-queries';
import { useDeletedProjects } from '@/hooks/projects/use-project-queries';
import { isAdmin } from '@/lib/roles';
import { ROUTES } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

/** Las pestañas de la cuenta. Cada una es su propia URL: Stripe vuelve a la de Suscripción. */
export const ACCOUNT_TABS = [
  { to: ROUTES.ACCOUNT_SETTINGS, key: 'account', icon: User },
  { to: ROUTES.ACCOUNT_PREFERENCES, key: 'settings', icon: Settings },
  { to: ROUTES.SUBSCRIPTION, key: 'subscription', icon: CreditCard },
  { to: ROUTES.ACCOUNT_FEEDBACK, key: 'feedback', icon: MessageSquareHeart },
] as const;

export const ACCOUNT_PATHS: string[] = ACCOUNT_TABS.map((tab) => tab.to);

/**
 * El contenido de las pestañas de formularios. Mobile first: en el teléfono no
 * hay tarjetas (las secciones van sobre el fondo, separadas por un divisor) y
 * los campos van de punta a punta con el mismo margen que las pestañas. Desde
 * `md` vuelven las tarjetas.
 */
export const ACCOUNT_PAGE = cn(
  'flex w-full flex-col md:gap-4 md:p-4',
  'max-md:[&_[data-slot=card]]:rounded-none max-md:[&_[data-slot=card]]:bg-transparent',
  'max-md:[&_[data-slot=card]]:shadow-none max-md:[&_[data-slot=card]]:border-b',
  'max-md:[&_[data-slot=card]]:border-border',
  // Los campos de punta a punta: el panel ya da el margen de 16px.
  'max-md:[&_[data-slot=card-header]]:px-0 max-md:[&_[data-slot=card-content]]:px-0 max-md:[&_[data-slot=card-footer]]:px-0',
  // El pie de guardar, sobre el fondo y con el botón a todo el ancho.
  'max-md:[&_[data-slot=form-shell-footer]]:bg-transparent max-md:[&_[data-slot=form-shell-footer]]:px-0',
  'max-md:[&_[data-slot=form-shell-footer]_button]:flex-1',
);

export function AccountHubLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const logout = useLogout();
  const { data: trash } = useDeletedProjects();

  const actions = (
    <>
      {/* Sólo si hay algo adentro: una papelera vacía no es un destino. */}
      {trash && trash.projects.length > 0 && (
        <Button asChild variant="ghost" className="max-md:w-full">
          <Link to={ROUTES.PROJECTS_TRASH} data-testid="user-menu-trash">
            <Trash2 aria-hidden />
            {t('project.trash.link', { count: trash.projects.length })}
          </Link>
        </Button>
      )}
      {isAdmin(user?.role) && (
        <Button asChild variant="ghost" className="max-md:w-full">
          <Link to={ROUTES.PLATFORM}>
            <Landmark aria-hidden />
            {t('userMenu.platform')}
          </Link>
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="max-md:w-full"
        onClick={() => logout.mutate()}
        data-testid="account-logout"
      >
        <LogOut aria-hidden />
        {t('userMenu.logout')}
      </Button>
    </>
  );

  return (
    <div className="flex w-full flex-col pb-24 md:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3 md:px-4 md:pt-4">
        <Tabs value={pathname} onValueChange={(value) => navigate(value)} className="w-full md:w-auto max-md:[&_[data-slot=tabs-list]]:w-full max-md:[&_[data-slot=scroll-shadow]]:w-full max-md:[&_[role=tablist]]:grid max-md:[&_[role=tablist]]:w-full max-md:[&_[role=tablist]]:grid-cols-4">
          <TabsList className="w-full md:w-auto">
            {ACCOUNT_TABS.map((tab) => (
              <TabsTrigger
                key={tab.to}
                value={tab.to}
                icon={tab.icon}
                data-testid={`account-tab-${tab.key}`}
                className="max-md:h-14 max-md:flex-col max-md:gap-1 max-md:px-1 max-md:text-xs"
              >
                <span className="md:hidden">{t(`account.hub.tabsShort.${tab.key}`)}</span>
                <span className="hidden md:inline">{t(`account.hub.tabs.${tab.key}`)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ml-auto hidden items-center gap-2 md:flex">{actions}</div>
      </div>
      <Outlet />
      {/* En el teléfono, al pie y a todo el ancho: ahí se busca cerrar sesión. */}
      <div className="flex flex-col gap-2 pt-6 md:hidden">{actions}</div>
    </div>
  );
}
