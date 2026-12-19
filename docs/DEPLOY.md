# Deploy — Coolify sobre VPS

Guía operativa del despliegue. Tres recursos, una sola puerta a internet.

## Topología

```
Traefik (:443, lo pone Coolify)
  └── app :8080 (Express)   /api/*   API
                            /app/*   SPA, servida como estático desde packages/api/public
                            /home/*  → proxy por la red interna de Docker
                               └── landing :8080 (nginx, SIN dominio público)
      mongo :27017 (sin puerto público)
```

`packages/web` y `packages/shared` **no son servicios**: se compilan dentro de la
imagen de `app` —la SPA termina en `packages/api/public`— y desaparecen.

La landing no tiene dominio a propósito. Sólo la alcanza el proxy de la API por
la red interna, así que hay un único certificado, un único origen y ningún CORS
entre la app y su propia página pública.

## Recursos en Coolify

| Recurso | Build Pack | Base Directory | Dockerfile | Expone | Dominio |
|---|---|---|---|---|---|
| `app` | Dockerfile | `/` | `/Dockerfile` | 8080 | `https://<DOMINIO>` · Health Check `/health` |
| `luma-landing` | Dockerfile | `/` | `/packages/landing/Dockerfile` | 8080 | **vacío** · network alias `luma-landing` |
| `mongo` | recurso "MongoDB 8" | — | — | 27017 | sin puerto público · alias `mongo` |

**Base Directory es `/` también para la landing.** Su Dockerfile se construye desde
la raíz del repo porque necesita el `pnpm-lock.yaml` y todos los `package.json` del
workspace: con `--frozen-lockfile`, si falta uno, el build aborta con un
"lockfile not up to date" que no dice cuál falta.

URI de Mongo: `mongodb://<user>:<pass>@mongo:27017/<db>?authSource=admin`. El
nombre de la base no admite guiones en el formulario de Coolify.

## Ramas y entornos

Dos entornos, cada uno con sus propios recursos en Coolify (`app`, landing y
Mongo) y su propia rama. Coolify despliega solo al recibir un push en la rama
que tiene configurada cada recurso (Auto Deploy, por la GitHub App).

| Rama | Entorno | Cómo se llega |
|---|---|---|
| `stage` | demo | PR desde la rama de feature |
| `main` | producción | PR de `stage` a `main` |

```
feat/…  ──PR──▶  stage  ──PR──▶  main
                   │               │
                 demo          producción
```

- **Una feature sale de `main` y su PR apunta a `stage`.** Al mergear, la demo
  se despliega. Cuando lo que hay en la demo está bien, un PR de `stage` a
  `main` lo lleva a producción.
- **El PR de `stage` a `main` se mergea con merge commit, no con squash**: un
  squash deja a `stage` con commits que `main` no reconoce y el PR siguiente
  vuelve a mostrar todo.
- **Un arreglo urgente** va directo a `main` por PR y enseguida se trae a
  `stage` (PR de `main` a `stage`), para que la demo no quede atrás.
- En Coolify, los recursos de la demo (`app` y landing) tienen **Git Branch =
  `stage`** y Auto Deploy activado; los de producción, `main`. Cambiar la rama
  no despliega: hace falta un deploy o un push.
- Variables, base y dominio son de cada entorno. La demo nunca apunta a la
  base de producción (ver `docs/SUSCRIPCION.md` para sembrarla).
- CI corre en los PR y en cada push a `main` y a `stage`.

## Dos trampas operativas

1. **El network alias de `luma-landing` se fija ANTES del primer deploy.** Si no, Docker
   le da un hostname aleatorio, `LANDING_URL=http://luma-landing:8080` no resuelve y
   `/home` devuelve 502.
2. **Cambiar dominio, alias o variables de entorno exige redesplegar.** Todo eso se
   escribe como labels y env del contenedor en el momento de crearlo: editarlo en
   la UI no toca el contenedor que está corriendo.

## Variables de entorno — servicio `app`

