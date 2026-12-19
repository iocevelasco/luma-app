import { ArrowLeft, Headset } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { useCurrentProjectId } from '@/hooks/projects/use-current-project-id';
import { useProject } from '@/hooks/projects/use-project-queries';
import { cn } from '@/lib/utils';
import { supportWhatsAppUrl } from '@/lib/support';
import { SupportRailItem } from './support-rail-item';
import { NavRailItem, RAIL_WIDTH } from './nav-rail-item';
import {
  isProjectSectionActive,
  projectGroupTextKeys,
  projectNavGroups,
} from './project-nav-items';

/**
 * Navegación de una obra, en desktop: un riel con el ícono arriba y el nombre
 * debajo de cada destino, y en el tooltip qué se hace ahí (`NavRailItem`).
 *
 * Los destinos son los grupos de secciones (Resumen, Trabajo, Abastecimiento,
 * Dinero, Administración): doce secciones sueltas no entran en un riel sin
 * scroll. Cada grupo lleva a su primera sección, y las demás aparecen como
 * pestañas arriba de la pantalla (`ProjectSectionTabs`). Hitos y
 * Documentación son destinos propios. Personal y Equipo van juntos.
 *
 * Primero fueron pestañas en el header (con doce secciones se partían en dos
 * filas), después una columna de 224px con ícono y etiqueta al lado. Esa
 * columna se comía el ancho que el Tablero de tareas necesita.
 *
 * Arriba, la vuelta al listado de obras.
 */
export function ProjectSidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const projectId = useCurrentProjectId();
  // Misma queryKey que la página: no dispara un fetch extra, lee el caché.
  const { data } = useProject(projectId);

  if (!projectId) return null;

  const groups = projectNavGroups(data?.project.capabilities ?? []);

  return (
    <nav
      aria-label={t('project.nav.aria')}
      className={cn(
        RAIL_WIDTH,
        'hidden shrink-0 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-r border-border bg-card px-2 py-4 md:flex',
      )}
    >
      <NavRailItem
        to={ROUTES.ADMIN}
        end
        icon={ArrowLeft}
        label={t('layout.projects')}
        description={t('project.navHint.back')}
        isActive={false}
      />
      <div aria-hidden className="my-1 h-px w-8 shrink-0 bg-border" />

      {/*
        El nombre de la obra NO va acá: el breadcrumb del header lo muestra y
        ese header está siempre a la vista.
      */}
      {groups.map((entry) => {
        const { group, icon, items } = entry;
        const text = projectGroupTextKeys(entry);
        return (
          <NavRailItem
            key={group}
            to={items[0].path(projectId)}
            icon={icon}
            label={t(text.label)}
            description={t(text.hint)}
            isActive={items.some((item) => isProjectSectionActive(item, projectId, pathname))}
            testId={`project-group-${group}`}
          />
        );
      })}
      <SupportRailItem />
    </nav>
  );
}

/**
 * Los mismos grupos en mobile, en la barra inferior: la misma barra que fuera de la
 * obra, en el mismo lugar. Antes eran una tira debajo del header y la navegación saltaba
 * de abajo a arriba al entrar a una obra.
 *
 * "Obras" queda fijo a la izquierda (la vuelta al listado) y los grupos se desplazan de
 * costado: siete destinos no entran a 375px, y el último cortado avisa que hay más. Al
 * cambiar de sección el activo se centra, para que siempre se vea dónde se está. Las
 * secciones de cada grupo son las pestañas de `ProjectSectionTabs`.
 */
export function ProjectBottomNav() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const projectId = useCurrentProjectId();
  const { data } = useProject(projectId);
  const activeRef = useRef<HTMLAnchorElement>(null);

  const groups = projectId ? projectNavGroups(data?.project.capabilities ?? []) : [];
  const activeGroup = projectId
    ? groups.find(({ items }) => items.some((item) => isProjectSectionActive(item, projectId, pathname)))?.group
    : undefined;

  useEffect(() => {
    const node = activeRef.current;
    // `scrollIntoView` con opciones falta en entornos viejos: se detecta, no se asume.
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }, [activeGroup]);

  if (!projectId) return null;

  // Ancho por contenido, con piso: "Abastecimiento" no entra en 72px y cortado no se lee.
  const itemClass = 'flex min-w-[4.5rem] shrink-0 flex-col items-center gap-1 px-2 py-2 text-xs whitespace-nowrap transition-colors';

  return (
    <nav
      aria-label={t('project.nav.aria')}
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <NavLink
        to={ROUTES.ADMIN}
        end
        data-testid="nav-home-mobile"
        className={cn(itemClass, 'border-r border-border text-muted-foreground')}
      >
        <ArrowLeft className="size-5" />
        {t('layout.projects')}
      </NavLink>
      <div className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {groups.map((entry) => {
          const { group, icon: Icon, items } = entry;
          const text = projectGroupTextKeys(entry);
          const isActive = group === activeGroup;

          return (
            <NavLink
              key={group}
              ref={isActive ? activeRef : undefined}
              to={items[0].path(projectId)}
              data-tour-group={group}
              aria-current={isActive ? 'page' : undefined}
              className={cn(itemClass, isActive ? 'text-primary' : 'text-muted-foreground')}
            >
              <Icon className="size-5" />
              {t(text.label)}
            </NavLink>
          );
        })}
        <a
          href={supportWhatsAppUrl(t('support.whatsapp.message'))}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="support-whatsapp-mobile"
          className={cn(itemClass, 'text-primary')}
        >
          <Headset className="size-5" />
          {t('support.whatsapp.rail')}
        </a>
      </div>
    </nav>
  );
}
