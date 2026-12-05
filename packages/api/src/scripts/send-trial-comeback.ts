/**
 * Correo para que vuelvan las cuentas en período de prueba, con las novedades.
 * Reutiliza `sendCampaignEmail` (plantilla única, enlace de baja,
 * List-Unsubscribe) y la misma exclusión de la audiencia de campañas.
 * El contenido vive en `trial-comeback.json`.
 *
 *   tsx src/scripts/send-trial-comeback.ts --preview                 # guarda el HTML y lo abre; sin base ni envío
 *   tsx src/scripts/send-trial-comeback.ts                           # simulacro: cuenta destinatarios
 *   tsx src/scripts/send-trial-comeback.ts --only a@b.com --send     # una prueba
 *   tsx src/scripts/send-trial-comeback.ts --send                    # todas
 */
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { subscriptionState } from '@luma/shared';
import { DATABASE_CONFIG, EMAIL_CONFIG } from '../config/app.config.js';
import { Subscription } from '../models/Subscription.js';
import { User } from '../models/User.js';
import { loadFacts } from '../services/subscription.service.js';
import { sendCampaignEmail } from '../services/email.service.js';
import { unsubscribeUrl } from '../utils/unsubscribe.js';
import { buildBodyHtml, inlineAssets, loadContent, renderPreview } from './lib/comeback-email.js';

const args = process.argv.slice(2);
const SEND = args.includes('--send');
const PREVIEW = args.includes('--preview');
const listIdx = args.indexOf('--list');
const LIST = listIdx >= 0 ? args[listIdx + 1] : undefined;
const onlyIdx = args.indexOf('--only');
const ONLY = onlyIdx >= 0 ? args[onlyIdx + 1]?.toLowerCase() : undefined;

const BATCH_SIZE = 5;
const PAUSE_MS = 600;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const content = loadContent();

  if (PREVIEW) {
    const dir = join(process.cwd(), 'email-previews');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'trial-comeback.html');
    let html = renderPreview(content, 'https://example.com/baja', EMAIL_CONFIG.APP_NAME);
    // En la vista previa el logo sale del repo: la URL pública existe recién tras el deploy.
    const localLogo = new URL('../../../web/public/brand/luma-logo-email.png', import.meta.url).href;
    if (content.logoUrl) html = html.split(content.logoUrl).join(localLogo);
    const appImage = content.app?.imageUrl;
    if (appImage) {
      const localImage = new URL(`../../../web/public/brand/${appImage.split('/').pop()}`, import.meta.url).href;
      html = html.split(appImage).join(localImage);
    }
    writeFileSync(file, html);
    console.log(`Vista previa: ${file}`);
    execFile('open', [file], () => undefined);
    return;
  }

  if (LIST) return runFromList(content);

  const textBody = [content.intro, ...content.features.map((f) => `- ${f.title}: ${f.body}`), content.outro, content.cta.url].join('\n\n');

  await mongoose.connect(DATABASE_CONFIG.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  const subscriptions = await Subscription.find().select('organization owner');
  const ownerIds = new Set<string>();
  const now = new Date();
  for (const s of subscriptions) {
    const facts = await loadFacts(s.organization);
    if (subscriptionState(facts, now).status === 'prueba') ownerIds.add(String(s.owner));
  }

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
    .lean();

  const recipients = ONLY ? users.filter((u) => u.email.toLowerCase() === ONLY) : users;
  console.log(`Asunto: ${content.subject}`);
  console.log(`${recipients.length} destinatario(s) en prueba${SEND ? '' : ' (simulacro, no se envía)'}`);
  if (!SEND) {
    if (ONLY) for (const u of recipients) console.log(` - ${u.email}`);
  } else {
    const { content: inl, attachments } = inlineAssets(content);
    const bodyHtml = buildBodyHtml(inl);
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const batch = recipients.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map((u) =>
          sendCampaignEmail({
            to: u.email,
            name: u.name,
            title: content.subject,
            body: textBody,
            bodyHtml,
            headerLogoUrl: inl.logoUrl, attachments, compact: true,
            imageUrl: null,
            unsubscribeUrl: unsubscribeUrl(String(u._id)),
          }),
        ),
      );
      for (const ok of results) {
        if (ok) sent += 1;
        else failed += 1;
      }
      if (i + BATCH_SIZE < recipients.length) await pause(PAUSE_MS);
    }
    console.log(`Enviados ${sent} · fallidos ${failed}`);
  }
  await mongoose.disconnect();
}

/**
 * Sin base: destinatarios de un CSV (nombre,email,estado,enviar). No hay ids, así
 * que no hay enlace de baja por persona ni se puede mirar `marketing_opt_out`:
 * la baja es responder el correo y quien arma el CSV es quien filtra.
 */
async function runFromList(content: ReturnType<typeof loadContent>) {
  const rows = readFileSync(LIST as string, 'utf8')
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, email, , enviar] = line.split(',');
      return { name: name ?? '', email: (email ?? '').trim(), enviar: (enviar ?? '').trim().toLowerCase() === 'si' };
    });
  const recipients = ONLY ? rows.filter((r) => r.email.toLowerCase() === ONLY) : rows.filter((r) => r.enviar);
  console.log(`Asunto: ${content.subject}`);
  console.log(`${recipients.length} destinatario(s) del listado${SEND ? '' : ' (simulacro, no se envía)'}`);
  if (!SEND) return;

  const textBody = [content.intro, ...content.features.map((f) => `- ${f.title}: ${f.body}`), content.outro, content.cta.url].join('\n\n');
  const { content: inl, attachments } = inlineAssets(content);
  const bodyHtml = buildBodyHtml(inl);
  const unsub = `mailto:${/<([^>]+)>/.exec(EMAIL_CONFIG.FROM)?.[1] ?? EMAIL_CONFIG.FROM}?subject=Baja`;
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((r) =>
        sendCampaignEmail({ to: r.email, name: r.name, title: content.subject, body: textBody, bodyHtml, headerLogoUrl: inl.logoUrl, attachments, compact: true, imageUrl: null, unsubscribeUrl: unsub }),
      ),
    );
    results.forEach((ok, j) => {
      console.log(`${ok ? 'OK ' : 'FALLÓ'} ${batch[j]?.email}`);
      if (ok) sent += 1;
      else failed += 1;
    });
    if (i + BATCH_SIZE < recipients.length) await pause(PAUSE_MS);
  }
  console.log(`Enviados ${sent} · fallidos ${failed}`);
}

main().catch(async (error) => {
  console.error('❌ send-trial-comeback:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
