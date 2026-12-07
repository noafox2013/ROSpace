import { test, expect } from '@playwright/test';

test('the northern ice biome has its own weather, salt and ground wildlife', async ({ page }, testInfo) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && message.text().includes('WebGLProgram')) errors.push(message.text());
  });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.auditBiomes = () => {
        const tile = terrainTiles[0];
        const spawn = spacecraft.exit.clone();
        const sample = (x, z) => {
          updateTerrainTileGeometry(tile, x, z);
          const { color, iceCoverage } = tile.geometry.attributes;
          const center = Math.floor(color.count / 2);
          return { ice: iceCoverage.getX(center), rgb: [color.getX(center), color.getY(center), color.getZ(center)] };
        };
        const nearSpawn = Array.from({ length: 181 }, (_, index) => spawn.x + (index - 90) * 100);
        return {
          reachedTooEarly: nearSpawn.some(x => iceCoverageAt(x, spawn.z - 9000) > 0),
          desert: [sample(spawn.x, spawn.z), sample(spawn.x, spawn.z - 8990), sample(spawn.x, spawn.z + 9400)],
          border: sample(spawn.x, spawn.z - 9180),
          north: [-1200, 0, 1200].map(offset => sample(spawn.x + offset, spawn.z - 9400)),
        };
      };
      window.auditIceMining = () => {
        resetGame();
        const desertDeposits = iceCrystals.deposits().length;
        const x = ship.position.x, z = spacecraftSpawnZ - 9460;
        restoreDeathPosition({ x, z, yaw: Math.PI });
        const deposits = iceCrystals.deposits();
        const deposit = deposits[0];
        const { iceId } = deposit.userData;
        const origin = deposit.position.clone().add(new THREE.Vector3(0, 5, 0));
        const hit = findWeaponSurfaceHit(origin, new THREE.Vector3(0, -1, 0), 5);
        if (hit?.rock === deposit) damageRock(hit.rock, 100);
        damageRock(deposit, 100);
        const saved = saveGame();
        const slot = readSaves(localStorage)[activeSaveSlot];
        loadGame();
        return {
          desertDeposits,
          northDeposits: deposits.length,
          hitCrystal: hit?.rock === deposit,
          saved,
          salt: state.salt,
          otherCrystals: state.crystals,
          depleted: slot.depletedIceCrystals.includes(iceId),
          stillDepleted: !iceCrystals.deposits().find(rock => rock.userData.iceId === iceId).visible,
        };
      };
      window.auditIceWorm = () => {
        const desert = new THREE.Vector3(0, 1, spacecraftSpawnZ - 8980);
        const ice = new THREE.Vector3(0, 1, spacecraftSpawnZ - 9460);
        ship.position.copy(desert);
        sandworm.reset(ship.position, 0, true);
        updateWorldSandworm(0.04, true);
        const inDesert = sandworm.isPresent();
        ship.position.copy(ice);
        for (let i = 0; i < 150; i++) updateWorldSandworm(0.04, false);
        const inIce = sandworm.isPresent() || sandworm.object.visible || sandworm.getLaserTargets().length > 0;
        ship.position.copy(desert);
        updateWorldSandworm(0.04, true);
        return { inDesert, inIce, backInDesert: sandworm.isPresent() };
      };
      window.auditIceLobsters = () => {
        const desert = new THREE.Vector3(0, 1, spacecraftSpawnZ - 8980);
        const ice = new THREE.Vector3(0, 1, spacecraftSpawnZ - 9460);
        iceLobsters.update(0.04, desert);
        iceLobsters.update(0.04, ice);
        alienWildlife.reset(ice);
        alienWildlife.update(0.04, { position: ice });
        const visible = iceLobsters.group.children.filter(lobster => lobster.visible);
        const starts = visible.map(lobster => lobster.position.clone());
        for (let i = 0; i < 50; i++) iceLobsters.update(0.04, ice);
        return {
          spawned: visible.length > 0,
          onlyOnIce: visible.every(lobster => isInIceBiome(lobster.position)),
          otherAnimalsOnIce: alienWildlife.actors.some(actor => actor.lod.visible && isInIceBiome(actor.lod.position)),
          moving: visible.some((lobster, index) => lobster.position.distanceTo(starts[index]) > 0.3),
          grounded: visible.every(({ position }) => Math.abs(position.y - terrainHeight(position.x, position.z)) < 0.001),
        };
      };
      window.renderIceLobster = () => {
        const lobster = iceLobsters.group.children.find(animal => animal.visible);
        const angle = lobster.rotation.y;
        const view = new THREE.Vector3(3.3, 2.1, 4.1).applyAxisAngle(camera.up, angle);
        camera.position.copy(lobster.position).add(view);
        camera.lookAt(lobster.position.clone().add(new THREE.Vector3(0, 0.55, 0)));
        skyDome.position.copy(camera.position);
        sandstorm.reset();
        dayStartedAt = performance.now() - daylightDuration * 500;
        updateSunAndKeyLight();
        renderGameScene();
      };
      window.auditStorms = () => {
        const sample = (z) => {
          ship.position.z = z;
          sandstorm.update(1, ship.position, false, isInIceBiome(ship.position));
          updateSunAndKeyLight();
          sandstorm.applyAtmosphere();
          return {
            blizzard: sandstorm.isBlizzard(),
            haze: document.querySelector('#sandstorm-haze').classList.contains('blizzard'),
            sky: skyDome.material.uniforms.stormSnow.value,
            tornados: sandstorm.getTornadoes().length,
            visibility: scene.fog.far,
          };
        };
        sandstorm.restore({ wait: 14, age: 0, duration: 0 });
        sample(spacecraftSpawnZ - 9400);
        const warning = document.querySelector('#curse-message').textContent;
        sandstorm.restore({ wait: 0, age: 22, duration: 70, warned: true });
        const ice = sample(spacecraftSpawnZ - 9400);
        const desert = sample(spacecraftSpawnZ - 8980);
        return { warning, ice, desert };
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForFunction(() => typeof window.auditBiomes === 'function', undefined, { polling: 100 });
  const result = await page.evaluate(() => window.auditBiomes());
  expect(result.reachedTooEarly).toBe(false);
  for (const { ice, rgb } of result.desert) {
    expect(ice).toBe(0);
    expect(rgb[0]).toBeGreaterThan(rgb[2] * 1.7);
  }
  expect(result.border.ice).toBeGreaterThan(0.1);
  expect(result.border.ice).toBeLessThan(0.9);
  for (const { ice, rgb } of result.north) {
    expect(ice).toBe(1);
    expect(rgb[1]).toBeGreaterThan(result.desert[0].rgb[1] * 2);
    expect(rgb[2]).toBeGreaterThan(rgb[0]);
  }
  const mining = await page.evaluate(() => window.auditIceMining());
  expect(mining).toMatchObject({ desertDeposits: 0, hitCrystal: true, salt: 10, otherCrystals: 0, saved: true, depleted: true, stillDepleted: true });
  expect(mining.northDeposits).toBeGreaterThan(0);
  await expect(page.locator('#inventory-salt')).toHaveText(/Salz.*10 Stück/);
  const storms = await page.evaluate(() => window.auditStorms());
  expect(storms.warning).toContain('BLIZZARD');
  expect(storms.ice).toMatchObject({ blizzard: true, haze: true, sky: 1, tornados: 0 });
  expect(storms.desert).toMatchObject({ blizzard: false, haze: false, sky: 0 });
  expect(storms.desert.tornados).toBeGreaterThan(0);
  expect(storms.ice.visibility).toBeLessThan(storms.desert.visibility);
  expect(await page.evaluate(() => window.auditIceWorm())).toEqual({ inDesert: true, inIce: false, backInDesert: true });
  expect(await page.evaluate(() => window.auditIceLobsters())).toEqual({
    spawned: true, onlyOnIce: true, otherAnimalsOnIce: false, moving: true, grounded: true,
  });
  await page.evaluate(() => window.renderIceLobster());
  if (process.env.ROSPACE_CAPTURE) {
    await page.locator('#game-canvas').screenshot({ path: testInfo.outputPath('ice-lobster.png') });
  }
  expect(errors).toEqual([]);
});
