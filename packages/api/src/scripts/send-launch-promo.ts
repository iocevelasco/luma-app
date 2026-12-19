/**
 * Campaña de lanzamiento: 50% durante 12 meses para quien paga antes del 28 de
 * febrero (`LAUNCH_PROMO` en `@luma/shared`). A cada dueño le deja un aviso en
 * la app (`promo_offer`) y le manda el correo. Contenido en `launch-promo.json`.
 * Normas: `docs/MAIL-CAMPAING.md`.
 *
 *   tsx src/scripts/send-launch-promo.ts --preview                  # guarda el HTML y lo abre; sin base ni envío
 *   tsx src/scripts/send-launch-promo.ts --test-to a@b.com          # sólo el correo a esa casilla; sin base ni aviso
 *   tsx src/scripts/send-launch-promo.ts                            # simulacro: cuenta destinatarios
 *   tsx src/scripts/send-launch-promo.ts --only a@b.com --send      # una prueba (aviso + correo)
 *   tsx src/scripts/send-launch-promo.ts --only a@b.com,c@d.com --send  # sólo a esos (separados por coma)
 *   tsx src/scripts/send-launch-promo.ts --send                     # todos
 *
 * Quien ya recibió el aviso se saltea: correrlo dos veces no manda dos veces.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { LAUNCH_PROMO, promoSummary } from '@luma/shared';
import { DATABASE_CONFIG, EMAIL_CONFIG } from '../config/app.config.js';
import { Notification } from '../models/Notification.js';
import { Subscription } from '../models/Subscription.js';
import { User } from '../models/User.js';
import { loadFacts } from '../services/subscription.service.js';
import { sendCampaignEmail } from '../services/email.service.js';
import { unsubscribeUrl } from '../utils/unsubscribe.js';
import { buildBodyHtml, inlineAssets, loadContent, renderPreview } from './lib/comeback-email.js';

const CONTENT_FILE = 'launch-promo.json';
const args = process.argv.slice(2);
const SEND = args.includes('--send');
const PREVIEW = args.includes('--preview');
const testToIdx = args.indexOf('--test-to');
const TEST_TO = testToIdx >= 0 ? args[testToIdx + 1]?.trim() : undefined;
const onlyIdx = args.indexOf('--only');
/** `--only a@b.com,c@d.com`: sólo a esos correos, si están en la audiencia. */
const ONLY: Set<string> | undefined =
  onlyIdx >= 0
    ? new Set(
        (args[onlyIdx + 1] ?? '')
          .split(',')
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean),
      )
    : undefined;
if (ONLY && ONLY.size === 0) throw new Error('--only necesita al menos un correo (a@b.com,c@d.com).');

const PAUSE_MS = 600;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function preview(content: ReturnType<typeof loadContent>) {
  const dir = join(process.cwd(), 'email-previews');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'launch-promo.html');
  let html = renderPreview(content, 'https://example.com/baja', EMAIL_CONFIG.APP_NAME, true);
  // En la vista previa las imágenes salen del repo: la URL pública existe recién tras el deploy.
  for (const url of [content.logoUrl, content.app?.imageUrl]) {
    if (!url) continue;
    const local = new URL(`../../../web/public/brand/${url.split('/').pop()}`, import.meta.url).href;
    html = html.split(url).join(local);
  }
  writeFileSync(file, html);
  console.log(`Vista previa: ${file}`);
  execFile('open', [file], () => undefined);
}

function textBodyOf(content: ReturnType<typeof loadContent>): string {
  return [
    content.intro,
    ...content.features.map((f) => `- ${f.title}: ${f.body}`),
    content.outro,
    content.cta.url,
  ].join('\n\n');
}

function mailFor(content: ReturnType<typeof loadContent>) {
  const { content: inl, attachments } = inlineAssets(content);
  return {
    title: content.subject,
    body: textBodyOf(content),
    bodyHtml: buildBodyHtml(inl),
    headerLogoUrl: inl.logoUrl,
    attachments,
    compact: true,
    preheader: content.preheader,
    replyable: true,
    imageUrl: null,
  };
}

