import { test, expect } from '@playwright/test';

test.describe('esperienza smartphone', () => {
  test('navigazione mobile, collezione e inserimento rapido', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    const mobileNav = page.getByRole('navigation', { name: 'Navigazione mobile' });
    await expect(mobileNav).toBeVisible();

    await mobileNav.getByRole('link', { name: 'Collezione' }).click();
    await expect(page.getByRole('heading', { name: 'Collezione', level: 1 })).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible();
    const box = await page.locator('article').first().boundingBox();
    expect(box?.width ?? 0).toBeLessThan(300);

    await page.locator('article').first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/collezione\/\d+/);
    await expect(page.getByText(/^KIT-\d{4}$/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scatta foto' })).toBeVisible();

    await mobileNav.getByRole('link', { name: 'Aggiungi maglietta' }).click();
    await expect(page.getByRole('heading', { name: 'Aggiungi maglietta', level: 1 })).toBeVisible();
    await expect(page.getByText('Dati sportivi')).toBeVisible();
    await expect(page.getByText('Vestibilità e misure')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Mostra tutti i campi' })).toBeVisible();
    await page.getByRole('button', { name: 'Mostra tutti i campi' }).click();
    await expect(page.getByText('Vestibilità e misure')).toBeVisible();
    await page.getByRole('button', { name: 'Inserimento rapido' }).click();
    await expect(page.getByText('Vestibilità e misure')).toBeHidden();
  });

  test('menu altro e pagina squadre', async ({ page }) => {
    await page.goto('/');
    const mobileNav = page.getByRole('navigation', { name: 'Navigazione mobile' });
    await mobileNav.getByRole('button', { name: 'Altro' }).click();
    await expect(page.getByRole('heading', { name: 'Altro' })).toBeVisible();
    await page.getByRole('link', { name: 'Squadre', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Squadre', level: 1 })).toBeVisible();
    await expect(page.getByPlaceholder('Cerca una squadra…')).toBeVisible();
  });

  test('PWA: service worker attivo su viewport mobile', async ({ page }) => {
    await page.goto('/');
    const active = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return Boolean(registration.active);
    });
    expect(active).toBe(true);
    const touch = await page.evaluate(() => 'ontouchstart' in window);
    expect(touch).toBe(true);
  });
});
