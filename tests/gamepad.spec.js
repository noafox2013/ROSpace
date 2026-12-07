import { test, expect } from '@playwright/test';

test('controller starts a run, moves and looks, operates menus and releases input on disconnect', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 480, height: 400 });
  await page.addInitScript(() => {
    // Poll explicitly so input checks do not depend on the cost of rendering the world.
    window.requestAnimationFrame = () => 1;
    Object.defineProperty(document, 'hasFocus', { value: () => true });
    window.pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => window.pad.connected ? [window.pad] : [] });
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.stepController = (delta = 0.016) => updateController(delta);
      window.controllerState = () => ({ sprinting: state.sprinting, depth: state.depthInput, steer: state.steer, yaw: state.cameraOrbitYaw, jetpack: state.jetpackActive, laser: state.laserActive, weapon: state.weaponMode, firstPerson: state.firstPerson });
    ` });
  });
  const press = async index => {
    await page.evaluate(i => { window.pad.buttons[i].pressed = true; }, index);
    await page.evaluate(() => window.stepController());
    await page.evaluate(i => { window.pad.buttons[i].pressed = false; }, index);
    await page.evaluate(() => window.stepController());
  };
  const checkScrolling = async selector => {
    const result = await page.evaluate(selector => {
      const menu = document.querySelector(selector);
      const cursor = document.querySelector('#controller-cursor');
      const pointer = cursor.style.transform;
      const yaw = window.controllerState().yaw;
      menu.scrollTop = 0;
      window.pad.axes = [0, 0, 0, 1];
      for (let i = 0; i < 12; i++) window.stepController(0.04);
      const down = menu.scrollTop;
      window.pad.axes[3] = -1;
      for (let i = 0; i < 12; i++) window.stepController(0.04);
      window.pad.axes.fill(0);
      window.stepController();
      return { down: down * Number(getComputedStyle(menu).zoom), up: menu.scrollTop,
        pointerStable: cursor.style.transform === pointer, yawStable: window.controllerState().yaw === yaw };
    }, selector);
    expect(result.down).toBeGreaterThan(300);
    expect(result.up).toBe(0);
    expect(result.pointerStable).toBe(true);
    expect(result.yawStable).toBe(true);
  };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForFunction(() => typeof window.stepController === 'function', undefined, { polling: 100 });
  await page.bringToFront();
  await page.evaluate(() => window.stepController());
  await expect(page.locator('#controller-status')).toBeVisible();
  await press(0);
  await expect(page.locator('#overlay')).toHaveClass(/visible/);
  await press(7);
  await expect(page.locator('#controller-cursor')).toHaveCount(0);
  for (const x of [-1, 1]) {
    await page.evaluate(x => { window.pad.axes = [x, 0, 0, 0]; window.stepController(); }, x);
    expect(await page.evaluate(() => window.controllerState().steer)).toBe(0);
    expect(await page.evaluate(() => window.controllerState().depth)).toBe(0);
  }
  await page.evaluate(() => { window.pad.axes.fill(0); window.stepController(); });
  await page.evaluate(() => { window.pad.axes[1] = -0.35; window.stepController(); });
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(false);
  const walkingDepth = await page.evaluate(() => window.controllerState().depth);
  expect(walkingDepth).toBeGreaterThan(0);
  await page.evaluate(() => { window.pad.axes[1] = -1; window.stepController(); });
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(false);
  expect(await page.evaluate(() => window.controllerState().depth)).toBeGreaterThan(walkingDepth);
  await page.evaluate(() => { window.pad.buttons[6].pressed = true; window.stepController(); });
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(true);
  await page.evaluate(() => { window.pad.buttons[6].pressed = false; window.stepController(); });
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(true);
  for (const y of [0, 1, -0.35]) {
    await page.evaluate(y => { window.pad.axes[1] = y; window.stepController(); }, y);
    expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(y < 0);
  }
  await press(6);
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(false);
  await page.evaluate(() => { window.pad.buttons[10].pressed = true; window.stepController(); });
  expect(await page.evaluate(() => window.controllerState().jetpack)).toBe(true);
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(false);
  await page.evaluate(() => { window.pad.buttons[10].pressed = false; window.pad.axes[1] = 1; window.stepController(); });
  expect(await page.evaluate(() => window.controllerState().jetpack)).toBe(false);
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(false);
  await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
  await page.evaluate(() => { window.pad.axes[1] = -0.6; window.pad.axes[2] = 0.8; window.stepController(); });
  await expect.poll(() => page.evaluate(() => window.controllerState().depth)).toBeGreaterThan(0.3);
  await expect.poll(() => page.evaluate(() => window.controllerState().yaw)).not.toBe(0);
  await page.evaluate(() => { window.pad.axes.fill(0); window.stepController(); });
  await expect.poll(() => page.evaluate(() => window.controllerState().depth)).toBe(0);
  await page.evaluate(() => { window.pad.buttons[0].pressed = true; window.stepController(); });
  await expect.poll(() => page.evaluate(() => window.controllerState().jetpack)).toBe(true);
  await page.evaluate(() => { window.pad.buttons[0].pressed = false; window.stepController(); });
  await expect.poll(() => page.evaluate(() => window.controllerState().jetpack)).toBe(false);
  const weapon = await page.evaluate(() => window.controllerState().weapon);
  await press(5);
  await expect.poll(() => page.evaluate(() => window.controllerState().weapon)).not.toBe(weapon);
  await press(3);
  await expect(page.locator('#inventory')).toBeVisible();
  await checkScrolling('#inventory');
  await press(1);
  await expect(page.locator('#inventory')).not.toBeVisible();
  await press(9);
  await expect(page.locator('#pause-menu')).toBeVisible();
  await checkScrolling('#pause-menu');
  await press(13);
  await expect(page.locator('#language-select')).toBeFocused();
  await press(15);
  await expect(page.locator('#language-select')).toHaveValue('en');
  await expect(page.locator('#controller-cursor')).toBeVisible();
  const cursorMoved = await page.evaluate(() => {
    const cursor = document.querySelector('#controller-cursor');
    const before = cursor.getBoundingClientRect();
    window.pad.axes = [0.6, 0.6, 0, 0];
    window.stepController(0.04);
    const after = cursor.getBoundingClientRect();
    const target = document.querySelector('#resume-button').getBoundingClientRect();
    for (let i = 0; i < 100; i++) {
      const current = cursor.getBoundingClientRect();
      const dx = target.left + target.width / 2 - current.left;
      const dy = target.top + target.height / 2 - current.top;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) break;
      const raw = Math.min(1, distance / 60 + 0.2);
      window.pad.axes = [dx / distance * raw, dy / distance * raw, 0, 0];
      window.stepController(0.04);
    }
    window.pad.axes.fill(0);
    window.stepController();
    return { x: after.left - before.left, y: after.top - before.top };
  });
  expect(cursorMoved.x).toBeGreaterThan(0);
  expect(cursorMoved.x).toBeLessThan(12);
  expect(cursorMoved.y).toBeGreaterThan(0);
  await expect(page.locator('#resume-button')).toHaveClass(/controller-hover/);
  await page.evaluate(() => { window.pad.buttons[7].pressed = true; window.stepController(); });
  await expect(page.locator('#pause-menu')).not.toBeVisible();
  await page.evaluate(() => window.stepController());
  expect(await page.evaluate(() => window.controllerState().laser)).toBe(false);
  await page.evaluate(() => { window.pad.buttons[7].pressed = false; window.stepController(); });
  await page.keyboard.down('w');
  await page.keyboard.press('Shift');
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(true);
  await page.keyboard.press('Shift');
  expect(await page.evaluate(() => window.controllerState().sprinting)).toBe(false);
  await page.keyboard.up('w');
  await page.evaluate(() => { window.pad.axes[1] = -1; window.pad.buttons[7].pressed = true; window.stepController(); });
  await expect.poll(() => page.evaluate(() => window.controllerState().depth)).toBe(1);
  await page.evaluate(() => { window.pad.connected = false; window.stepController(); });
  await expect(page.locator('#pause-menu')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.controllerState().depth)).toBe(0);
  await expect.poll(() => page.evaluate(() => window.controllerState().laser)).toBe(false);
  expect(errors).toEqual([]);
});