| Variable | Rol | Si falta |
|---|---|---|
| `NODE_ENV`, `PORT`, `HOST` | las fija el Dockerfile | — |
| `MONGODB_URI` | conexión a Mongo | cae a `mongodb://localhost:27017/luma` |
| `JWT_SECRET` | HS256 | **la API no arranca** (alternativa: `JWT_PRIVATE_KEY_PEM` + `JWT_PUBLIC_KEY_PEM`) |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | opcionales | `7d` / `90d` |
| `RECAPTCHA_SECRET_KEY` | reCAPTCHA v3 | **la API no arranca en producción** |
| `SUBSCRIPTION_READ_ONLY` | `false` deja escribir a las cuentas vencidas (siguen viendo el aviso de renovar). Para probar en **stage**; en local lo pone `pnpm dev:api`. Sin la variable, sólo lectura (falla cerrado). **Nunca en producción**: se usaría Luma sin pagar | vencida = sólo lectura |
| `SKIP_RECAPTCHA` | `true` desactiva la verificación en el servidor | con la clave puesta y sin esto, **login y registro rechazan a todos**: ver la nota de abajo |
| `MOBILE_CLIENT_KEY` | la app nativa la manda en `X-Luma-Client-Key` para entrar sin reCAPTCHA y recibir el refresh token | aviso; el login de la app móvil no funciona, el de la web sigue igual |
| `FRONTEND_URL` | origen del front | `http://localhost:6173` |
| `APP_URL` | raíz del SPA **con subpath**: `https://<DOMINIO>/app` | cae a `FRONTEND_URL`; rompe los links de los mails y los redirects |
| `ALLOWED_ORIGINS` | whitelist de CORS, separada por comas | sólo entra `FRONTEND_URL` |
| `LANDING_URL` | `http://luma-landing:8080` | cae a `http://landing:8080` — **que en la red compartida de Coolify puede ser la landing de otra app** |
| `RESEND_API_KEY`, `EMAIL_FROM`, `APP_NAME` | mails (cómo configurar Resend y el dominio: `docs/CORREOS.md`) | aviso; los mails quedan deshabilitados |
| `MEDIA_SERVICE_URL`, `MEDIA_SERVICE_API_KEY` | storage de archivos (evidencia RF-04 y documentación de obra) vía el microservicio `media-service` (ej. `https://media.matflow.site`); la key se emite con `bucket key create luma` | aviso; subir archivos da 503, el resto de la app sigue |
| `GOOGLE_GCP_CLIENT_ID` | entrar y registrarse con Google (ADR-005 §1): client id del cliente OAuth web, con los orígenes de la app autorizados (en desarrollo, también los de stage). Público, sin secreto | aviso; login, registro y activación no muestran el botón de Google |
| `GOOGLE_GCP_MAPS_BROWSER_KEY` | dirección de la obra con Google Maps (ADR-005 §2): clave de navegador con Maps JavaScript API, Places API (New) y Maps Embed API, restringida por dominio (`https://<DOMINIO>/*`: la app manda sólo el origen como referrer) y por esas tres APIs, con cuota diaria. Sin secreto: la API la entrega sólo con sesión (`/api/config/integrations`), pero el registro es abierto y va en el iframe del mapa, así que **lo único que la protege es esa restricción y la cuota**. Sólo se cobra el autocompletado (10.000 gratis por mes) | aviso; la dirección es texto libre, sin mapa |
| `GOOGLE_GCP_CLIENT_ID`, `GOOGLE_GCP_PICKER_API_KEY`, `GOOGLE_GCP_PROJECT_NUMBER` | importar y exportar con Google Drive en Documentación, y guardar listas como Google Sheet (ADR-005 §4): client id del cliente OAuth web, clave de navegador con la Picker API (restringida por dominio y con cuota) y número del proyecto de Google Cloud. Públicas, sin secreto. Para las planillas, además, la **Google Sheets API** habilitada en el proyecto (no va en la clave: se usa el token de la persona) | aviso; Documentación no ofrece Drive |
| `STORAGE_SIGNED_URL_TTL` | opcional: vida de las URLs firmadas de lectura | `3600` segundos (máximo que admite el servicio) |
| `STRIPE_SECRET_KEY` | pago de la suscripción con tarjeta. **Sólo se ofrece con `sk_live_…`**: con una `sk_test_…` queda apagado | no se ofrece pago con tarjeta |
| `STRIPE_TEST_MODE` | `true` ofrece la tarjeta con una clave `sk_test_…` (sólo para probar en local, nunca en producción) | con `sk_test_` no se ofrece tarjeta |
| `STRIPE_PUBLISHABLE_KEY` | pago con tarjeta en un modal dentro de Luma (`pk_live_…` en producción, mismo modo que la secret) | el pago con tarjeta va a la página de Stripe |
| `STRIPE_WEBHOOK_SECRET` | firma del webhook `/api/billing/stripe/webhook` | el webhook responde 503 y los pagos con tarjeta no se reflejan |
| `PAGO_MOVIL_BANK`, `PAGO_MOVIL_PHONE`, `PAGO_MOVIL_ID` | dónde se recibe el Pago Móvil de la suscripción | ese método no se ofrece |
| `TRANSFER_BANK`, `TRANSFER_ACCOUNT`, `TRANSFER_HOLDER`, `TRANSFER_ID` | cuenta para transferencias en Bs | ese método no se ofrece; sin ninguno de los dos, no hay pago en Bs |
| `BCV_URL` | opcional: de dónde se lee la tasa | `https://www.bcv.org.ve/` |

