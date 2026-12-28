import { ACCOUNT_PAGE } from '@/components/account/account-hub-layout';
import { MessageSquareHeart } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FeedbackDialog } from '@/components/feedback/feedback-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Cuéntanos cómo te va: las mismas preguntas del aviso automático, cuando la persona quiera. */
export function AccountFeedbackPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div className={ACCOUNT_PAGE}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('userMenu.feedback')}</CardTitle>
          <CardDescription>{t('account.hub.feedbackBody')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" onClick={() => setOpen(true)}>
            <MessageSquareHeart aria-hidden />
            {t('account.hub.feedbackStart')}
          </Button>
        </CardContent>
      </Card>
      <FeedbackDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

export default AccountFeedbackPage;
