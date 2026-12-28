/**
 * Guarda cada mail de Luma como `.html`, con datos de ejemplo, para revisar
 * el diseño en el navegador sin mandar nada.
 *
 *   pnpm --filter @luma/api email:preview          → packages/api/email-previews/
 *   EMAIL_PREVIEW_DIR=/tmp/mails pnpm --filter @luma/api email:preview
 *
 * No toca la base ni Resend.
 */
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

process.env.EMAIL_PREVIEW_DIR = resolve(process.env.EMAIL_PREVIEW_DIR ?? 'email-previews');

const { EmailService, sendCampaignEmail } = await import('../services/email.service.js');

const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

await EmailService.sendEmailVerificationEmail('ana@ejemplo.com', 'token-de-ejemplo', 'Ana Pérez');
await EmailService.sendAccountActivationEmail('beto@ejemplo.com', 'token-de-ejemplo', 'Beto', {
  inviterName: 'Ana Pérez',
  projectName: 'Casa Pérez — Remodelación cocina',
  role: 'supervisor',
});
await EmailService.sendPasswordResetEmail('ana@ejemplo.com', 'token-de-ejemplo');
await EmailService.sendEmailChangeConfirmationEmail('ana.nueva@ejemplo.com', 'token-de-ejemplo', 'Ana Pérez');
await EmailService.sendGoogleLinkChanged({ to: 'ana@ejemplo.com', name: 'Ana Pérez', googleEmail: 'ana@gmail.com', linked: true });
await EmailService.sendGoogleLinkChanged({ to: 'ana@ejemplo.com', name: 'Ana Pérez', googleEmail: 'ana@gmail.com', linked: false });
await EmailService.sendGoogleLinkChanged({ to: 'ana@gmail.com', name: 'Ana Pérez', googleEmail: 'ana@gmail.com', linked: true, passwordRemoved: true });
await EmailService.sendProjectInvitation({
  to: 'carla@ejemplo.com',
  name: 'Carla',
  inviterName: 'Ana Pérez',
  projectName: 'Casa Pérez — Remodelación cocina',
  projectId: '000000000000000000000001',
  role: 'cliente',
});
await EmailService.sendTeamInvitation({
  to: 'dario@ejemplo.com',
  name: 'Darío',
  inviterName: 'Ana Pérez',
  organizationName: 'Estudio Pérez',
  staffRole: 'contador',
});
const link = '/admin/proyectos/000000000000000000000001/hitos';
await EmailService.sendProjectNotification({
  to: 'ana@ejemplo.com',
  name: 'Ana',
  type: 'actividad_en_revision',
  projectName: 'Casa Pérez — Remodelación cocina',
  subjectName: 'Instalación eléctrica de la cocina',
  link: '/admin/proyectos/000000000000000000000001/actividades',
});
await EmailService.sendProjectNotification({
  to: 'ana@ejemplo.com',
  name: 'Ana',
  type: 'eventualidad',
  projectName: 'Casa Pérez — Remodelación cocina',
  subjectName: 'Fisura en la losa del baño',
  link,
});
await EmailService.sendProjectNotification({
  to: 'carla@ejemplo.com',
  name: 'Carla',
  type: 'hito',
  projectName: 'Casa Pérez — Remodelación cocina',
  subjectName: 'Terminamos la demolición',
  link,
});
await EmailService.sendSubscriptionPaymentReceipt('ana@ejemplo.com', 'Ana', {
  number: 'LUMA-A7B8C9D0',
  organization: 'Estudio Pérez',
  plan: 'Pro',
  method: 'Binance (USDT)',
  periodStart: inDays(0),
  periodEnd: inDays(30),
  paidAt: inDays(0),
  lines: [
    { label: 'Plan Pro', value: '$39.00' },
    { label: '7 × obra extra a $8.00', value: '$56.00' },
  ],
  total: '$95.00',
  paidAmount: '95 USDT',
});
await EmailService.sendSubscriptionPaymentRejected('ana@ejemplo.com', 'Ana', 'La referencia no aparece en el banco.');
await EmailService.sendSubscriptionPaymentToReview('admin@ejemplo.com', {
  organization: 'Estudio Pérez',
  owner: 'Ana Pérez',
  amount: 'Bs 34.391,20',
  totalUsd: 'USD 39',
  mismatch: false,
});
await EmailService.sendTrialEnding('ana@ejemplo.com', 'Ana', 3, inDays(3));
await EmailService.sendTrialExtended('ana@ejemplo.com', 'Ana', 15, inDays(22), false);
await EmailService.sendTrialExtended('ana@ejemplo.com', 'Ana', 20, inDays(20), true);
await EmailService.sendPaidPlanEnding('ana@ejemplo.com', 'Ana', 2, inDays(2));
await EmailService.sendPaidPlanEnding('ana@ejemplo.com', 'Ana', 0, inDays(0));
await EmailService.sendPaidSubscriptionLapsed('ana@ejemplo.com', 'Ana');
await EmailService.sendAccountClosed('ana@ejemplo.com', 'Ana', inDays(90));
await EmailService.sendSubscriptionExpired('ana@ejemplo.com', 'Ana');
await EmailService.sendCardPaymentFailed('ana@ejemplo.com', 'Ana');

console.log(`\n✅ Listo: abrí los .html de ${process.env.EMAIL_PREVIEW_DIR}`);
await sendCampaignEmail({
  to: 'ana@ejemplo.com',
  name: 'Ana',
  title: 'Novedades de Luma',
  body: 'Ya puedes registrar tus gastos con foto.\n\nPruébalo desde la obra y cuéntanos qué te parece.',
  imageUrl: null,
  unsubscribeUrl: 'https://luma.app/api/public/unsubscribe?u=1&s=firma',
});
// La campaña de lanzamiento, con archivo propio: por `sendCampaignEmail` pisaría el de arriba.
const { renderPreview } = await import('./lib/comeback-email.js');
const { loadLaunchPromo } = await import('./lib/launch-promo-email.js');
const launchFile = join(process.env.EMAIL_PREVIEW_DIR, 'campana-lanzamiento.html');
writeFileSync(
  launchFile,
  renderPreview(loadLaunchPromo(), 'https://luma.app/api/public/unsubscribe?u=1&s=firma', 'Luma', true),
);
console.log(`👀 [EMAIL] campaña de lanzamiento → ${launchFile}`);
