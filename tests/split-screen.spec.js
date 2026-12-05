import { expect, test } from '@playwright/test';

test('local players move, trade and save independently in split screen', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 960, height: 540 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    HTMLCanvasElement.prototype.requestPointerLock = async () => {};
    Object.defineProperty(document, 'hasFocus', { value: () => true });
    window.pads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => window.pads });
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.splitTest = {
        positions() { return [ship.position.toArray(), splitScreenPartner.snapshot()]; },
        enterOpenTerrain() {
          restoreDeathPosition({ x: 400, z: -400, yaw: Math.PI });
          setSplitScreen(true, [400, -10000, Math.PI, 0]);
          state.curseLifted = true;
        },
        checkDesertScenery() {
          restoreDeathPosition({ x: 400, z: 400, yaw: Math.PI });
          setSplitScreen(true, [400, 10000, Math.PI, 0]);
          const grass = partnerGrass.children;
          const stones = rocks.filter(rock => !rock.userData.isCrystal);
          const distantStones = partnerRocks.filter(rock => !rock.userData.isCrystal);
          const first = splitScreenPartner.avatar.position;
          const matches = {
            grass: grass.length === grassTufts.length && grass.every((tuft, index) => {
              const original = grassTufts[index];
              return tuft.visible && tuft.geometry === original.geometry && tuft.material === original.material
                && tuft.customDepthMaterial === original.customDepthMaterial && tuft.castShadow === original.castShadow
                && Math.max(Math.abs(tuft.position.x - first.x), Math.abs(tuft.position.z - first.z)) <= grassPlacement.spawnRange;
            }),
            stones: distantStones.length === stones.length && distantStones.every((stone, index) => {
              const original = stones[index];
              return stone.visible && stone.geometry === original.geometry && stone.material === original.material
                && stone.scale.equals(original.scale) && getRockStoneYield(stone) === getRockStoneYield(original);
            }),
          };
          splitScreenPartner.reset(ship.position, Math.PI, [400, 14000, Math.PI, 0]);
          updateSplitScreenPartner(0);
          const current = splitScreenPartner.avatar.position;
          const followed = grass.every(tuft => tuft.visible && Math.max(Math.abs(tuft.position.x - current.x),
            Math.abs(tuft.position.z - current.z)) <= grassPlacement.streamRange + 1e-6);
          setSplitScreen(true, [ship.position.x + 2, ship.position.z, Math.PI, 0]);
          return { ...matches, followed, extraGrassNearPrimary: partnerGrass.visible };
        },
        hasGrassInIce() { return partnerGrass.children.some(tuft => tuft.visible); },
        hasLocalTerrain() {
          return [ship.position, splitScreenPartner.avatar.position].every(position =>
            terrainTiles.some(tile => tile.visible && Math.abs(tile.position.x - position.x) <= terrainTileSize / 2
              && Math.abs(tile.position.z - position.z) <= terrainTileSize / 2));
        },
        hasPartnerResources() {
          const position = splitScreenPartner.avatar.position;
          const nearby = partnerRocks.filter(rock => rock.visible
            && Math.hypot(rock.position.x - position.x, rock.position.z - position.z) < 146);
          return {
            stone: nearby.some(rock => !rock.userData.isCrystal),
            violet: nearby.some(rock => rock.userData.isCrystal && !rock.userData.isBlueCrystal),
            blue: nearby.some(rock => rock.userData.isBlueCrystal),
          };
        },
        minePartnerCrystals() {
          for (const crystal of [partnerRocks.find(rock => rock.userData.isCrystal && !rock.userData.isBlueCrystal),
            partnerBlueCrystalGroups[0].members[0]]) {
            damageRock(crystal, getRockDestructionTime(crystal), partnerAudio, partnerRockProgress, partnerVitals);
          }
          updateSplitScreenPartner(0);
          return this.partnerCrystalState();
        },
        partnerCrystalState() {
          return { primary: state.crystals, partner: partnerVitals.crystals, blue: partnerVitals.blueCrystals,
            minedDepositVisible: partnerBlueCrystalGroups[0].members[0].visible };
        },
        step() {
          for (let i = 0; i < 20; i++) {
            updateGame(0.04);
            updateSplitScreenPartner(0.04);
          }
        },
        controllerStep() {
          for (let i = 0; i < 20; i++) {
            updateController(0.04);
            updateGame(0.04);
            updateSplitScreenPartner(0.04);
          }
        },
        controllerRouting() { return { primary: controllerInput.y, partner: partnerPad?.index }; },
        visitPrimaryTrade() {
          ship.position.copy(planetaryBase.terminalPosition).add(new THREE.Vector3(-0.6, 0, 1.6));
          state.flightHeight = 0;
        },
        visitPartnerTrade() {
          partnerVitals.health = 90;
          partnerVitals.healthRecoveryDelay = 1;
          const contact = sandworm.contactWithExplorer;
          sandworm.contactWithExplorer = () => 'body';
          try { updateSplitScreenPartner(0.04); }
          finally { sandworm.contactWithExplorer = contact; }
          state.stones = 3;
          partnerVitals.stones = 10;
          splitScreenPartner.avatar.position.copy(planetaryBase.terminalPosition).add(new THREE.Vector3(0.6, 0, 1.6));
        },
        showCompass() { updateCompass(); },
        partnerViewDistance() {
          return splitScreenPartner.camera.position.distanceTo(splitScreenPartner.avatar.position);
        },
        partnerHandShots() {
          const view = splitScreenPartner.camera;
          const rock = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), naturalRockMaterials[0]);
          rock.position.copy(view.position).addScaledVector(view.getWorldDirection(new THREE.Vector3()), 6);
          rock.userData.hitRadius = 0.5;
          rock.userData.laserDamage = getRockDestructionTime(rock) - laserShotDamage;
          world.add(rock);
          rocks.push(rock);
          const before = [state.stones, partnerVitals.stones];
          let fired = false;
          try {
            for (let i = 0; i < 45; i++) {
              updateToolCooldowns(0.04);
              updateSplitScreenPartner(0.04);
              fired ||= laserShots.some(shot => shot.visible && shot.userData.source === 'hand' && shot.userData.partner);
              updateLaserShots(0.04);
            }
            return { fired, primaryGain: state.stones - before[0], partnerGain: partnerVitals.stones - before[1] };
          } finally {
            for (const shot of laserShots) if (shot.userData.partner) shot.visible = false;
            rocks.splice(rocks.indexOf(rock), 1);
            rock.removeFromParent();
            rock.geometry.dispose();
          }
        },
        approachBench() {
          const bench = planetaryBase.benches[0];
          splitScreenPartner.reset(ship.position, state.faceYaw, [bench.stand.x, bench.stand.z, bench.yaw, 0]);
          updateSplitScreenPartner(0);
        },
        partnerSitting() { return Boolean(partnerSeatedBench) && !seatedBench; },
        partnerShipWeapons() {
          updateSplitScreenPartner(0.04);
          const shots = laserShots.filter(shot => shot.visible && shot.userData.source === 'spacecraft');
          for (const shot of shots) shot.visible = false;
          return shots.map(shot => shot.userData.partner);
        },
        partnerCockpitDistance() {
          return splitScreenPartner.camera.position.distanceTo(partnerVehicles.spacecraft.cockpit);
        },
        setNightForPartner() {
          dayStartedAt = performance.now() - 570000;
          const darkness = skyDome.material.uniforms.nightStrength;
          const previous = darkness.value;
          darkness.value = 1;
          updateChestFlashlight();
          darkness.value = previous;
          // The earlier viewport test already renders both views. Keep this clock check independent of GPU timing.
          const draw = renderGameScene;
          renderGameScene = () => { renderGameScene = draw; };
          return partnerLight.beam.intensity;
        },
        dayElapsed() { return (performance.now() - dayStartedAt) / 1000; },
        inventories() { return [state.stones, partnerVitals.stones]; },
        placePartnerAt(target) {
          const points = {
            door: new THREE.Vector3(abandonedLocation.x, abandonedLocation.ground + 1, abandonedLocation.z + 9),
            archive: new THREE.Vector3(abandonedLocation.x, abandonedLocation.ground + 1, abandonedLocation.z - 5),
            lift: watchtower.lift.approach('bottom'),
            tower: watchtower.terminalApproach,
          };
          splitScreenPartner.avatar.position.copy(points[target]);
          if (target === 'door') state.passKey = 1;
          if (target === 'archive') partnerVitals.cors = 55;
          updateSplitScreenPartner(0);
        },
        partnerInteractionState() {
          return { unlocked: state.abandonedUnlocked, archive: state.archiveRead,
            garageLocked: garage.isLocked(), partnerOnLift, primaryOnLift: primaryRidingLift() };
        },
        visitRepairTarget(player, target) {
          const craft = player === 1 ? spacecraft : partnerVehicles.spacecraft;
          if (target === 'treasure' && !state.treasureExcavated) {
            state.treasureScanned = state.treasureExcavated = 1;
            spaceTreasure.restore(state);
          }
          const points = {
            archive: new THREE.Vector3(abandonedLocation.x, abandonedLocation.ground + 1, abandonedLocation.z - 5),
            treasure: spaceTreasure.group.position.clone().add(new THREE.Vector3(2, 1, 0)),
            spacecraft: craft.exit,
          };
          if (player === 1) {
            ship.position.copy(points[target]);
            state.flightHeight = 0;
          } else splitScreenPartner.avatar.position.copy(points[target]);
        },
        setRepairResources(player, salt) {
          const items = player === 1 ? state : partnerVitals;
          Object.assign(items, { copper: 20, crystals: 50, blueCrystals: 20, salt });
        },
        restorePrimaryPosition(position) { ship.position.fromArray(position); },
        repairStatus() {
          return [state, partnerVitals].map((items, player) => ({
            tank: items.fuelTank, strut: items.landingStrut, repaired: items.spacecraftRepaired, salt: items.salt,
            damaged: (player === 0 ? spacecraft : partnerVehicles.spacecraft).isDamaged(),
          }));
        },
        rideLift() {
          for (let i = 0; i < 200; i++) {
            watchtower.update(0.04);
            updateSplitScreenPartner(0.04);
          }
          return splitScreenPartner.avatar.position.y;
        },
        approachPartnerVehicle(vehicle) {
          state.truckRepaired = 1;
          syncTruckRepairProps();
          const { garage, spacecraft } = partnerVehicles;
          const point = vehicle === 'truck' ? garage.entryPath[0] : spacecraft.exit;
          splitScreenPartner.reset(ship.position, state.faceYaw, [point.x, point.z, Math.PI, 0]);
        },
        advancePartnerVehicle(seconds) {
          for (let elapsed = 0; elapsed < seconds; elapsed += 0.04) updateSplitScreenPartner(0.04);
          return {
            mode: partnerVehicles.mode,
            truck: partnerVehicles.drive.snapshot(),
            originalTruck: truckDrive.snapshot(),
            altitude: partnerVehicles.spacecraft.flight.altitude,
            originalAltitude: spacecraft.flight.altitude,
            parked: partnerVehicles.spacecraft.parkedPosition(),
          };
        },
        callController(index, pressed) {
          if (window.pads.length !== 2) {
            window.pads = [0, 1].map(index => ({
              index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
              buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
            }));
          }
          window.pads[index].buttons[0].pressed = pressed;
          updateController(0.04);
        },
        vehicleLocations() {
          return {
            primary: ship.position.toArray(), partner: splitScreenPartner.avatar.position.toArray(),
            truck: garage.truck.position.toArray(), partnerTruck: partnerVehicles.garage.truck.position.toArray(),
            spacecraft: spacecraft.group.position.toArray(), partnerSpacecraft: partnerVehicles.spacecraft.group.position.toArray(),
          };
        },
        truckLights() {
          const start = dayStartedAt;
          const pause = pausedAt;
          const sample = seconds => {
            pausedAt = null;
            dayStartedAt = performance.now() - seconds * 1000;
            updateSunAndKeyLight();
            return [garage.truck, partnerVehicles.garage.truck].map(truck =>
              truck.children.filter(child => child.name === 'truck-headlight').map(beam => ({
                intensity: beam.intensity,
                visible: beam.visible,
                aimedAtGround: beam.target.position.y < beam.position.y && beam.target.position.z > beam.position.z,
              })));
          };
          const day = sample(daylightDuration / 2);
          const night = sample(daylightDuration + nightDuration / 2);
          dayStartedAt = start;
          pausedAt = pause;
          updateSunAndKeyLight();
          return { day, night };
        },
        truckControllerAxes() {
          window.pads = [0, 1].map(index => ({
            index, connected: true, mapping: 'standard', axes: [1, 0, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
          }));
          const previousRide = truckRide;
          truckRide = { phase: 'seated' };
          try {
            const aimBefore = partnerTruckLaser.aim.x;
            updateController(0.04);
            updateSplitScreenPartner(0.04);
            const left = [controllerInput.x, partnerVehicles.drive.state.steering];
            for (const pad of window.pads) pad.axes = [0, 0, 1, 0];
            updateController(0.04);
            updateSplitScreenPartner(0.04);
            const right = [controllerInput.x, partnerVehicles.drive.state.steering];
            for (const pad of window.pads) pad.axes = [0, 1, 0, 0];
            updateController(0.04);
            updateSplitScreenPartner(0.04);
            return { left, right, reverse: [controllerInput.y, partnerVehicles.drive.state.speed],
              aimMoved: partnerTruckLaser.aim.x > aimBefore };
          } finally {
            truckRide = previousRide;
            window.pads = [];
            partnerPad = null;
            clearControllerInput();
          }
        },
        partnerTruckCameraParity() {
          const camera = splitScreenPartner.camera;
          const settings = partnerVehicles.truckView;
          const original = { ...settings };
          const startAim = partnerTruckLaser.aim.clone();
          const startAngle = camera.rotation.y;
          const cockpitDistance = camera.position.distanceTo(partnerVehicles.garage.cockpitView);
          window.pads = [0, 1].map(index => ({
            index, connected: true, mapping: 'standard', axes: [0, 0, index, 0],
            buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
          }));
          const pad = window.pads[1];
          pad.buttons[4].pressed = true;
          updateController(0.04);
          updateSplitScreenPartner(0.04);
          const looked = Math.abs(camera.rotation.y - startAngle) > 0.01;
          const reticleUnchanged = startAim.equals(partnerTruckLaser.aim);
          pad.axes[2] = 0;
          pad.buttons[11].pressed = true;
          updateController(0.04);
          updateSplitScreenPartner(0.04);
          const exteriorDistance = camera.position.distanceTo(partnerVehicles.garage.cockpitView);
          const detailed = truck => {
            const materials = new Set();
            truck.traverse(node => {
              if (node.isMesh && node.material.customProgramCacheKey().includes(':surface-detail:')) materials.add(node.material);
            });
            return materials.size;
          };
          Object.assign(settings, original);
          window.pads = [];
          partnerPad = null;
          return { cockpitDistance, exteriorDistance, looked, reticleUnchanged,
            detail: [detailed(garage.truck), detailed(partnerVehicles.garage.truck)] };
        },
        mineFromPartnerTruck() {
          partnerTruckLaser.aim.set(0.4, 0.35);
          const view = splitScreenPartner.camera;
          const ray = new THREE.Raycaster();
          ray.setFromCamera(partnerTruckLaser.aim, view);
          const rock = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), naturalRockMaterials[0]);
          ray.ray.at(22, rock.position);
          rock.userData.hitRadius = 0.5;
          world.add(rock);
          rocks.push(rock);
          const before = [state.stones, partnerVitals.stones];
          window.splitTest.callController(1, false);
          window.pads[1].buttons[7].pressed = true;
          updateController(0.04);
          updateSplitScreenPartner(0.04);
          const hit = partnerRockProgress.rock === rock;
          const beam = partnerTruckLaser.isFiring();
          updateFirstPersonCrosshair();
          const reticle = Number.parseFloat(partnerCrosshair.style.left);
          for (let i = 0; i < 45; i++) updateSplitScreenPartner(0.04);
          window.pads = [];
          partnerPad = null;
          rocks.splice(rocks.indexOf(rock), 1);
          rock.removeFromParent();
          rock.geometry.dispose();
          return { hit, beam, reticle, primaryGain: state.stones - before[0], partnerGain: partnerVitals.stones - before[1] };
        },
        restorePartner(position) { setSplitScreen(true, position); },
        partnerProgress() {
          updateFirstPersonCrosshair();
          const view = splitScreenPartner.camera;
          const rock = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
          rock.position.copy(view.position).addScaledVector(view.getWorldDirection(new THREE.Vector3()), 8);
          damageRock(rock, 0.5, partnerAudio, partnerRockProgress);
          const width = primaryViewWidth();
          updateRockProgress(primaryRockProgress, camera, 0, width, 1, true);
          updateRockProgress(partnerRockProgress, view, width, innerWidth - width, 1, true);
          rock.geometry.dispose();
        },
        partnerEffects() {
          const samples = [];
          const update = partnerAudio.update;
          partnerAudio.update = sample => samples.push(sample);
          try {
            for (const code of ['ArrowUp', 'ShiftRight', 'Enter']) {
              splitScreenPartner.keys.add(code);
              for (let i = 0; i < 8; i++) updateSplitScreenPartner(0.04);
              splitScreenPartner.keys.delete(code);
            }
          } finally { partnerAudio.update = update; }
          return {
            walked: samples.some(sample => sample.moving) && partnerPose.state.runCycle > 0,
            flew: samples.some(sample => sample.jetpack > 0.5) && partnerPose.motion.flightBlend > 0.1,
            exhaust: partnerFlames.children.some(flame => flame.visible),
            fired: samples.some(sample => sample.beam),
          };
        },
        draw(renderFrame = false) {
          const render = renderer.render;
          const views = [];
          renderer.render = (world, view) => {
            views.push({
              viewport: renderer.getViewport(new THREE.Vector4()).toArray(),
              aspect: view.aspect,
              position: view.position.toArray(),
            });
            if (renderFrame) render.call(renderer, world, view);
          };
          try { setDefaultCameraPerspective(); renderGameScene(); }
          finally { renderer.render = render; }
          const pixels = [];
          if (renderFrame) {
            const gl = renderer.getContext();
            const pixel = new Uint8Array(4);
            for (const x of [gl.drawingBufferWidth / 4, gl.drawingBufferWidth * 3 / 4]) {
              gl.readPixels(x, gl.drawingBufferHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
              pixels.push([...pixel]);
            }
          }
          return { views, scissor: renderer.getScissorTest(), pixels };
        },
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.getByRole('textbox', { name: 'Spieler 1' }).fill('Ada');
  await page.getByRole('textbox', { name: 'Spieler 2' }).fill('Eli');
  await page.getByRole('button', { name: 'Zu zweit starten' }).click();
  await expect(page.locator('#split-screen-overlay')).toBeVisible();
  await expect(page.locator('#primary-name-tag')).toHaveText('Ada');
  await expect(page.locator('#partner-name-tag')).toHaveText('Eli');
  const lights = await page.evaluate(() => window.splitTest.truckLights());
  expect(lights.day.map(beams => beams.length)).toEqual([2, 2]);
  expect(lights.day.flat().every(beam => !beam.visible && beam.intensity === 0)).toBe(true);
  expect(lights.night.flat().every(beam => beam.visible && beam.intensity > 0 && beam.aimedAtGround)).toBe(true);
  expect(await page.evaluate(() => window.splitTest.checkDesertScenery())).toEqual({
    grass: true, stones: true, followed: true, extraGrassNearPrimary: false,
  });
  await page.evaluate(() => window.splitTest.enterOpenTerrain());
  expect(await page.evaluate(() => window.splitTest.hasGrassInIce())).toBe(false);
  const start = await page.evaluate(() => window.splitTest.positions());
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.splitTest.step());
  await page.keyboard.up('ArrowUp');
  const moved = await page.evaluate(() => window.splitTest.positions());
  expect(moved[1][1]).toBeLessThan(start[1][1] - 2);
  expect(moved[0][2]).toBeCloseTo(start[0][2]);
  expect(await page.evaluate(() => window.splitTest.hasLocalTerrain())).toBe(true);
  expect(await page.evaluate(() => window.splitTest.hasPartnerResources())).toEqual({ stone: true, violet: true, blue: true });
  await page.evaluate(() => window.splitTest.showCompass());
  await expect(page.locator('#partner-compass-heading')).toHaveText(/N · 0°/);
  expect(await page.locator('#partner-base-compass-marker').textContent())
    .not.toEqual(await page.locator('#base-compass-marker').textContent());
  await page.keyboard.down('w');
  await page.evaluate(() => window.splitTest.step());
  await page.keyboard.up('w');
  const both = await page.evaluate(() => window.splitTest.positions());
  expect(both[0][2]).toBeLessThan(moved[0][2] - 1);
  expect(both[1][1]).toBeCloseTo(moved[1][1]);
  const { views, scissor, pixels } = await page.evaluate(() => window.splitTest.draw(true));
  expect(views.map(view => view.viewport)).toEqual([[0, 0, 480, 540], [480, 0, 480, 540]]);
  expect(views.map(view => view.aspect)).toEqual([480 / 540, 480 / 540]);
  expect(views[0].position).not.toEqual(views[1].position);
  expect(scissor).toBe(false);
  expect(pixels.every(pixel => pixel[3] === 255 && pixel.slice(0, 3).some(Boolean))).toBe(true);

  const primaryInventory = page.locator('#inventory');
  const secondaryInventory = page.locator('#partner-inventory');
  await page.keyboard.press('e');
  await expect(primaryInventory).toHaveAttribute('data-side', 'left');
  const leftInventory = await primaryInventory.boundingBox();
  expect(leftInventory.x + leftInventory.width).toBeLessThanOrEqual(480);
  const beforeLeft = await page.evaluate(() => window.splitTest.positions());
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.splitTest.step());
  await page.keyboard.up('ArrowUp');
  const afterLeft = await page.evaluate(() => window.splitTest.positions());
  expect(afterLeft[0][2]).toBeCloseTo(beforeLeft[0][2]);
  expect(afterLeft[1][1]).toBeLessThan(beforeLeft[1][1] - 2);
  await page.keyboard.press('u');
  await expect(primaryInventory).toBeVisible();
  await expect(secondaryInventory).toHaveAttribute('data-side', 'right');
  await expect(page.locator('#partner-sleeping-bag')).toBeVisible();
  expect((await secondaryInventory.boundingBox()).x).toBeGreaterThanOrEqual(480);
  await page.keyboard.press('e');
  await expect(primaryInventory).toBeHidden();
  await expect(secondaryInventory).toBeVisible();
  const beforeRight = await page.evaluate(() => window.splitTest.positions());
  await page.keyboard.down('w');
  await page.evaluate(() => window.splitTest.step());
  await page.keyboard.up('w');
  const afterRight = await page.evaluate(() => window.splitTest.positions());
  expect(afterRight[0][2]).toBeLessThan(beforeRight[0][2] - 1);
  expect(afterRight[1][1]).toBeCloseTo(beforeRight[1][1]);
  await page.keyboard.press('u');

  await page.evaluate(() => window.splitTest.visitPartnerTrade());
  await expect(page.locator('#partner-health')).toHaveText('40');
  await expect(page.locator('#health')).toHaveText('100');
  await page.keyboard.press('u');
  await page.keyboard.press('e');
  await expect(page.locator('#partner-inventory-player-name')).toHaveText('Eli');
  await expect(page.locator('#partner-inventory-stone small')).toHaveText('10 Stück');
  await expect(page.locator('#partner-resource-transfer-recipient')).toHaveText('An Ada geben');
  await page.locator('#partner-resource-transfer-amount').fill('11');
  await expect(page.locator('#partner-resource-transfer-send')).toBeDisabled();
  await page.locator('#partner-resource-transfer-amount').fill('2');
  await page.locator('#partner-resource-transfer-send').click();
  await expect(page.locator('#partner-resource-transfer-status')).toContainText('an Ada gegeben');
  expect(await page.evaluate(() => window.splitTest.inventories())).toEqual([5, 8]);
  await expect(page.locator('#inventory-player-name')).toHaveText('Ada');
  await expect(page.locator('#inventory-stone small')).toHaveText('5 Stück');
  await expect(page.locator('#resource-transfer-recipient')).toHaveText('An Eli geben');
  await page.locator('#resource-transfer-amount').fill('2');
  await page.locator('#resource-transfer-send').click();
  expect(await page.evaluate(() => window.splitTest.inventories())).toEqual([3, 10]);
  await expect(page.locator('#partner-inventory-stone small')).toHaveText('10 Stück');
  await page.locator('#inventory-close').click();
  await expect(secondaryInventory).toBeVisible();
  await page.locator('#partner-inventory-close').click();
  await page.keyboard.press('l');
  const partnerTrade = page.locator('#partner-trade-menu');
  const primaryTrade = page.locator('#trade-menu');
  await expect(partnerTrade).toBeVisible();
  expect((await partnerTrade.boundingBox()).x).toBeGreaterThanOrEqual(480);
  await expect(partnerTrade.locator('[data-product="scanner"]')).toBeVisible();
  const beforePartnerTrade = await page.evaluate(() => window.splitTest.positions());
  await page.keyboard.down('w');
  await page.evaluate(() => window.splitTest.step());
  await page.keyboard.up('w');
  const duringPartnerTrade = await page.evaluate(() => window.splitTest.positions());
  expect(Math.hypot(duringPartnerTrade[0][0] - beforePartnerTrade[0][0],
    duringPartnerTrade[0][2] - beforePartnerTrade[0][2])).toBeGreaterThan(0.2);
  expect(duringPartnerTrade[1][1]).toBeCloseTo(beforePartnerTrade[1][1]);
  await page.evaluate(() => window.splitTest.visitPrimaryTrade());
  await page.keyboard.press('f');
  await expect(primaryTrade).toBeVisible();
  const primaryBox = await primaryTrade.boundingBox();
  expect(primaryBox.x + primaryBox.width).toBeLessThanOrEqual(480);
  await expect(primaryTrade.locator('.trade-player')).toHaveText('Ada');
  await expect(partnerTrade.locator('.trade-player')).toHaveText('Eli');
  await page.evaluate(() => window.splitTest.callController(1, false));
  await expect(primaryTrade.locator('#controller-cursor')).toBeVisible();
  await expect(partnerTrade.locator('#partner-controller-cursor')).toBeVisible();
  await page.locator('#partner-trade-sell-open').click();
  await page.locator('#trade-sell-open').click();
  await expect(page.locator('#sell-menu')).toBeVisible();
  await expect(page.locator('#partner-sell-menu')).toBeVisible();
  await page.locator('#partner-sell-menu [data-sell-all="stone"]').click();
  await expect(page.locator('#partner-cors')).toHaveText('10 Cors');
  await expect(page.locator('#cors-hud')).toHaveText('0 Cors');
  await expect(page.locator('#sell-balance')).toHaveText('0 Cors');
  expect(await page.evaluate(() => window.splitTest.inventories())).toEqual([3, 0]);
  await page.locator('#partner-sell-close').click();
  await partnerTrade.locator('[data-product="medical"]').click();
  await expect(page.locator('#partner-health')).toHaveText('90');
  await expect(page.locator('#partner-cors')).toHaveText('5 Cors');
  await page.evaluate(() => {
    window.pads[1].buttons[1].pressed = true;
    window.splitTest.callController(1, false);
    window.pads = [];
  });
  await expect(partnerTrade).toBeHidden();
  await expect(page.locator('#sell-menu')).toBeVisible();
  await page.locator('#sell-close').click();
  const beforePrimaryTrade = await page.evaluate(() => window.splitTest.positions());
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => window.splitTest.controllerStep());
  await page.keyboard.up('ArrowDown');
  const duringPrimaryTrade = await page.evaluate(() => window.splitTest.positions());
  expect(duringPrimaryTrade[0][2]).toBeCloseTo(beforePrimaryTrade[0][2]);
  expect(Math.hypot(duringPrimaryTrade[1][0] - beforePrimaryTrade[1][0],
    duringPrimaryTrade[1][1] - beforePrimaryTrade[1][1])).toBeGreaterThan(0.2);
  await page.locator('#trade-close').click();
  await page.evaluate(position => window.splitTest.restorePrimaryPosition(position), beforePartnerTrade[0]);
  await page.evaluate(position => window.splitTest.restorePartner(position), both[1]);
  expect(await page.evaluate(() => window.splitTest.minePartnerCrystals())).toEqual({
    primary: 0, partner: 4, blue: 1, minedDepositVisible: false,
  });
  await page.keyboard.press('Escape');
  await page.locator('#quit-button').click();
  await expect(page.locator('#split-screen-overlay')).toBeHidden();
  await page.locator('#load-button').click();
  await expect(page.locator('#split-screen-overlay')).toBeVisible();
  await expect(page.locator('#partner-health')).toHaveText('90');
  await expect(page.locator('#partner-cors')).toHaveText('5 Cors');
  await expect(page.locator('#partner-name-tag')).toHaveText('Eli');
  expect(await page.evaluate(() => window.splitTest.inventories())).toEqual([3, 0]);
  const restored = await page.evaluate(() => window.splitTest.positions());
  expect(restored[1][1]).toBeCloseTo(both[1][1]);
  expect(await page.evaluate(() => window.splitTest.hasLocalTerrain())).toBe(true);
  expect(await page.evaluate(() => window.splitTest.partnerCrystalState())).toEqual({
    primary: 0, partner: 4, blue: 1, minedDepositVisible: false,
  });
  const controllerMovement = await page.evaluate(() => {
    window.pads = [0, 1].map(index => ({
      index, connected: true, mapping: 'standard', axes: [0, index === 1 ? -1 : 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }));
    const start = window.splitTest.positions();
    window.splitTest.controllerStep();
    const end = window.splitTest.positions();
    window.pads[0].connected = false;
    window.splitTest.controllerStep();
    return { start, end, routing: window.splitTest.controllerRouting() };
  });
  expect(controllerMovement.end[0][2]).toBeCloseTo(controllerMovement.start[0][2]);
  expect(controllerMovement.end[1][1]).toBeLessThan(controllerMovement.start[1][1] - 2);
  expect(controllerMovement.routing).toEqual({ primary: 0, partner: 1 });
  if (await page.locator('#pause-menu').isVisible()) await page.locator('#resume-button').click();
  const sideways = await page.evaluate(() => {
    window.pads.forEach(pad => { pad.connected = true; pad.axes = [pad.index, 0, 0, 0]; });
    const before = window.splitTest.positions()[1];
    window.splitTest.controllerStep();
    const after = window.splitTest.positions()[1];
    window.pads = [];
    window.splitTest.controllerStep();
    return [before.slice(0, 2), after.slice(0, 2)];
  });
  expect(sideways[1][0]).toBeCloseTo(sideways[0][0], 6);
  expect(sideways[1][1]).toBeCloseTo(sideways[0][1], 6);
  await page.evaluate(() => window.splitTest.partnerProgress());
  await expect(page.locator('#first-person-crosshair')).toBeVisible();
  await expect(page.locator('#partner-crosshair')).toBeVisible();
  await expect(page.locator('#rock-progress')).toBeHidden();
  await expect(page.locator('#partner-rock-progress')).toBeVisible();
  await expect(page.locator('#partner-rock-progress strong')).toHaveText('1,0 s');
  expect((await page.locator('#partner-rock-progress').boundingBox()).x).toBeGreaterThan(480);
  expect(await page.evaluate(() => window.splitTest.partnerEffects())).toEqual({
    walked: true, flew: true, exhaust: true, fired: true,
  });
  await page.evaluate(position => window.splitTest.restorePartner([position[0], position[1], position[2], 0]), restored[1]);
  await page.keyboard.press('h');
  await expect(page.locator('#partner-scan-status')).toBeVisible();
  await expect(page.locator('#scan-status')).toBeHidden();
  await page.keyboard.press('j');
  expect(await page.evaluate(() => window.splitTest.partnerViewDistance())).toBeLessThan(2);
  await page.keyboard.press('b');
  await page.keyboard.down('Enter');
  expect(await page.evaluate(() => window.splitTest.partnerHandShots())).toEqual({ fired: true, primaryGain: 0, partnerGain: 1 });
  await page.keyboard.up('Enter');
  await page.keyboard.press('b');
  await page.keyboard.press('j');
  expect(await page.evaluate(() => window.splitTest.partnerViewDistance())).toBeGreaterThan(4);
  await page.evaluate(() => window.splitTest.approachBench());
  await expect(page.locator('#partner-trade-hint')).toContainText('Hinsetzen');
  await page.keyboard.press('l');
  expect(await page.evaluate(() => window.splitTest.partnerSitting())).toBe(true);
  await page.keyboard.press('l');
  expect(await page.evaluate(() => window.splitTest.partnerSitting())).toBe(false);
  await page.evaluate(() => window.splitTest.placePartnerAt('door'));
  await page.keyboard.press('l');
  expect(await page.evaluate(() => window.splitTest.partnerInteractionState())).toMatchObject({ unlocked: 1 });
  await page.evaluate(() => window.splitTest.placePartnerAt('archive'));
  await page.keyboard.press('l');
  await expect(page.locator('#archive-menu')).toBeVisible();
  await page.locator('#archive-close').click();
  await expect(page.locator('#partner-cors')).toHaveText('5 Cors');
  expect(await page.evaluate(() => window.splitTest.partnerInteractionState())).toMatchObject({ archive: 1, garageLocked: false });
  expect(await page.evaluate(() => window.splitTest.repairStatus())).toMatchObject([{ tank: 0 }, { tank: 1 }]);
  await page.evaluate(() => window.splitTest.placePartnerAt('lift'));
  await page.keyboard.press('l');
  expect(await page.evaluate(() => window.splitTest.partnerInteractionState())).toMatchObject({ partnerOnLift: true, primaryOnLift: false });
  expect(await page.evaluate(() => window.splitTest.rideLift())).toBeGreaterThan(5);
  await page.evaluate(() => window.splitTest.placePartnerAt('tower'));
  await page.keyboard.press('l');
  await expect(page.locator('#watchtower-menu')).toBeVisible();
  await page.locator('#watchtower-close').click();

  await page.evaluate(() => window.splitTest.approachPartnerVehicle('truck'));
  await page.keyboard.press('l');
  const parkedTruck = await page.evaluate(() => window.splitTest.advancePartnerVehicle(0));
  expect(parkedTruck.mode).toBe('truck');
  const cameraParity = await page.evaluate(() => window.splitTest.partnerTruckCameraParity());
  expect(cameraParity.cockpitDistance).toBeLessThan(0.01);
  expect(cameraParity.exteriorDistance).toBeGreaterThan(2);
  expect(cameraParity.looked).toBe(true);
  expect(cameraParity.reticleUnchanged).toBe(true);
  expect(cameraParity.detail[1]).toBeGreaterThan(10);
  expect(cameraParity.detail[1]).toBe(cameraParity.detail[0]);
  const axes = await page.evaluate(() => window.splitTest.truckControllerAxes());
  expect(axes.left[0]).toBe(1);
  expect(axes.left[1]).toBeLessThan(0);
  expect(axes.right[0]).toBe(0);
  expect(Math.abs(axes.right[1])).toBeLessThan(Math.abs(axes.left[1]));
  expect(axes.reverse[0]).toBe(1);
  expect(axes.reverse[1]).toBeLessThan(0);
  expect(axes.aimMoved).toBe(true);
  await page.keyboard.down('ArrowUp');
  const drivenTruck = await page.evaluate(() => window.splitTest.advancePartnerVehicle(3));
  await page.keyboard.up('ArrowUp');
  expect(drivenTruck.truck[1]).toBeGreaterThan(parkedTruck.truck[1] + 15);
  expect(drivenTruck.originalTruck).toEqual(parkedTruck.originalTruck);
  expect(await page.evaluate(() => window.splitTest.hasPartnerResources())).toEqual({ stone: true, violet: true, blue: true });
  await page.keyboard.down('ShiftRight');
  await page.evaluate(() => window.splitTest.advancePartnerVehicle(2));
  await page.keyboard.up('ShiftRight');
  expect(await page.evaluate(() => window.splitTest.mineFromPartnerTruck())).toEqual({
    hit: true, beam: true, reticle: 816, primaryGain: 0, partnerGain: 1,
  });
  await page.keyboard.press('l');
  expect((await page.evaluate(() => window.splitTest.advancePartnerVehicle(0))).mode).toBeNull();

  const primaryBeforeRepair = (await page.evaluate(() => window.splitTest.positions()))[0];
  await page.evaluate(() => window.splitTest.visitRepairTarget(1, 'archive'));
  await page.keyboard.press('f');
  await expect(page.locator('#archive-close')).toContainText('Treibstofftank bergen');
  await page.locator('#archive-close').click();
  await page.evaluate(() => window.splitTest.visitRepairTarget(2, 'treasure'));
  await page.keyboard.press('l');
  expect(await page.evaluate(() => window.splitTest.repairStatus())).toMatchObject([{ strut: 0 }, { strut: 1 }]);
  await page.evaluate(() => window.splitTest.visitRepairTarget(1, 'treasure'));
  await page.keyboard.press('f');
  expect(await page.evaluate(() => window.splitTest.repairStatus())).toMatchObject([{ tank: 1, strut: 1 }, { tank: 1, strut: 1 }]);
  await page.evaluate(() => {
    window.splitTest.setRepairResources(1, 100);
    window.splitTest.setRepairResources(2, 99);
    window.splitTest.visitRepairTarget(1, 'spacecraft');
  });
  await page.keyboard.press('f');
  expect(await page.evaluate(() => window.splitTest.repairStatus())).toEqual([
    { tank: 0, strut: 0, repaired: 1, salt: 0, damaged: false },
    { tank: 1, strut: 1, repaired: 0, salt: 99, damaged: true },
  ]);
  await page.evaluate(() => { window.splitTest.callController(1, true); window.splitTest.callController(1, false); });
  await expect(page.locator('[data-call-vehicle="spacecraft"]')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#vehicle-call-menu')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.locator('#quit-button').click();
  await page.locator('#load-button').click();
  expect(await page.evaluate(() => window.splitTest.repairStatus())).toEqual([
    { tank: 0, strut: 0, repaired: 1, salt: 0, damaged: false },
    { tank: 1, strut: 1, repaired: 0, salt: 99, damaged: true },
  ]);
  await page.evaluate(position => window.splitTest.restorePrimaryPosition(position), primaryBeforeRepair);

  await page.evaluate(() => window.splitTest.approachPartnerVehicle('spacecraft'));
  await page.keyboard.press('l');
  expect((await page.evaluate(() => window.splitTest.advancePartnerVehicle(0))).mode).toBeNull();
  await page.evaluate(() => window.splitTest.setRepairResources(2, 100));
  await page.keyboard.press('l');
  expect(await page.evaluate(() => window.splitTest.repairStatus())).toEqual([
    { tank: 0, strut: 0, repaired: 1, salt: 0, damaged: false },
    { tank: 0, strut: 0, repaired: 1, salt: 0, damaged: false },
  ]);
  await page.keyboard.press('l');
  await page.evaluate(() => window.splitTest.advancePartnerVehicle(3));
  expect(await page.evaluate(() => window.splitTest.partnerCockpitDistance())).toBeLessThan(0.01);
  await page.keyboard.press('j');
  await page.evaluate(() => window.splitTest.advancePartnerVehicle(0.04));
  expect(await page.evaluate(() => window.splitTest.partnerCockpitDistance())).toBeGreaterThan(20);
  await page.keyboard.down('Enter');
  expect(await page.evaluate(() => window.splitTest.partnerShipWeapons())).toEqual([true, true]);
  await page.keyboard.up('Enter');
  await page.keyboard.down('ArrowUp');
  const airborne = await page.evaluate(() => window.splitTest.advancePartnerVehicle(4));
  await page.keyboard.up('ArrowUp');
  expect(airborne).toMatchObject({ mode: 'spacecraft', originalAltitude: 0 });
  expect(airborne.altitude).toBeGreaterThan(1);
  await page.evaluate(() => window.splitTest.advancePartnerVehicle(0.1));
  await page.keyboard.down('ArrowUp');
  const flown = await page.evaluate(() => window.splitTest.advancePartnerVehicle(3));
  await page.keyboard.up('ArrowUp');
  expect(flown.parked[1]).toBeGreaterThan(airborne.parked[1] + 5);
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => window.splitTest.advancePartnerVehicle(6));
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('l');
  expect((await page.evaluate(() => window.splitTest.advancePartnerVehicle(3))).mode).toBeNull();

  const beforeCalling = await page.evaluate(() => window.splitTest.vehicleLocations());
  await page.evaluate(() => window.splitTest.callController(1, true));
  await expect(page.locator('#vehicle-call-menu')).toBeHidden();
  await page.evaluate(() => window.splitTest.callController(1, false));
  await expect(page.locator('#vehicle-call-player')).toHaveText('Eli');
  await page.locator('[data-call-vehicle="truck"]').click();
  await expect(page.locator('#vehicle-call-menu')).toBeHidden();
  const afterTruck = await page.evaluate(() => window.splitTest.vehicleLocations());
  expect(afterTruck.truck).toEqual(beforeCalling.truck);
  expect(afterTruck.partnerTruck).not.toEqual(beforeCalling.partnerTruck);
  expect(Math.hypot(afterTruck.partnerTruck[0] - afterTruck.partner[0], afterTruck.partnerTruck[2] - afterTruck.partner[2])).toBeLessThan(30);

  await page.evaluate(() => { window.splitTest.callController(0, true); window.splitTest.callController(0, false); });
  await expect(page.locator('#vehicle-call-player')).toHaveText('Ada');
  await page.evaluate(() => window.splitTest.callController(0, true));
  await expect(page.locator('#vehicle-call-menu')).toBeHidden();
  const afterSpacecraft = await page.evaluate(() => window.splitTest.vehicleLocations());
  expect(afterSpacecraft.spacecraft).not.toEqual(beforeCalling.spacecraft);
  expect(afterSpacecraft.partnerSpacecraft).toEqual(beforeCalling.partnerSpacecraft);
  expect(Math.hypot(afterSpacecraft.spacecraft[0] - afterSpacecraft.primary[0], afterSpacecraft.spacecraft[2] - afterSpacecraft.primary[2])).toBeLessThan(35);
  await page.evaluate(() => {
    window.pads[1].buttons[9].pressed = true;
    window.splitTest.controllerStep();
  });
  await expect(page.locator('#pause-menu')).toBeVisible();
  await page.evaluate(() => {
    window.pads[1].buttons[9].pressed = false;
    window.splitTest.controllerStep();
    window.pads[1].buttons[9].pressed = true;
    window.splitTest.controllerStep();
    window.pads = [];
  });
  await expect(page.locator('#pause-menu')).toBeHidden();

  expect(await page.evaluate(() => window.splitTest.setNightForPartner())).toBeGreaterThan(0);
  await page.keyboard.press('u');
  await page.locator('#partner-sleeping-bag').focus();
  await page.keyboard.press('f');
  await expect(page.locator('#sleep-overlay')).toBeVisible();
  await expect(page.locator('#sleep-overlay')).toBeHidden({ timeout: 20000 });
  expect(await page.evaluate(() => window.splitTest.dayElapsed())).toBeGreaterThanOrEqual(720);

  await page.keyboard.press('Escape');
  await page.locator('#split-screen-toggle').uncheck();
  await expect(page.locator('#split-screen-overlay')).toBeHidden();
  const solo = await page.evaluate(() => window.splitTest.draw());
  expect(solo.views.map(view => view.viewport)).toEqual([[0, 0, 960, 540]]);
  expect(errors).toEqual([]);
});
