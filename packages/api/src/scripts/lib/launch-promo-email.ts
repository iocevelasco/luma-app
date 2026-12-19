import type { CampaignEmail } from '../../services/email.service.js';
import { buildBodyHtml, inlineAssets, loadContent, type ComebackContent } from './comeback-email.js';

/** El contenido de la campaña de lanzamiento (`src/scripts/launch-promo.json`). */
export function loadLaunchPromo(): ComebackContent {
  return loadContent('launch-promo.json');
}

/**
 * El correo de la campaña de lanzamiento, sin destinatario. Lo usan el envío
 * (`send-launch-promo.ts`) y la vista previa de todos los correos (`email-preview.ts`).
 */
export function launchPromoMail(
  content: ComebackContent = loadLaunchPromo(),
): Omit<CampaignEmail, 'to' | 'name' | 'unsubscribeUrl'> {
  const { content: inl, attachments } = inlineAssets(content);
  return {
    title: content.subject,
    body: [
      content.intro,
      ...content.features.map((f) => `- ${f.title}: ${f.body}`),
      content.outro,
      content.cta.url,
    ].join('\n\n'),
    bodyHtml: buildBodyHtml(inl),
    headerLogoUrl: inl.logoUrl,
    attachments,
    compact: true,
    preheader: content.preheader,
    // El cuerpo invita a escribir a hola@: el pie no dice "no respondas".
    replyable: true,
    imageUrl: null,
  };
}
