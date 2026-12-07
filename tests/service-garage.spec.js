import { test, expect } from '@playwright/test';

test('the truck can be repaired, driven out of the garage, and parked at a saved location', async ({ page }, testInfo) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && message.text().includes('WebGLProgram')) errors.push(message.text());
  });
  await page.setViewportSize({ width: 900, height: 600 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    navigator.getGamepads = () => [];
    let locked = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
    HTMLCanvasElement.prototype.requestPointerLock = async function () { locked = this; };
    document.exitPointerLock = () => {
      locked = null;
      document.dispatchEvent(new Event('pointerlockchange'));
    };
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      import { garageLocation } from '/src/service-garage.js';
      function placeTestRock(rock, x, z) {
        rock.position.set(x, footprintGroundHeight(x, z) + (rock.userData.groundOffset ?? 0.18), z);
        rock.userData.laserDamage = 0;
      }
      let cockpitMuffled = false;
      const setCockpitAudio = audio.setCockpit;
      audio.setCockpit = value => {
        cockpitMuffled = value;
        setCockpitAudio(value);
      };
      window.readTruckMuffling = () => { animate(); return cockpitMuffled; };
      window.approachGarage = (start = false) => {
        if (start) resetGame();
        state.curseLifted = true;
        const { x, z, ground } = garageLocation;
        ship.position.set(x, ground + playerGroundOffset, z + 17);
        state.faceYaw = state.cameraOrbitYaw = Math.PI;
        updateTerrainAroundPlayer();
        resetSceneryAroundPlayer();
        updateSpaceTruckHint();
        return { outside: !garage.inside(ship.position), eastOfRuin: x - abandonedLocation.x };
      };
      window.approachArchive = () => {
        state.passKey = state.abandonedUnlocked = 1;
        abandonedBuilding.setUnlocked(true);
        state.cors = 50;
        ship.position.set(abandonedLocation.x, abandonedLocation.ground + 1, abandonedLocation.z - 3.5);
      };
      window.isGarageLocked = () => garage.isLocked();
      window.walkIntoGarage = () => {
        for (let i = 0; i < 95; i++) updateGame(0.04);
        setDefaultCameraPerspective();
        updateSpaceTruckHint();
        return {
          inside: garage.inside(ship.position),
          nearTruck: garage.nearTruck(ship.position),
          collidesWithTruck: ship.position.z - garageLocation.z > 3.75,
          cameraNearGarage: camera.position.distanceTo(garage.group.position) < 30,
        };
      };
      window.checkGarageSolids = () => {
        const { x, z, ground } = garageLocation;
        const wall = new THREE.Vector3(x + 12.2, ground + 1, z);
        garage.resolve(wall, 0, new THREE.Vector3(x + 12.5, ground + 1, z));
        const roof = new THREE.Vector3(x + 8, ground + 9.9, z);
        const supported = garage.resolve(roof, 8.9, roof.clone().add(new THREE.Vector3(0, 1, 0)));
        return { wallStopsPlayer: wall.x > x + 12, roofSupportsPlayer: supported > 9 };
      };
      window.checkTruckGlazing = () => {
        garage.truck.updateWorldMatrix(true, true);
        const origin = garage.cockpitView.clone();
        origin.z = garage.truck.getWorldPosition(new THREE.Vector3()).z + 6.5;
        const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, 0, -1));
        const hits = ray.intersectObject(garage.truck, true);
        return hits[0]?.object.material.transparent === true
          && hits[0].object.material.opacity < 0.5
          && hits.some(hit => !hit.object.material.transparent && hit.distance > hits[0].distance);
      };
      window.approachTruckDoor = () => {
        ship.position.copy(garage.entryPath[0]);
        updateSpaceTruckHint();
      };
      window.approachRepairPart = (kind, index = 1) => {
        if (kind === 'canister') {
          state.passKey = state.abandonedUnlocked = 1;
          abandonedBuilding.setUnlocked(true);
          const canister = abandonedBuilding.group.getObjectByName('truck-canister-' + index);
          canister.getWorldPosition(ship.position);
          ship.position.x -= 1;
          ship.position.y = abandonedLocation.ground + playerGroundOffset;
        } else {
          garage.group.getObjectByName('truck-spare-bumper').getWorldPosition(ship.position);
          ship.position.x -= 0.9;
          ship.position.y = garageLocation.ground + playerGroundOffset;
        }
        updateTruckPartHint();
      };
      window.setRepairTestCopper = copper => { state.copper = copper; updateInventoryResources(); };
      window.readTruckRepair = () => ({
        pickedCanister: state.truckCanister,
        pickedBumper: state.truckBumper,
        repaired: state.truckRepaired,
        copper: state.copper,
        phase: truckRide?.phase ?? 'outside',
        otherCanisterVisible: abandonedBuilding.group.getObjectByName('truck-canister-1').visible,
        collectedCanisterVisible: abandonedBuilding.group.getObjectByName('truck-canister-2').visible,
        spareBumperVisible: garage.group.getObjectByName('truck-spare-bumper').visible,
        fittedPartsVisible: garage.truck.getObjectByName('truck-installed-repair-parts').visible,
      });
      window.loadTruckRepair = () => { loadGame(); return window.readTruckRepair(); };
      window.advanceTruck = (delta = 0) => {
        for (let elapsed = 0; elapsed < delta; elapsed += 0.04) updateGame(0.04);
        setDefaultCameraPerspective();
        updateSpaceTruckHint();
        return {
          phase: truckRide?.phase ?? 'outside',
          doorAngle: Math.abs(garage.truck.getObjectByName('space-truck-driver-door').rotation.y),
          cameraInside: camera.position.distanceTo(garage.cockpitView) < 0.1,
          atSeat: ship.position.distanceTo(garage.entryPath.at(-1)) < 0.05,
          atDoor: ship.position.distanceTo(garage.entryPath[0]) < 0.05,
        };
      };
      window.saveTruckPosition = () => {
        const door = garage.entryPath[0];
        const pose = { x: door.x, y: door.y - 1, z: door.z, yaw: 0 };
        for (const rock of truckRockContacts(pose, 0.43, 0.43, 0.76)) {
          placeTestRock(rock, door.x + 40, door.z);
        }
        saveGame();
        return new THREE.Vector3().fromArray(readSaves(localStorage)[activeSaveSlot].position)
          .distanceTo(garage.entryPath[0]);
      };
      window.loadTruckFromOldGarage = () => {
        const saved = readSaves(localStorage)[activeSaveSlot];
        const oldTruckX = 204;
        const oldTruckZ = 2.15 - 240 - 2.5;
        saved.truckPosition = [oldTruckX, oldTruckZ, 0];
        saved.position = [oldTruckX + 3.9, garageLocation.ground + 1, oldTruckZ + 1.32];
        writeSave(localStorage, activeSaveSlot, saved);
        loadGame();
        return {
          repaired: state.truckRepaired,
          parkedAtHome: garage.truck.position.distanceTo(garage.truckHome) < 0.01,
          atDriverDoor: garage.nearTruckDoor(ship.position),
          blockedByStructure: truckTouchesStructure(truckDrive.state),
        };
      };
      window.readTruckDriving = () => ({
        x: truckDrive.state.x, z: truckDrive.state.z, yaw: truckDrive.state.yaw,
        speed: truckDrive.state.speed, wheelAngle: truckDrive.state.wheelAngle,
        outsideGarage: truckDrive.state.z > garageLocation.z + 15,
        followingCamera: camera.position.distanceTo(garage.cockpitView) < 0.1,
      });
      window.mineFromPrimaryTruck = () => {
        setDefaultCameraPerspective();
        camera.updateMatrixWorld(true);
        primaryTruckLaser.aim.set(0, 0.3);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(primaryTruckLaser.aim, camera);
        const rock = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), naturalRockMaterials[0]);
        ray.ray.at(22, rock.position);
        rock.userData.hitRadius = 0.5;
        rocks.push(rock);
        world.add(rock);
        const before = state.stones;
        setLaserActive({ button: 0, target: canvas }, true);
        updateTruckMiningLaser(primaryTruckLaser, camera, truckLaserFiring, 0.04, audio, primaryRockProgress, state);
        const hit = primaryRockProgress.rock === rock;
        for (let i = 0; i < 45; i++) {
          updateTruckMiningLaser(primaryTruckLaser, camera, truckLaserFiring, 0.04, audio, primaryRockProgress, state);
        }
        setLaserActive({ button: 0, target: canvas }, false);
        primaryTruckLaser.stop(true);
        rocks.splice(rocks.indexOf(rock), 1);
        rock.removeFromParent();
        rock.geometry.dispose();
        return { hit, stones: state.stones - before };
      };
      window.renderMiningLaser = () => {
        const mount = garage.truck.getObjectByName('truck-mining-laser');
        const target = mount.getWorldPosition(new THREE.Vector3());
        const offset = new THREE.Vector3(2.4, 1.6, 2.8).applyAxisAngle(camera.up, truckDrive.state.yaw);
        camera.position.copy(target).add(offset);
        camera.lookAt(target);
        skyDome.position.copy(camera.position);
        updateSunAndKeyLight();
        renderGameScene();
      };
      window.clearTestDrive = () => {
        for (const rock of rocks) {
          if (Math.abs(rock.position.x - garageLocation.x) < 14 && Math.abs(rock.position.z - garageLocation.z) < 120) {
            placeTestRock(rock, garageLocation.x + 36, rock.position.z);
          }
        }
      };
      let driveTarget;
      let fragmentsBeforeImpact;
      window.putRockInTruckPath = () => {
        driveTarget = rocks.find(rock => !rock.userData.isCrystal && rock.userData.hitRadius >= 1);
        placeTestRock(driveTarget, garageLocation.x, garageLocation.z + 24.5);
        fragmentsBeforeImpact = rockFragmentIndex;
      };
      window.readTruckRockImpact = () => ({
        depleted: !driveTarget.visible,
        debris: rockFragmentIndex !== fragmentsBeforeImpact,
      });
      window.renderTruckSeat = () => {
        setDefaultCameraPerspective();
        skyDome.position.copy(camera.position);
        updateSunAndKeyLight();
        renderGameScene();
      };
      window.readClimbContacts = () => {
        ship.updateMatrixWorld(true);
        const soles = limbRig.map(rig => rig.bootSole.getWorldPosition(new THREE.Vector3()));
        let stepError = Infinity;
        for (const sole of soles) for (const step of garage.climbSteps.slice(1, -1)) {
          stepError = Math.min(stepError, Math.hypot(sole.x - step.x, sole.y - step.y - 0.012));
        }
        return {
          stepError, risingFeet: Math.abs(soles[0].y - soles[1].y),
          displays: ['speed', 'system', 'navigation'].every(name =>
            garage.truck.getObjectByName('truck-' + name + '-display').children.some(part => part.material.map)),
        };
      };
      window.renderGarage = (rear = false) => {
        const { x, z, ground } = garageLocation;
        camera.position.set(x + 7.2, ground + 3.05, z + (rear ? -12.2 : 10.5));
        camera.lookAt(x, ground + 2.8, z + (rear ? -4.5 : -1));
        skyDome.position.copy(camera.position);
        updateSunAndKeyLight();
        renderGameScene();
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await expect(page.locator('#start-button')).toBeEnabled({ timeout: 30000 });
  const approach = await page.evaluate(() => window.approachGarage(true));
  expect(approach).toEqual({ outside: true, eastOfRuin: 24 });
  const garageLockHint = page.locator('#garage-lock-hint');
  await expect(garageLockHint).toBeVisible();
  await page.keyboard.down('w');
  expect(await page.evaluate(() => window.walkIntoGarage())).toMatchObject({ inside: false, nearTruck: false });
  await page.keyboard.up('w');
  await expect(page.locator('#space-truck-hint')).toBeHidden();

  await page.evaluate(() => window.approachArchive());
  await page.keyboard.press('f');
  await expect(page.locator('#archive-menu')).toBeVisible();
  expect(await page.evaluate(() => window.isGarageLocked())).toBe(true);
  await page.locator('#archive-close').click();
  await expect(page.locator('#archive-menu')).toBeHidden();
  expect(await page.evaluate(() => window.isGarageLocked())).toBe(false);
  await page.evaluate(() => window.approachGarage());
  await expect(garageLockHint).toBeHidden();
  await page.keyboard.down('w');
  const entry = await page.evaluate(() => window.walkIntoGarage());
  await page.keyboard.up('w');
  expect(entry).toEqual({ inside: true, nearTruck: true, collidesWithTruck: true, cameraNearGarage: true });
  await expect(page.locator('#space-truck-hint')).toBeVisible();
  await page.keyboard.press('f');
  await expect(page.locator('#curse-message')).toHaveText('Space-Truck beschädigt · Reparatur erforderlich');
  expect(await page.evaluate(() => window.checkGarageSolids())).toEqual({ wallStopsPlayer: true, roofSupportsPlayer: true });
  expect(await page.evaluate(() => window.checkTruckGlazing())).toBe(true);
  const truckHint = page.locator('#space-truck-hint');
  await page.evaluate(() => window.approachTruckDoor());
  await expect(truckHint).toHaveText('F · Seitentür öffnen');
  await page.keyboard.press('f');
  const opened = await page.evaluate(() => window.advanceTruck(0.9));
  expect(opened.doorAngle).toBeGreaterThan(1);
  await expect(truckHint).toHaveText('F · In den Space-Truck einsteigen');
  await page.keyboard.press('f');
  const repairMenu = page.locator('#truck-repair-menu');
  const repairButton = page.locator('#truck-repair-confirm');
  const partHint = page.locator('#truck-part-hint');
  await expect(repairMenu).toBeVisible();
  await expect(repairMenu).toContainText('verlassenen Gebäude');
  await expect(repairMenu).toContainText('Stoßstange');
  await expect(page.locator('#truck-repair-copper')).toHaveText('0 / 10');
  await expect(repairButton).toBeDisabled();
  expect(await page.evaluate(() => window.readTruckRepair())).toMatchObject({ phase: 'outside', repaired: 0 });
  if (process.env.ROSPACE_CAPTURE) {
    await page.screenshot({ path: testInfo.outputPath('truck-repair.png') });
  }
  await page.keyboard.press('Escape');
  await expect(repairMenu).toBeHidden();
  await page.evaluate(() => window.approachRepairPart('canister', 2));
  await expect(partHint).toHaveText('F · Gelben Kanister nehmen');
  await page.keyboard.press('f');
  await expect(partHint).toBeHidden();
  await page.evaluate(() => window.approachRepairPart('bumper'));
  await expect(partHint).toHaveText('F · Stoßstange nehmen');
  await partHint.click();
  expect(await page.evaluate(() => window.readTruckRepair())).toMatchObject({
    pickedCanister: 2, pickedBumper: 1, otherCanisterVisible: true,
    collectedCanisterVisible: false, spareBumperVisible: false, fittedPartsVisible: false,
  });
  await page.evaluate(() => { window.setRepairTestCopper(9); window.approachTruckDoor(); });
  await page.keyboard.press('f');
  await expect(repairMenu).toBeVisible();
  await expect(page.locator('#truck-repair-canister')).toHaveText('Vorhanden');
  await expect(page.locator('#truck-repair-bumper')).toHaveText('Vorhanden');
  await expect(page.locator('#truck-repair-copper')).toHaveText('9 / 10');
  await expect(repairButton).toBeDisabled();
  await page.locator('#truck-repair-close').click();
  await page.evaluate(() => window.setRepairTestCopper(20));
  await page.keyboard.press('f');
  await expect(repairButton).toBeEnabled();
  await repairButton.click();
  await expect(repairMenu).toBeHidden();
  await expect(truckHint).toHaveText('F · In den Space-Truck einsteigen');
  expect(await page.evaluate(() => window.readTruckRepair())).toMatchObject({
    repaired: 1, copper: 10, phase: 'outside', fittedPartsVisible: true,
  });
  await page.keyboard.press('f');
  const boarding = await page.evaluate(() => window.advanceTruck(0.6));
  expect(boarding).toMatchObject({ phase: 'boarding', atSeat: false, atDoor: false });
  await page.evaluate(() => window.advanceTruck(0.48));
  const climb = await page.evaluate(() => window.readClimbContacts());
  expect(climb.stepError).toBeLessThan(0.04);
  expect(climb.risingFeet).toBeGreaterThan(0.15);
  expect(climb.displays).toBe(true);
  if (process.env.ROSPACE_CAPTURE) {
    await page.evaluate(() => window.renderTruckSeat());
    await page.locator('#app').evaluate(app => app.classList.add('screenshot-mode'));
    await page.locator('#game-canvas').screenshot({ path: testInfo.outputPath('truck-climb.png') });
    await page.locator('#app').evaluate(app => app.classList.remove('screenshot-mode'));
  }
  const seated = await page.evaluate(() => window.advanceTruck(4.7));
  expect(seated).toMatchObject({ phase: 'seated', doorAngle: 0, cameraInside: true, atSeat: true });
  expect(await page.evaluate(() => window.readTruckMuffling())).toBe(true);
  await expect(truckHint).toHaveText('F · Aus dem Space-Truck aussteigen');
  await expect(page.locator('#truck-driving-hint')).toBeVisible();
  if (process.env.ROSPACE_CAPTURE) {
    await page.evaluate(() => window.renderTruckSeat());
    await page.locator('#app').evaluate(app => app.classList.add('screenshot-mode'));
    await page.locator('#game-canvas').screenshot({ path: testInfo.outputPath('truck-seat.png') });
    await page.locator('#app').evaluate(app => app.classList.remove('screenshot-mode'));
  }
  await page.evaluate(() => window.clearTestDrive());
  const parked = await page.evaluate(() => window.readTruckDriving());
  await page.keyboard.down('s');
  await page.evaluate(() => window.advanceTruck(0.6));
  expect((await page.evaluate(() => window.readTruckDriving())).speed).toBeLessThan(0);
  await page.evaluate(() => window.advanceTruck(2.4));
  await page.keyboard.up('s');
  const rearWall = await page.evaluate(() => window.readTruckDriving());
  expect(rearWall.speed).toBe(0);
  expect(rearWall.z).toBeLessThan(parked.z - 2);
  expect(rearWall.z).toBeGreaterThan(parked.z - 6);
  await page.evaluate(() => window.putRockInTruckPath());
  await page.keyboard.down('w');
  await page.evaluate(() => window.advanceTruck(3.1));
  const driven = await page.evaluate(() => window.readTruckDriving());
  expect(driven).toMatchObject({ outsideGarage: true, followingCamera: true });
  expect(driven.speed).toBeGreaterThan(5);
  expect(await page.evaluate(() => window.readTruckRockImpact())).toEqual({ depleted: true, debris: true });
  expect(Math.abs(driven.wheelAngle)).toBeGreaterThan(0.1);
  await expect(truckHint).toBeDisabled();
  await page.keyboard.press('f');
  expect((await page.evaluate(() => window.advanceTruck())).phase).toBe('seated');
  await page.keyboard.down('a');
  await page.evaluate(() => window.advanceTruck(0.45));
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  expect((await page.evaluate(() => window.readTruckDriving())).yaw).toBeGreaterThan(0.15);
  await page.keyboard.press('p');
  expect((await page.evaluate(() => window.readTruckDriving())).followingCamera).toBe(false);
  expect(await page.evaluate(() => window.readTruckMuffling())).toBe(false);
  await page.keyboard.press('p');
  expect(await page.evaluate(() => window.readTruckMuffling())).toBe(true);
  await page.keyboard.down('Space');
  await page.evaluate(() => window.advanceTruck(1.5));
  await page.keyboard.up('Space');
  const parkedOutside = await page.evaluate(() => window.readTruckDriving());
  expect(await page.evaluate(() => window.mineFromPrimaryTruck())).toEqual({ hit: true, stones: 1 });
  if (process.env.ROSPACE_CAPTURE) {
    await page.evaluate(() => window.renderMiningLaser());
    await page.locator('#game-canvas').screenshot({ path: testInfo.outputPath('truck-mining-laser.png') });
  }
  expect(parkedOutside).toMatchObject({ speed: 0, outsideGarage: true, followingCamera: true });
  expect(await page.evaluate(() => window.saveTruckPosition())).toBeLessThan(0.01);
  await page.keyboard.press('f');
  expect(await page.evaluate(() => window.advanceTruck(0.4))).toMatchObject({ phase: 'opening-exit', cameraInside: true });
  expect(await page.evaluate(() => window.readTruckMuffling())).toBe(false);
  const exited = await page.evaluate(() => window.advanceTruck(6.3));
  expect(exited).toMatchObject({ phase: 'outside', doorAngle: 0, cameraInside: false, atDoor: true });
  await expect(truckHint).toHaveText('F · Seitentür öffnen');
  expect(await page.evaluate(() => window.loadTruckRepair())).toMatchObject({
    repaired: 1, copper: 10, phase: 'outside', collectedCanisterVisible: false,
    spareBumperVisible: false, fittedPartsVisible: true,
  });
  expect(await page.evaluate(() => window.isGarageLocked())).toBe(false);
  const loaded = await page.evaluate(() => window.readTruckDriving());
  expect(loaded.x).toBeCloseTo(parkedOutside.x, 4);
  expect(loaded.z).toBeCloseTo(parkedOutside.z, 4);
  expect(loaded.yaw).toBeCloseTo(parkedOutside.yaw, 4);
  expect(loaded.speed).toBe(0);
  expect(await page.evaluate(() => window.loadTruckFromOldGarage())).toEqual({
    repaired: 1, parkedAtHome: true, atDriverDoor: true, blockedByStructure: false,
  });
  await page.evaluate(() => window.renderGarage());
  if (process.env.ROSPACE_CAPTURE) {
    await page.locator('#app').evaluate(app => app.classList.add('screenshot-mode'));
    await page.locator('#game-canvas').screenshot({ path: testInfo.outputPath('garage.png') });
    await page.evaluate(() => window.renderGarage(true));
    await page.locator('#game-canvas').screenshot({ path: testInfo.outputPath('garage-rear.png') });
  }
  expect(errors).toEqual([]);
});
