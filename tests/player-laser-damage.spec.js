import { expect, test } from '@playwright/test';

test('both players deal seven laser damage and have independent hand laser and jetpack cooldowns', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 960, height: 540 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    HTMLCanvasElement.prototype.requestPointerLock = async () => {};
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      const cover = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.5), new THREE.MeshBasicMaterial());
      window.duel = {
        positionPlayers() {
          const x = 400, z = -400;
          const y = Math.max(terrainHeight(x, z), terrainHeight(x, z + 8)) + 26;
          ship.position.set(x, y, z + 8);
          Object.assign(state, { firstPerson: true, faceYaw: Math.PI, cameraOrbitYaw: Math.PI,
            cameraPitch: -0.12, flightHeight: y - terrainHeight(x, z + 8) - 1 });
          setDefaultCameraPerspective();
          splitScreenPartner.setFirstPerson(true);
          splitScreenPartner.reset(ship.position, 0, [x, z, 0, y - terrainHeight(x, z) - 1]);
          cover.position.set(x, y, z + 4);
          cover.updateMatrixWorld(true);
          buildingAndTruck.push(cover);
        },
        removeCover() { buildingAndTruck.splice(buildingAndTruck.indexOf(cover), 1); },
        tickBeam(player, elapsed = 0) {
          updatePlayerBeamCooldowns(elapsed);
          updateToolCooldowns(elapsed);
          if (player === 1) updateLaser(0.04);
          else updateSplitScreenPartner(0);
        },
        firePrimaryShot() { updateLaser(0.04); updateLaserShots(0.04); },
        firePartnerShot() { updateSplitScreenPartner(0); },
        advanceShots() { for (let i = 0; i < 10; i++) updateLaserShots(0.04); },
        wait(seconds) { updateToolCooldowns(seconds); },
        jetpack(player, elapsed = 0) {
          updateToolCooldowns(elapsed);
          if (player === 1) updateJetpack(0.04);
          else updateSplitScreenPartner(0.04);
          return playerTools[player - 1].jetpack.active;
        },
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#split-screen-start').click();
  await page.evaluate(() => window.duel.positionPlayers());

  const canvas = page.locator('#game-canvas');
  const health = page.locator('#health');
  const partnerHealth = page.locator('#partner-health');
  await canvas.dispatchEvent('pointerdown', { button: 0 });
  await page.evaluate(() => window.duel.tickBeam(1));
  await expect(partnerHealth).toHaveText('100');
  await page.evaluate(() => {
    window.duel.removeCover();
    for (let i = 0; i < 5; i++) window.duel.tickBeam(1, 0.04);
  });
  await expect(partnerHealth).toHaveText('93');
  await expect(health).toHaveText('100');
  await page.evaluate(() => window.duel.tickBeam(1, 0.33));
  await expect(partnerHealth).toHaveText('93');
  await page.evaluate(() => window.duel.tickBeam(1, 0.02));
  await expect(partnerHealth).toHaveText('86');
  await canvas.dispatchEvent('pointerup', { button: 0 });

  await page.keyboard.down('Enter');
  await page.evaluate(() => window.duel.tickBeam(2));
  await page.keyboard.up('Enter');
  await expect(health).toHaveText('93');
  await expect(partnerHealth).toHaveText('86');

  await page.keyboard.press('g');
  await canvas.dispatchEvent('pointerdown', { button: 0 });
  await page.evaluate(() => window.duel.firePrimaryShot());
  await page.evaluate(() => window.duel.advanceShots());
  await expect(partnerHealth).toHaveText('86');
  await page.evaluate(() => {
    window.duel.wait(0.5);
    window.duel.firePrimaryShot();
    window.duel.firePrimaryShot();
  });
  await canvas.dispatchEvent('pointerup', { button: 0 });
  await page.evaluate(() => window.duel.advanceShots());
  await expect(partnerHealth).toHaveText('79');
  await expect(health).toHaveText('93');

  await page.keyboard.press('b');
  await page.keyboard.down('Enter');
  await page.evaluate(() => { window.duel.wait(0.5); window.duel.firePartnerShot(); });
  await page.keyboard.up('Enter');
  await page.evaluate(() => window.duel.advanceShots());
  await expect(health).toHaveText('86');
  await expect(partnerHealth).toHaveText('79');

  for (const [player, key] of [[1, 'Space'], [2, 'ShiftRight']]) {
    await page.keyboard.down(key);
    expect(await page.evaluate(index => window.duel.jetpack(index), player)).toBe(true);
    await page.keyboard.up(key);
    await page.keyboard.down(key);
    expect(await page.evaluate(index => window.duel.jetpack(index, 0.49), player)).toBe(false);
    expect(await page.evaluate(index => window.duel.jetpack(index, 0.01), player)).toBe(true);
    await page.keyboard.up(key);
  }
  expect(errors).toEqual([]);
});
