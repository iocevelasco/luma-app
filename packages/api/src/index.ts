import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createProxyMiddleware } from 'http-proxy-middleware';
import {
  CORS_CONFIG,
  LIVE_CONFIG,
  NEXUSBOT_CONFIG,
  SERVER_CONFIG,
  isDevelopment,
  isProduction,
  validateConfig,
} from './config/app.config.js';
import { connectDatabase, isDatabaseConnected } from './config/database.js';
import { startBcvRateRefresh } from './services/bcv.service.js';
import { liveHub } from './services/live-hub.service.js';
import { compressionFilter } from './middleware/compression-filter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { normalizeErrors } from './middleware/normalizeErrors.js';
import { CACHE_REVALIDATE, setSpaCacheHeaders } from './middleware/spaCache.js';
import { authRouter } from './routes/auth.js';
import { calendarRouter } from './routes/calendar.js';
import { configRouter } from './routes/config.js';
import { organizationRouter } from './routes/organization.js';
import { feedbackRouter } from './routes/feedback.js';
import { notificationRouter } from './routes/notification.js';
import { projectRouter } from './routes/project.js';
import { subscriptionRouter } from './routes/subscription.js';
import { adminRouter } from './routes/admin.js';
import { publicRouter } from './routes/public.js';
import { legalRouter } from './routes/legal.js';
import { chatRouter } from './routes/chat.js';
import { stripeWebhook } from './controllers/stripe.controller.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Antes de crear la app: es preferible no arrancar a arrancar mal configurado.
validateConfig();

const app = express();
const PORT = SERVER_CONFIG.PORT;

// Detrás de un proxy (Traefik en Coolify) hace falta para que el rate limiting
// vea la IP real del cliente y no la del proxy. Confiamos SÓLO en el primero de
// la cadena: confiar en todos permitiría falsear la IP con un X-Forwarded-For.
app.set('trust proxy', 1);

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // requests sin Origin (curl, server-to-server)

  // En desarrollo, cualquier puerto de la máquina local. `127.0.0.1` entra
  // además de `localhost`: no son intercambiables para el navegador —son
  // orígenes distintos— y varias herramientas (Playwright, algunos proxies)
  // usan la IP. Sin esto el preflight sale 403 sin `Allow-Credentials` y el
  // browser reporta un error de CORS que parece un bug de la app.
  if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(origin)) {
    return true;
  }

  // Whitelist: ALLOWED_ORIGINS (env) + FRONTEND_URL, que siempre entra.
  // La barra final se normaliza porque el navegador nunca la manda en Origin.
  const allowedOrigins = [...CORS_CONFIG.ALLOWED_ORIGINS, SERVER_CONFIG.FRONTEND_URL]
    .filter(Boolean)
    .map((o) => o.replace(/\/$/, ''));

  return allowedOrigins.includes(origin.replace(/\/$/, ''));
}

/**
 * Headers que el navegador puede mandar. Una sola lista, a propósito.
 *
 * El handler de preflight de abajo corta con `return res.sendStatus(200)` antes
 * de que corra `cors()`, así que agregar un header sólo en `cors()` no tiene
 * ningún efecto: el navegador sigue bloqueando el request y el servidor ni se
 * entera. Con una constante compartida ese desfasaje no puede ocurrir.
 */
const ALLOWED_HEADERS = ['Content-Type', 'Authorization', 'Idempotency-Key'];
const ALLOWED_HEADERS_HEADER = ALLOWED_HEADERS.join(', ');

