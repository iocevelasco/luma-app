import type { TrialExtensionPlan } from '../../services/trial-extension.service.js';
import { buildBodyHtml, type ComebackContent } from './comeback-email.js';

/**
 * Correo de la extensión masiva de la prueba (`trial:extend-all`): avisa los días
 * regalados y suma las novedades. El texto vive acá, no en un JSON, porque en
 * producción corre el build compilado y `tsc` no copia JSON.
 *
 * Normas en `docs/MAIL-CAMPAING.md`: castellano venezolano con tuteo, sólo
 * novedades ya en producción, nada que sea falso para parte de la lista.
 * Las imágenes salen de la web (`/app/brand/`), públicas desde que se desplegó.
 */
const BRAND = 'https://luma-app.site/app/brand';

export const EXTENSION_NEWS: Pick<ComebackContent, 'features' | 'outro' | 'cta' | 'logoUrl' | 'app'> = {
  features: [
    {
      title: 'Soporte por WhatsApp',
      body: 'Si tienes una duda mientras trabajas, escríbenos por WhatsApp desde el inicio de sesión o desde el menú de la app.',
    },
    {
      title: 'Entra con Google',
      body: 'Usa tu cuenta de Gmail y olvídate de otra contraseña.',
    },
    {
      title: 'Una app más cómoda en el celular',
      body: 'El inicio de sesión cabe en la pantalla y puedes recuperar tu contraseña sin salir de la app.',
    },
  ],
  outro: 'Si tienes dudas, escríbenos a hola@luma-app.site y te ayudamos.',
  cta: { label: 'Entrar a Luma', url: 'https://luma-app.site/app/login' },
  logoUrl: `${BRAND}/luma-logo-email.png`,
  app: {
    title: 'Luma también es app',
    text: 'Descárgala en tu Android o instálala desde el navegador y lleva la obra contigo.',
    playUrl: 'https://play.google.com/store/apps/details?id=com.erdesarrollo.luma',
    imageUrl: `${BRAND}/obra-cliente-celular-email.jpg`,
    imageAlt: 'Celular mostrando la presentación de una obra para el cliente en Luma',
  },
};

/** "19 de diciembre de 2026", en la hora de Caracas. */
const longDate = (date: Date) =>
  new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'America/Caracas' }).format(date);

export type ExtensionMailPlan = Pick<TrialExtensionPlan, 'name' | 'days' | 'trialEndsAt' | 'wasExpired'>;

export interface ExtensionMail {
  subject: string;
  preheader: string;
  bodyHtml: string;
  text: string;
  logoUrl?: string;
}

export function buildExtensionMail(plan: ExtensionMailPlan): ExtensionMail {
  const first = plan.name.trim().split(/\s+/)[0] ?? '';
  const date = longDate(plan.trialEndsAt);
  const back = plan.wasExpired
    ? 'Tus obras vuelven a estar habilitadas para editar desde ahora.'
    : 'Se suman a los días que te quedaban.';
  const intro = `${first ? `Hola ${first}, ` : ''}te extendimos la prueba ${plan.days} días: tu plan Gratis ahora termina el ${date}. ${back} Aprovéchalos con lo nuevo que hemos sumado:`;
  const content: ComebackContent = {
    ...EXTENSION_NEWS,
    subject: `Te regalamos ${plan.days} días más de Luma`,
    preheader: `Tu prueba ahora termina el ${date}. Y hay novedades.`,
    intro,
  };
  const text = [
    intro,
    ...content.features.map((f) => `- ${f.title}: ${f.body}`),
    content.outro,
    content.cta.url,
  ].join('\n\n');
  return {
    subject: content.subject,
    preheader: content.preheader,
    bodyHtml: buildBodyHtml(content),
    text,
    logoUrl: content.logoUrl,
  };
}