> **reCAPTCHA hoy: el front no manda el token.** `executeRecaptcha`
> (`packages/web/src/lib/recaptcha.ts`) existe pero ninguna pantalla lo llama,
> y el servidor en producción exige `recaptchaToken` en login y registro.
> Mientras no se cablee, la única forma de que esos flujos funcionen en
> producción es `SKIP_RECAPTCHA=true`. Cablearlo
> requiere probar con las claves reales (`VITE_RECAPTCHA_SITE_KEY` como build
> arg) — por eso no se hizo a ciegas.

> **Mails: el remitente por defecto es de prueba.** Con `EMAIL_FROM` sin
> definir, Resend usa `onboarding@resend.dev`, que sólo entrega a la casilla
> del dueño de la cuenta de Resend. Para invitar a otras personas hace falta
> un dominio verificado en Resend y `EMAIL_FROM` con él. Si un mail no sale,
> la invitación lo avisa y entrega el enlace de activación para copiarlo.
> Una cuenta activada con ese enlace **funciona pero queda sin verificar**:
> quien lo tuvo en mano pudo elegir la contraseña, así que no prueba que la
> persona tenga la casilla. Hasta que recupere su contraseña por mail
> («Olvidé mi contraseña»), sólo quien tenía el enlace puede seguir sumándola
> a obras o Empresas (`activationLinkHeldBy` / `claimedViaLinkBy` en `User`).

Build args (las `VITE_*` se hornean en el bundle, no se leen en runtime):
`VITE_RECAPTCHA_SITE_KEY` en `app`, `VITE_APP_URL` en `landing`
(`https://<DOMINIO>/app`), y `VITE_GA_MEASUREMENT_ID` (`G-…`) **en las dos**,
con el mismo valor: landing y app comparten dominio, propiedad de Google
Analytics 4 y elección de cookies (`shared/analytics/ga.ts`). Sin ella no se
carga GA ni aparece el aviso de cookies. Marcala como *build variable* en
Coolify y redeployá: cambiarla sin rebuild no hace nada.

## Primer arranque

Con la base vacía no hay con qué entrar. El seed se corre **compilado**: la imagen
de producción no tiene `src/` ni `tsx`.

```bash
docker exec --env-file /tmp/admin.env -w /app/packages/api <container> \
  node dist/scripts/seed-admin.js
```

Donde `/tmp/admin.env` trae `ADMIN_EMAIL`, `ADMIN_PASSWORD` y opcionalmente
`ADMIN_NAME`. El script es idempotente: si el usuario ya existe, le resetea la
contraseña y lo deja como admin activo.

## Lanzamiento de la suscripción (una sola vez)

Al desplegar por primera vez la versión con suscripción, las Empresas que ya
tienen obras arrancan su mes gratis **ese día**. Mismo patrón que el seed:
compilado, dentro del contenedor.

```bash
docker exec -w /app/packages/api <container> node dist/scripts/migrate-subscriptions.js --dry-run
docker exec -w /app/packages/api <container> node dist/scripts/migrate-subscriptions.js
```

Es idempotente: una prueba que ya existe no se reinicia. Si se olvida, no se
rompe nada —esas Empresas quedan `sin_iniciar` y su prueba arranca con la
próxima obra que creen—, pero el lanzamiento queda menos prolijo.

## Tarea programada: tasa BCV

El pago de la suscripción en bolívares usa la tasa oficial del BCV, que se lee
de su home (no tiene API). Nunca se lee en el request de un usuario: una tarea
programada la guarda y el formulario usa la última.

En Coolify → `app` → **Scheduled Tasks**:

