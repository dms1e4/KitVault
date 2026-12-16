import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';

const authFile = 'tests/e2e/.auth/user.json';

setup('completa il setup iniziale e salva la sessione', async ({ page }) => {
  fs.mkdirSync('tests/e2e/.auth', { recursive: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Configura KitVault' })).toBeVisible();
  await page.locator('#auth-username').fill('admin');
  await page.locator('#auth-password').fill('E2EPassword123!');
  await page.locator('#auth-confirm').fill('E2EPassword123!');
  await page.getByRole('button', { name: 'Crea account e inizia' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await page.context().storageState({ path: authFile });
});
