import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { loginWith, registerWith } from './helpers/auth';
import { createProjectViaForm } from './helpers/projects';
import { requiresApi } from './helpers/api';
import { E2E_LOCALE } from './helpers/locale';

/**
 * Documentación: subir archivos y verlos, de punta a punta (web → API →
 * media-service).
 *
 * Lo que este spec fija:
 *
 * 1. Varios renders elegidos de una vez suben con el progreso a la vista,
 *    aparecen en su carpeta con miniatura y avisan una sola vez. Antes la
 *    carpeta no se movía mientras subían y llegaba un aviso por archivo.
 * 2. Un .jpg que llega sin tipo (así lo entregan Windows y Android) se sube
 *    igual: el tipo lo decide el contenido, no el navegador.
 * 3. La vista previa abre la imagen, y un plano en PDF se ve en el visor.
 * 4. Un formato que no se admite se rechaza antes de subir, con el motivo.
 * 5. En el celular el explorador se lee (nombre entero, sin vista dividida) y
 *    el botón de carpetas, que lleva a «Agregar», tiene su ícono.
 * 6. Lo subido se elimina desde el explorador.
 *
 * Sube archivos de verdad al media-service del entorno: el último paso los borra.
 */
test.use({ storageState: { cookies: [], origins: [] } });
// Sube de verdad al media-service del entorno: más margen que los 30s de un test local.
test.describe.configure({ mode: 'serial', timeout: 90_000 });

const RUN_ID = Date.now();
const OWNER_EMAIL = `e2e-docs-owner-${RUN_ID}@luma.test`;
const PASSWORD = 'E2eDocs1234!';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => fs.readFileSync(path.join(__dirname, 'fixtures', name));

let projectUrl = '';

requiresApi();

/** Elige archivos desde "Agregar → Subir documento", como lo hace la persona. */
async function pickFiles(page: Page, files: Array<{ name: string; mimeType: string; buffer: Buffer }>) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Agregar', { exact: true }).click();
  await page.getByText('Subir documento', { exact: true }).click();
  const fileChooser = await chooser;
  expect(fileChooser.isMultiple()).toBe(true);
  await fileChooser.setFiles(files);
}

/** Las filas del panel abierto (nombre sin extensión, como lo muestra el explorador). */
function row(page: Page, name: string) {
  return page.locator('.wx-name-cell').filter({ hasText: name });
}

async function openFolder(page: Page, category: 'render' | 'plano') {
  // El aviso de "sin media-service" llega con la lista: esperarla antes de decidir si se salta.
  const list = page.waitForResponse((r) => /\/api\/projects\/[^/]+\/documents(\?|$)/.test(r.url()) && r.request().method() === 'GET');
  await page.goto(`${projectUrl}/documentacion?category=${category}`);
  await list;
  await expect(page.getByText('Volver a la carpeta anterior')).toBeVisible();
  test.skip(
    await page.getByText(/la carga de archivos no está disponible/i).isVisible(),
    'Este entorno no tiene media-service: no se puede subir nada',
  );
}