| Campo | Valor |
|---|---|
| Command | `node dist/scripts/refresh-bcv-rate.js` |
| Container | `app` (el directorio de trabajo ya es `/app/packages/api`) |
| Frequency | `0 12-23 * * *` — cada hora de 8 a 19 de Caracas (el cron de Coolify es UTC) |

Sale con código 1 si no pudo leer o si la tasa saltó más de un 20% (queda
marcada y **no se usa**): mirá el historial de la tarea. Una corrida fallida no
rompe nada; el pago sigue con la última tasa guardada. Pasadas 48 horas sin
una lectura buena, esa tasa se marca vieja, pero se sigue usando. La API
también la lee sola al conectar a Mongo y después cada hora.

**El certificado del BCV está mal armado**: manda un intermedio equivocado y
sin ayuda no verifica. La API trae el intermedio correcto
(`src/certs/sectigo-dv-r36.ts`, vence en 2036) y verifica la cadena completa;
no se desactiva la verificación. Si un día el BCV cambia de certificado y la
tarea empieza a fallar con `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, ahí está el
archivo a actualizar.

`BCV_URL` (opcional) cambia de dónde se lee; por defecto `https://www.bcv.org.ve/`.

## Stripe (una vez por entorno)

1. Con la clave del entorno: `STRIPE_SECRET_KEY=sk_… pnpm --filter @luma/api stripe:setup`.
   Crea el producto y los dos precios ($39 y $8 por mes) por `lookup_key`; es
   idempotente. En el contenedor: `node dist/scripts/stripe-setup.js`.
2. En Stripe → Developers → Webhooks, un endpoint a
   `https://<DOMINIO>/api/billing/stripe/webhook` con los eventos
   `checkout.session.completed`, `customer.subscription.created|updated|deleted`,
   `invoice.paid` e `invoice.payment_failed`. Su *Signing secret* va en
   `STRIPE_WEBHOOK_SECRET`.
3. En Stripe → Settings → Billing → Customer portal, activar cambiar tarjeta,
   ver facturas y cancelar suscripción (cancelar al final del período).

## Tarea programada: recordatorios de la suscripción

Mails de "tu plan Gratis termina en 7/3/1 días", "tu plan Pro vence en 2 días / hoy" y "tu suscripción venció" (o "no se renovó", si ya había pagado). En
Coolify → `app` → **Scheduled Tasks**:

| Campo | Valor |
|---|---|
| Command | `node dist/scripts/send-subscription-reminders.js` |
| Container | `app` |
| Frequency | `0 13 * * *` — todos los días a las 9 de Caracas |

Correrla más de una vez no duplica mails: cada aviso se marca en la
suscripción cuando sale. Necesita Resend con un dominio verificado (ver la nota
de `EMAIL_FROM` más arriba): sin él no sale nada y no se marca nada. Los otros
mails de la suscripción (pago aprobado/rechazado, pago a revisar para los
admins, cobro con tarjeta fallido) salen en el momento, sin tarea.

### Papelera de obras

Eliminar una obra es lógico: queda 90 días en la papelera y se puede
restaurar. Esta tarea es la que la borra de verdad (con cobros, gastos,
archivos del media-service y todo lo que colgaba de ella) cuando vence.
**Sin ella la papelera nunca se vacía.**

| Campo | Valor |
|---|---|
| Command | `node dist/scripts/purge-deleted-projects.js` |
| Container | `app` |
| Frequency | `30 7 * * *` — todos los días a las 3:30 de Caracas |

Correrla más de una vez es inofensivo. Si el media-service falla con una obra,
esa obra no se toca y se reintenta al otro día; el script sale con código 1
para que se vea en el historial. A mano: `pnpm --filter @luma/api projects:purge`.

### Purga de cuentas dadas de baja

La Política de Privacidad promete borrar los datos personales de una cuenta
90 días después de darla de baja. Esta tarea lo cumple: deja el documento (lo
referencian obras, cobros y gastos) pero borra lo que identifica a la persona:
email, nombre, foto, contraseña, tokens, IP y user agent de la aceptación; sus
notificaciones y accesos a obras; los datos de pago de la suscripción (banco,
referencia, documento y comprobante, archivo incluido); y su cliente de Stripe
si era la única persona de su Empresa, que además queda sin nombre ni contacto.
Pisa su nombre como responsable de tareas dentro de sus obras. Los archivos y
Stripe van primero: si fallan, la cuenta se reintenta al otro día.
Cuenta los 90 días desde `deactivated_at` (el modelo la completa solo al pasar
a `inactive`); una baja sin esa fecha cuenta desde `updatedAt`.
**Sin ella esa promesa del texto legal no se cumple.**

