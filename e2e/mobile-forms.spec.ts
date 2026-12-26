import { expect, test, type Locator, type Page } from '@playwright/test';
import { requiresApi } from './helpers/api';
import { appUrl } from './helpers/auth';
import { authFile, E2E_PROJECT_NAME } from './helpers/users';

/**
 * Auditoría de formularios en el celular (375px, el ancho de un iPhone).
 *
 * Abre cada formulario de alta del panel —sin guardar nada: la obra compartida es
 * para mirar— y mide en el DOM lo que en un teléfono deforma la información:
 *
 * - Nada se sale de la pantalla a lo ancho.
 * - Un panel lateral ocupa la pantalla entera (HeroUI lo topa en 85vw).
 * - Un campo por fila, de borde a borde: dos campos lado a lado (`grid-cols-2` sin
 *   `sm:`) o un select de ancho fijo (`w-56` sin `w-full`) fallan. Un botón pegado
 *   al campo (la lista de especialidades, mostrar la contraseña) sí puede ir al lado.
 * - Los campos donde se escribe tienen letra de 16px: con menos, iOS hace zoom.
 * - Los botones quedan dentro de la pantalla, y ninguno espera un hover para verse.
 *
 * Corre en Chromium: lo que es propio del WebKit de iOS (el selector nativo de
 * fecha, el teclado tapando el botón) queda para la prueba manual de
 * `docs/CROSS-BROWSER.md`.
 */
requiresApi();
test.use({
  storageState: authFile('gerente'),
  viewport: { width: 375, height: 812 },
  hasTouch: true,
});

/** `panel`: un panel lateral o de pantalla completa (`role=dialog`). `page`: un formulario de página. */
type Kind = 'panel' | 'page';

interface AuditedForm {
  /** Cómo se llama el formulario en el reporte. */
  name: string;
  /** Dónde está: una sección de la obra compartida o una ruta del panel. */
  at: { projectPath: string } | { path: string };
  /** El botón (o link) que lo abre. Sin él, es un formulario de página. */
  open?: { role: 'button' | 'link'; name: RegExp };
  kind: Kind;
}

const FORMS: AuditedForm[] = [
  { name: 'Nueva tarea', at: { projectPath: '/actividades' }, open: { role: 'button', name: /^nueva tarea$/i }, kind: 'panel' },
  { name: 'Reportar hito', at: { projectPath: '/hitos' }, open: { role: 'link', name: /^reportar hito$/i }, kind: 'panel' },
  { name: 'Añadir personal', at: { projectPath: '/personal' }, open: { role: 'button', name: /^(añadir|agregar) personal$/i }, kind: 'panel' },
  { name: 'Dar acceso', at: { projectPath: '/equipo' }, open: { role: 'button', name: /^dar acceso$/i }, kind: 'panel' },
  { name: 'Añadir material', at: { projectPath: '/materiales' }, open: { role: 'button', name: /^(añadir|agregar) material$/i }, kind: 'panel' },
  { name: 'Nuevo proveedor', at: { projectPath: '/proveedores' }, open: { role: 'button', name: /^nuevo proveedor$/i }, kind: 'panel' },
  { name: 'Registrar cobro', at: { projectPath: '/pagos' }, open: { role: 'button', name: /^registrar cobro$/i }, kind: 'panel' },
  { name: 'Añadir cuota', at: { projectPath: '/pagos' }, open: { role: 'button', name: /^(añadir|agregar) cuota$/i }, kind: 'panel' },
  { name: 'Registrar gasto', at: { projectPath: '/gastos' }, open: { role: 'button', name: /^registrar gasto$/i }, kind: 'panel' },
  { name: 'Proveedor de la Empresa', at: { path: '/admin/proveedores' }, open: { role: 'button', name: /^nuevo proveedor$/i }, kind: 'panel' },
  { name: 'Personal de obra de la Empresa', at: { path: '/admin/empresa' }, open: { role: 'button', name: /^(añadir|agregar|sumar) personal de obra$/i }, kind: 'panel' },
  { name: 'Nueva obra', at: { path: '/admin/proyectos/nuevo' }, kind: 'page' },
  { name: 'Mi cuenta', at: { path: '/admin/settings/account' }, kind: 'page' },
];

let projectId: string | undefined;

