import { expect, test } from '@playwright/test';

test('in-game dialogs double their controls and stay inside the viewport or player half', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1680, height: 960 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    HTMLCanvasElement.prototype.requestPointerLock = async () => {};
    Object.defineProperty(document, 'hasFocus', { value: () => true });
    window.menuPads = [];
    navigator.getGamepads = () => window.menuPads;
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.stepInventoryControllers = () => { updateController(0.04); updateGame(0.04); updateSplitScreenPartner(0.04); };
      window.partnerPosition = () => splitScreenPartner.snapshot().slice(0, 2);
      window.primaryPosition = () => [ship.position.x, ship.position.z];
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 60000 });
  const layout = await page.evaluate(() => {
    const menu = document.querySelector('#vehicle-call-menu');
    const button = menu.querySelector('#vehicle-call-close');
    const bounds = element => element.getBoundingClientRect().toJSON();
    menu.showModal();
    const enlarged = [bounds(menu), bounds(button)];
    menu.style.zoom = '1';
    const original = [bounds(menu), bounds(button)];
    menu.style.removeProperty('zoom');
    menu.close();

    const inventory = document.querySelector('#inventory');
    const close = inventory.querySelector('#inventory-close');
    inventory.showModal();
    const compact = [bounds(inventory), bounds(close)];
    inventory.style.setProperty('--inventory-size', '1');
    const fullSize = [bounds(inventory), bounds(close)];
    inventory.style.removeProperty('--inventory-size');
    inventory.close();

    const dialogs = [...document.querySelectorAll('dialog:not(#delete-save-dialog)')].map(dialog => {
      dialog.showModal();
      const rect = bounds(dialog);
      const result = {
        zoom: Number(getComputedStyle(dialog).zoom),
        expected: dialog.matches('.inventory-window') ? 1.4 : 2,
        fits: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      };
      dialog.close();
      return result;
    });
    return { enlarged, original, compact, fullSize, dialogs, start: getComputedStyle(document.querySelector('#start-button')).zoom,
      deletion: getComputedStyle(document.querySelector('#delete-save-dialog')).zoom };
  });
  expect(layout.start).toBe('1');
  expect(layout.deletion).toBe('1');
  expect(layout.dialogs.every(({ zoom, expected, fits }) => zoom === expected && fits)).toBe(true);
  expect(layout.enlarged[0].width / layout.original[0].width).toBeCloseTo(2, 1);
  expect(layout.enlarged[1].height / layout.original[1].height).toBeCloseTo(2, 1);
  expect(layout.compact[0].width / layout.fullSize[0].width).toBeCloseTo(0.7, 1);
  expect(layout.compact[0].height / layout.fullSize[0].height).toBeCloseTo(0.7, 1);
  expect(layout.compact[1].height / layout.fullSize[1].height).toBeCloseTo(0.7, 1);

  await page.setViewportSize({ width: 1120, height: 760 });
  await page.locator('#split-screen-start').click();
  const inventory = page.locator('#inventory');
  const partnerInventory = page.locator('#partner-inventory');
  await page.keyboard.press('e');
  await expect(inventory).toHaveAttribute('data-side', 'left');
  const left = await inventory.boundingBox();
  expect(left.width).toBeCloseTo((560 - 16) * 0.7, 0);
  expect(left.x + left.width).toBeLessThanOrEqual(560);
  await page.keyboard.press('u');
  await expect(inventory).toBeVisible();
  await expect(partnerInventory).toHaveAttribute('data-side', 'right');
  await expect(page.locator('#inventory-toggle-key')).toHaveText('E');
  await expect(page.locator('#partner-inventory-toggle-key')).toHaveText('U');
  const right = await partnerInventory.boundingBox();
  expect(right.x).toBeGreaterThanOrEqual(560);
  expect(right.x + right.width).toBeLessThanOrEqual(1120);
  expect(right.y + right.height).toBeLessThanOrEqual(760);

  await page.keyboard.press('e');
  const primaryBefore = await page.evaluate(() => window.primaryPosition());
  await page.evaluate(() => {
    window.menuPads = [{ index: 0, connected: true, mapping: 'standard', axes: [0, -1, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }];
    for (let i = 0; i < 20; i++) window.stepInventoryControllers();
  });
  const primaryAfter = await page.evaluate(() => window.primaryPosition());
  expect(Math.hypot(primaryAfter[0] - primaryBefore[0], primaryAfter[1] - primaryBefore[1])).toBeGreaterThan(1);
  await expect(partnerInventory).toBeVisible();
  await page.keyboard.press('u');
  await page.evaluate(() => {
    window.menuPads = [0, 1].map(index => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }));
    window.stepInventoryControllers();
    for (const pad of window.menuPads) pad.buttons[3].pressed = true;
    window.stepInventoryControllers();
  });
  await expect(inventory).toBeVisible();
  await expect(partnerInventory).toBeVisible();
  const scrolled = await page.evaluate(() => {
    for (const pad of window.menuPads) pad.buttons[3].pressed = false;
    window.stepInventoryControllers();
    for (const pad of window.menuPads) pad.axes[3] = 1;
    for (let i = 0; i < 12; i++) window.stepInventoryControllers();
    const offsets = [...document.querySelectorAll('.inventory-window')].map(dialog =>
      dialog.scrollTop * Number(getComputedStyle(dialog).zoom));
    window.menuPads[1].buttons[3].pressed = true;
    window.stepInventoryControllers();
    return offsets;
  });
  expect(scrolled.every(offset => offset > 300)).toBe(true);
  await expect(partnerInventory).toBeHidden();
  await expect(inventory).toBeVisible();

  const before = await page.evaluate(() => window.partnerPosition());
  await page.evaluate(() => {
    window.menuPads[1].buttons[3].pressed = false;
    window.menuPads[1].axes[1] = -1;
    for (let i = 0; i < 20; i++) window.stepInventoryControllers();
  });
  const after = await page.evaluate(() => window.partnerPosition());
  expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeGreaterThan(1);
  await expect(page.locator('#pause-menu')).toBeHidden();
  await expect(inventory).toBeVisible();

  const rawBefore = await page.evaluate(() => window.partnerPosition());
  const primaryWhileOpen = await page.evaluate(() => window.primaryPosition());
  await page.evaluate(() => {
    window.menuPads[1].mapping = '';
    for (let i = 0; i < 20; i++) window.stepInventoryControllers();
  });
  const rawAfter = await page.evaluate(() => window.partnerPosition());
  expect(Math.hypot(rawAfter[0] - rawBefore[0], rawAfter[1] - rawBefore[1])).toBeGreaterThan(1);
  expect(await page.evaluate(() => window.primaryPosition())).toEqual(primaryWhileOpen);
  await page.keyboard.press('e');
  await page.keyboard.press('Escape');
  await expect(page.locator('#primary-controller-connection')).toHaveText('Controller verbunden');
  await expect(page.locator('#partner-controller-connection')).toHaveText('Nur linker Stick erkannt');
});
