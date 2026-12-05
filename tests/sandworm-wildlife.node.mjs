import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSandworm } from '../src/sandworm.js';

test('the worm stays hidden in ice and resumes in the desert with its combat progress', () => {
  const desert = new THREE.Vector3(0, 1, 400);
  const ice = new THREE.Vector3(0, 1, -400);
  const worm = createSandworm(() => 0, () => {}, [], position => position.z >= 0);
  worm.reset(desert, 0, true);
  const target = worm.object.getObjectByName('sandworm-weak-point');
  assert.equal(worm.hitLaser(target), true);
  const progress = worm.getWeakPointProgress();
  assert.equal(worm.update(0.5, ice, 0), null);
  assert.equal(worm.object.visible, false);
  assert.equal(worm.isPresent(), false);
  assert.equal(worm.getSoundPhase(), 'buried');
  assert.equal(worm.canSwallow(ice), false);
  assert.deepEqual(worm.getLaserTargets(), []);
  assert.equal(worm.hitLaser(target), false);
  worm.update(0.01, desert, 0, true);
  assert.equal(worm.isPresent(), true);
  assert.deepEqual(worm.getWeakPointProgress(), progress);
});

test('an awakened worm can hunt and catch an animal while the explorer is sheltered', () => {
  const player = new THREE.Vector3(0, 1, 0), worm = createSandworm(() => 0);
  const prey = { id: 1, alive: true, position: new THREE.Vector3(0, 1, 20), velocity: new THREE.Vector3(), yaw: 0, radius: 1 };
  worm.reset(player, 0, true);
  let caught = false;
  for (let frame = 0; frame < 360; frame++) {
    const before = player.clone();
    assert.equal(worm.update(1 / 60, player, 0, true, [prey]), null);
    assert(player.equals(before));
    if (worm.canSwallow(prey.position, prey.radius)) caught = true;
  }
  assert(caught);
});

test('only the mouth can eat prey, and dormant or repelled worms cannot feed', () => {
  const player = new THREE.Vector3(0, 1, 0), worm = createSandworm(() => 0);
  worm.reset(player, 0, false);
  assert.equal(worm.canSwallow(worm.object.position), false);
  worm.reset(player, 0, true); worm.update(3, player, 0, true);
  assert(worm.canSwallow(worm.object.position));
  assert.equal(worm.canSwallow(worm.object.position.clone().add(new THREE.Vector3(30, 0, 0))), false);
  const mouth = worm.getMouthPosition(new THREE.Vector3());
  assert(worm.canSwallow(mouth));
  const matrix = new THREE.Matrix4(); worm.object.children[0].getMatrixAt(30, matrix);
  const body = new THREE.Vector3().setFromMatrixPosition(matrix).add(worm.object.position);
  assert.equal(worm.canSwallow(body), false);
  worm.repel(); assert.equal(worm.canSwallow(mouth), false);
});
