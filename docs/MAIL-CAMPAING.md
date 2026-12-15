# Campañas y correos comerciales

Complementa a [`CORREOS.md`](CORREOS.md) (Resend, plantilla y correos transaccionales).

Vale para cualquier correo que se mande a clientes fuera de una acción suya
(reactivación, novedades, avisos masivos). Se arma con el módulo
`/plataforma/campanas` o con un script en `packages/api/src/scripts/`
(ejemplo: `send-trial-comeback.ts`, contenido en `trial-comeback.json`, diseño en
`scripts/lib/comeback-email.ts`). Las normas son las mismas.

### Idioma y tono

- **Castellano venezolano, tuteo**: "mira", "elige", "puedes", "entra". Nunca
  voseo argentino ("mirá", "elegí", "podés"). El hook lo revisa en los archivos
  de correo.
- Una sola voz: si el cuerpo invita a escribir, que el pie no diga "no
  respondas". Hoy se escribe a `hola@luma-app.site`.
- **No prometas lo que no es cierto para toda la lista.** Una frase como "tu
  cuenta sigue activa" falla para las cuentas con la suscripción vencida; una
  como "tu obra está como la dejaste", para las que nunca crearon una. Redacta
  para la audiencia más débil.
- **Sólo novedades que ya están en producción** y que alguien confirmó. Lo que
  está en borrador o sin mergear no va.

### Diseño

- Una sola plantilla (`renderEmailLayout`), con `compact: true` para campañas:
  menos relleno, pensado para el celular.
- Logo de Luma en la cabecera, **centrado**, blanco sobre la franja negra.
- El botón principal va **centrado y dentro del cuerpo** (la plantilla alinea el
  suyo a la izquierda). Destino del "Volver a Luma": `https://luma-app.site/app/login`.
- Las novedades van directo sobre el fondo, sin cajas ni tarjetas: número verde
  `#00d992` y texto. En el celular cada píxel de relleno cuenta.
- Tiendas de apps: sólo el badge **oficial** y sólo si la app está publicada
  (hoy Google Play, `com.erdesarrollo.luma`). Si no está, se avisa con texto
  ("muy pronto en la App Store"), nunca con el badge de la tienda.
- Una imagen mostrada en un celular usa **datos de ejemplo verosímiles pero
  ficticios** (nunca una captura con datos reales ni de prueba como "Obra E2E").
  Se genera con el skill `media-gen`.

### Imágenes

- **Incrustadas (`cid:`), no por URL**: el logo y las imágenes viajan dentro del
  correo (`inlineAssets` en `comeback-email.ts`), así llegan aunque la web no las
  sirva todavía. Los archivos viven en `packages/web/public/brand/`.
- Formato **PNG o JPG**, nunca WebP ni SVG (Outlook y otros clientes no los
  muestran). El PNG del logo se genera desde el SVG oficial, no a mano.
- Una imagen nueva en `packages/web` sube la versión: `pnpm bump:web`.

### Quién recibe

- Cuentas activas, con el correo confirmado, sin baja (`marketing_opt_out`), no
  purgadas y no `@luma.test`. Es la misma `AUDIENCE` de `campaign.service.ts`.
- **Baja por enlace con el id de la persona** cuando el envío sale de la base.
  Un listado externo (CSV) no tiene ids: la baja es responder el correo y quien
  arma el listado filtra a mano. Es el límite del modo sin base.
- Un listado de correos es dato personal: no se sube al repo ni se pega entero
  en el chat.

### Antes de enviar

1. **Vista previa** (el HTML en el navegador, a ancho de celular).
2. **Simulacro**: cuenta destinatarios, no envía.
3. **Prueba** a la casilla de quien envía.
4. **OK explícito** de quien decide, con asunto y cantidad a la vista. Un OK a
   la prueba no autoriza el envío masivo.
5. **Masivo**, y se informa cuántos salieron y cuáles fallaron. Si hubo fallas se
   reintenta sólo a esas, nunca a todos.

Nunca se piden ni se imprimen claves (`RESEND_API_KEY`, `MONGODB_URI`): las carga
la persona en su entorno. El remitente (`EMAIL_FROM`) tiene que ser de un dominio
verificado en Resend; hoy, `hola@luma-app.site`.
