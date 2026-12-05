import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test('third-person running supports full mouse turns and releases the cursor on pause', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 480, height: 400 });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.captureCameraOrbit = () => { renderer.render(scene, camera); return canvas.toDataURL(); };
      window.readCameraOrbit = () => {
        camera.updateMatrixWorld(true);
        const pack = backpack.getWorldPosition(new THREE.Vector3());
        pelvis.updateWorldMatrix(true, false);
        const vertices = pelvis.geometry.attributes.position;
        const point = new THREE.Vector3();
        let hipsInView = false;
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(pelvis.matrixWorld).project(camera);
          if (Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z > -1 && point.z < 1) { hipsInView = true; break; }
        }
        return {
        height: camera.position.y - ship.position.y,
        distance: Math.hypot(camera.position.x - ship.position.x, camera.position.z - ship.position.z),
        clearance: camera.position.y - terrainHeight(camera.position.x, camera.position.z),
        viewY: camera.getWorldDirection(new THREE.Vector3()).y,
        jetpackDistance: Math.hypot(camera.position.x - pack.x, camera.position.z - pack.z),
        jetpackHeight: camera.position.y - pack.y,
        bodyScreenOffset: Math.hypot(...ship.position.clone().project(camera).toArray().slice(0, 2)),
        hipsInView,
      }; };
      window.auditFlightCamera = (capture = false) => {
        const position = ship.position.clone(), pitch = state.cameraPitch, altitude = state.flightHeight;
        const read = (height, angle) => {
          state.flightHeight = height; state.cameraPitch = angle;
          ship.position.y = terrainHeight(ship.position.x, ship.position.z) + playerGroundOffset + height;
          setDefaultCameraPerspective(); return window.readCameraOrbit();
        };
        try {
          const ground = read(0, 0), partial = read(0.5, 0), flying = read(5, 0);
          const underGround = read(0, Math.PI / 3), underFlying = read(5, Math.PI / 3);
          const image = capture ? window.captureCameraOrbit() : null;
          const landed = read(0, 0);
          return {ground, partial, flying, underGround, underFlying, landed, image};
        } finally {
          ship.position.copy(position); state.cameraPitch = pitch; state.flightHeight = altitude;
          setDefaultCameraPerspective();
        }
      };
    ` });
  });
  // macOS headless Chromium rejects native pointer lock; emulate its browser events
  // to verify the game's turning and pause/resume integration independently.
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
    HTMLCanvasElement.prototype.requestPointerLock = async function () {
      locked = this;
      document.dispatchEvent(new Event('pointerlockchange'));
    };
    document.exitPointerLock = () => {
      locked = null;
      document.dispatchEvent(new Event('pointerlockchange'));
    };
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.bringToFront();
  await page.locator('#start-button').click();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('game-canvas');
  const flightCamera = await page.evaluate(capture => window.auditFlightCamera(capture), Boolean(process.env.ROSPACE_CAPTURE));
  expect(flightCamera.flying.distance).toBeGreaterThan(flightCamera.ground.distance * 1.4);
  expect(flightCamera.partial.distance).toBeGreaterThan(flightCamera.ground.distance);
  expect(flightCamera.partial.distance).toBeLessThan(flightCamera.flying.distance);
  const packDistance = view => Math.hypot(view.jetpackDistance, view.jetpackHeight);
  expect(packDistance(flightCamera.underFlying)).toBeGreaterThan(packDistance(flightCamera.underGround) * 2.5);
  expect(flightCamera.underFlying.height).toBeLessThan(-4.7);
  expect(flightCamera.underFlying.distance).toBeLessThan(0.03);
  expect(flightCamera.underFlying.bodyScreenOffset).toBeLessThan(0.01);
  expect(flightCamera.underFlying.viewY).toBeGreaterThan(0.9999);
  expect(flightCamera.landed.distance).toBeCloseTo(flightCamera.ground.distance, 5);
  if (flightCamera.image) writeFileSync('/tmp/rospace-flight-camera.png', Buffer.from(flightCamera.image.split(',')[1], 'base64'));
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', {
    movementX: 600, movementY: 0, bubbles: true,
  })));
  await page.keyboard.down('w');
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', {
    movementX: 3600, movementY: -2000, bubbles: true,
  })));
  await page.keyboard.up('w');
  await expect.poll(() => page.evaluate(() => window.readCameraOrbit().height)).toBeCloseTo(-0.55, 2);
  expect(await page.evaluate(() => window.readCameraOrbit().hipsInView)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.readCameraOrbit().jetpackDistance)).toBeCloseTo(1.2, 2);
  expect(await page.evaluate(() => window.readCameraOrbit().jetpackHeight)).toBeLessThan(-1);
  expect(await page.evaluate(() => window.readCameraOrbit().clearance)).toBeGreaterThanOrEqual(0.349);
  await expect.poll(() => page.evaluate(() => window.readCameraOrbit().viewY)).toBeGreaterThan(0.9999);
  if (process.env.ROSPACE_CAPTURE) await page.screenshot({ path: '/tmp/rospace-under-jetpack.png' });
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', {
    movementY: (Math.PI / 2 - Math.PI / 3) / 0.0018, bubbles: true,
  })));
  await expect.poll(() => page.evaluate(() => window.readCameraOrbit().viewY)).toBeLessThan(0.999);
  expect(await page.evaluate(() => window.readCameraOrbit().viewY)).toBeGreaterThan(0.85);
  expect(await page.evaluate(() => window.readCameraOrbit().hipsInView)).toBe(false);
  expect(await page.evaluate(() => window.readCameraOrbit().jetpackHeight)).toBeLessThan(-1);
  expect(await page.evaluate(() => window.readCameraOrbit().jetpackDistance)).toBeCloseTo(1.2, 2);
  if (process.env.ROSPACE_CAPTURE) {
    const data = await page.evaluate(() => window.captureCameraOrbit());
    writeFileSync('/tmp/rospace-jetpack-no-hips.png', Buffer.from(data.split(',')[1], 'base64'));
  }
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', {
    movementY: -2000, bubbles: true,
  })));
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-menu')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBe(null);
  await page.locator('#quit-button').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rust-mesa-saves-v2'))[0]);
  expect(saved.state.firstPerson).toBe(false);
  expect(saved.state.cameraPitch).toBeCloseTo(Math.PI / 2);
  expect(Math.abs(saved.state.faceYaw - Math.PI)).toBeGreaterThan(Math.PI * 2);
  await page.locator('#load-button').click();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('game-canvas');
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', {
    movementX: 0, movementY: 2000, bubbles: true,
  })));
  await expect.poll(() => page.evaluate(() => window.readCameraOrbit().height)).toBeGreaterThan(5);
  expect(await page.evaluate(() => window.readCameraOrbit().distance)).toBeLessThan(3);
  await page.keyboard.press('Escape');
  await page.locator('#quit-button').click();
  const lookingDown = await page.evaluate(() => JSON.parse(localStorage.getItem('rust-mesa-saves-v2'))[0]);
  expect(lookingDown.state.cameraPitch).toBeCloseTo(-Math.PI / 3);

});
