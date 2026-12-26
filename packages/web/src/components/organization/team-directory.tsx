import { useState } from 'react';
import type { OrganizationCrewMember } from '@luma/shared';
import { Briefcase, HardHat, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CrewDrawer } from '@/components/crew/crew-drawer';
import { CrewList } from '@/components/crew/crew-list';
import { PageLayout } from '@/components/layout/page-layout';
import { InviteMemberDialog, StaffList } from '@/components/organization/organization-panel';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useOrganizationCrew,
  useOrganizationMembers,
} from '@/hooks/organizations/use-organization-queries';

type TeamTab = 'crew' | 'staff';

/**
 * Todos los empleados de la Empresa en una sola vista, separados en dos
 * pestañas: el personal de obra —sea cual sea el rubro— y el administrativo.
 *
 * Son empleados los dos; lo que cambia es lo que la app hace con cada uno. El
 * administrativo tiene cuenta y se le da acceso a obras; el de obra tiene
 * especialidad y se asigna a actividades. Por eso son dos listas y no una
 * mezclada: el alta, las acciones y los datos son distintos.
 *
 * Obra va primero y es la pestaña por defecto: es la mayoría de la gente y la
 * lista que más se mueve (altas, bajas, asignaciones). El botón de sumar es
 * uno solo, arriba a la derecha, y suma lo que muestra la pestaña abierta.
 */
export function TeamDirectory() {
  const { t } = useTranslation();
  const { data: staffData } = useOrganizationMembers();
  const { data: crewData } = useOrganizationCrew();

  const [tab, setTab] = useState<TeamTab>('crew');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [crewDrawerOpen, setCrewDrawerOpen] = useState(false);
  const [editingCrew, setEditingCrew] = useState<OrganizationCrewMember | null>(null);

  const staffCount = staffData?.members.length ?? 0;
  const crewCount = crewData?.crewMembers.length ?? 0;
  // La pestaña abierta sin nadie: el botón de sumar va dentro del vacío (`PageLayout empty`).
  const currentEmpty =
    tab === 'crew'
      ? crewData !== undefined && crewCount === 0
        ? { icon: HardHat, title: t('directory.crewEmpty') }
        : undefined
      : staffData !== undefined && staffCount === 0
        ? { icon: Briefcase, title: t('team.empty') }
        : undefined;

  return (
    <>
      <PageLayout
        empty={currentEmpty}
        toolbar={
          // Las pestañas van en su propio `Tabs`: con `PageLayout` adentro, React Aria arma la
          // colección renderizando los hijos dos veces y el dock (un portal) salía duplicado.
          <Tabs value={tab} onValueChange={(value) => setTab(value as TeamTab)}>
            <TabsList>
              <TabsTrigger value="crew" icon={HardHat}>
                {t('team.groupCrew')} ({crewCount})
              </TabsTrigger>
              <TabsTrigger value="staff" icon={Briefcase}>
                {t('team.groupStaff')} ({staffCount})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
        action={
          <Button
            onClick={() => {
              if (tab === 'crew') {
                setEditingCrew(null);
                setCrewDrawerOpen(true);
              } else {
                setInviteOpen(true);
              }
            }}
          >
            <Plus className="size-4" />
            {tab === 'crew' ? t('team.addCrew') : t('team.addStaff')}
          </Button>
        }
      >
        {tab === 'crew' ? (
          <CrewList
            onEdit={(member) => {
              setEditingCrew(member);
              setCrewDrawerOpen(true);
            }}
          />
        ) : (
          <StaffList />
        )}
      </PageLayout>

      {/* Fuera del `PageLayout`: con la pestaña vacía muestra el vacío en lugar de los hijos, y
        el botón de sumar abría un formulario que no estaba montado (no pasaba nada). */}
      <InviteMemberDialog open={inviteOpen} onOpenChange={setInviteOpen} />
      <CrewDrawer
        member={editingCrew}
        open={crewDrawerOpen}
        onOpenChange={(open) => {
          setCrewDrawerOpen(open);
          if (!open) setEditingCrew(null);
        }}
      />
    </>
  );
}
