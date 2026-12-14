import type { i18n as I18n } from 'i18next';
import { CONTACT_EMAIL, WHATSAPP_NUMBER } from './app-url';
import { landingHref, type LegalRoute } from './paths';
import { TEAM } from './team';

/**
 * SEO de la landing: **la única fuente** de title, description, canonical,
 * Open Graph y JSON-LD de cada URL. `entry-server.tsx` lo llama por ruta y
 * `scripts/prerender.mjs` lo escribe en el HTML estático; el `index.html` sólo
 * trae los mismos campos como plantilla (el prerender falla si falta uno).
 *
 * Los textos salen de i18n (`es`): la página que ve la persona y el JSON-LD
 * dicen lo mismo. Lo que se repite a mano y hay que actualizar junto:
 * - Precios de `OFFERS` ↔ `pricing.*` (y `PLAN` de `@luma/shared/billing`).
 * - `SITE_URL` ↔ el dominio de producción.
 * - `public/sitemap.xml` ↔ `PAGES` (el prerender falla si falta una URL).
 */

export const SITE_URL = 'https://luma-app.site';
export const BRAND = 'Luma';

/** Imagen social de 1200×630 en `public/` (se sirve bajo `/home`). */
const OG_IMAGE = {
  url: `${SITE_URL}/home/og-image.jpg`,
  type: 'image/jpeg',
  width: 1200,
  height: 630,
};

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.erdesarrollo.luma';

const ORG_ID = `${SITE_URL}/#organizacion`;
const APP_ID = `${SITE_URL}/#app`;
const SITE_ID = `${SITE_URL}/#sitio`;

/** Mismos números que `pricing.*`. Si cambia el precio, cambia en los dos. */
const OFFERS = [
  { name: 'Prueba gratis de 30 días', price: '0', description: 'Hasta 3 obras, sin tarjeta.' },
  { name: 'Pro', price: '39', description: '3 obras incluidas; obras extra desde $4 por mes.' },
  { name: 'Ilimitado', price: '149', description: 'Sin tope de obras.' },
];

export type PageRoute = 'home' | LegalRoute;

/** Todas las URLs con HTML propio, en el orden del sitemap. */
export const PAGES: PageRoute[] = ['home', 'terminos', 'privacidad', 'baja-servicio'];

export interface PageMeta {
  path: string;
  url: string;
  title: string;
  description: string;
  image: string;
  imageType: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  jsonLd: Record<string, unknown>;
}

const LEGAL_KEY: Record<LegalRoute, string> = {
  terminos: 'legal.terms',
  privacidad: 'legal.privacy',
  'baja-servicio': 'legal.cancellation',
};

/** Recorta en el último espacio antes del límite: una description no corta palabras. */
function clip(text: string, max = 160): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

function organization(i18n: I18n) {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: i18n.t('brand'),
    alternateName: BRAND,
    url: `${SITE_URL}/home`,
    logo: `${SITE_URL}/home/apple-touch-icon.png`,
    image: OG_IMAGE.url,
    email: CONTACT_EMAIL,
    telephone: `+${WHATSAPP_NUMBER}`,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: CONTACT_EMAIL,
      telephone: `+${WHATSAPP_NUMBER}`,
      availableLanguage: ['es', 'pt'],
    },
    founder: TEAM.map((member) => ({
      '@type': 'Person',
      name: member.name,
      jobTitle: i18n.t(`team.members.${member.id}.role`),
      ...(member.linkedin ? { sameAs: [member.linkedin] } : {}),
    })),
    sameAs: [PLAY_STORE_URL],
  };
}

function application(i18n: I18n, description: string) {
  const features = i18n.t('features.items', { returnObjects: true }) as { title: string }[];
  return {
    '@type': 'SoftwareApplication',
    '@id': APP_ID,
    name: i18n.t('brand'),
    alternateName: BRAND,
    url: `${SITE_URL}/home`,
    description,
    image: OG_IMAGE.url,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: i18n.t('hero.label'),
    operatingSystem: 'Web, Android',
    installUrl: PLAY_STORE_URL,
    inLanguage: ['es', 'pt'],
    featureList: features.map((feature) => feature.title),
    publisher: { '@id': ORG_ID },
    offers: OFFERS.map((offer) => ({
      '@type': 'Offer',
      name: offer.name,
      description: offer.description,
      price: offer.price,
      priceCurrency: 'USD',
      url: `${SITE_URL}/home#pricing`,
    })),
  };
}

function faqPage(i18n: I18n) {
  const items = i18n.t('faq.items', { returnObjects: true }) as { q: string; a: string }[];
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/home#faq`,
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

function website(i18n: I18n) {
  return {
    '@type': 'WebSite',
    '@id': SITE_ID,
    url: `${SITE_URL}/home`,
    name: i18n.t('brand'),
    inLanguage: 'es',
    publisher: { '@id': ORG_ID },
  };
}

/** Title, description, Open Graph y JSON-LD de una URL, en castellano. */
export function pageMeta(route: PageRoute, i18n: I18n): PageMeta {
  const image = { ...OG_IMAGE, alt: i18n.t('seo.imageAlt') };

  if (route === 'home') {
    const description = i18n.t('seo.home.description');
    return {
      path: landingHref('home'),
      url: `${SITE_URL}${landingHref('home')}`,
      title: i18n.t('seo.home.title'),
      description,
      image: image.url,
      imageType: image.type,
      imageWidth: image.width,
      imageHeight: image.height,
      imageAlt: image.alt,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [organization(i18n), application(i18n, description), website(i18n), faqPage(i18n)],
      },
    };
  }

  const key = LEGAL_KEY[route];
  const name = i18n.t(`${key}.title`);
  const url = `${SITE_URL}${landingHref(route)}`;
  return {
    path: landingHref(route),
    url,
    title: `${name} | ${BRAND}`,
    description: clip(i18n.t(`${key}.intro`)),
    image: image.url,
    imageType: image.type,
    imageWidth: image.width,
    imageHeight: image.height,
    imageAlt: image.alt,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebPage',
          '@id': `${url}#pagina`,
          url,
          name,
          inLanguage: 'es',
          isPartOf: { '@id': SITE_ID },
          publisher: { '@id': ORG_ID },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: i18n.t('brand'), item: `${SITE_URL}/home` },
            { '@type': 'ListItem', position: 2, name, item: url },
          ],
        },
      ],
    },
  };
}
