/**
 * Regala días de prueba a una cuenta y se lo avisa por correo y en la campana.
 *
 *   pnpm --filter @luma/api trial:extend ana@x.com 15          # sólo muestra
 *   pnpm --filter @luma/api trial:extend ana@x.com 15 --yes    # extiende y avisa
 *
 * En Coolify (contenedor `app`): node dist/scripts/extend-trial.js <email> <días> [--yes]
 *
 * Los días van de `TRIAL_EXTENSION_DAYS.min` a `.max` (15 a 20). Se suman a
 * lo que le quede de prueba, o desde hoy si ya venció. No se extiende a quien
 * tiene algo pago, un pago en revisión, plan ilimitado o nunca empezó la
 * prueba: ver `extendTrial` en `@luma/shared/billing`.
 */
import mongoose from 'mongoose';
import { TRIAL_EXTENSION_DAYS } from '@luma/shared';
import { DATABASE_CONFIG } from '../config/app.config.js';
import {
  applyTrialExtension,
  previewTrialExtension,
  type TrialExtensionFailure,
} from '../services/trial-extension.service.js';

const REASONS: Record<TrialExtensionFailure, string> = {
  invalid_days: `los días tienen que ser un entero entre ${TRIAL_EXTENSION_DAYS.min} y ${TRIAL_EXTENSION_DAYS.max}`,
  user_not_found: 'no existe una cuenta con ese correo',
  inactive_account: 'la cuenta está dada de baja',
  no_subscription: 'no es dueña de ninguna Empresa con prueba (nunca creó una obra)',
  several_subscriptions: 'es dueña de más de una Empresa; extendé a mano la que corresponda',
  not_started: 'su prueba nunca empezó',
  unlimited: 'tiene el plan ilimitado',
  paid: 'tiene un plan pago, una tarjeta activa o un pago en revisión',
};

const fmt = (date: Date) => date.toISOString().slice(0, 10);

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes('--yes');
  const [email, daysArg] = args.filter((a) => !a.startsWith('--'));
  const days = Number(daysArg);
  if (!email || !daysArg) {
    console.error('Uso: trial:extend <email> <días> [--yes]');
    process.exit(1);
  }

  await mongoose.connect(DATABASE_CONFIG.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  const preview = await previewTrialExtension(email, days);
  if (!preview.ok) {
    console.log(`⛔ No se extiende ${email}: ${REASONS[preview.reason]}.`);
    await mongoose.disconnect();
    process.exit(1);
  }

  const { plan } = preview;
  console.log(`\n• ${plan.email} (${plan.name}) · Empresa ${plan.organizationId}`);
  console.log(
    `  Prueba: ${fmt(plan.previousEnd)}${plan.wasExpired ? ' (vencida)' : ''} → ${fmt(plan.trialEndsAt)} (+${plan.days} días)`,
  );

  if (!confirm) {
    console.log('\nSimulación: no se cambió nada ni se avisó. Repetí con --yes para extender.');
    await mongoose.disconnect();
    return;
  }

  const result = await applyTrialExtension(plan);
  console.log(`\n✅ Prueba extendida hasta ${fmt(plan.trialEndsAt)}.`);
  console.log(`  Correo: ${result.emailSent ? 'enviado' : '⚠️  NO salió (ver log)'}`);
  console.log(`  Aviso en la campana: ${result.notified ? 'creado' : '⚠️  NO se creó (ver log)'}`);

  await mongoose.disconnect();
  if (!result.emailSent || !result.notified) process.exit(1);
}

main().catch(async (error) => {
  console.error('❌ extend-trial:', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