/** La obra compartida, por su nombre: el id cambia de un entorno a otro. */
async function sharedProjectId(page: Page): Promise<string> {
  if (projectId) return projectId;
  await page.goto(appUrl('/admin'));
  const link = page.getByRole('link', { name: E2E_PROJECT_NAME }).first();
  const href = (await link.getAttribute('href')) ?? '';
  const id = /\/proyectos\/([^/?#]+)/.exec(href)?.[1];
  if (!id) throw new Error(`No encontré la obra «${E2E_PROJECT_NAME}» en /admin`);
  projectId = id;
  return id;
}

async function openForm(page: Page, form: AuditedForm): Promise<Locator> {
  const path =
    'projectPath' in form.at
      ? `/admin/proyectos/${await sharedProjectId(page)}${form.at.projectPath}`
      : form.at.path;
  await page.goto(appUrl(path));
  if (form.open) await page.getByRole(form.open.role, { name: form.open.name }).first().click();

  const root = form.kind === 'panel' ? page.getByRole('dialog').last() : page.locator('main').first();
  await expect(root).toBeVisible();
  await expect(root.locator('input, select, textarea, [role="combobox"]').first()).toBeVisible();
  // Que termine de entrar: mientras se anima, el panel todavía no está en su lugar.
  await expect(page.locator('[data-entering="true"], [data-exiting="true"]')).toHaveCount(0);
  return root;
}

/**
 * La medición, adentro de la página. Devuelve un problema por renglón; vacío es que
 * el formulario se lee bien en el teléfono.
 */
function measure(root: Element, kind: Kind): string[] {
  const issues: string[] = [];
  const TOLERANCE = 2;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const isShown = (el: Element) => {
    if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  };
  const nameOf = (el: Element) => {
    const labels = (el as HTMLInputElement).labels;
    const labelledBy = el.getAttribute('aria-labelledby');
    const text =
      el.getAttribute('aria-label') ||
      labels?.[0]?.textContent ||
      (labelledBy
        ? labelledBy
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
        : '') ||
      el.getAttribute('placeholder') ||
      el.textContent ||
      el.tagName.toLowerCase();
    return `«${text.replace(/\s+/g, ' ').trim().slice(0, 40)}»`;
  };
  const overlapsVertically = (a: DOMRect, b: DOMRect) =>
    a.top < b.bottom - TOLERANCE && a.bottom > b.top + TOLERANCE;

  const overflow = document.documentElement.scrollWidth - vw;
  if (overflow > 1) issues.push(`la página se sale ${overflow}px a lo ancho`);

  const box = root.getBoundingClientRect();
  if (kind === 'panel' && box.width < vw - TOLERANCE) {
    issues.push(`el panel ocupa ${Math.round(box.width)} de ${vw}px`);
  }

  const FIELD =
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]), select, textarea, [role="combobox"]';
  let fields = [...root.querySelectorAll(FIELD)].filter(isShown);
  // Un combobox con un input adentro es un solo campo: cuenta el de afuera.
  fields = fields.filter((f) => !fields.some((o) => o !== f && o.contains(f)));
  if (fields.length === 0) return [...issues, 'no hay campos a la vista'];

  const rectOf = new Map(fields.map((f) => [f, f.getBoundingClientRect()]));
  const rects = [...rectOf.values()];
  // El ancho del formulario: de donde empieza el campo más a la izquierda a donde
  // termina el más a la derecha.
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.right));
  const width = right - left;
  // En una página los campos van en tarjetas, con su margen: se mide sólo en un panel.
  if (kind === 'panel' && width < box.width * 0.8) {
    issues.push(`los campos ocupan ${Math.round(width)} de ${Math.round(box.width)}px`);
  }

  const buttons = [...root.querySelectorAll('button, a[href], [role="button"]')].filter(
    (b) => isShown(b) && !fields.some((f) => f === b || f.contains(b)),
  );

  // Las filas: campos que se superponen en vertical.
  const rows: Element[][] = [];
  for (const field of fields) {
    const r = rectOf.get(field)!;
    const row = rows.find((candidate) => overlapsVertically(r, rectOf.get(candidate[0])!));
    if (row) row.push(field);
    else rows.push([field]);
  }
  for (const row of rows) {
    const together = row.filter((f) => rectOf.get(f)!.width > width * 0.25);
    if (together.length > 1) {
      issues.push(`${together.map(nameOf).join(' y ')} comparten la fila`);
      continue;
    }
    const band = row.map((f) => rectOf.get(f)!);
    const top = Math.min(...band.map((r) => r.top));
    const bottom = Math.max(...band.map((r) => r.bottom));
    const attached = buttons
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.top < bottom - TOLERANCE && r.bottom > top + TOLERANCE);
    const extent = [...band, ...attached];
    const rowLeft = Math.min(...extent.map((r) => r.left));
    const rowRight = Math.max(...extent.map((r) => r.right));
    if (rowLeft > left + TOLERANCE || rowRight < right - TOLERANCE) {
      const first = row[0];
      issues.push(`${nameOf(first)} ocupa ${Math.round(rectOf.get(first)!.width)} de ${Math.round(width)}px`);
    }
  }

  for (const field of fields) {
    if (!field.matches('input, select, textarea')) continue;
    const size = parseFloat(getComputedStyle(field).fontSize);
    if (size < 16) issues.push(`${nameOf(field)} tiene letra de ${size}px: iOS hace zoom al tocarlo`);
  }

  const scrolls = (el: Element) => {
    for (let e: Element | null = el.parentElement; e && root.contains(e); e = e.parentElement) {
      const { overflowY } = getComputedStyle(e);
      if ((overflowY === 'auto' || overflowY === 'scroll') && e.scrollHeight > e.clientHeight) return true;
    }
    return false;
  };
  for (const button of [...root.querySelectorAll('button, a[href], [role="button"]')]) {
    if (button.closest('[aria-hidden="true"]')) continue;
    const r = button.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    for (let e: Element | null = button; e && e !== root.parentElement; e = e.parentElement) {
      if (getComputedStyle(e).opacity === '0') {
        issues.push(`${nameOf(button)} no se ve hasta pasar el mouse, y en el teléfono no hay mouse`);
        break;
      }
    }
    const outsideX = r.left < -1 || r.right > vw + 1;
    // En una página o en un cuerpo con scroll, lo de abajo se alcanza bajando.
    const outsideY = kind !== 'page' && !scrolls(button) && (r.top < -1 || r.bottom > vh + 1);
    if (outsideX || outsideY) issues.push(`${nameOf(button)} queda fuera de la pantalla`);
  }

  return issues;
}

test.describe('Formularios en el celular', () => {
  for (const form of FORMS) {
    test(`${form.name}: se lee entero a 375px`, async ({ page }) => {
      const root = await openForm(page, form);
      const issues = await root.evaluate(measure, form.kind);
      expect(issues, `${form.name} a 375px`).toEqual([]);
    });
  }
});
