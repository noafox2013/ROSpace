import { test, expect } from '@playwright/test';

test('both explorers can enter a gold mine, mine separate gold and reload underground', async ({ page }) => {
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
      window.prepareGoldCave = () => {
        const cave = caves.siteAt(247.5, -75);
        const { x, z } = cave;
        ship.position.set(x - 1, terrainHeight(x - 1, z - 1) + 1, z - 1);
        state.faceYaw = state.cameraOrbitYaw = 0;
        splitScreenPartner.reset(ship.position, 0, [x + 1, z - 1, 0, 0]);
        updateTerrainAroundPlayer();
        const down = new THREE.Vector3(0, -1, 0);
        const ray = along => {
          const surface = terrainHeight(x, z + along);
          return findWeaponSurfaceHit(new THREE.Vector3(x, surface + 10, z + along), down, 30).point.y - surface;
        };
        return { open: ray(6) < -2, covered: Math.abs(ray(16)) < 0.15 };
      };
      window.walkIntoGoldCave = () => {
        for (let i = 0; i < 110; i++) {
          updateGame(0.04);
          updateSplitScreenPartner(0.04);
        }
        renderGameScene();
        return [
          caves.inside(ship.position) && ship.position.z > -65,
          caves.inside(splitScreenPartner.avatar.position) && splitScreenPartner.avatar.position.z > -65,
          caves.inside(splitScreenPartner.camera.position),
        ];
      };
      window.mineGold = () => {
        const targeted = [state, partnerVitals].map((items, i) => {
          const deposit = caves.deposits().find(item => item.userData.goldId === '0,0:' + i);
          const direction = new THREE.Vector3(i ? 1 : -1, 0, 0);
          const origin = deposit.position.clone().addScaledVector(direction, -3);
          const hit = findWeaponSurfaceHit(origin, direction, 5);
          if (hit?.rock !== deposit) return false;
          for (let repeat = 0; repeat < 2; repeat++) {
            damageRock(hit.rock, getRockDestructionTime(hit.rock), i ? partnerAudio : audio,
              i ? partnerRockProgress : primaryRockProgress, items);
          }
          return true;
        });
        const saved = saveGame();
        const checkpoint = readSaves(localStorage)[activeSaveSlot];
        return { targeted, saved, primary: checkpoint.state.gold, partner: checkpoint.partnerItems.gold,
          depleted: checkpoint.depletedGoldVeins };
      };
      window.reloadGoldCave = () => {
        loadGame();
        return {
          inside: [caves.inside(ship.position), caves.inside(splitScreenPartner.avatar.position)],
          gold: [state.gold, partnerVitals.gold],
          remaining: caves.deposits().filter(item => item.userData.goldId.startsWith('0,0:') && item.visible).length,
        };
      };
    ` });
  });

  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#split-screen-start').click();
  expect(await page.evaluate(() => window.prepareGoldCave())).toEqual({ open: true, covered: true });
  await page.keyboard.down('w');
  await page.keyboard.down('ArrowUp');
  expect(await page.evaluate(() => window.walkIntoGoldCave())).toEqual([true, true, true]);
  await page.keyboard.up('w');
  await page.keyboard.up('ArrowUp');
  expect(await page.evaluate(() => window.mineGold())).toEqual({
    targeted: [true, true], saved: true, primary: 8, partner: 8, depleted: ['0,0:0', '0,0:1'],
  });
  await expect(page.locator('#inventory-gold small')).toHaveText('8 Stück');
  expect(await page.evaluate(() => window.reloadGoldCave())).toEqual({ inside: [true, true], gold: [8, 8], remaining: 1 });
  expect(errors).toEqual([]);
});
