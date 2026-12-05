import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Scene, Vector3 } from 'three';
import { createIceLobsters } from '../src/ice-lobsters.js';

test('ice lobsters crawl over the terrain near either explorer and stay out of the desert', () => {
  const terrain = (x, z) => 0.12 * Math.sin(x * 0.1) + 0.1 * Math.cos(z * 0.1);
  const isIce = (_x, z) => z < -9000;
  const wildlife = createIceLobsters(new Scene(), terrain, isIce);
  const desert = new Vector3(0, 1, 0);
  const ice = new Vector3(0, 1, -9500);
  const visible = () => wildlife.group.children.filter(lobster => lobster.visible);
  wildlife.update(0.04, desert);
  assert.equal(visible().length, 0);
  wildlife.update(0.04, desert, ice);
  const lobster = visible()[0];
  assert(lobster);
  const start = lobster.position.clone();
  const size = new Box3().setFromObject(lobster).getSize(new Vector3());
  assert(Math.max(size.x, size.z) > 2.25 && size.y < 1.8);
  for (let frame = 0; frame < 75; frame++) wildlife.update(0.04, desert, ice);
  assert(lobster.position.distanceTo(start) > 0.2);
  for (const actor of visible()) {
    assert(isIce(actor.position.x, actor.position.z));
    assert.equal(actor.position.y, terrain(actor.position.x, actor.position.z));
  }
  wildlife.update(0.04, desert);
  assert.equal(visible().length, 0);
});
