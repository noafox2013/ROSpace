import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test('alien herds roam in the world, pause with the game and render both species without errors', async ({ page }) => {
  test.setTimeout(150000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.addInitScript(() => {
    let lock = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => lock });
    HTMLCanvasElement.prototype.requestPointerLock = async function () { lock = this; document.dispatchEvent(new Event('pointerlockchange')); };
    document.exitPointerLock = () => { lock = null; document.dispatchEvent(new Event('pointerlockchange')); };
  });
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      renderer.setPixelRatio(0.8);
      window.readWildlife = () => alienWildlife.actors.map(actor => ({
        kind:actor.kind, position:actor.lod.position.toArray(), phase:actor.phase,
        behavior:actor.behavior, distance:actor.lod.position.distanceTo(ship.position),
      }));
      window.auditWildlifeStorm = () => {
        const observer = ship.position.clone(); observer.y += 60;
        sandstorm.restore({ wait:10, age:0, duration:0, warned:true });
        const frame = () => {
          sandstorm.update(0.04, ship.position, true);
          const weather = sandstorm.snapshot();
          alienWildlife.update(0.04, {position:observer, storm:sandstorm.getIntensity(),
            stormWarning:weather.warned || weather.duration > 0, wind:sandstorm.getWindDirection()});
        };
        frame();
        const seeking = alienWildlife.actors.filter(actor => actor.behavior === 'seeking-shelter').length;
        for (let i = 0; i < 1500; i++) frame();
        const sheltered = alienWildlife.actors.filter(actor => actor.behavior === 'sheltered').length;
        sandstorm.reset(); alienWildlife.update(0.04,{position:observer});
        const returned = alienWildlife.actors.every(actor => actor.behavior !== 'sheltered' && actor.behavior !== 'seeking-shelter');
        return {seeking,sheltered,returned};
      };
      window.auditWildlifeMeal = () => {
        const animal = alienWildlife.actors.find(actor => actor.alive);
        const observer = ship.position.clone(); observer.y += 60;
        const before = alienWildlife.getPreyTargets().length, health = state.health;
        sandworm.reset(animal.prey.position,0,true); sandworm.update(3,observer,0,true);
        // Put the animal's body inside the actual animated mouth to check the game integration.
        animal.prey.position.copy(sandworm.object.position);
        animal.lod.position.copy(animal.prey.position).y -= 0.7;
        feedSandworm(); feedSandworm();
        const once = alienWildlife.getPreyTargets().length === before - 1;
        const pausedPosition = animal.lod.position.clone(); alienWildlife.update(0,{position:observer});
        const paused = animal.lod.position.equals(pausedPosition);
        for(let i=0;i<40;i++)alienWildlife.update(1/60,{position:observer});
        sandworm.repel(true);
        return {once,paused,hidden:!animal.lod.visible,alive:animal.alive,healthUnchanged:state.health === health};
      };
      window.captureWildlife = kind => {
        const actor = alienWildlife.actors.find(actor => actor.kind === kind);
        const position = camera.position.clone(), rotation = camera.quaternion.clone();
        const visibility = alienWildlife.actors.map(other => other.lod.visible);
        alienWildlife.actors.forEach(other => { other.lod.visible = other === actor; });
        dayStartedAt = performance.now() - 210000; pausedAt = null;
        const offset = new THREE.Vector3(...(kind === 'grazer' ? [-4.1,2.25,5.3] : [-3,1.45,3.8]));
        offset.applyAxisAngle(new THREE.Vector3(0,1,0), actor.yaw);
        camera.position.copy(actor.lod.position).add(offset);
        camera.lookAt(actor.lod.position.clone().add(new THREE.Vector3(0,kind === 'grazer' ? 1.35 : 0.7,0.2)));
        updateSunAndKeyLight(); skyDome.position.copy(camera.position);
        const lightPosition = keyLight.position.clone(), lightTarget = keyLight.target.position.clone();
        const shift = actor.lod.position.clone().sub(ship.position);
        keyLight.position.add(shift); keyLight.target.position.add(shift); keyLight.target.updateMatrixWorld();
        renderer.render(scene,camera); const image = canvas.toDataURL();
        keyLight.position.copy(lightPosition); keyLight.target.position.copy(lightTarget); keyLight.target.updateMatrixWorld();
        camera.position.copy(position); camera.quaternion.copy(rotation);
        alienWildlife.actors.forEach((other,index) => { other.lod.visible = visibility[index]; });
        skyDome.position.copy(camera.position);
        return image;
      };
    ` });
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.locator('#start-button').click();
  const read = () => page.evaluate(() => window.readWildlife());
  const initial = await read();
  expect(initial).toHaveLength(16);
  expect(new Set(initial.map(actor => actor.kind))).toEqual(new Set(['grazer', 'crawler']));
  expect(Math.min(...initial.map(actor => actor.distance))).toBeLessThan(65);
  await expect.poll(async () => {
    const current = await read();
    return Math.max(...current.map((actor, index) => Math.hypot(actor.position[0] - initial[index].position[0], actor.position[2] - initial[index].position[2])));
  }, { timeout: 15000 }).toBeGreaterThan(0.04);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-menu')).toBeVisible();
  const paused = await read();
  await page.waitForTimeout(350);
  expect(await read()).toEqual(paused);
  for (const kind of ['grazer', 'crawler']) {
    const data = await page.evaluate(kind => window.captureWildlife(kind), kind);
    writeFileSync('/tmp/rospace-alien-' + kind + '.png', Buffer.from(data.split(',')[1], 'base64'));
  }
  const storm = await page.evaluate(() => window.auditWildlifeStorm());
  expect(storm.seeking).toBeGreaterThan(0);
  expect(storm.sheltered).toBeGreaterThan(0);
  expect(storm.returned).toBe(true);
  expect(await page.evaluate(() => window.auditWildlifeMeal()))
    .toEqual({once:true,paused:true,hidden:true,alive:false,healthUnchanged:true});
  expect(errors).toEqual([]);
});
