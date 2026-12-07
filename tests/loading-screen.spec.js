import { expect, test } from '@playwright/test';

test('the loading screen precedes the playable start menu', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  let release;
  const mainModule = new Promise(resolve => { release = resolve; });
  await page.route('**/src/main.js*', async route => {
    await mainModule;
    await route.continue();
  });

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
  try {
    await expect(page.locator('#loading-screen').getByRole('status')).toHaveText('Spiel wird geladen …');
    expect(await page.locator('#app').evaluate(app => app.inert)).toBe(true);
  } finally {
    release();
  }
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 60000 });
  expect(await page.locator('#app').evaluate(app => app.inert)).toBe(false);
  await page.locator('#start-button').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
});

test('a failed game load shows a retry action', async ({ page }) => {
  await page.route('**/src/main.js*', route => route.abort());
  await page.goto('http://127.0.0.1:5173/');
  await expect(page.locator('#loading-status')).toHaveText('Das Spiel konnte nicht geladen werden.');
  await expect(page.getByRole('button', { name: 'Erneut versuchen' })).toBeVisible();
});