| Campo | Valor |
|---|---|
| Command | `node dist/scripts/purge-deactivated-accounts.js` |
| Container | `app` |
| Frequency | `45 7 * * *` — todos los días a las 3:45 de Caracas |

Idempotente: una cuenta ya purgada (`purgedAt`) no se toca. A mano:
`pnpm --filter @luma/api accounts:purge`.

### Inventario: traspasos a medias del Depósito

Un traspaso al Depósito General son dos escrituras sin transacción: si el
proceso se corta entre las dos, el material queda «en tránsito» (salió de una
obra y no entró al Depósito, o al revés). Esta tarea revierte los traspasos con
una mitad faltante de hace entre 10 minutos y 3 días: el stock vuelve a donde
estaba y la persona repite la acción.

| Campo | Valor |
|---|---|
| Command | `node dist/scripts/repair-incomplete-transfers.js` |
| Container | `app` |
| Frequency | `0 8 * * *` — todos los días a las 4:00 de Caracas |

Idempotente: un traspaso completo no se toca. A mano:
`pnpm --filter @luma/api transfers:repair`.

### Inventario: entradas de lo que ya estaba en obra (una sola vez)

Al desplegar el inventario por primera vez, los materiales que ya estaban «En
obra» no tienen entrada en el kardex (las nuevas se registran al pasar a «En
obra»). Se corre **una vez**, a mano, después del deploy:

```bash
node dist/scripts/backfill-stock-entries.js
# en local: pnpm --filter @luma/api stock:backfill
```

Es inofensivo repetirlo: cada material tiene una sola entrada. **Sin esto, el
patio de las obras que ya tenían material en obra se ve vacío.**


## Verificar

```bash
curl https://<DOMINIO>/health      # {"status":"ok","database":"connected"}
curl -I https://<DOMINIO>/         # 301 → /home
curl -I https://<DOMINIO>/app/     # 200, la SPA
```

## Tiempo real de obra (SSE)

Actividades y Materiales avisan en vivo a quien tiene la obra abierta, con un
stream SSE por pestaña (`GET /api/projects/:projectId/live`). Qué es y por qué
así: `docs/adr/002-tiempo-real-por-obra.md`. El polling de 30 s de la SPA sigue
debajo como red de seguridad, así que **si el canal no anda, la app sigue
funcionando** — sólo se entera en 30 s en vez de en segundos.

Variables opcionales del servicio `app` (todas tienen default; ver `LIVE_CONFIG`
en `config/app.config.ts`):

| Variable | Rol | Default |
|---|---|---|
| `LIVE_ENABLED` | `false` apaga el canal: responde 503 y la SPA hace polling | encendido |
| `LIVE_MAX_CONNECTIONS` | tope de conexiones abiertas en todo el proceso | `500` |
| `LIVE_MAX_CONNECTIONS_PER_USER` | pestañas por persona (se cierra la más vieja) | `4` |
| `LIVE_HEARTBEAT_MS` | latido | `20000` |
| `LIVE_MAX_LIFETIME_MS` | vida máxima de una conexión (obliga a revalidar el acceso) | `1200000` |
| `LIVE_COALESCE_MS` | ventana en que se juntan los avisos de una ráfaga | `150` |
| `LIVE_STATS_LOG_MS` | cada cuánto se loguea cuántas conexiones en vivo hay (sólo si hay alguna) | `300000` |

Cambiar una variable exige redesplegar.

**Una sola instancia.** El hub vive en la memoria del proceso: con más de una
réplica de `app`, un cambio hecho en una no llega a los clientes de la otra. No
escales `app` sin pasar antes el hub a Redis/Valkey (o Centrifugo).

**Cada deploy corta los streams.** `SIGTERM` los avisa y la SPA reconecta sola.

### Prueba de entorno (una vez, tras el primer deploy con esto)

Es lo que no se pudo verificar sin el entorno real. Con una sesión válida:

