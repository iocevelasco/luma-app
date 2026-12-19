import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Configuración de la aplicación.
 *
 * Todo lo que la app lee del entorno pasa por acá, y `validateConfig()` corre
 * ANTES de crear la app de Express: es preferible no arrancar a arrancar con un
 * JWT sin secreto y descubrirlo en el primer login de un usuario real.
 */

const NODE_ENV = process.env.NODE_ENV ?? 'development';

export const isProduction = NODE_ENV === 'production';
export const isDevelopment = !isProduction;
export const isTest = NODE_ENV === 'test';

export const SERVER_CONFIG = {
  /**
   * 6170 en desarrollo. **En producción NO manda este default**: el Dockerfile
   * fija `ENV PORT=8080` y Coolify mapea ese puerto, así que ahí sigue siendo
   * 8080 y cambiarlo acá no lo toca.
   *
   * El 6170 es local y deliberado: el 8081 lo usa Metro (Expo) y el 8080 de
   * esta máquina lo ocupa otro proyecto. Dos servidores en el mismo puerto
   * producen el peor error — uno contesta, así que no parece caído, pero es
   * el equivocado.
   */
  PORT: Number(process.env.PORT ?? 6170),
  HOST: process.env.HOST ?? '0.0.0.0',
  NODE_ENV,
  /** Origen del frontend, para CORS y para los redirects. */
  FRONTEND_URL: process.env.FRONTEND_URL ?? 'http://localhost:6173',
  /**
   * Raíz del SPA, **incluyendo el subpath**: en producción la SPA se monta en
   * `/app`, así que esto es `https://<DOMINIO>/app`. Los links de los mails se
   * arman sobre esta variable (`utils/app-url.ts`); si apunta al dominio pelado,
   * cada link de verificación cae en la landing.
   */
  APP_URL: process.env.APP_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:6173',
  /**
   * Dirección pública de la API, para lo que un mail tiene que poder abrir sin
   * sesión (la imagen de una campaña, la baja). En producción API y SPA
   * comparten dominio, así que por defecto es el origen de `APP_URL`.
   */
  PUBLIC_API_URL:
    process.env.PUBLIC_API_URL ??
    (process.env.NODE_ENV === 'production'
      ? new URL(process.env.APP_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:6173').origin
      : `http://localhost:${process.env.PORT ?? 6170}`),
  /** Hostname interno de la landing en la red de Docker. */
  LANDING_URL: process.env.LANDING_URL ?? 'http://landing:8080',
} as const;

export const CORS_CONFIG = {
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
} as const;

export const DATABASE_CONFIG = {
  MONGODB_URI: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/luma',
  DEBUG_DB_URI: process.env.DEBUG_DB_URI === 'true',
} as const;

function readPemFromDisk(filename: string): string | undefined {
  try {
    const filePath = path.resolve(process.cwd(), filename);
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : undefined;
  } catch {
    return undefined;
  }
}

export const JWT_CONFIG = {
  SECRET: process.env.JWT_SECRET,
  PRIVATE_KEY_PEM: process.env.JWT_PRIVATE_KEY_PEM ?? readPemFromDisk('private.pem'),
  PUBLIC_KEY_PEM: process.env.JWT_PUBLIC_KEY_PEM ?? readPemFromDisk('public.pem'),
  ACCESS_TTL: process.env.JWT_ACCESS_TTL ?? '7d',
  REFRESH_TTL: process.env.JWT_REFRESH_TTL ?? '90d',
} as const;

/** Si hay `JWT_SECRET` se firma con HS256; si no, con el par RS256. */
export const JWT_USE_HS256 = Boolean(JWT_CONFIG.SECRET);
export const JWT_USE_RS256 = !JWT_USE_HS256 && Boolean(JWT_CONFIG.PRIVATE_KEY_PEM);

export const RECAPTCHA_CONFIG = {
  SECRET_KEY: process.env.RECAPTCHA_SECRET_KEY,
  VERIFY_URL: 'https://www.google.com/recaptcha/api/siteverify',
  DEFAULT_THRESHOLD: 0.5,
  /** En desarrollo no hay site key válida: el verificador deja pasar. */
  ENABLED: isProduction && Boolean(process.env.RECAPTCHA_SECRET_KEY),
} as const;

/**
 * Medida temporal para pruebas con usuarios: con `REQUIRE_EMAIL_VERIFICATION=false`
 * el registro deja la cuenta ya verificada y no manda mail. Por defecto sigue
 * exigiéndose; hay que apagarlo a propósito.
 */
/**
 * Para probar: con la suscripción vencida, la cuenta sigue pudiendo escribir. El estado
 * sigue siendo `vencida` (el modal de renovar y la pantalla de Suscripción se ven igual),
 * sólo deja de recortar a lectura.
 *
 * - En desarrollo viene apagado (se trabaja con cuentas vencidas sin pagar).
 * - En `production` (que incluye la demo de `stage`) se apaga **sólo** con
 *   `SUBSCRIPTION_READ_ONLY=false` en el entorno. Nunca en el de producción real: ahí
 *   dejaría usar Luma sin pagar. Al arrancar se avisa en rojo.
 * - En `test` sigue en sólo lectura: los tests de la regla lo necesitan.
 */
export const SUBSCRIPTION_READ_ONLY =
  process.env.SUBSCRIPTION_READ_ONLY === undefined
    ? NODE_ENV !== 'development'
    : process.env.SUBSCRIPTION_READ_ONLY !== 'false';

export const REQUIRE_EMAIL_VERIFICATION = process.env.REQUIRE_EMAIL_VERIFICATION !== 'false';

export const EMAIL_CONFIG = {
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  FROM: process.env.EMAIL_FROM ?? 'onboarding@resend.dev',
  APP_NAME: process.env.APP_NAME ?? 'Luma',
  ENABLED: Boolean(process.env.RESEND_API_KEY),
} as const;

/**
 * Storage de archivos (evidencia fotográfica RF-04 y documentación de obra).
 * Lo provee el microservicio `media-service` por HTTP: esta app no habla S3 ni
 * conoce el bucket; sólo guarda el `id` que el servicio le devuelve. Sin URL o
 * API key el feature queda deshabilitado (`ENABLED: false`): no vale la pena
 * que la app entera no arranque por un storage que todavía nadie configuró.
 */
/**
 * Proyecto de Google Cloud (ADR-005). Todo lo de acá es **público**: llega a la
 * SPA por `GET /api/public/config`. La protección de las claves es la que se les
 * pone en la consola de Google (dominios y cuota), no el secreto.
 *
 * El login necesita sólo el client id; Drive, las tres. Sin lo suyo, cada uno
 * no se ofrece y la app sigue andando.
 */
const googleClientId = process.env.GOOGLE_GCP_CLIENT_ID?.trim() || undefined;
const googlePickerKey = process.env.GOOGLE_GCP_PICKER_API_KEY?.trim() || undefined;
const googleProjectNumber = process.env.GOOGLE_GCP_PROJECT_NUMBER?.trim() || undefined;
const googleMapsKey = process.env.GOOGLE_GCP_MAPS_BROWSER_KEY?.trim() || undefined;
export const GOOGLE_CONFIG = {
  CLIENT_ID: googleClientId,
  PICKER_API_KEY: googlePickerKey,
  PROJECT_NUMBER: googleProjectNumber,
  /** Clave de navegador de Maps (Places API New + Maps Embed). Sin ella, la dirección es texto libre. */
  MAPS_BROWSER_KEY: googleMapsKey,
  /** Entrar con Google sólo necesita el client id: el ID token no usa secreto. */
  LOGIN_ENABLED: Boolean(googleClientId),
  DRIVE_ENABLED: Boolean(googleClientId && googlePickerKey && googleProjectNumber),
} as const;

/** Qué le falta a Drive para ofrecerse, para el aviso de arranque. */
export function missingDriveEnv(): string[] {
  return [
    ['GOOGLE_GCP_CLIENT_ID', googleClientId],
    ['GOOGLE_GCP_PICKER_API_KEY', googlePickerKey],
    ['GOOGLE_GCP_PROJECT_NUMBER', googleProjectNumber],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name as string);
}

export const STORAGE_CONFIG = {
  /** Raíz del media-service, sin `/` final. Ej. `https://media.matflow.site`. */
  BASE_URL: process.env.MEDIA_SERVICE_URL?.replace(/\/+$/, ''),
  API_KEY: process.env.MEDIA_SERVICE_API_KEY,
  /** Segundos de vida de cada URL firmada de lectura (el servicio admite hasta 3600). */
  SIGNED_URL_TTL: Number(process.env.STORAGE_SIGNED_URL_TTL ?? 3600),
  ENABLED: Boolean(process.env.MEDIA_SERVICE_URL && process.env.MEDIA_SERVICE_API_KEY),
} as const;

/**
 * Tasa oficial del BCV para cobrar la suscripción en bolívares (ver
 * `services/bcv.service.ts`). Se lee de la home del BCV —no tiene API— con el
 * certificado verificado.
 */
export const BCV_CONFIG = {
  URL: process.env.BCV_URL ?? 'https://www.bcv.org.ve/',
  /** Cortar antes de que el request del usuario quede colgado. */
  TIMEOUT_MS: 20_000,
  /**
   * Pasado esto sin una lectura buena (ni una tasa cargada a mano), la tasa
   * queda marcada como vieja. El pago en Bs sigue usando la última guardada.
   */
  MAX_AGE_HOURS: 48,
} as const;

/**
 * Dónde se reciben los pagos de la suscripción en bolívares. Cada método se
 * ofrece sólo si tiene todos sus datos; sin ninguno, el pago en Bs no se
 * ofrece y la app sigue andando.
 */
const env = process.env;
export const BS_PAYMENT_CONFIG = {
  PAGO_MOVIL:
    env.PAGO_MOVIL_BANK && env.PAGO_MOVIL_PHONE && env.PAGO_MOVIL_ID
      ? { bank: env.PAGO_MOVIL_BANK, phone: env.PAGO_MOVIL_PHONE, id: env.PAGO_MOVIL_ID }
      : undefined,
  TRANSFERENCIA:
    env.TRANSFER_BANK && env.TRANSFER_ACCOUNT && env.TRANSFER_HOLDER && env.TRANSFER_ID
      ? {
          bank: env.TRANSFER_BANK,
          account: env.TRANSFER_ACCOUNT,
          holder: env.TRANSFER_HOLDER,
          id: env.TRANSFER_ID,
        }
      : undefined,
} as const;

/** Dónde se recibe el pago en USDT. Con el mismo criterio: sin los dos datos, no se ofrece. */
export const BINANCE_PAYMENT_CONFIG =
  env.BINANCE_PAY_ID && env.BINANCE_PAY_NAME
    ? { payId: env.BINANCE_PAY_ID, name: env.BINANCE_PAY_NAME }
    : undefined;

const PAGO_MOVIL_ENV = ['PAGO_MOVIL_BANK', 'PAGO_MOVIL_PHONE', 'PAGO_MOVIL_ID'];
const TRANSFER_ENV = ['TRANSFER_BANK', 'TRANSFER_ACCOUNT', 'TRANSFER_HOLDER', 'TRANSFER_ID'];

/** Qué variables le faltan a cada método de pago en Bs. Sólo nombres, para poder loguearlo. */
export function missingBolivaresEnv(source: Record<string, string | undefined> = process.env) {
  const missing = (names: string[]) => names.filter((name) => !source[name]);
  return { pagoMovil: missing(PAGO_MOVIL_ENV), transferencia: missing(TRANSFER_ENV) };
}

/**
 * Pago de la suscripción con tarjeta, en dólares (ver `services/stripe.service.ts`).
 * Sin `STRIPE_SECRET_KEY` el pago con tarjeta no se ofrece y la app sigue
 * andando, igual que el resto de las integraciones.
 *
 * Con `STRIPE_PUBLISHABLE_KEY` el formulario de Stripe Checkout se monta en
 * un modal de Luma (Embedded Checkout); sin ella, se va a la página de Stripe.
 * En los dos casos la tarjeta la carga la persona dentro de un iframe o una
 * página de Stripe: nunca pasa por nuestro servidor.
 */
const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
const secretKey = process.env.STRIPE_SECRET_KEY;
/**
 * El pago con tarjeta se ofrece sólo con la clave de producción (`sk_live_`).
 * Con la del sandbox (`sk_test_`) queda apagado, salvo `STRIPE_TEST_MODE=true`
 * para probar el flujo en local: así un entorno con la clave de prueba nunca
 * le muestra a un cliente real un pago que no cobra.
 */
const stripeTestMode = process.env.STRIPE_TEST_MODE === 'true';
const cardPaymentsEnabled = Boolean(secretKey && (secretKey.startsWith('sk_live_') || stripeTestMode));

if (secretKey && !cardPaymentsEnabled) {
  console.warn(
    'ℹ️  [Stripe] Clave de prueba sin STRIPE_TEST_MODE=true: el pago con tarjeta no se ofrece hasta tener la clave de producción.',
  );
}
/** `pk_test_` con `sk_test_`, `pk_live_` con `sk_live_`: mezclarlas da un modal que no carga. */
const sameStripeMode = (pk?: string, sk?: string) =>
  Boolean(pk && sk && pk.startsWith('pk_live_') === sk.startsWith('sk_live_'));

if (publishableKey && secretKey && !sameStripeMode(publishableKey, secretKey)) {
  console.warn(
    '⚠️  [Stripe] STRIPE_PUBLISHABLE_KEY y STRIPE_SECRET_KEY son de modos distintos (test/live): el pago con tarjeta usa la página de Stripe.',
  );
}

export const STRIPE_CONFIG = {
  SECRET_KEY: secretKey,
  /** Pública por diseño: va al navegador para montar el checkout embebido. */
  PUBLISHABLE_KEY: sameStripeMode(publishableKey, secretKey) ? publishableKey : undefined,
  WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  /**
   * Los precios se buscan por `lookup_key`, no por id: así sandbox y
   * producción usan el mismo código y nadie copia ids a mano. Los crea
   * `scripts/stripe-setup.ts`.
   */
  BASE_PRICE_LOOKUP_KEY: process.env.STRIPE_BASE_PRICE_LOOKUP_KEY ?? 'luma_base_monthly',
  EXTRA_PRICE_LOOKUP_KEY: process.env.STRIPE_EXTRA_PRICE_LOOKUP_KEY ?? 'luma_extra_project_monthly',
  /**
   * Código de impuesto del producto: "Software as a service (SaaS) - business
   * use". Stripe lo exige cuando la cuenta tiene Managed Payments (Stripe como
   * vendedor registrado, activado por defecto en cuentas nuevas) y lo usa
   * Stripe Tax si se activa. Luma es software para empresas, no consumidores.
   */
  PRODUCT_TAX_CODE: process.env.STRIPE_PRODUCT_TAX_CODE ?? 'txcd_10103001',
  ENABLED: cardPaymentsEnabled,
} as const;

/**
 * Consultor IA de obra: chat de sólo lectura sobre UNA obra puntual (ver
 * `services/project-advisor.service.ts`). Sin API key el feature queda
 * deshabilitado — no justifica que el resto de la app no arranque.
 */
export const ANTHROPIC_CONFIG = {
  API_KEY: process.env.ANTHROPIC_API_KEY,
  MODEL: 'claude-sonnet-5',
  ENABLED: Boolean(process.env.ANTHROPIC_API_KEY),
} as const;

/**
 * Chat de Nexusbot. La API crea la sesión: la clave no sale al navegador.
 * Sin URL, clave o proyecto el endpoint responde 503 y el resto sigue andando.
 */
export const NEXUSBOT_CONFIG = {
  API_URL: process.env.NEXUSBOT_API_URL?.replace(/\/+$/, ''),
  API_KEY: process.env.NEXUSBOT_API_KEY,
  /** Clave de administración de NexusBot (`X-Admin-Key`). No es la de las sesiones. */
  ADMIN_KEY: process.env.NEXUSBOT_ADMIN_KEY,
  PROJECT_ID: process.env.NEXUSBOT_PROJECT_ID,
  ENABLED: Boolean(
    process.env.NEXUSBOT_API_URL && process.env.NEXUSBOT_API_KEY && process.env.NEXUSBOT_PROJECT_ID,
  ),
} as const;

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * Tiempo real de obra (SSE, ver `services/live-hub.service.ts` y
 * `docs/adr/002-tiempo-real-por-obra.md`).
 *
 * Son límites de diseño, no medidos: arrancan conservadores y se ajustan con
 * lo que muestre `liveHub.stats()`. `LIVE_ENABLED=false` apaga el canal sin
 * redeploy de código (sí de entorno): la SPA cae al polling sola.
 *
 * El hub vive **en memoria de este proceso**. Con más de una réplica de la API
 * un cambio hecho en una no llegaría a los clientes de la otra: antes de
 * escalar, el `EventBus` pasa a Redis (ver el ADR).
 */
export const LIVE_CONFIG = {
  ENABLED: process.env.LIVE_ENABLED !== 'false',
  /** Tope de conexiones abiertas en todo el proceso. Pasado esto, 503 y la SPA hace polling. */
  MAX_CONNECTIONS: positiveInt(process.env.LIVE_MAX_CONNECTIONS, 500),
  /** Pestañas abiertas por persona. Al pasarse se cierra la más vieja, no la nueva. */
  MAX_CONNECTIONS_PER_USER: positiveInt(process.env.LIVE_MAX_CONNECTIONS_PER_USER, 4),
  /** Latido. Mantiene viva la conexión detrás del proxy y le dice al cliente que sigue ahí. */
  HEARTBEAT_MS: positiveInt(process.env.LIVE_HEARTBEAT_MS, 20_000),
  /**
   * Vida máxima de una conexión. El access token dura días y `isAuthenticated`
   * sólo verifica la firma: reconectar es lo que vuelve a mirar si la cuenta
   * sigue activa y si la persona sigue en la obra.
   */
  MAX_LIFETIME_MS: positiveInt(process.env.LIVE_MAX_LIFETIME_MS, 20 * 60 * 1000),
  /** Ventana en que se juntan los avisos de una ráfaga (una importación de 50 filas es un solo aviso). */
  COALESCE_MS: positiveInt(process.env.LIVE_COALESCE_MS, 150),
  /** Cada cuánto el proceso loguea cuántas conexiones en vivo tiene (sólo si hay alguna). */
  STATS_LOG_MS: positiveInt(process.env.LIVE_STATS_LOG_MS, 5 * 60 * 1000),
  /** Si el socket acumula más que esto sin vaciarse, el cliente es demasiado lento y se lo corta. */
  MAX_BUFFERED_BYTES: 64 * 1024,
} as const;

/**
 * Esquema del entorno. Las reglas que dependen de producción van en el refine:
 * en desarrollo se puede arrancar sin reCAPTCHA ni Resend, en producción no.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(6170),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI es obligatorio'),
    JWT_SECRET: z.string().min(16).optional(),
    JWT_PRIVATE_KEY_PEM: z.string().optional(),
    JWT_PUBLIC_KEY_PEM: z.string().optional(),
    APP_URL: z.string().url().optional(),
    FRONTEND_URL: z.string().url().optional(),
    RECAPTCHA_SECRET_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const hasHs256 = Boolean(env.JWT_SECRET);
    const hasRs256 = Boolean(JWT_CONFIG.PRIVATE_KEY_PEM && JWT_CONFIG.PUBLIC_KEY_PEM);

    if (!hasHs256 && !hasRs256) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message:
          'Falta la configuración de JWT: definí JWT_SECRET (HS256) o el par ' +
          'JWT_PRIVATE_KEY_PEM/JWT_PUBLIC_KEY_PEM (RS256).',
      });
    }

    if (env.NODE_ENV === 'production' && !env.RECAPTCHA_SECRET_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RECAPTCHA_SECRET_KEY'],
        message: 'RECAPTCHA_SECRET_KEY es obligatorio en producción.',
      });
    }
  });

export function validateConfig(): void {
  const result = envSchema.safeParse({
    NODE_ENV,
    PORT: process.env.PORT,
    MONGODB_URI: DATABASE_CONFIG.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_PRIVATE_KEY_PEM: JWT_CONFIG.PRIVATE_KEY_PEM,
    JWT_PUBLIC_KEY_PEM: JWT_CONFIG.PUBLIC_KEY_PEM,
    APP_URL: process.env.APP_URL,
    FRONTEND_URL: process.env.FRONTEND_URL,
    RECAPTCHA_SECRET_KEY: process.env.RECAPTCHA_SECRET_KEY,
  });

  if (!result.success) {
    console.error('❌ [CONFIG] Configuración inválida:');
    for (const issue of result.error.issues) {
      console.error(`   - ${issue.path.join('.') || '(raíz)'}: ${issue.message}`);
    }
    throw new Error('Configuración inválida. Revisa las variables de entorno.');
  }

  // Avisos que no justifican abortar: la app funciona, sólo que sin esa pieza.
  if (!EMAIL_CONFIG.ENABLED) {
    console.warn('⚠️  [CONFIG] Sin RESEND_API_KEY: los mails quedan deshabilitados.');
  }
  if (!STORAGE_CONFIG.ENABLED) {
    console.warn(
      '⚠️  [CONFIG] Sin MEDIA_SERVICE_URL/MEDIA_SERVICE_API_KEY: la evidencia fotográfica y la documentación quedan deshabilitadas.',
    );
  }
  if (!ANTHROPIC_CONFIG.ENABLED) {
    console.warn('⚠️  [CONFIG] Sin ANTHROPIC_API_KEY: el Consultor IA queda deshabilitado.');
  }
  if (!GOOGLE_CONFIG.LOGIN_ENABLED) {
    console.warn('⚠️  [CONFIG] Entrar con Google no se ofrece, falta: GOOGLE_GCP_CLIENT_ID.');
  }
  if (!GOOGLE_CONFIG.MAPS_BROWSER_KEY) {
    console.warn('⚠️  [CONFIG] Google Maps no se ofrece, falta: GOOGLE_GCP_MAPS_BROWSER_KEY.');
  }
  if (!GOOGLE_CONFIG.DRIVE_ENABLED) {
    console.warn(`⚠️  [CONFIG] Google Drive no se ofrece, falta: ${missingDriveEnv().join(', ')}.`);
  }
  // No aborta: tumbaría la app a quienes ya la usan. Pero sin esto nadie se entera de que no se puede cobrar.
  const bolivares = missingBolivaresEnv();
  if (bolivares.pagoMovil.length > 0) {
    console.warn(`⚠️  [CONFIG] Pago Móvil no se ofrece, falta: ${bolivares.pagoMovil.join(', ')}.`);
  }
  if (bolivares.transferencia.length > 0) {
    console.warn(`⚠️  [CONFIG] Transferencia no se ofrece, falta: ${bolivares.transferencia.join(', ')}.`);
  }
  if (!BINANCE_PAYMENT_CONFIG) {
    console.warn('⚠️  [CONFIG] Binance no se ofrece, falta: BINANCE_PAY_ID y/o BINANCE_PAY_NAME.');
  }
  if (
    !STRIPE_CONFIG.ENABLED &&
    !BINANCE_PAYMENT_CONFIG &&
    bolivares.pagoMovil.length > 0 &&
    bolivares.transferencia.length > 0
  ) {
    const report = isProduction ? console.error : console.warn;
    report('❌ [CONFIG] Ningún medio de pago activo: la suscripción no se puede pagar.');
  }
  if (!SUBSCRIPTION_READ_ONLY) {
    const report = isProduction ? console.error : console.warn;
    report('⚠️  [CONFIG] SUBSCRIPTION_READ_ONLY apagado: las cuentas vencidas pueden escribir. Sólo para local y stage.');
  }
  if (isProduction && !process.env.APP_URL) {
    console.warn('⚠️  [CONFIG] Sin APP_URL: los links de los mails pueden apuntar mal.');
  }
  if (!process.env.MOBILE_CLIENT_KEY) {
    console.warn(
      '⚠️  [CONFIG] Sin MOBILE_CLIENT_KEY: el login de la app móvil no puede saltar reCAPTCHA ni recibir el refresh token.',
    );
  }

  console.log(`✅ [CONFIG] Entorno ${NODE_ENV}, JWT ${JWT_USE_HS256 ? 'HS256' : 'RS256'}`);
}
