import { expect, test, type Page } from '@playwright/test';
import { createProjectViaForm } from './helpers/projects';
import { appUrl, loginWith, registerWith } from './helpers/auth';
import { requiresApi } from './helpers/api';

/**
 * La suscripción, desde la pantalla. Lo que fija este spec es lo que una
 * persona ve el primer día, que es lo que más se rompe sin que nadie note:
 *
 * - quien se registra arranca su plan Gratis (30 días), sin tarjeta, y
 *   puede pasar a Pro desde el primer día sin esperar a la cuarta obra;
 * - con el plan Gratis la cuarta obra no entra al alta: abre el pase a Pro,
 *   con el monto (plan + la cuarta) y la advertencia de que se pierden los días.
 *
 * No paga: el cobro con tarjeta vive en Stripe y el de bolívares necesita
 * cuentas configuradas y un admin. Eso lo cubren los tests de la API.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const RUN_ID = Date.now();

/**
 * El precio de hoy: dentro de la ventana de lanzamiento lleva su descuento.
 * Copia de `LAUNCH_PROMO` (`@luma/shared/billing`): e2e no importa los paquetes.
 * Así el spec no se pone en rojo cuando la ventana abre o cierra.
 */
const LAUNCH_PROMO = {
  startsAt: new Date('2026-12-19T04:00:00.000Z'),
  endsAt: new Date('2027-03-01T04:00:00.000Z'),
  percentOff: 50,
};
const now = new Date();
const promoOn = now >= LAUNCH_PROMO.startsAt && now < LAUNCH_PROMO.endsAt;
const today = (full: number) => (promoOn ? (full * (100 - LAUNCH_PROMO.percentOff)) / 100 : full);
const usd = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PASSWORD = 'E2eProyecto1234!';

async function createProject(page: Page, name: string) {
  await page.goto(appUrl('/admin/proyectos/nuevo'));
  await createProjectViaForm(page, {
    name: name,
    location: 'Caracas',
    start: '2026-11-01',
    end: '2026-12-15',
    currency: 'USD',
  });
  await expect(page).toHaveURL(/\/admin\/proyectos\/[a-f0-9]+$/);
}

requiresApi();

test.describe('suscripción', () => {
  test('el registro arranca el plan Gratis, se puede pasar a Pro y la cuarta obra lo pide', async ({
    page,
  }) => {
    const email = `e2e-sub-${RUN_ID}@luma.test`;
    await registerWith(page, `Suscripción E2E ${RUN_ID}`, email, PASSWORD);
    await loginWith(page, email, PASSWORD);

    // Mes gratis, desde el avatar: lleva a la cuenta y la pestaña Suscripción.
    await page.goto(appUrl('/admin'));
    await page.getByTestId('user-menu').click();
    await page.getByRole('tab', { name: 'Suscripción' }).click();
    await expect(page).toHaveURL(/\/admin\/settings\/subscription$/);
    await expect(page.getByText('Gratis', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Plan Gratis: te quedan 30 días/)).toBeVisible();
    // Pasar a Pro no espera a la cuarta obra: está desde el primer día.
    await page.getByTestId('plan-cta-pro').click();
    await expect(page.getByText(`Hoy pagás US$ ${usd(today(39))} por el primer mes.`)).toBeVisible();
    await page.keyboard.press('Escape');

    for (const n of [1, 2, 3]) await createProject(page, `Obra ${n} suscripción ${RUN_ID}`);

    // La cuarta no entra al alta: abre el pase al plan.
    await page.goto(appUrl('/admin'));
    await page.getByRole('button', { name: /nueva obra/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Pasá a Pro para crear tu cuarta obra')).toBeVisible();
    await expect(dialog.getByText(`Hoy pagás US$ ${usd(today(47))} por el primer mes.`)).toBeVisible();
    await expect(dialog.getByText(/se pierden/)).toBeVisible();
    await expect(page).toHaveURL(/\/admin$/);
  });
});
