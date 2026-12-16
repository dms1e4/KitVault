import { test, expect } from '@playwright/test';

test.describe('flussi desktop', () => {
  test('dashboard, statistiche e navigazione principale', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await expect(page.getByText('La mia collezione')).toBeVisible();
    await expect(page.getByText('Distribuzione per squadra')).toBeVisible();
    await expect(page.getByText('Crescita della collezione')).toBeVisible();

    await page.getByRole('link', { name: 'Statistiche', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Statistiche', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Brand', exact: true }).click();
    await expect(page.getByText('Distribuzione: Brand')).toBeVisible();
    await expect(page.getByText('Crescita nel tempo')).toBeVisible();

    await page.getByRole('link', { name: 'Squadre', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Squadre', level: 1 })).toBeVisible();
  });

  test('collezione: ricerca, tre viste e dettaglio', async ({ page }) => {
    await page.goto('/collezione');
    await expect(page.getByRole('heading', { name: 'Collezione', level: 1 })).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible();

    const firstCode = (await page.locator('article .font-mono').first().innerText()).trim();
    await page.getByRole('searchbox', { name: 'Cerca nella collezione' }).fill(firstCode);
    await expect(page.locator('article')).toHaveCount(1);

    await page.getByRole('button', { name: 'Lista' }).click();
    await expect(page.getByText(firstCode, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tabella' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByText(firstCode, { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Galleria' }).click();
    await page.locator('article').first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/collezione\/\d+/);
    await expect(page.getByText(firstCode, { exact: true })).toBeVisible();
    await expect(page.getByText('Codice QR')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fotografie' })).toBeVisible();
  });

  test('posizioni: crea, apri e verifica occupazione', async ({ page }) => {
    await page.goto('/posizioni');
    await expect(page.getByRole('heading', { name: 'Posizioni fisiche', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Nuova posizione' }).click();
    await page.locator('#loc-name').fill('E2E Cassetto');
    await page.locator('#loc-type').selectOption('drawer');
    await page.locator('#loc-capacity').fill('12');
    await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
    await expect(page.getByText('Posizione creata.')).toBeVisible();
    await expect(page.getByText('E2E Cassetto').first()).toBeVisible();

    await page
      .getByRole('link', { name: /E2E Cassetto/ })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: 'E2E Cassetto', level: 1 })).toBeVisible();
    await expect(page.getByText('Dirette')).toBeVisible();
    await expect(page.getByText('Capienza').first()).toBeVisible();
    await expect(page.getByText('QR posizione')).toBeVisible();
  });

  test('stampa etichette con QR locali e barra laterale', async ({ page }) => {
    await page.goto('/stampa-etichette?type=locations');
    await expect(page.getByText('Stampa etichette').first()).toBeVisible();
    const sidebar = page.locator('aside').first();
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Stampa etichette' })).toHaveClass(/bg-accent-soft/);
    await expect(page.locator('.print-label').first()).toBeVisible();
    const images = page.locator('.print-label img');
    await expect(images.first()).toBeVisible();
    const src = await images.first().getAttribute('src');
    expect(src).toContain('/api/qr.svg');
    await expect(page.getByRole('button', { name: 'Stampa foglio' })).toBeEnabled();
    await page.emulateMedia({ media: 'print' });
    await expect(sidebar).toBeHidden();
    await expect(page.getByRole('button', { name: 'Stampa foglio' })).toBeHidden();
    await expect(page.locator('.print-label').first()).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
  });

  test('squadre: logo manuale e import da API-Football', async ({ page }) => {
    await page.goto('/squadre');
    await expect(page.getByRole('heading', { name: 'Squadre', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Nuova squadra', exact: true }).click();
    const createDialog = page.getByRole('dialog');
    await createDialog.locator('#team-create-name').fill('Team Logo E2E');
    await createDialog.locator('#team-create-logo').setInputFiles('tests/e2e/fixtures/shirt.jpg');
    await createDialog.getByRole('button', { name: 'Salva', exact: true }).click();
    await expect(page.getByText('Squadra creata.')).toBeVisible();
    const manualCard = page.locator('article').filter({ hasText: 'Team Logo E2E' });
    await expect(manualCard).toBeVisible();
    await expect(manualCard.locator('img[src^="/media/teams/"]')).toBeVisible();

    await page.goto('/impostazioni');
    await page.getByRole('button', { name: 'Preferenze', exact: true }).click();
    await expect(page.getByText('Nessuna chiave configurata')).toBeVisible();
    await page.locator('#settings-football-key').fill('e2e-football-key');
    await page.getByRole('button', { name: 'Salva chiave', exact: true }).click();
    await expect(page.getByText('Chiave API-Football salvata.')).toBeVisible();
    await expect(page.getByText('Chiave configurata', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Verifica connessione', exact: true }).click();
    await expect(page.getByText('Piano: Free', { exact: true })).toBeVisible();

    await page.goto('/squadre');
    await page.getByRole('button', { name: 'Importa da API-Football', exact: true }).click();
    const importDialog = page.getByRole('dialog');
    await expect(importDialog.getByRole('heading', { name: 'Importa squadre da API-Football' })).toBeVisible();
    await importDialog.locator('#football-team-query').fill('E2E');
    await importDialog.getByRole('button', { name: 'Cerca squadra', exact: true }).click();
    await expect(importDialog.getByText('E2E Calcio', { exact: true })).toBeVisible();
    await expect(importDialog.getByText('E2E United', { exact: true })).toBeVisible();
    await importDialog.getByRole('button', { name: 'Seleziona tutte', exact: true }).click();
    await importDialog.getByRole('button', { name: 'Importa selezionate', exact: true }).click();
    await expect(importDialog.getByText(/Importazione completata: 2 nuove/)).toBeVisible({ timeout: 15_000 });
    await importDialog.getByRole('button', { name: 'Chiudi' }).last().click();
    const importedCard = page.locator('article').filter({ hasText: 'E2E Calcio' });
    await expect(importedCard).toBeVisible();
    await expect(importedCard.locator('img[src^="/media/teams/"]')).toBeVisible();
  });

  test('impostazioni: preferenze, export CSV e backup', async ({ page }) => {
    await page.goto('/impostazioni');
    await expect(page.getByRole('heading', { name: 'Impostazioni', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Preferenze', exact: true }).click();
    await page.locator('#settings-title').fill('Collezione E2E');
    await page.getByRole('button', { name: 'Salva preferenze', exact: true }).click();
    await expect(page.getByText('Preferenze salvate.')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Preferenze', exact: true }).click();
    await expect(page.locator('#settings-title')).toHaveValue('Collezione E2E');

    await page.getByRole('button', { name: 'Dati', exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Esporta CSV' }).click(),
    ]);
    expect(download.suggestedFilename()).toContain('.csv');

    await page.getByRole('button', { name: 'Crea backup sul server' }).click();
    await expect(page.getByText('Backup creato.')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/kitvault-backup-.*\.zip/).first()).toBeVisible();
  });

  test('PWA: manifest e service worker attivi', async ({ page }) => {
    await page.goto('/');
    const manifestHref = await page.locator('link[rel="manifest"]').first().getAttribute('href');
    expect(manifestHref).toBe('/manifest.webmanifest');
    const manifestResponse = await page.request.get('/manifest.webmanifest');
    expect(manifestResponse.ok()).toBe(true);
    const manifest = (await manifestResponse.json()) as { name: string; display: string; icons: unknown[] };
    expect(manifest.name).toContain('KitVault');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    const active = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await navigator.serviceWorker.ready;
      return Boolean(registration.active);
    });
    expect(active).toBe(true);
  });

  test('PWA: fallback offline quando il server non è raggiungibile', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 15_000 });
    await context.setOffline(true);
    try {
      await page.goto('/pagina-offline-test', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Server non raggiungibile')).toBeVisible({ timeout: 15_000 });
    } finally {
      await context.setOffline(false);
    }
  });
});
