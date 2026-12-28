import type { ReactNode } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PlanCode, SubscriptionOverview } from '@luma/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPrice, formatMoney } from '@/lib/format-money';
import { extraTierRanges, hasLiveCard } from '@/lib/subscription';
import { cn } from '@/lib/utils';

interface PlanCardProps {
  id: string;
  name: string;
  description: string;
  price: string;
  /** Con una promoción: el precio de lista, tachado al lado. */
  listPrice?: string;
  period: string;
  features: string[];
  /** La pestaña que asoma arriba de la tarjeta. */
  ribbon?: string;
  cta: string;
  onPress?: () => void;
  disabled?: boolean;
  primary?: boolean;
  /** En la app el cobro no se ofrece: la tarjeta queda sin botón de pago. */
  hideAction?: boolean;
}

function PlanCard({
  id,
  name,
  description,
  price,
  listPrice,
  period,
  features,
  ribbon,
  cta,
  onPress,
  disabled,
  primary,
  hideAction,
}: PlanCardProps) {
  return (
    <div className="relative flex flex-col pt-8">
      {ribbon && (
        <span className="absolute left-0 top-0 h-16 rounded-t-3xl bg-primary px-6 pt-2 text-sm text-primary-foreground">
          {ribbon}
        </span>
      )}
      <Card className="surface-dark relative h-full gap-0 px-6 py-6 shadow-overlay sm:gap-0 sm:py-6">
        <p className="text-lg text-foreground">{name}</p>
        <p className="mt-1 min-h-10 text-sm text-muted-foreground">{description}</p>

        <div className="mt-4 flex items-baseline gap-2 border-t border-border pt-4">
          <span className="whitespace-nowrap text-4xl tracking-tight text-foreground">{price}</span>
          {listPrice && (
            <span className="whitespace-nowrap text-base text-muted-foreground line-through">{listPrice}</span>
          )}
          <span className="whitespace-nowrap text-sm text-muted-foreground">{period}</span>
        </div>

        {!hideAction && (
          <Button
            className="mt-4 w-full"
            variant={primary ? 'default' : 'secondary'}
            onClick={onPress}
            disabled={disabled}
            data-testid={`plan-cta-${id}`}
          >
            {cta}
            {!disabled && <ArrowUpRight className="size-4" />}
          </Button>
        )}

        <ul className="mt-5 flex flex-col gap-2.5 text-sm text-foreground">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/**
 * Los planes, uno al lado del otro. Cuánto vale cada uno viene resuelto del
 * servidor; elegir uno abre el checkout con los medios de pago.
 */
export function PlanCards({
  subscription,
  upgrading,
  inReview,
  onChoose,
  onManageCard,
  managePending,
  payable = true,
}: {
  subscription: SubscriptionOverview;
  /** En el plan Gratis y sin un pago ya mandado. */
  upgrading: boolean;
  inReview: boolean;
  onChoose: (plan: PlanCode) => void;
  onManageCard: () => void;
  managePending: boolean;
  /** En la app se ven los planes, sin el botón que abre el cobro. */
  payable?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { offer } = subscription;
  const { config } = offer;
  const liveCard = hasLiveCard(subscription);
  const usd = (amount: number) => formatMoney(amount, 'USD', i18n.language);
  const price = (amount: number) => formatPrice(amount, i18n.language);
  const { discount } = offer;
  const promoFeature =
    discount && subscription.promo
      ? [t('subscription.plans.promoFeature', { count: discount.percentOff, months: subscription.promo.months })]
      : [];

  const paidCard = (code: PlanCode) => {
    const current = !upgrading && subscription.plan === code;
    const name = t(`subscription.plans.${code}.name`);
    const cta = upgrading
      ? t('subscription.plans.choose', { plan: name })
      : current
        ? t(liveCard ? 'subscription.pay.manageCard' : 'subscription.plans.renew')
        : t(code === 'unlimited' ? 'subscription.pay.switchUnlimited' : 'subscription.pay.switchPro');

    return {
      ribbon: current
        ? t('subscription.plans.current')
        : upgrading && code === 'pro'
          ? t('subscription.plans.recommended')
          : undefined,
      cta,
      primary: current || (upgrading && code === 'pro'),
      disabled: liveCard ? !current || managePending : inReview,
      onPress: () => (liveCard && current ? onManageCard() : onChoose(code)),
    };
  };

  const cards: ReactNode[] = [];

  if (subscription.status === 'prueba') {
    cards.push(
      <PlanCard
        key="free"
        id="free"
        name={t('subscription.plans.free.name')}
        description={t('subscription.plans.free.description')}
        price={price(0)}
        period={t('subscription.plans.free.period', { count: config.trialDays })}
        features={[
          t('subscription.plans.free.projects', { count: config.includedProjects }),
          t('subscription.plans.free.noCard'),
        ]}
        cta={t('subscription.plans.current')}
        disabled
        hideAction={!payable}
      />,
    );
  }

  cards.push(
    <PlanCard
      key="pro"
      id="pro"
      name={t('subscription.plans.pro.name')}
      description={t('subscription.plans.pro.description')}
      price={price(discount ? discount.baseUsd : config.basePriceUsd)}
      listPrice={discount ? price(config.basePriceUsd) : undefined}
      period={t('subscription.plans.perMonth')}
      features={[
        ...promoFeature,
        t('subscription.plans.pro.included', { count: config.includedProjects }),
        ...extraTierRanges(config).map((tier) =>
          tier.to === null
            ? t('subscription.upgrade.tierLast', { from: tier.from, price: usd(tier.unitUsd) })
            : t('subscription.upgrade.tier', { from: tier.from, to: tier.to, price: usd(tier.unitUsd) }),
        ),
      ]}
      {...paidCard('pro')}
      hideAction={!payable}
    />,
  );

  if (offer.unlimitedUsd !== null) {
    cards.push(
      <PlanCard
        key="unlimited"
        id="unlimited"
        name={t('subscription.plans.unlimited.name')}
        description={t('subscription.plans.unlimited.description')}
        price={price(discount?.unlimitedUsd ?? offer.unlimitedUsd)}
        listPrice={discount?.unlimitedUsd != null ? price(offer.unlimitedUsd) : undefined}
        period={t('subscription.plans.perMonth')}
        features={[
          ...promoFeature,
          t('subscription.plans.unlimited.projects'),
          t('subscription.plans.unlimited.noExtras'),
          t('subscription.plans.unlimited.fixed'),
        ]}
        {...paidCard('unlimited')}
        hideAction={!payable}
      />,
    );
  }

  return (
    <div className={cn('grid gap-4', cards.length === 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2')}>{cards}</div>
  );
}