/** Que la imagen haya cargado de verdad, no sólo que el `<img>` exista. */
async function expectImageLoaded(page: Page, image: ReturnType<Page['locator']>) {
  await expect
    .poll(
      () =>
        image.evaluate(
          (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
        ),
      { timeout: 20_000 },
    )
    .toBe(true);
}

test.describe('Documentación', () => {
  test('varios renders elegidos de una vez suben con progreso, se ven en la carpeta y en la vista previa', async ({
    page,
  }) => {
    await registerWith(page, `Gerente docs ${RUN_ID}`, OWNER_EMAIL, PASSWORD);
    await loginWith(page, OWNER_EMAIL, PASSWORD);
    await createProjectViaForm(page, {
      name: `Obra docs ${RUN_ID}`,
      location: 'CABA',
      start: '2026-09-01',
      end: '2026-12-15',
      currency: 'USD',
    });
    projectUrl = page.url();
    await openFolder(page, 'render');

    await pickFiles(page, [
      { name: 'render-fachada.jpg', mimeType: 'image/jpeg', buffer: fixture('render-fachada.jpg') },
      { name: 'render-cocina.jpg', mimeType: 'image/jpeg', buffer: fixture('render-cocina.jpg') },
      // Sin tipo, como llega a veces desde Windows o Android.
      { name: 'render-sin-tipo.jpg', mimeType: '', buffer: fixture('render-fachada.jpg') },
    ]);

    // Mientras sube, se ve cuánto falta; al terminar, un solo aviso.
    const progress = page.getByRole('status').filter({ hasText: /subiendo \d de 3/i });
    // En pantalla de verdad: abajo del explorador quedaba fuera de la vista.
    await expect(progress).toBeInViewport();
    await expect(page.getByText('3 documentos subidos.')).toBeVisible({ timeout: 45_000 });
    await expect(progress).toHaveCount(0);
    await expect(page.getByText('Documento subido', { exact: true })).toHaveCount(0);

    for (const name of ['render-fachada', 'render-cocina', 'render-sin-tipo']) {
      await expect(row(page, name)).toBeVisible();
    }
    // La fecha, en castellano ("26 dic 2026", no "26 Dec 2026").
    const month = new Intl.DateTimeFormat(E2E_LOCALE, { month: 'short' }).format(new Date()).replace('.', '');
    await expect(page.getByRole('row', { name: /render-cocina/ })).toContainText(month);
    // Cada render con su miniatura (la variante chica que arma el media-service).
    const thumbnails = page.locator('img.wx-icon');
    await expect(thumbnails).toHaveCount(3);
    for (const thumbnail of await thumbnails.all()) await expectImageLoaded(page, thumbnail);

    // Doble clic: la vista previa abre la imagen.
    await row(page, 'render-cocina').dblclick();
    const preview = page.getByRole('dialog');
    await expect(preview).toBeVisible();
    await expectImageLoaded(page, preview.locator('img').first());
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();

    // Recargar no pierde nada: lo que se ve es lo que guardó la API.
    await page.reload();
    for (const name of ['render-fachada', 'render-cocina', 'render-sin-tipo']) {
      await expect(row(page, name)).toBeVisible();
    }

    // Y con la página recién cargada, el primer doble clic ya abre la vista
    // previa: antes el primer clic en la lista desplazaba la página (el
    // explorador no entra entero en 1280×720) y el doble clic se perdía.
    await row(page, 'render-fachada').dblclick();
    await expect(preview).toBeVisible();
    await expectImageLoaded(page, preview.locator('img').first());
    await page.keyboard.press('Escape');
  });

  test('un plano en PDF se ve en el visor y un formato que no se admite no se sube', async ({ page }) => {
    await loginWith(page, OWNER_EMAIL, PASSWORD);
    await openFolder(page, 'plano');

    await pickFiles(page, [
      { name: 'plano-planta.pdf', mimeType: 'application/pdf', buffer: fixture('plano-planta.pdf') },
    ]);
    await expect(page.getByText('1 documento subido.')).toBeVisible({ timeout: 45_000 });
    await expect(row(page, 'plano-planta')).toBeVisible();

    // El PDF lo trae la API y se muestra como `blob:` en el visor.
    await row(page, 'plano-planta').dblclick();
    const preview = page.getByRole('dialog');
    await expect(preview.locator('iframe[src^="blob:"]')).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();

    // Un .txt no llega a la API: se rechaza con el motivo.
    await pickFiles(page, [
      { name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('medidas de la cocina') },
    ]);
    await expect(page.getByText(/formato no soportado/i)).toBeVisible();
    await expect(row(page, 'notas')).toHaveCount(0);
  });

  test('en el celular el explorador se lee entero y deja llegar a «Subir documento»', async ({ page }) => {
    // Ancho de un iPhone: el explorador pasa a su modo angosto (menos de 768px).
    await page.setViewportSize({ width: 375, height: 812 });
    await loginWith(page, OWNER_EMAIL, PASSWORD);
    await openFolder(page, 'render');

    // Sin la columna de tamaño el nombre entra entero: antes quedaba «rende…».
    await expect(page.locator('.luma-filemanager [data-header-id=":size"]')).toBeHidden();
    await expect(page.locator('.luma-filemanager [data-header-id=":date"]')).toBeVisible();
    const name = row(page, 'render-cocina').locator('.wx-name');
    await expect.poll(() => name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    // La vista de dos paneles no se ofrece: partía en dos el ancho del teléfono.
    const modes = page.locator('.luma-filemanager .wx-modes .wx-segment');
    await expect(modes).toHaveCount(3);
    await expect(modes.nth(0)).toBeVisible();
    await expect(modes.nth(1)).toBeVisible();
    await expect(modes.nth(2)).toBeHidden();

    // Nada se sale de la pantalla.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // En el teléfono el árbol de carpetas (y «Agregar») vive detrás de este botón,
    // que quedaba en blanco: sin ícono, no había cómo subir nada.
    const folders = page.locator('.luma-filemanager [data-id=":toggle-tree"] i');
    await expect(folders).toBeVisible();
    expect(await folders.evaluate((el) => getComputedStyle(el, '::before').maskImage)).toContain('url(');
    await folders.click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByText('Agregar', { exact: true }).click();
    await page.getByText('Subir documento', { exact: true }).click();
    expect((await chooser).isMultiple()).toBe(true);
  });

  test('lo subido se elimina desde el explorador', async ({ page }) => {
    await loginWith(page, OWNER_EMAIL, PASSWORD);

    for (const [category, names] of [
      ['render', ['render-fachada', 'render-cocina', 'render-sin-tipo']],
      ['plano', ['plano-planta']],
    ] as const) {
      await openFolder(page, category);
      for (const name of names) {
        await row(page, name).click({ button: 'right' });
        await page.getByText('Eliminar', { exact: true }).last().click();
        // La confirmación de la librería, con sus botones en castellano.
        await expect(page.getByRole('button', { name: 'Cancelar' })).toBeVisible();
        await page.getByRole('button', { name: 'Aceptar' }).click();
        await expect(row(page, name)).toHaveCount(0);
      }
    }
  });
});
