import { test, expect } from '@playwright/test';
test('the weapon follows the beam and crosshair while its grip and wrist stay connected', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 480, height: 400 });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.setAimTest = (firstPerson, pitch, mode) => {
        state.firstPerson = firstPerson; state.cameraPitch = pitch;
        state.weaponMode = mode; state.laserActive = true;
      };
      window.releaseAimTest = () => {
        const aimingPart = state.firstPerson ? handLaser.group : handLaser.parent;
        const rotation = aimingPart.quaternion.clone();
        const shotIndex = laserShotIndex;
        window.dispatchEvent(new PointerEvent('pointerup', { button: 0 }));
        // Advance beyond the former five-second first-person lowering delay.
        for (let i = 0; i < 360; i++) {
          updateRunAnimation(1/60, 0, 1, 0);
          updateLaser(1/60);
          updateLaserShots(1/60);
        }
        return { angle: aimingPart.quaternion.angleTo(rotation), active: state.laserActive,
          beam: handLaser.beam.visible, flash: handLaser.muzzleFlash.visible,
          held: handLaser.aimHeld, cameraMounted: handLaser.group.parent === camera,
          shotsFired: laserShotIndex !== shotIndex };
      };
      window.readAimTest = () => {
        handLaser.beam.updateWorldMatrix(true, false);
        const end = new THREE.Vector3(0,0,laserRange/2).applyMatrix4(handLaser.beam.matrixWorld).project(camera);
        const expected = laserAimTarget.clone().sub(laserMuzzleWorld).normalize();
        const barrel = new THREE.Vector3(0,0,1).transformDirection(handLaser.group.matrixWorld);
        const beam = new THREE.Vector3(0,0,1).transformDirection(handLaser.beam.matrixWorld);
        const grip = handLaser.parent.localToWorld(laserGripPosition.clone());
        const arm = limbRig.find(rig => rig.glove === handLaser.parent);
        const wrist = handLaser.parent.localToWorld(new THREE.Vector3(0,0.085,-0.015));
        const elbowAngle = arm.shoulder.position.clone().sub(arm.elbow.position)
          .angleTo(arm.wristRing.position.clone().sub(arm.elbow.position));
        return {x:end.x,y:end.y,canFire:handLaser.canFire,shotDot:laserShotDirection.dot(expected),
          barrelDot:barrel.dot(beam), viewY:camera.getWorldDirection(new THREE.Vector3()).y,
          gripError:handLaser.grip.getWorldPosition(new THREE.Vector3()).distanceTo(grip),
          wristError:arm.wristRing.getWorldPosition(new THREE.Vector3()).distanceTo(wrist), elbowAngle};
      };
    ` });
  });
  await page.addInitScript(() => {
    let lock = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => lock });
    HTMLCanvasElement.prototype.requestPointerLock = async function () { lock = this; document.dispatchEvent(new Event('pointerlockchange')); };
    document.exitPointerLock = () => { lock = null; document.dispatchEvent(new Event('pointerlockchange')); };
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#start-button').click();
  for (const firstPerson of [true, false]) {
    for (const pitch of [-Math.PI / 3, -0.3, 0.7, Math.PI / 2]) {
      await page.evaluate(({firstPerson,pitch}) => window.setAimTest(firstPerson,pitch,'beam'), {firstPerson,pitch});
      await expect.poll(() => page.evaluate(() => {
        const aim = window.readAimTest(); return Math.max(Math.abs(aim.x), Math.abs(aim.y));
      })).toBeLessThan(0.003);
      await expect.poll(() => page.evaluate(() => window.readAimTest().barrelDot)).toBeGreaterThan(0.99999);
      if (pitch === Math.PI / 2) expect(await page.evaluate(() => window.readAimTest().viewY)).toBeGreaterThan(0.9999);
      if (!firstPerson) {
        const aim = await page.evaluate(() => window.readAimTest());
        expect(aim.gripError).toBeLessThan(0.001);
        expect(aim.wristError).toBeLessThan(0.001);
        expect(aim.elbowAngle).toBeCloseTo(Math.PI / 2, 3);
      }
      const releasedBeam = await page.evaluate(() => window.releaseAimTest());
      expect(releasedBeam).toMatchObject({active:false,beam:false,flash:false,held:true,cameraMounted:firstPerson,shotsFired:false});
      expect(releasedBeam.angle).toBeLessThan(0.00001);
      await page.evaluate(({firstPerson,pitch}) => window.setAimTest(firstPerson,pitch,'shots'), {firstPerson,pitch});
      await expect.poll(() => page.evaluate(() => window.readAimTest().shotDot)).toBeGreaterThan(0.9999);
      const releasedShots = await page.evaluate(() => window.releaseAimTest());
      expect(releasedShots).toMatchObject({active:false,beam:false,flash:false,held:true,cameraMounted:firstPerson,shotsFired:false});
      expect(releasedShots.angle).toBeLessThan(0.00001);
    }
  }
  expect(errors).toEqual([]);
});
