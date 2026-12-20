import { existsSync, readFileSync } from 'node:fs';
import type { CampaignEmail } from '../../services/email.service.js';
import { escapeHtml, renderEmailLayout } from '../../services/email-layout.js';

export interface ComebackContent {
  subject: string;
  preheader: string;
  intro: string;
  features: { title: string; body: string }[];
  outro: string;
  cta: { label: string; url: string };
  logoUrl?: string;
  app?: { title: string; text: string; playUrl: string; imageUrl?: string; imageAlt?: string };
}

/** El contenido de una campaña, en `src/scripts/<file>`. */
export function loadContent(file = 'trial-comeback.json'): ComebackContent {
  const raw = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  if (raw.includes('TODO')) throw new Error(`${file} tiene TODO: complétalo antes de enviar.`);
  return JSON.parse(raw) as ComebackContent;
}

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const GREEN = '#00d992';
const INK = '#101010';

/** Una tarjeta por novedad: número en verde de marca, título y texto. Tablas, sin CSS moderno. */
function featureCard(index: number, f: { title: string; body: string }): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 0 0 16px;">
    <tr>
      <td width="44" valign="top" style="padding: 0;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td align="center" valign="middle" width="30" height="30" style="width: 30px; height: 30px; background: ${GREEN}; border-radius: 10px; font-family: ${FONT}; font-size: 14px; font-weight: 700; color: ${INK};">${index}</td>
        </tr></table>
      </td>
      <td valign="top" style="padding: 0 0 0 4px; font-family: ${FONT};">
        <div style="font-size: 16px; font-weight: 700; color: ${INK}; margin: 0 0 4px;">${escapeHtml(f.title)}</div>
        <div style="font-size: 14px; line-height: 1.55; color: #52525b;">${escapeHtml(f.body)}</div>
      </td>
    </tr>
  </table>`;
}

/** Badge oficial de Google Play (imagen servida por Google, no se modifica). */
const PLAY_BADGE = 'https://play.google.com/intl/en_us/badges/static/images/badges/es-419_badge_web_generic.png';

function appBlock(app: NonNullable<ComebackContent['app']>): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 24px 0 8px; background: ${INK}; border-radius: 14px;">
    <tr><td style="padding: 16px; font-family: ${FONT};">
      <div style="font-size: 16px; font-weight: 700; color: #ffffff; margin: 0 0 6px;">${escapeHtml(app.title)}</div>
      <div style="font-size: 14px; line-height: 1.55; color: #d4d4d8; margin: 0 0 14px;">${escapeHtml(app.text)}</div>
      <a href="${escapeHtml(app.playUrl)}"><img src="${PLAY_BADGE}" alt="Disponible en Google Play" height="48" style="display: block; height: 48px; width: auto; border: 0;"></a>
    </td></tr>
  </table>${
    app.imageUrl
      ? `<img src="${escapeHtml(app.imageUrl)}" alt="${escapeHtml(app.imageAlt ?? '')}" width="536" style="display: block; width: 100%; max-width: 536px; height: auto; border: 0; border-radius: 14px; margin: 12px 0 0;">`
      : ''
  }`;
}

/** Botón centrado (la plantilla alinea el suyo a la izquierda y lo usan todos los correos). */
function ctaButton(cta: ComebackContent['cta']): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin: 24px auto 8px;">
    <tr><td align="center" style="border-radius: 999px; background: ${GREEN};">
      <a href="${escapeHtml(cta.url)}" style="display: inline-block; padding: 14px 32px; font-family: ${FONT}; font-size: 15px; font-weight: 600; color: ${INK}; text-decoration: none; border-radius: 999px;">${escapeHtml(cta.label)}</a>
    </td></tr>
  </table>`;
}

export function buildBodyHtml(c: ComebackContent): string {
  return `<p>${escapeHtml(c.intro)}</p>
    <div style="margin: 24px 0 8px;">${c.features.map((f, i) => featureCard(i + 1, f)).join('')}</div>
    ${c.app ? appBlock(c.app) : ''}
    <p style="margin: 16px 0 8px;">${escapeHtml(c.outro)}</p>
    ${ctaButton(c.cta)}`;
}

export function renderPreview(
  c: ComebackContent,
  unsubscribeUrl: string,
  appName: string,
  replyable = false,
): string {
  return renderEmailLayout({
    replyable,
    heading: c.subject,
    preheader: c.preheader,
    bodyHtml: buildBodyHtml(c),
    headerLogoUrl: c.logoUrl,
    compact: true,
    unsubscribeUrl,
    appName,
  });
}

/**
 * Las imágenes viajan dentro del correo (`cid:`), así no dependen de que la web
 * las sirva. El archivo sale de `packages/web/public/brand/`, el mismo que usa
 * la URL pública cuando está desplegada.
 */
/**
 * Dónde está una imagen de `brand/`. En el repo, en `packages/web/public/brand/`;
 * en la imagen de producción la web compilada vive en `packages/api/public/`
 * (Dockerfile) y el script corre desde `dist/scripts/lib/`.
 */
function brandAsset(file: string): URL {
  const candidates = [
    new URL(`../../../public/brand/${file}`, import.meta.url),
    new URL(`../../../../web/public/brand/${file}`, import.meta.url),
  ];
  const found = candidates.find((url) => existsSync(url));
  if (!found) throw new Error(`No encontramos la imagen ${file} en public/brand.`);
  return found;
}

export function inlineAssets(c: ComebackContent): {
  content: ComebackContent;
  attachments: NonNullable<CampaignEmail['attachments']>;
} {
  const attachments: NonNullable<CampaignEmail['attachments']> = [];
  const inline = (url: string | undefined, cid: string, type: string): string | undefined => {
    if (!url) return url;
    const file = url.split('/').pop() as string;
    const data = readFileSync(brandAsset(file));
    attachments.push({ filename: file, content: data.toString('base64'), content_id: cid, content_type: type });
    return `cid:${cid}`;
  };
  const content: ComebackContent = {
    ...c,
    logoUrl: inline(c.logoUrl, 'luma-logo', 'image/png'),
    app: c.app ? { ...c.app, imageUrl: inline(c.app.imageUrl, 'luma-app', 'image/jpeg') } : c.app,
  };
  return { content, attachments };
}
