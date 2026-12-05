import { test, expect } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`inventory opens and fits at ${width}px`, async ({ page }) => {
    test.setTimeout(90000);
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.setViewportSize({ width, height: 844 });
    await page.goto('http://127.0.0.1:5173/');
    await page.locator('#start-button').click();
    await page.keyboard.press('e');
    const inventory = page.locator('#inventory');
    await expect(inventory).toBeVisible();
    await expect(page.locator('.equipment-card:visible')).toHaveCount(3);
    await expect(page.locator('.stone-thumbnail')).toHaveCount(5);
    await expect(page.locator('#inventory-salt')).toHaveText(/Salz.*Noch nicht gesammelt/);
    await expect(page.locator('#inventory-total')).toHaveText('0 gesammelt');
    expect(await inventory.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect.poll(() => page.locator('.stone-thumbnail').evaluateAll(images =>
      images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    const bounds = await inventory.boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    const scrollPosition = () => inventory.evaluate(element => element.scrollTop * Number(getComputedStyle(element).zoom));
    await page.mouse.wheel(0, 100);
    await expect.poll(scrollPosition).toBeGreaterThan(175);
    await page.mouse.wheel(0, -100);
    await expect.poll(scrollPosition).toBeLessThan(3);
    await page.locator('#astronaut-customize').click();
    await expect(page.locator('#astronaut-preview')).toBeVisible();
    expect(await inventory.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(inventory).not.toBeVisible();
  });
}