```bash
# 1. ¿Llegan los latidos a través de Traefik, sin quedar retenidos? Tienen que
#    aparecer `event: ready` al instante y `event: ping` cada ~20 s.
curl -N -H "Authorization: Bearer <ACCESS_TOKEN>" -H "Accept: text/event-stream" \
  https://<DOMINIO>/api/projects/<PROJECT_ID>/live

# 2. Que dure: dejalo abierto más de 5 minutos. Si Traefik lo corta antes,
#    revisar `writeTimeout` / `idleTimeout` del entrypoint.
# 3. ¿HTTP/2 hacia el navegador? (con HTTP/1.1 el tope es de 6 conexiones por dominio)
curl -sI --http2 https://<DOMINIO>/health | head -1
```

Y **en un iPhone real con la PWA instalada** (iOS 18 y 26.x): abrir una obra,
bloquear la pantalla 30 s, volver y comprobar que lo que cambió mientras tanto
aparece. `<html data-live-status>` dice el estado del canal (`live`, `retrying`,
`paused`, `idle`, `unsupported`, `stopped`).

Si el middleware de compresión de Traefik retuviera `text/event-stream` (no lo
excluye por defecto), `ready` no llegaría: excluir ese tipo ahí.

## Versión de la SPA y aviso de actualización

Una pestaña abierta no se entera de un deploy: la SPA ya cargó sus bundles y
sigue con ellos hasta que alguien recarga. Para eso cada build se publica en
`/app/version.json` (`{ version, buildTime }`) y la app lo consulta cada minuto,
al volver a la pestaña y cuando falla la carga de un chunk. Si no coincide con el
que tiene cargado, muestra un toast con **Actualizar**.

**Antes de mergear un cambio de la SPA, subí la versión** (semver.org, sólo
`packages/web/package.json`):

```bash
pnpm bump:web patch   # arreglo, nada nuevo a la vista        0.2.0 → 0.2.1
pnpm bump:web minor   # funcionalidad nueva                   0.2.0 → 0.3.0
pnpm bump:web major   # algo que rompe lo que la gente tenía  0.2.0 → 1.0.0
```

El número es lo que ve la persona en el aviso. Si te olvidás, no se pierde el
deploy: `buildTime` cambia en cada build y la app lo detecta igual, pero el aviso
sale sin número de versión. La API, la landing y el `package.json` de la raíz
no se versionan acá.

El servidor fija la política de cache (`packages/api/src/middleware/spaCache.ts`):
`version.json` → `no-store`, `index.html` → `no-cache`, bundles con hash →
`immutable`. Las tres van juntas — si `index.html` se pudiera cachear, el
`immutable` dejaría a la gente apuntando a bundles que ya no existen.

Para ver el aviso en local sin buildear: `DEV_VERSION_OVERRIDE=9.9.9 pnpm dev:web`.

## Coolify desde Claude (MCP)

`.mcp.json` configura el servidor MCP de Coolify con **lectura y escritura**:
111 herramientas que cubren la API v4 completa — servidores, proyectos,
aplicaciones, bases, servicios, variables de entorno, backups, logs y deploys.

### Las dos variables que hay que exportar

El token **nunca va al repo**. `.mcp.json` sólo referencia el entorno:

```bash
# en ~/.zshrc
export COOLIFY_URL=https://coolify.<DOMINIO>
export COOLIFY_TOKEN=$(cat ~/.coolify_token)
```

`COOLIFY_URL` es la misma variable que ya usa `scripts/coolify-deploy.sh`, y
`~/.coolify_token` el mismo archivo: un solo token, un solo lugar. El token se
crea en Coolify → **Keys & Tokens → API tokens**, con permiso de escritura.

Sin esas variables el servidor arranca igual pero toda llamada falla con 401.

### Qué puede hacer y qué conviene saber

De las 111 herramientas, **24 son destructivas e irreversibles**:
`delete_server`, `delete_project`, `delete_database`, `delete_application`,
`delete_private_key` y compañía. Borrar una base en Coolify borra los datos; no
hay baja lógica como en el modelo de la app.

Ninguna herramienta del MCP está en la lista `allow` de
`.claude/settings.json`, así que **todas piden aprobación en el momento**. Eso
es deliberado: la capacidad de escritura está habilitada, pero cada acción se
confirma. Si alguna se usa muy seguido y molesta el prompt, se agrega
explícitamente al `allow` — y conviene que sean sólo las de lectura
(`list_*`, `get_*`, `health_check`).

Ojo con la asimetría: el MCP puede desplegar y cambiar variables de entorno sin
pasar por git. Las reglas que impiden pushear a main o correr `pnpm deploy` no
lo alcanzan, porque habla con la API de Coolify directo.
