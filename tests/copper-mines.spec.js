import { test, expect } from '@playwright/test';

test('a copper deposit can be targeted, mined once and saved', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|shader/i.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.mineCopper = () => {
        const deposit = copperMines.deposits().find(item => item.visible);
        deposit.updateWorldMatrix(true, true);
        const origin = deposit.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 2.5, 0));
        const hit = findWeaponSurfaceHit(origin, new THREE.Vector3(0, -1, 0), 4);
        if (hit?.rock !== deposit) return { targeted: false, copper: state.copper };
        const amount = getRockDestructionTime(deposit);
        damageRock(deposit, amount);
        damageRock(deposit, amount);
        const saved = saveGame();
        const checkpoint = readSaves(localStorage)[activeSaveSlot];
        return { targeted: true, copper: state.copper, visible: deposit.visible,
          saved, stored: checkpoint?.state.copper,
          depleted: checkpoint?.depletedCopperMines.includes(deposit.userData.copperId) };
      };
      window.repairWithCopper = () => {
        ship.position.copy(spacecraft.exit);
        Object.assign(state, { fuelTank: 1, landingStrut: 1, crystals: 50, blueCrystals: 20, copper: 19, salt: 100 });
        toggleSpacecraft();
        const missingCopper = !state.spacecraftRepaired && state.copper === 19 && state.crystals === 50;
        state.copper = 20;
        toggleSpacecraft();
        return { missingCopper, repaired: state.spacecraftRepaired, copper: state.copper };
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#start-button').click();
  expect(await page.evaluate(() => window.mineCopper())).toEqual({
    targeted: true, copper: 20, visible: false, saved: true, stored: 20, depleted: true,
  });
  await expect(page.locator('#inventory-copper small')).toHaveText('20 Stück');
  expect(await page.evaluate(() => window.repairWithCopper())).toEqual({ missingCopper: true, repaired: 1, copper: 0 });
  expect(errors).toEqual([]);
});
