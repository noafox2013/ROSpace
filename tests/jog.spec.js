import { test, expect } from '@playwright/test';

test('jogging keeps knees connected and feet above ground through a complete stride', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 640, height: 480 });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.auditJog = () => {
        // Measure stride clearance against a level surface, independently of the spawn slope.
        const floorHeight = terrainHeight(ship.position.x, ship.position.z);
        caves.groundForExplorer = () => floorHeight;
        state.running = true;
        state.flightHeight = state.jetpackBurn = state.flightVelocity = 0;
        state.depthVelocity = 1; state.steerVelocity = 0;
        let jointError = 0, minFootLift = Infinity, maxFootLift = 0, kneeFlex = 0;
        for (let frame = 0; frame < 300; frame++) {
          updateRunAnimation(1/60, 1, 1, 0);
          if (frame < 120) continue;
          for (const rig of limbRig) {
            const hip = rig.hip.position.clone(); hip.y -= 0.035;
            const knee = rig.knee.position;
            const ankle = rig.ankleRing.position;
            jointError = Math.max(jointError,
              Math.abs(hip.distanceTo(knee) - astronautAnatomy.thigh),
              Math.abs(knee.distanceTo(ankle) - astronautAnatomy.shin));
            const lift = rig.boot.position.y - rig.base.bootPosition.y;
            minFootLift = Math.min(minFootLift, lift);
            maxFootLift = Math.max(maxFootLift, lift);
            kneeFlex = Math.max(kneeFlex, astronautAnatomy.thigh + astronautAnatomy.shin - hip.distanceTo(ankle));
          }
        }
        document.querySelector('#overlay').style.display = 'none';
        ship.updateMatrixWorld(true);
        camera.position.copy(ship.position).add(new THREE.Vector3(2.2, 1.3, 2.2));
        camera.lookAt(ship.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
        renderer.render(scene, camera);
        return { jointError, minFootLift, maxFootLift, kneeFlex };
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForFunction(() => typeof window.auditJog === 'function', undefined, { polling: 100 });
  const result = await page.evaluate(() => window.auditJog());
  expect(result.jointError).toBeLessThan(0.003);
  expect(result.minFootLift).toBeGreaterThanOrEqual(-0.001);
  expect(result.maxFootLift).toBeGreaterThan(0.2);
  expect(result.maxFootLift).toBeLessThan(0.35);
  expect(result.kneeFlex).toBeGreaterThan(0.12);
  expect(errors).toEqual([]);
  if (process.env.ROSPACE_CAPTURE) await page.screenshot({ path: '/tmp/rospace-jog.png' });
});
