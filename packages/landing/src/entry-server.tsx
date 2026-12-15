import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import i18n from './i18n/config';
import App from './App';
import { PAGES, pageMeta, type PageMeta, type PageRoute } from './lib/seo';

export interface PrerenderedPage {
  route: PageRoute;
  html: string;
  meta: PageMeta;
}

/**
 * Lo que usa `scripts/prerender.mjs`: el HTML y la meta de cada URL, en
 * castellano. Bots y personas reciben el mismo contenido; el cliente lo hidrata
 * (`main.tsx`).
 */
export async function prerenderPages(): Promise<PrerenderedPage[]> {
  await i18n.changeLanguage('es');
  return PAGES.map((route) => ({
    route,
    html: renderToString(
      <StrictMode>
        <App route={route} />
      </StrictMode>,
    ),
    meta: pageMeta(route, i18n),
  }));
}

/** Datos de `llms.txt`, desde los mismos textos que muestra la página. */
export function llmsContent() {
  const t = i18n.t.bind(i18n);
  const list = <T,>(key: string) => t(key, { returnObjects: true }) as T[];
  return {
    brand: t('brand'),
    description: t('seo.home.description'),
    hero: { title: t('hero.title'), byline: t('hero.byline'), subtitle: t('hero.subtitle') },
    features: list<{ title: string; body: string }>('features.items'),
    roles: list<{ name: string; does: string; never: string }>('roles.items'),
    steps: list<{ title: string; body: string }>('how.steps'),
    pricing: list<string>('pricing.perks'),
    security: list<{ title: string; body: string }>('security.items'),
    faq: list<{ q: string; a: string }>('faq.items'),
  };
}