app.options('*', (req, res) => {
  const origin = req.headers.origin;

  res.header('Access-Control-Allow-Origin', origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.header('Access-Control-Allow-Headers', ALLOWED_HEADERS_HEADER);

  if (isOriginAllowed(origin)) {
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Max-Age', '86400');
    return res.sendStatus(200);
  }

  if (isDevelopment) {
    console.warn(`⚠️  [CORS] Preflight rechazado desde: ${origin}`);
  }
  return res.status(403).json({ error: 'CORS: Origin not allowed' });
});

// www → apex (301), sólo en producción.
if (isProduction) {
  app.use((req, res, next) => {
    const host = req.headers.host ?? '';
    if (host.startsWith('www.')) {
      return res.redirect(301, `https://${host.replace(/^www\./, '')}${req.url}`);
    }
    next();
  });
}

/** Origen de NexusBot, si está configurado. El stream de mensajes sale del navegador. */
function nexusbotOrigin(): string | null {
  const raw = NEXUSBOT_CONFIG.API_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

const chatOrigin = nexusbotOrigin();

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    // Google (el permiso de Drive, el Picker) abre un popup que tiene que poder
    // devolverle el resultado a esta ventana. Con el `same-origin` por defecto
    // de helmet el popup queda aislado y nunca contesta.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    // Google comprueba el origen y la restricción por dominio de las claves con
    // el `Referer`. Con el `no-referrer` por defecto no llega; así viaja sólo el
    // origen hacia afuera, nunca la ruta.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            // Stripe: Stripe.js y el checkout embebido de la suscripción.
            // NexusBot ya no carga ningún script: el chat es un componente de la
            // SPA y sólo necesita `connectSrc` para el stream de mensajes.
            // Google Drive (ADR-005 §4): el permiso (`gsi/client`) y el Picker
            // (`apis.google.com`). Rutas exactas: un host de Google entero en
            // `script-src` es una vía conocida para saltarse la CSP.
            scriptSrc: [
              "'self'",
              'https://www.google.com',
              'https://www.gstatic.com',
              'https://js.stripe.com',
              'https://accounts.google.com/gsi/client',
              'https://apis.google.com/js/api.js',
              'https://apis.google.com/_/scs/',
              // Maps JavaScript (ADR-005 §2): el cargador y sus módulos.
              'https://maps.googleapis.com/',
              // Google Analytics 4 (`shared/analytics/ga.ts`): sólo gtag.js.
              'https://www.googletagmanager.com/gtag/js',
            ],
            // El botón de Google (ADR-005 §1) trae su hoja de estilos.
            styleSrc: [
              "'self'",
              "'unsafe-inline'",
              'https://fonts.googleapis.com',
              'https://accounts.google.com/gsi/style',
            ],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: [
              "'self'",
              'data:',
              'blob:',
              'https://www.google.com',
              'https://www.gstatic.com',
              'https://*.stripe.com',
              // Logos y atribución que dibuja Maps JavaScript.
              'https://maps.gstatic.com',
              'https://maps.googleapis.com',
              // Google Analytics 4: el píxel de respaldo de las mediciones.
              'https://*.google-analytics.com',
              'https://*.googletagmanager.com',
            ],
            frameSrc: [
              "'self'",
              'https://www.google.com',
              'https://www.gstatic.com',
              'https://js.stripe.com',
              'https://hooks.stripe.com',
              'https://checkout.stripe.com',
              'https://accounts.google.com/gsi/',
              'https://docs.google.com',
              'https://drive.google.com',
            ],
            connectSrc: [
              "'self'",
              'https://www.google.com',
              'https://www.gstatic.com',
              'https://api.stripe.com',
              'https://checkout.stripe.com',
              // Bajar y subir archivos de Drive desde el navegador.
              'https://accounts.google.com/gsi/',
              'https://www.googleapis.com',
              'https://content.googleapis.com',
              // Escribir las celdas de una lista guardada como Google Sheet.
              'https://sheets.googleapis.com',
              // Autocompletar la dirección de la obra: el SDK de Maps habla con
              // Places (New) y con su propio host.
              'https://places.googleapis.com',
              'https://maps.googleapis.com',
              // Google Analytics 4: adónde manda gtag.js cada medición.
              'https://*.google-analytics.com',
              'https://*.analytics.google.com',
              'https://*.googletagmanager.com',
              ...(chatOrigin ? [chatOrigin] : []),
            ],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
          },
        }
      : false,
  }),
);

// El stream de tiempo real no se comprime: `compression` retiene los bytes hasta
// llenar un buffer, y un aviso de dos líneas llegaría tarde o nunca.
app.use(compression({ filter: compressionFilter }));

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      console.warn(`⚠️  [CORS] Origen bloqueado: ${origin}`);
      if (!isProduction) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ALLOWED_HEADERS,
    maxAge: 86400,
    preflightContinue: false,
    optionsSuccessStatus: 200,
  }),
);

// El webhook de Stripe ANTES de `express.json()`: la firma es sobre el cuerpo
// crudo, y una vez parseado ya no hay forma de reconstruirlo byte por byte.
app.post('/api/billing/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), stripeWebhook);

// El default (100kb) alcanza para casi todo, pero el import de presupuesto
// manda hasta 2000 filas de planilla como JSON — eso solo ya pasa los 100kb.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: isDatabaseConnected() ? 'connected' : 'disconnected',
  });
});

// Antes de las rutas: envuelve `res.json` para que toda respuesta de error
// salga con `code`, incluidas las que los controllers arman a mano.
app.use(normalizeErrors);

