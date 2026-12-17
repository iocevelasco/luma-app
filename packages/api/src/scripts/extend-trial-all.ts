/**
 * Extiende la prueba de todas las cuentas y les manda UN correo con la noticia
 * y las novedades. Usa las mismas reglas que `trial:extend` (`extendTrial` en
 * `@luma/shared/billing`): a quien tiene algo pago, plan ilimitado o nunca
 * empezó la prueba se lo salta y lo informa.
 *
 *   --preview                  guarda el HTML de ejemplo y lo abre (sin base ni envío)
 *   --test-to a@b.com          manda el correo de ejemplo a esa casilla (sin base, no extiende nada)
 *   (sin flags)                simulacro: lista a quién extendería y a quién no
 *   --yes                      extiende y manda, una cuenta a la vez
 *   --days N                   días a regalar, 15 a 20 (por defecto 15)
 *   --exclude a@b.com,c@d.com  cuentas a las que NO se les avisa ni se les extiende
 *   --only a@b.com             sólo esa cuenta (con --yes, la extiende de verdad)
 *   --again                    también a quien ya recibió una extensión (por defecto se salta)
 *
 * En Coolify (contenedor `app`): node dist/scripts/extend-trial-all.js [flags]
 *
 * Orden de siempre: --preview → simulacro → --test-to → OK explícito → --yes.
 * Si se corta a la mitad, repetirlo es seguro: quien ya recibió su extensión se salta.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { TRIAL_EXTENSION_DAYS } from '@luma/shared';
import { DATABASE_CONFIG, EMAIL_CONFIG } from '../config/app.config.js';
import { Notification } from '../models/Notification.js';
import { Subscription } from '../models/Subscription.js';
import { User } from '../models/User.js';
import { sendCampaignEmail } from '../services/email.service.js';
import { renderEmailLayout } from '../services/email-layout.js';
import {
  applyTrialExtension,
  previewTrialExtension,
  type TrialExtensionPlan,
} from '../services/trial-extension.service.js';
import { unsubscribeUrl } from '../utils/unsubscribe.js';
import { buildExtensionMail, type ExtensionMail } from './lib/trial-extension-mail.js';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const YES = flag('--yes');
const AGAIN = flag('--again');
const DAYS = Number(value('--days') ?? TRIAL_EXTENSION_DAYS.min);
const ONLY = value('--only')?.trim().toLowerCase();
const EXCLUDED = new Set(
  (value('--exclude') ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

const PAUSE_MS = 600;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fmt = (date: Date) => date.toISOString().slice(0, 10);

/** Un correo de ejemplo para la vista previa y la prueba: no corresponde a ninguna cuenta. */
function sampleMail(): ExtensionMail {
  return buildExtensionMail({
    name: 'Ana Pérez',
    days: DAYS,
    trialEndsAt: new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000),
    wasExpired: false,
  });
}

const mailtoBaja = () =>
  `mailto:${/<([^>]+)>/.exec(EMAIL_CONFIG.FROM)?.[1] ?? EMAIL_CONFIG.FROM}?subject=Baja`;

async function sendMail(to: string, name: string, mail: ExtensionMail, unsubscribe: string) {
  return sendCampaignEmail({
    to,
    name,
    title: mail.subject,
    body: mail.text,
    bodyHtml: mail.bodyHtml,
    headerLogoUrl: mail.logoUrl,
    compact: true,
    imageUrl: null,
    unsubscribeUrl: unsubscribe,
  });
}

async function main() {
  if (!Number.isInteger(DAYS) || DAYS < TRIAL_EXTENSION_DAYS.min || DAYS > TRIAL_EXTENSION_DAYS.max) {
    console.error(`--days tiene que ser un entero entre ${TRIAL_EXTENSION_DAYS.min} y ${TRIAL_EXTENSION_DAYS.max}.`);
    process.exit(1);
  }

  if (flag('--preview')) {
    const mail = sampleMail();
    const html = renderEmailLayout({
      heading: mail.subject,
      preheader: mail.preheader,
      bodyHtml: mail.bodyHtml,
      headerLogoUrl: mail.logoUrl,
      compact: true,
      unsubscribeUrl: 'https://example.com/baja',
      appName: EMAIL_CONFIG.APP_NAME,
    });
    const dir = join(process.cwd(), 'email-previews');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'extend-trial-all.html');
    writeFileSync(file, html);
    console.log(`Vista previa: ${file}`);
    execFile('open', [file], () => undefined);
    return;
  }

  const testTo = value('--test-to')?.trim();
  if (testTo) {
    const ok = await sendMail(testTo, 'Ana Pérez', sampleMail(), mailtoBaja());
    console.log(`${ok ? 'OK ' : 'FALLÓ'} prueba a ${testTo} (datos de ejemplo, no se extendió nada)`);
    process.exit(ok ? 0 : 1);
  }

  await mongoose.connect(DATABASE_CONFIG.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  // Mismos filtros que la audiencia de campañas (campaign.service.ts).
  const owners = await Subscription.distinct('owner');
  const users = await User.find({
    _id: { $in: owners },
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

  const excluded = users.filter((u) => EXCLUDED.has(u.email.toLowerCase()));
  const candidates = users.filter(
    (u) => !EXCLUDED.has(u.email.toLowerCase()) && (!ONLY || u.email.toLowerCase() === ONLY),
  );
  console.log(`${users.length} cuenta(s) con prueba. Excluidas: ${excluded.length}. A revisar: ${candidates.length}.`);
  console.log(`Días a regalar: ${DAYS}${YES ? '' : '  (simulacro: no se cambia ni se manda nada)'}\n`);

  const skipped: string[] = [];
  const failed: string[] = [];
  let extended = 0;

  for (const user of candidates) {
    if (!AGAIN && (await Notification.exists({ user: user._id, type: 'trial_extended' }))) {
      skipped.push(`${user.email}: ya recibió una extensión`);
      continue;
    }
    const preview = await previewTrialExtension(user.email, DAYS);
    if (!preview.ok) {
      skipped.push(`${user.email}: ${preview.reason}`);
      continue;
    }
    const { plan } = preview;
    const line = `${plan.email} · ${fmt(plan.previousEnd)}${plan.wasExpired ? ' (vencida)' : ''} → ${fmt(plan.trialEndsAt)}`;
    if (!YES) {
      console.log(`• ${line}`);
      continue;
    }

    const mailer = (p: TrialExtensionPlan) =>
      sendMail(p.email, p.name, buildExtensionMail(p), unsubscribeUrl(p.userId));
    const result = await applyTrialExtension(plan, mailer);
    const ok = result.emailSent && result.notified;
    console.log(`${ok ? 'OK ' : 'ATENCIÓN'} ${line}${result.emailSent ? '' : ' · correo NO salió'}${result.notified ? '' : ' · aviso NO creado'}`);
    if (ok) extended += 1;
    else failed.push(plan.email);
    await pause(PAUSE_MS);
  }

  console.log(`\nExtendidas y avisadas: ${extended} · con problemas: ${failed.length} · saltadas: ${skipped.length}`);
  for (const s of skipped) console.log(`  – ${s}`);
  for (const f of failed) console.log(`  ! ${f}`);
  await mongoose.disconnect();
  if (failed.length) process.exit(1);
}

main().catch(async (error) => {
  console.error('❌ extend-trial-all:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
