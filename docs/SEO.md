# SEO y GEO de la landing

La landing (`packages/landing`) se publica con HTML prerenderizado: cada URL
trae su contenido, su meta y su JSON-LD sin ejecutar JavaScript. Así la leen
Google, Bing y los asistentes de IA (ChatGPT, Perplexity, Gemini, Claude). La
app (`/app`) pide sesión y no se indexa.

## Dónde vive cada cosa

| Qué | Dónde |
|---|---|
| Title, description, canonical, Open Graph y JSON-LD por URL | `src/lib/seo.ts` (`pageMeta`, `PAGES`) |
| Plantilla del `<head>` | `index.html` (el prerender reescribe cada campo y falla si falta uno) |
| HTML de cada URL | `src/entry-server.tsx` + `scripts/prerender.mjs`, en `pnpm build` |
| `robots.txt`, `sitemap.xml`, imagen social, `apple-touch-icon` | `public/` |
| `llms.txt` | lo genera `scripts/prerender.mjs` desde los textos de i18n |
| Rutas, 404 y redirects | `nginx.conf` (la landing) y el proxy de `packages/api/src/index.ts` |

URLs indexables: `/home`, `/legal/terminos`, `/legal/privacidad` y
`/legal/baja-servicio`. `/home/<otra-cosa>` da 404 de verdad, y
`/home/terminos` (y compañía) redirige con un 301 a `/legal/…`.

## Cómo funciona el prerender

`pnpm --filter @luma/landing build` hace cuatro pasos:

1. `tsc`.
2. `vite build`: el cliente en `dist/`.
3. `vite build --ssr src/entry-server.tsx --outDir dist-ssr`.
4. `node scripts/prerender.mjs`: por cada página de `PAGES`, toma
   `dist/index.html`, reemplaza la meta, agrega el JSON-LD, mete el HTML de React
   en `#root` y escribe `dist/index.html` o `dist/legal/<página>/index.html`.
   Falla si una URL no está en `public/sitemap.xml`. Al final borra `dist-ssr`.

El HTML sale en castellano. `main.tsx` lo hidrata si la persona lee en
castellano. Si lee en portugués, lo renderiza de cero, porque hidratar daría un
desajuste en cada texto.

**Regla del render**: un componente de la landing no lee `window` ni `document`
mientras renderiza. Lo que depende del navegador (reproducir el video,
`prefers-reduced-motion`, el aviso de cookies) va en un `useEffect`. La ruta
entra a `<App route>` como prop.

## Datos repetidos (cambian juntos)

- Precios: `OFFERS` en `seo.ts`, `pricing.*` en i18n y `PLAN` en
  `@luma/shared/billing`.
- Dominio: `SITE_URL` en `seo.ts`, `index.html`, `public/robots.txt`,
  `public/sitemap.xml` y los enlaces de `llms.txt`.
- URLs: `PAGES` en `seo.ts` y `public/sitemap.xml`. El prerender avisa si
  falta una. Cuando cambia una página, actualizá su `<lastmod>`.
- Contacto: `CONTACT_EMAIL` y `WHATSAPP_NUMBER` (`lib/app-url.ts`) los usan la
  página, el JSON-LD y `llms.txt`.
- La imagen social (`public/og-image.jpg`, 1200×630) tiene el titular del hero
  escrito. Si el titular cambia, se vuelve a componer.

## Tareas fuera del repo

- Google Search Console (propiedad de dominio por DNS) y enviar
  `https://luma-app.site/sitemap.xml`.
- Bing Webmaster Tools: importar desde Search Console. Bing alimenta ChatGPT y
  Copilot.
- Cloudflare: el `robots.txt` administrado agrega sus *content signals* arriba
  del nuestro. Hoy deja pasar a los bots de IA (GPTBot, ClaudeBot y
  PerplexityBot dan 200). Si se activa *AI Crawl Control* o *Block AI bots*,
  dejan de citarnos.
- Probar: Rich Results Test, validator.schema.org, PageSpeed Insights y el
  depurador de Facebook (refresca la vista previa de WhatsApp).
- Mensual: consultas en Search Console, y preguntarles a ChatGPT, Perplexity y
  Gemini por las búsquedas objetivo.