app.use('/api/auth', authRouter);
app.use('/api/projects', projectRouter);
app.use('/api/organizations', organizationRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/subscription', subscriptionRouter);
app.use('/api/admin', adminRouter);
app.use('/api/public', publicRouter);
app.use('/api/legal', legalRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/config', configRouter);
app.use('/api/chat', chatRouter);

if (isProduction) {
  // Proxy /home/* → la landing, un servicio aparte en la red interna de Docker.
  // Express saca el prefijo /home antes de pasar al middleware, así que el
  // pathRewrite lo repone: '' → '/home', '/assets/x' → '/home/assets/x'.
  app.use(
    '/home',
    createProxyMiddleware({
      target: SERVER_CONFIG.LANDING_URL,
      changeOrigin: true,
      pathRewrite: { '^': '/home' },
    }),
  );

  // `/legal/terminos`, `/legal/privacidad` y `/legal/baja-servicio` son de la
  // misma landing. Express saca el prefijo y el rewrite lo repone.
  app.use(
    '/legal',
    createProxyMiddleware({
      target: SERVER_CONFIG.LANDING_URL,
      changeOrigin: true,
      pathRewrite: { '^': '/legal' },
    }),
  );

  // Archivos para rastreadores y asistentes de IA. Viven en la landing
  // (`packages/landing/public`, `llms.txt` lo genera su prerender) y tienen que
  // estar en la raíz del dominio. Montado sin path: la URL llega entera.
  app.use(
    createProxyMiddleware({
      target: SERVER_CONFIG.LANDING_URL,
      changeOrigin: true,
      pathFilter: ['/robots.txt', '/sitemap.xml', '/llms.txt'],
    }),
  );

  app.get('/', (_req, res) => res.redirect(301, '/home'));

  // El `public/` puede quedar en distintos lugares según desde dónde se arranque.
  const possiblePublicPaths = [
    join(__dirname, 'public'),
    join(__dirname, '..', 'public'),
    join(process.cwd(), 'public'),
    join(process.cwd(), 'packages', 'api', 'public'),
  ];

  const publicPath = possiblePublicPaths.find((candidate) => {
    try {
      return existsSync(candidate);
    } catch {
      return false;
    }
  });

  if (publicPath) {
    // El `setHeaders` es la mitad servidor del aviso de nueva versión: ver
    // middleware/spaCache.ts.
    app.use('/app', express.static(publicPath, { setHeaders: setSpaCacheHeaders }));
    console.log(`📦 Sirviendo estáticos desde: ${publicPath}`);

    app.get('/app/*', (_req, res, next) => {
      const indexPath = join(publicPath, 'index.html');
      if (existsSync(indexPath)) {
        res.sendFile(indexPath, { headers: { 'Cache-Control': CACHE_REVALIDATE } });
      } else {
        next();
      }
    });

    app.get('/login', (_req, res) => res.redirect(301, '/app/login'));

    /**
     * Rutas de React Router pedidas en la raíz.
     *
     * En producción el SPA se compila con `base: '/app/'` y el router usa ese
     * `basename`, así que una URL como `/reset-password` queda FUERA de su
     * alcance: servirle el index.html devuelve 200, carga el bundle y no
     * renderiza nada. Página en blanco, sin error en consola ni en el servidor.
     *
     * Por eso redirige al punto de montaje real, que sale de APP_URL —la misma
     * fuente que usa `appUrl()` para armar los enlaces de los mails—, así un
     * enlace viejo con el path equivocado sigue funcionando.
     *
     * `/home` queda afuera a propósito: lo atiende el proxy a la landing.
     */
    const rootSpaRoutes = [
      '/register',
      '/check-email',
      '/verify-email',
      '/activate',
      '/forgot-password',
      '/reset-password',
      '/confirm-email-change',
      '/admin',
    ];

    let spaMount = '';
    try {
      spaMount = new URL(SERVER_CONFIG.APP_URL).pathname.replace(/\/$/, '');
    } catch {
      spaMount = '';
    }

    for (const route of rootSpaRoutes) {
      app.get([route, `${route}/*`], (req, res, next) => {
        if (spaMount) {
          return res.redirect(302, `${spaMount}${req.originalUrl}`);
        }
        const indexPath = join(publicPath, 'index.html');
        if (existsSync(indexPath)) {
          res.sendFile(indexPath, { headers: { 'Cache-Control': CACHE_REVALIDATE } });
        } else {
          next();
        }
      });
    }
  } else {
    console.warn('⚠️  No se encontró el directorio public/. La SPA no se va a servir.');
  }
}

// Siempre al final: si va antes, los errores de los handlers de abajo no pasan por acá.
app.use(errorHandler);

async function startServer() {
  // Escuchar primero y conectar a Mongo después: si la base tarda o está caída,
  // el health check tiene que responder igual para que el proxy no mate el
  // contenedor antes de que Mongo levante.
  app.listen(PORT, SERVER_CONFIG.HOST, () => {
    console.log(`🚀 Servidor en http://${SERVER_CONFIG.HOST}:${PORT}`);
    console.log(`📊 Health check: http://${SERVER_CONFIG.HOST}:${PORT}/health`);
  });

  const connected = await connectDatabase();
  if (!connected) {
    console.warn('⚠️  El servidor arrancó sin conexión a MongoDB.');
  }
  // Con o sin base todavía: cuando Mongo conecte, lee el BCV y guarda la tasa.
  startBcvRateRefresh();

  // Sin esto los límites de `LIVE_CONFIG` no se pueden calibrar: es la única
  // forma de ver cuántas conexiones en vivo hay abiertas.
  setInterval(() => {
    const { connections, users, projects } = liveHub.stats();
    if (connections > 0) {
      console.log(`📡 [LIVE] ${connections} conexiones · ${users} personas · ${projects} obras`);
    }
  }, LIVE_CONFIG.STATS_LOG_MS).unref();
}

// Cada deploy corta las conexiones en vivo. Avisarles (`bye`) deja que la SPA
// reconecte enseguida en vez de esperar a que el watchdog note el silencio.
function shutdown(signal: string) {
  console.log(`${signal} recibido, cerrando...`);
  liveHub.closeAll('shutdown');
  // Margen para que el `bye` salga del socket antes de matar el proceso.
  setTimeout(() => process.exit(0), 250);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startServer();
