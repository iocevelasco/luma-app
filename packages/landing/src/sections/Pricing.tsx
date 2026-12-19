import { Check, Tag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePromoActive } from '../lib/promo';

export function Pricing() {
  const { t } = useTranslation();
  const perks = t('pricing.perks', { returnObjects: true }) as string[];
  const promo = usePromoActive();

  return (
    <section id="pricing" className="scroll-mt-16 px-6 py-section-sm sm:py-section">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="section-label">{t('pricing.label')}</p>
          <h2 className="mt-6 text-4xl leading-[1.1] tracking-tight text-foreground sm:text-5xl">
            {t('pricing.title')}
          </h2>
        </div>

        <div className="rounded-none border border-border bg-background p-8 shadow-surface sm:p-10">
          {promo && (
            <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-sm text-primary-foreground">
              <Tag aria-hidden="true" className="h-4 w-4" />
              {t('pricing.promo.badge')}
            </p>
          )}
          <p className="flex flex-wrap items-baseline gap-3">
            <span className="text-6xl tracking-tight text-brand sm:text-7xl">
              {promo ? t('pricing.promo.amount') : t('pricing.amount')}
            </span>
            {promo && (
              <span className="text-2xl text-muted-foreground line-through">
                {t('pricing.promo.listAmount')}
              </span>
            )}
            <span className="text-lg text-muted-foreground">{t('pricing.period')}</span>
          </p>
          {promo && <p className="mt-4 text-base text-muted-foreground">{t('pricing.promo.note')}</p>}

          <ul className="mt-8 space-y-3 border-t border-border pt-8">
            {perks.map((perk) => (
              <li key={perk} className="flex items-center gap-3 text-base text-foreground">
                <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-brand" />
                {perk}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
