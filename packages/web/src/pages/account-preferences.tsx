import { ACCOUNT_PAGE } from '@/components/account/account-hub-layout';
import { useTranslation } from 'react-i18next';
import { CalendarFeedCard } from '@/components/account/calendar-feed-card';
import { CloseAccountCard } from '@/components/account/close-account-card';
import { LanguageSelector } from '@/components/language-selector';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Configuración: idioma, calendario y, al final, la baja de la cuenta. */
export function AccountPreferencesPage() {
  const { t } = useTranslation();
  return (
    <div className={ACCOUNT_PAGE}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('common.language')}</CardTitle>
        </CardHeader>
        <CardContent>
          <LanguageSelector variant="form" />
        </CardContent>
      </Card>
      <CalendarFeedCard />
      <CloseAccountCard />
    </div>
  );
}

export default AccountPreferencesPage;
