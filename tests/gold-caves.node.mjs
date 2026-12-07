import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Raycaster, Scene, Vector3 } from 'three';
import { createGoldCaves } from '../src/gold-caves.js';

const create = () => createGoldCaves(new Scene(), () => 0, () => 0);

test('gold caves are rare and the tunnel preserves the surface above it', () => {
  const caves = create();
  const openings = caves.openings(-3600, -3600, 3600, 3600);
  assert(openings.length > 10 && openings.length < 40);
  const x = 247.5, z = -80;
  const outside = new Vector3(x, 1, z - 1);
  const ramp = new Vector3(x, caves.groundForExplorer(x, z + 8, outside) + 1, z + 8);
  assert(caves.inside(ramp));
  assert.equal(caves.groundForExplorer(x, z + 16, outside), 0);
  assert(caves.groundForExplorer(x, z + 16, ramp) < -8);
  assert.equal(caves.groundForExplorer(x, z - 1, ramp), 0);
  const blocked = ramp.clone().setX(x + 20);
  caves.constrain(blocked, ramp, 0);
  assert(blocked.x < x + 5);
  assert(caves.constrain(new Vector3(x, 0, z + 18), ramp, 40) < 10);
});

test('the excavated ramp joins the original surface and matches walking height', () => {
  const surface = (x, z) => (x - 247.5) * 0.12 + (z + 80) * 0.06;
  const scene = new Scene();
  const caves = createGoldCaves(scene, surface, surface);
  caves.update(new Vector3());
  scene.updateMatrixWorld(true);
  const x = 247.5, z = -80;
  const down = new Vector3(0, -1, 0);
  for (const [dx, dz] of [[0, 0.2], [-5, 6], [5, 6], [-3.5, 5], [0.65, 6], [2.2, 8]]) {
    const ray = new Raycaster(new Vector3(x + dx, 10, z + dz), down);
    const [hit] = ray.intersectObjects(caves.surfaces(), true);
    assert.equal(hit?.object.name, 'cave-ramp');
    assert(Math.abs(hit.point.y - caves.groundForExplorer(x + dx, z + dz)) < 0.08);
  }
  assert(surface(x, z + 6) - caves.groundForExplorer(x, z + 6) > 3);
  assert.equal(caves.groundForExplorer(x - 5, z + 6), surface(x - 5, z + 6));
  const openRamp = new Vector3(x, caves.groundForExplorer(x, z + 7) + 1, z + 7);
  const underArch = caves.groundForExplorer(x, z + 9.75, openRamp);
  assert(surface(x, z + 9.75) - underArch > 5);
  assert.equal(caves.groundForExplorer(x, z + 9.75), surface(x, z + 9.75));
  const [lid] = new Raycaster(new Vector3(x, 10, z + 9.75), down).intersectObjects(caves.surfaces(), true);
  assert(Math.abs(lid.point.y - surface(x, z + 9.75)) < 0.01);
  const vein = caves.deposits().find(item => item.userData.goldId === '0,0:0');
  vein.geometry.computeBoundingBox();
  const size = vein.geometry.boundingBox.getSize(new Vector3());
  assert(size.z > 3 && size.x < size.z * 0.55);
});

test('depleted gold stays mined when the cave streams back in for either explorer', () => {
  const caves = create();
  const near = new Vector3(), far = new Vector3(3600, 0, 3600);
  const vein = caves => caves.deposits().find(deposit => deposit.userData.goldId === '0,0:0');
  caves.update(far, near);
  assert(vein(caves).visible);
  assert(caves.mine(vein(caves)));
  assert(!caves.mine(vein(caves)));
  caves.update(far);
  assert.equal(vein(caves), undefined);
  caves.update(near, far);
  assert(!vein(caves).visible);
  const restored = create();
  restored.restore(caves.snapshot());
  restored.update(near);
  assert(!vein(restored).visible);
});
