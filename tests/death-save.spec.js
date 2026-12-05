import { test, expect } from '@playwright/test';

test('both players drop their inventory in a named grave and can recover it after loading', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    HTMLCanvasElement.prototype.requestPointerLock = async () => {};
    if (localStorage.getItem('rust-mesa-saves-v2')) return;
    const saves = Array(10).fill(null);
    saves[7] = {
      version: 1, name: 'Morning camp', state: { health: 65, stones: 42, laserLevel: 2, passKey: 1, abandonedUnlocked: 1 },
      position: [123, 1, 87], dayElapsed: 100, partner: [136, 90, Math.PI, 0],
      playerNames: ['Ada', 'Eli'], partnerItems: { crystals: 9, blueCrystals: 2, salt: 20, fuelTank: 1 },
      partnerVitals: { health: 90, cors: 12 },
    };
    localStorage.setItem('rust-mesa-saves-v2', JSON.stringify(saves));
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.graveTest = {
        die(owner) { if (owner === 0) gameOver(); else beginPlayerDeath(1); },
        step(seconds) { updatePlayerDeaths(seconds); updateGraveLabels(); },
        roll(owner) { return (owner === 0 ? ship : splitScreenPartner.avatar).rotation.z; },
        read() {
          return { primary: { health: state.health, stones: state.stones, laser: state.laserLevel, passKey: state.passKey },
            partner: { health: partnerVitals.health, crystals: partnerVitals.crystals, blue: partnerVitals.blueCrystals,
              salt: partnerVitals.salt, tank: partnerVitals.fuelTank, cors: partnerVitals.cors },
            slot: activeSaveSlot, running: state.running, graves: playerGraves.snapshot() };
        },
        approach(player, owner) {
          const { x, z } = playerGraves.snapshot().find(grave => grave.owner === owner);
          if (player === 0) ship.position.set(x + 1, terrainHeight(x + 1, z) + 1, z);
          else splitScreenPartner.reset(ship.position, 0, [x + 1, z, 0, 0]);
          updateGraveLabels();
        },
        showGraves() { updateGraveLabels(); },
        save() { return saveGame(); },
      };
    ` });
  });
  const read = () => page.evaluate(() => window.graveTest.read());
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#load-slot').selectOption('7');
  await page.locator('#load-button').click();

  await page.evaluate(() => { window.graveTest.die(1); window.graveTest.step(0.4); });
  expect(await page.evaluate(() => window.graveTest.roll(1))).toBeLessThan(-0.3);
  expect(await read()).toMatchObject({
    primary: { health: 65, stones: 42, laser: 2, passKey: 1 },
    partner: { health: 0, crystals: 0, blue: 0, salt: 0, tank: 0, cors: 0 },
    running: true,
    graves: [{ owner: 1, x: 136, z: 90, items: { crystals: 9, blueCrystals: 2, salt: 20, fuelTank: 1, cors: 12 } }],
  });
  await expect(page.locator('.grave-label:visible').filter({ hasText: 'Grab von Eli' }).first()).toBeVisible();
  await page.evaluate(() => window.graveTest.step(1.3));
  expect((await read()).partner.health).toBe(100);
  await page.keyboard.press('u');
  await expect(page.locator('#laser-equipment')).toBeHidden();
  await page.keyboard.press('u');

  await page.evaluate(() => { window.graveTest.approach(0, 1); });
  await page.keyboard.press('f');
  expect((await read()).graves).toHaveLength(1);
  await page.evaluate(() => { window.graveTest.die(0); window.graveTest.step(0.4); });
  expect(await page.evaluate(() => window.graveTest.roll(0))).toBeLessThan(-0.3);
  const beforeLoad = await read();
  expect(beforeLoad.primary).toEqual({ health: 0, stones: 0, laser: 0, passKey: 0 });
  expect(beforeLoad.graves[1]).toMatchObject({ owner: 0, items: { stones: 42, laserLevel: 2, passKey: 1 } });
  expect(await page.evaluate(() => window.graveTest.save())).toBe(true);

  await page.reload();
  await page.locator('#load-button').click();
  expect(await read()).toMatchObject({ slot: 7, primary: { health: 100, stones: 0 }, graves: beforeLoad.graves });
  await page.evaluate(() => window.graveTest.approach(0, 0));
  await page.keyboard.press('f');
  expect((await read()).primary).toEqual({ health: 100, stones: 42, laser: 2, passKey: 1 });
  await page.evaluate(() => window.graveTest.approach(1, 1));
  await page.keyboard.press('l');
  expect(await read()).toMatchObject({ partner: { health: 100, crystals: 9, blue: 2, salt: 20, tank: 1, cors: 12 }, graves: [] });
  await page.keyboard.press('u');
  await expect(page.locator('#laser-equipment')).toBeVisible();
  expect(errors).toEqual([]);
});
