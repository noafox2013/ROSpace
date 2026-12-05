import { expect, test } from '@playwright/test';

test('players can rotate their astronaut and save independent body and jetpack colors', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1120, height: 760 });
  await page.addInitScript(() => {
    window.restoreAnimationFrame = () => { window.requestAnimationFrame = nativeAnimationFrame; };
    const nativeAnimationFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 1;
    HTMLCanvasElement.prototype.requestPointerLock = async () => {};
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.readAstronautColors = () => {
        const leftArm = limbRig.find(rig => rig.side > 0).upperArm;
        const rightArm = limbRig.find(rig => rig.side < 0).upperArm;
        return Object.fromEntries(Object.entries({ torso, helmet, visor, leftArm, rightArm, jetpack: backpack.children[1] })
          .map(([key, mesh]) => [key, [mesh, clonePartnerNode(mesh)].map(actor => actor.material.color.getHexString())]));
      };
      window.isPartnerWalking = () => splitScreenPartner.keys.has('ArrowUp');
    ` });
  });
  const panel = page.locator('#astronaut-customizer');
  const toggle = page.locator('#astronaut-customize');
  const primary = page.locator('#inventory');
  const partner = page.locator('#partner-inventory');
  const partnerToggle = page.locator('#partner-astronaut-customize');
  const part = (key, menu = primary) => menu.locator(`[data-astronaut-part="${key}"]`);
  const paint = (key, menu = primary) => menu.locator(`[data-astronaut-color="${key}"]`);
  const preview = page.locator('#astronaut-preview');
  const previewImage = () => preview.evaluate(canvas => canvas.toDataURL());
  const color = async (partKey, paintKey, menu = primary) => {
    await part(partKey, menu).click();
    await paint(paintKey, menu).click();
    await expect(paint(paintKey, menu)).toHaveAttribute('aria-pressed', 'true');
  };
  const colors = () => page.evaluate(() => window.readAstronautColors());
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#split-screen-start').click();
  const defaults = await colors();

  await page.keyboard.press('e');
  await expect(toggle).toHaveText('Astronaut anpassen');
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(panel).toBeVisible();
  await expect(preview).toBeInViewport({ ratio: 0.95 });
  const originalPreview = await previewImage();
  expect(await preview.evaluate(canvas => canvas.getContext('2d').getImageData(200, 190, 1, 1).data[3])).toBeGreaterThan(0);
  expect((await preview.boundingBox()).height).toBeGreaterThan(230);
  expect(await page.locator('#astronaut-palette button:visible').count()).toBeGreaterThanOrEqual(25);
  await page.getByRole('button', { name: 'Nach rechts drehen' }).click();
  const turned = await previewImage();
  expect(turned).not.toEqual(originalPreview);
  await page.evaluate(() => window.restoreAnimationFrame());
  const bounds = await preview.boundingBox();
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX - 82, centerY, { steps: 5 });
  await page.mouse.up();
  await expect.poll(previewImage).not.toEqual(turned);

  await color('suit', 'ice');
  await color('visor', 'violet');
  await color('left-upper-arm', 'lime');
  await color('jetpack', 'red');
  await preview.scrollIntoViewIfNeeded();
  await expect(preview).toBeInViewport({ ratio: 0.90 });
  await part('suit').focus();
  await page.keyboard.down('ArrowUp');
  expect(await page.evaluate(() => window.isPartnerWalking())).toBe(true);
  await page.keyboard.up('ArrowUp');
  const firstPlayer = await colors();
  expect(firstPlayer).toEqual({ torso: ['53a6cf', defaults.torso[1]], helmet: defaults.helmet,
    visor: ['936bc2', defaults.visor[1]], leftArm: ['a5cf4a', defaults.leftArm[1]],
    rightArm: ['53a6cf', defaults.rightArm[1]], jetpack: ['e14a52', defaults.jetpack[1]] });
  expect(await previewImage()).not.toEqual(originalPreview);
  await preview.screenshot({ path: testInfo.outputPath('astronaut-customizer.png') });

  const firstPreview = await previewImage();
  await page.keyboard.press('u');
  await expect(partnerToggle).toHaveAttribute('aria-expanded', 'false');
  await partnerToggle.click();
  await expect(paint('original', partner)).toHaveAttribute('aria-pressed', 'true');
  await color('suit', 'rust', partner);
  await color('helmet', 'graphite', partner);
  await color('right-upper-arm', 'gold', partner);
  await color('jetpack', 'teal', partner);
  await expect(panel).toBeVisible();
  expect(await previewImage()).toEqual(firstPreview);
  const customized = await colors();
  expect(customized).toEqual({ torso: ['53a6cf', 'c75b36'], helmet: [defaults.helmet[0], '515b65'],
    visor: firstPlayer.visor, leftArm: ['a5cf4a', 'c75b36'], rightArm: ['53a6cf', 'dab24f'], jetpack: ['e14a52', '35c5c5'] });

  await page.locator('#inventory-close').click();
  await expect(partner).toBeVisible();
  await page.keyboard.press('u');
  await page.keyboard.press('Escape');
  await page.locator('#language-select').selectOption('en');
  await page.locator('#quit-button').click();
  await page.locator('#load-button').click();
  expect(await colors()).toEqual(customized);
  await page.keyboard.press('u');
  await expect(partnerToggle).toHaveText('Customize astronaut');
  await partnerToggle.click();
  await expect(paint('rust', partner)).toHaveAttribute('aria-pressed', 'true');
  await expect(paint('ice', partner)).toHaveAccessibleName('Ice blue');
  await part('jetpack', partner).click();
  await expect(paint('teal', partner)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#partner-astronaut-reset').click();
  expect(await colors()).toEqual(firstPlayer);
});
