import { test, expect } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

test.describe('CRUD e flussi operativi', () => {
  let createdCode = '';

  test('crea una maglietta, carica una foto e la modifica', async ({ page }) => {
    await page.goto('/aggiungi');
    await expect(page.getByRole('heading', { name: 'Aggiungi maglietta', level: 1 })).toBeVisible();
    await page.locator('#form-team').fill('Test E2E FC');
    await page.locator('#form-season').fill('2025/26');
    await page.locator('#form-player').fill('Giocatore Test');
    await page.locator('#form-number').fill('99');
    await page.locator('#form-size').selectOption('XL');
    await page.locator('#form-auth').selectOption('original');
    await page.locator('#form-condition').selectOption('excellent');
    await page.getByRole('button', { name: 'Salva maglietta' }).click();
    await expect(page).toHaveURL(/\/collezione\/\d+/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Test E2E FC', level: 1 })).toBeVisible();
    createdCode = (
      await page
        .getByText(/^KIT-\d{4}$/)
        .first()
        .innerText()
    ).trim();
    expect(createdCode).toMatch(/^KIT-\d{4}$/);

    await page
      .locator('input[type="file"][accept*="image/jpeg"]')
      .first()
      .setInputFiles('tests/e2e/fixtures/shirt.jpg');
    await expect(page.getByText('Fotografia caricata.')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#photos-section img').first()).toBeVisible();

    await page.getByRole('button', { name: 'Aggiungi ai preferiti' }).click();
    await expect(page.getByText('Aggiunta ai preferiti.')).toBeVisible();

    await page.getByRole('button', { name: 'Modifica', exact: true }).first().click();
    await page.locator('#form-notes').fill('Nota E2E persistente');
    await page.getByRole('button', { name: 'Salva', exact: true }).click();
    await expect(page).toHaveURL(/\/collezione\/\d+/, { timeout: 15_000 });
    await expect(page.getByText('Nota E2E persistente')).toBeVisible();
  });

  test('inserimento consecutivo conserva i campi comuni', async ({ page }) => {
    await page.goto('/aggiungi');
    await page.locator('#form-team').fill('Consecutiva E2E');
    await page.locator('#form-brand').fill('Kappa');
    await page.locator('#form-size').selectOption('M');
    await page.getByRole('button', { name: "Salva e aggiungi un'altra" }).click();
    await expect(page.getByText('Ora puoi inserire la successiva.')).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/aggiungi/);
    await expect(page.locator('#form-team')).toHaveValue('Consecutiva E2E');
    await expect(page.locator('#form-brand')).toHaveValue('Kappa');
    await expect(page.locator('#form-size')).toHaveValue('M');
  });

  test('spostamento massivo, cestino e ripristino', async ({ page }) => {
    await page.goto('/collezione?q=Consecutiva%20E2E');
    await expect(page.locator('article').first()).toBeVisible();
    await page.locator('article input[type="checkbox"]').first().check();
    const bulkBar = page.getByTestId('bulk-bar');
    await expect(bulkBar.getByText(/1 selezionat/)).toBeVisible();
    await bulkBar.getByRole('button', { name: 'Sposta in posizione' }).click();
    const moveDialog = page.getByRole('dialog');
    const option = moveDialog.locator('#move-location option').nth(1);
    const locationValue = await option.getAttribute('value');
    await moveDialog.locator('#move-location').selectOption(locationValue ?? '');
    await moveDialog.getByRole('button', { name: 'Sposta', exact: true }).click();
    await expect(page.getByText('Posizione aggiornata.').or(page.getByText(/Spostate 1 magliette/))).toBeVisible();

    await page.locator('article input[type="checkbox"]').first().check();
    await page.getByTestId('bulk-bar').getByRole('button', { name: 'Elimina', exact: true }).click();
    const confirmDialog = page.getByRole('dialog');
    await confirmDialog.getByRole('button', { name: 'Sposta nel cestino' }).click();
    await expect(page.getByText(/Spostate nel cestino 1 magliette/)).toBeVisible({ timeout: 15_000 });

    await page.goto('/cestino?q=Consecutiva%20E2E');
    await expect(page.locator('article').first()).toBeVisible();
    await page.locator('article').first().getByRole('button', { name: 'Altre azioni' }).click();
    await page.getByRole('menuitem', { name: 'Ripristina' }).click();
    await expect(page.getByText('Maglietta ripristinata.')).toBeVisible({ timeout: 15_000 });
    await page.goto('/collezione?q=Consecutiva%20E2E');
    await expect(page.locator('article').first()).toBeVisible();
  });

  test('filtri, vista salvata e preferiti', async ({ page }) => {
    await page.goto('/collezione?q=Test%20E2E%20FC');
    await expect(page.locator('article').first()).toBeVisible();
    await page.getByRole('button', { name: /Filtri/ }).click();
    const drawer = page.getByRole('dialog');
    await drawer.locator('select[id$="-auth"]').selectOption('original');
    await drawer.getByRole('button', { name: 'Applica' }).click();
    await expect(page.getByText('Autenticità: Originale')).toBeVisible();
    await page.getByRole('button', { name: 'Viste salvate' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByPlaceholder('Nome della vista').fill('E2E Originali');
    await modal.getByRole('button', { name: 'Salva' }).click();
    await expect(page.getByText('Vista salvata.')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('link', { name: 'Preferiti', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Preferiti', level: 1 })).toBeVisible();
    await page.goto('/da-vendere');
    await expect(page.getByRole('heading', { name: 'Da vendere', level: 1 })).toBeVisible();
  });
});
