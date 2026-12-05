import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { copperMineSite, desertLandformHeight } from '../src/desert-landforms.js';
import { createCopperMines } from '../src/copper-mines.js';

test('copper mines are sparse and their ore sits at the bottom of a wash', () => {
  let count = 0;
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
    const site = copperMineSite(x, z);
    if (!site) continue;
    count++;
    assert(desertLandformHeight(site.x, site.z) < -2);
    assert.deepEqual(site, copperMineSite(x, z));
  }
  assert(count > 12 && count < 60);
});

test('mined copper remains depleted after travel and restoring a save', () => {
  const create = () => createCopperMines(new THREE.Scene(), desertLandformHeight, () => true);
  const mines = create();
  mines.update({ x: 0, z: 0 });
  const deposit = mines.deposits()[0];
  assert(deposit.visible);
  assert(mines.mine(deposit));
  assert(!mines.mine(deposit));
  mines.update({ x: 6000, z: 6000 });
  mines.update({ x: 0, z: 0 });
  const id = deposit.userData.copperId;
  assert.equal(mines.deposits().find(item => item.userData.copperId === id).visible, false);
  const restored = create();
  restored.restore(mines.snapshot());
  restored.update({ x: 0, z: 0 });
  assert.equal(restored.deposits().find(item => item.userData.copperId === id).visible, false);
  restored.restore();
  assert.equal(restored.deposits().find(item => item.userData.copperId === id).visible, true);
});