/** La prueba a quien envía: sin base, sin aviso en la app; la baja es responder. */
async function sendTest(content: ReturnType<typeof loadContent>, to: string) {
  const ok = await sendCampaignEmail({
    ...mailFor(content),
    to,
    name: 'Prueba',
    unsubscribeUrl: `mailto:${/<([^>]+)>/.exec(EMAIL_CONFIG.FROM)?.[1] ?? EMAIL_CONFIG.FROM}?subject=Baja`,
  });
  console.log(`${ok ? 'OK ' : 'FALLÓ'} prueba a ${to}`);
  process.exit(ok ? 0 : 1);
}

async function main() {
  const content = loadContent(CONTENT_FILE);
  if (PREVIEW) return preview(content);
  if (TEST_TO) return sendTest(content, TEST_TO);

  const now = new Date();
  if (now >= LAUNCH_PROMO.endsAt) throw new Error('La promoción ya terminó: no se manda.');

  await mongoose.connect(DATABASE_CONFIG.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  // Dueños con la promo disponible: deja afuera la cortesía de un admin y a
  // quien ya la tomó (para ellos "suscríbete y paga la mitad" no es cierto).
  const subscriptions = await Subscription.find().select('organization owner');
  const ownerIds = new Set<string>();
  for (const s of subscriptions) {
    const promo = promoSummary(await loadFacts(s.organization), now);
    if (promo && !promo.enrolled) ownerIds.add(String(s.owner));
  }

  // Mismos filtros que la audiencia de campañas (campaign.service.ts).
  const users = await User.find({
    _id: { $in: [...ownerIds] },
    account_status: 'active',
    enabled: true,
    email_verified: true,
    marketing_opt_out: { $ne: true },
    purgedAt: { $exists: false },
    email: { $not: /@luma\.test$/i },
  })
    .select('_id email name')
    .sort({ email: 1 })
    .lean();

  const candidates = ONLY ? users.filter((u) => ONLY.has(u.email.toLowerCase())) : users;
  if (ONLY) {
    // Un correo pedido que no está en la audiencia no se manda: se dice cuál y por qué.
    const found = new Set(candidates.map((u) => u.email.toLowerCase()));
    for (const email of ONLY) {
      if (!found.has(email)) {
        console.log(` ✗ ${email}: fuera de la audiencia (dueño con la promo disponible, correo confirmado, sin baja, no @luma.test)`);
      }
    }
  }
  console.log(`Asunto: ${content.subject}`);
  console.log(`${candidates.length} dueño(s) con la promo disponible${SEND ? '' : ' (simulacro, no se envía)'}`);
  if (!SEND) {
    if (ONLY) for (const u of candidates) console.log(` - ${u.email}`);
    await mongoose.disconnect();
    return;
  }

  const mail = mailFor(content);

  let sent = 0;
  let skipped = 0;
  const failed: string[] = [];
  for (const user of candidates) {
    if (await Notification.exists({ user: user._id, type: 'promo_offer' })) {
      skipped += 1;
      continue;
    }
    let notified = false;
    try {
      await Notification.create({
        user: user._id,
        type: 'promo_offer',
        subjectName: String(LAUNCH_PROMO.percentOff),
        link: '/admin/settings/subscription',
      });
      notified = true;
    } catch (error) {
      console.error(`❌ aviso a ${user.email}:`, error);
    }
    const ok = await sendCampaignEmail({
      ...mail,
      to: user.email,
      name: user.name,
      unsubscribeUrl: unsubscribeUrl(String(user._id)),
    });
    if (ok && notified) sent += 1;
    else failed.push(`${user.email}${ok ? '' : ' · correo NO salió'}${notified ? '' : ' · aviso NO creado'}`);
    await pause(PAUSE_MS);
  }

  console.log(`Enviados ${sent} · ya avisados ${skipped} · con problemas ${failed.length}`);
  for (const f of failed) console.log(`  ! ${f}`);
  await mongoose.disconnect();
  if (failed.length) process.exit(1);
}

main().catch(async (error) => {
  console.error('❌ send-launch-promo:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
