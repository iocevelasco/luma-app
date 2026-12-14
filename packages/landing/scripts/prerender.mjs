/* global console */
/**
 * Prerender de la landing: una URL, un HTML con su contenido y su meta.
 *
 * Corre después de `vite build` (cliente) y `vite build --ssr` (servidor):
 * toma `dist/index.html` como plantilla y, por cada página de `PAGES`
 * (`src/lib/seo.ts`), escribe el HTML que React genera en el servidor con su
 * title, description, canonical, Open Graph y JSON-LD. Así un buscador o un
 * asistente de IA leen la página sin ejecutar JavaScript; el cliente la hidrata.
 *
 * Cada reemplazo falla si no encuentra lo que busca: es mejor romper el build
 * que publicar la meta de la home en otra URL. También falla si una URL no
 * está en `sitemap.xml`.
 *
 * Además escribe `dist/llms.txt` con los mismos textos de i18n.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ssrDir = join(root, 'dist-ssr');

const { prerenderPages, llmsContent } = await import(pathToFileURL(join(ssrDir, 'entry-server.js')).href);

const template = readFileSync(join(dist, 'index.html'), 'utf8');
const sitemap = readFileSync(join(dist, 'sitemap.xml'), 'utf8');

const escapeAttr = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeText = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function replaceOnce(html, pattern, replacement, label) {
  if (!pattern.test(html)) throw new Error(`prerender: no encontré ${label} en dist/index.html`);
  return html.replace(pattern, replacement);
}

function setMeta(html, attr, key, value) {
  const pattern = new RegExp(`(<meta\\s+${attr}="${key.replace(/:/g, '\\:')}"\\s+content=")[^"]*(")`);
  return replaceOnce(html, pattern, `$1${escapeAttr(value)}$2`, `<meta ${attr}="${key}">`);
}

function renderPage(page) {
  const { meta, html: body, route } = page;
  let html = template;

  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeText(meta.title)}</title>`, '<title>');
  html = setMeta(html, 'name', 'description', meta.description);
  html = replaceOnce(
    html,
    /(<link\s+rel="canonical"\s+href=")[^"]*(")/,
    `$1${escapeAttr(meta.url)}$2`,
    '<link rel="canonical">',
  );
  html = setMeta(html, 'property', 'og:url', meta.url);
  html = setMeta(html, 'property', 'og:title', meta.title);
  html = setMeta(html, 'property', 'og:description', meta.description);
  html = setMeta(html, 'property', 'og:image', meta.image);
  html = setMeta(html, 'property', 'og:image:type', meta.imageType);
  html = setMeta(html, 'property', 'og:image:width', meta.imageWidth);
  html = setMeta(html, 'property', 'og:image:height', meta.imageHeight);
  html = setMeta(html, 'property', 'og:image:alt', meta.imageAlt);
  html = setMeta(html, 'name', 'twitter:title', meta.title);
  html = setMeta(html, 'name', 'twitter:description', meta.description);
  html = setMeta(html, 'name', 'twitter:image', meta.image);
  html = setMeta(html, 'name', 'twitter:image:alt', meta.imageAlt);

  // El póster del video sólo está en la home.
  if (route !== 'home') {
    html = replaceOnce(html, /<link[^>]*data-hero-preload[^>]*>\n?/, '', 'el preload del hero');
    html = html.replace(/\s*<!-- Póster del video del hero[^>]*-->/, '');
  }

  // `<` escapado: un texto con `</script>` no puede cerrar el bloque.
  const jsonLd = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
  html = replaceOnce(
    html,
    /<\/head>/,
    `  <script type="application/ld+json">${jsonLd}</script>\n  </head>`,
    '</head>',
  );
  html = replaceOnce(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`, '<div id="root">');

  if (!sitemap.includes(`<loc>${meta.url}</loc>`)) {
    throw new Error(`prerender: ${meta.url} no está en public/sitemap.xml`);
  }
  return html;
}

function llmsTxt(content) {
  const lines = [
    `# ${content.brand}`,
    '',
    `> ${content.description}`,
    '',
    `${content.hero.title} ${content.hero.subtitle} ${content.hero.byline}`,
    '',
    'Luma es una aplicación web (y Android) para gestionar obras de construcción con control compartido: gerente, supervisor, arquitecto, ingeniero, diseñador, contador y cliente trabajan sobre la misma obra y cada uno ve lo que le corresponde. Está en español y portugués.',
    '',
    '## Qué incluye',
    '',
    ...content.features.map((f) => `- **${f.title}**: ${f.body}`),
    '',
    '## Roles',
    '',
    ...content.roles.map((r) => `- **${r.name}**: ${r.does} No ve: ${r.never}`),
    '',
    '## Cómo se empieza',
    '',
    ...content.steps.map((s, i) => `${i + 1}. **${s.title}**: ${s.body}`),
    '',
    '## Precio',
    '',
    ...content.pricing.map((p) => `- ${p}`),
    '',
    '## Seguridad y datos',
    '',
    ...content.security.map((s) => `- **${s.title}**: ${s.body}`),
    '',
    '## Preguntas frecuentes',
    '',
    ...content.faq.flatMap((f) => [`### ${f.q}`, '', f.a, '']),
    '## Enlaces',
    '',
    '- [Inicio](https://luma-app.site/home)',
    '- [Qué incluye](https://luma-app.site/home#features)',
    '- [Roles](https://luma-app.site/home#roles)',
    '- [Precio](https://luma-app.site/home#pricing)',
    '- [Preguntas frecuentes](https://luma-app.site/home#faq)',
    '- [Crear cuenta](https://luma-app.site/app/register)',
    '- [Términos de uso](https://luma-app.site/legal/terminos)',
    '- [Política de Privacidad](https://luma-app.site/legal/privacidad)',
    '- [App en Google Play](https://play.google.com/store/apps/details?id=com.erdesarrollo.luma)',
    '',
    '## Contacto',
    '',
    '- Correo: hola@luma-app.site',
    '- WhatsApp: +58 412 917 6403',
    '',
  ];
  return lines.join('\n');
}

const pages = await prerenderPages();
for (const page of pages) {
  const html = renderPage(page);
  const out = page.route === 'home' ? join(dist, 'index.html') : join(dist, page.meta.path.replace(/^\//, ''), 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`prerender: ${page.meta.path} → ${out.slice(root.length + 1)}`);
}

writeFileSync(join(dist, 'llms.txt'), llmsTxt(llmsContent()));
console.log('prerender: llms.txt');

if (existsSync(ssrDir)) rmSync(ssrDir, { recursive: true, force: true });
