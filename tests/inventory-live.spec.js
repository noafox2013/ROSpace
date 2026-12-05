import { test, expect } from '@playwright/test';

test('world and gravity continue in inventory, and death closes it', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.prepareInventoryFlight = () => { state.flightHeight = 20; state.flightVelocity = 0; };
      window.readInventoryFlight = () => state.flightHeight;
      window.advanceInventoryFlight = () => { for (let i = 0; i < 10; i++) updateGame(0.04); };
      window.endInventoryRun = () => gameOver('Test');
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#start-button').click();
  await page.evaluate(() => window.prepareInventoryFlight());
  await page.keyboard.press('e');
  await expect(page.locator('#inventory')).toBeVisible();
  const height = await page.evaluate(() => window.readInventoryFlight());
  await page.evaluate(() => window.advanceInventoryFlight());
  expect(await page.evaluate(() => window.readInventoryFlight())).toBeLessThan(height - 0.2);
  await expect(page.locator('#inventory')).toBeVisible();
  await page.evaluate(() => window.endInventoryRun());
  await expect(page.locator('#inventory')).toBeHidden();
  await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
});
