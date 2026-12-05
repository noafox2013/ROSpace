import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAlienWildlife, wildlifePathClear } from '../src/alien-wildlife.js';

test('animals respect building bounds, including paths that cross a wall between endpoints', () => {
  const box = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 8, 5));
  assert.equal(wildlifePathClear(-20, 0, 20, 0, [box]), false);
  assert.equal(wildlifePathClear(-20, 12, 20, 12, [box]), true);
  assert.equal(wildlifePathClear(0, 0, 0, 0, [box]), false);
  const fauna = createAlienWildlife(new THREE.Scene(), () => 0, { obstacles: [box], count: 8 });
  const player = new THREE.Vector3(100, 1, 100);
  for (const actor of fauna.actors) actor.destination.set(0, 0, 0);
  for (let step = 0; step < 1200; step++) {
    fauna.update(1 / 30, { position: player });
    for (const actor of fauna.actors) assert(wildlifePathClear(actor.lod.position.x, actor.lod.position.z,
      actor.lod.position.x, actor.lod.position.z, [box], 1.45 * actor.size));
  }
});

test('walking pins each planted foot to the terrain and pauses freeze the entire herd', () => {
  const terrain = (x, z) => x * 0.13 + Math.sin(z * 0.06) * 0.3;
  const fauna = createAlienWildlife(new THREE.Scene(), terrain, { count: 8 });
  const player = new THREE.Vector3(0, 30, -30);
  const start = fauna.actors.map(actor => actor.lod.position.clone());
  let contacts = 0, movingFeet = 0;
  for (let frame = 0; frame < 480; frame++) {
    const oldFeet = fauna.actors.map(actor => actor.rig.legs.map(leg => ({ foot: leg.foot.clone(), swing: leg.swinging })));
    fauna.update(1 / 60, { position: player });
    fauna.actors.forEach((actor, index) => actor.rig.legs.forEach((leg, footIndex) => {
      assert(Number.isFinite(leg.foot.y));
      const upper = actor.kind === 'grazer' ? 0.96 : 0.65, lower = actor.kind === 'grazer' ? 1 : 0.73;
      const elbow = new THREE.Vector3(0, -upper * leg.upper.scale.y / 2, 0).applyQuaternion(leg.upper.quaternion).add(leg.upper.position);
      const lowerStart = new THREE.Vector3(0, lower * leg.lower.scale.y / 2, 0).applyQuaternion(leg.lower.quaternion).add(leg.lower.position);
      const lowerEnd = new THREE.Vector3(0, -lower * leg.lower.scale.y / 2, 0).applyQuaternion(leg.lower.quaternion).add(leg.lower.position);
      assert(elbow.distanceTo(lowerStart) < 0.000001);
      assert(lowerEnd.distanceTo(leg.pad.position) < 0.000001);
      assert(leg.upper.scale.y < 1.08 && leg.lower.scale.y < 1.12);
      if (!leg.swinging && !oldFeet[index][footIndex].swing) {
        assert(leg.foot.distanceTo(oldFeet[index][footIndex].foot) < 0.000001);
        assert(Math.abs(leg.foot.y - terrain(leg.foot.x, leg.foot.z) - 0.035 * actor.size) < 0.000001);
        contacts++;
      }
      if (leg.swinging) movingFeet++;
    }));
  }
  assert(contacts > 1000 && movingFeet > 100);
  assert(fauna.actors.some((actor, index) => actor.lod.position.distanceTo(start[index]) > 2));
  const positions = fauna.actors.map(actor => actor.lod.position.toArray());
  const phases = fauna.actors.map(actor => actor.phase);
  fauna.update(0, { position: player });
  assert.deepEqual(fauna.actors.map(actor => actor.lod.position.toArray()), positions);
  assert.deepEqual(fauna.actors.map(actor => actor.phase), phases);
});

test('animals flee a nearby explorer, repopulate distant terrain and use inexpensive distant models', () => {
  const scene = new THREE.Scene(), fauna = createAlienWildlife(scene, () => 0, { count: 8 });
  const animal = fauna.actors[0], player = animal.lod.position.clone().add(new THREE.Vector3(3, 1, 0));
  const distance = animal.lod.position.distanceTo(player);
  for (let step = 0; step < 360; step++) fauna.update(1 / 60, { position: player, jetpack: 1 });
  assert.equal(animal.behavior, 'fleeing');
  assert(animal.lod.position.distanceTo(player) > distance + 2);
  const farPlayer = new THREE.Vector3(1800, 1, -1200);
  fauna.update(1 / 60, { position: farPlayer });
  assert.equal(fauna.actors.length, 8);
  assert.equal(scene.children.length, 1);
  assert(fauna.actors.every(actor => actor.lod.position.distanceTo(farPlayer) < 350));
  const triangles = object => {
    let count = 0; object.traverse(part => { if (part.isMesh) count += (part.geometry.index?.count || part.geometry.attributes.position.count) / 3; });
    return count;
  };
  for (const actor of fauna.actors) assert(triangles(actor.lod.levels[0].object) > triangles(actor.lod.levels[1].object) * 5);
});

test('animals walk clear of a rock recycled into their position without teleporting', () => {
  let rock = null;
  const blocked = (x, z) => rock && Math.hypot(x - rock.x, z - rock.z) < 1.8;
  const fauna = createAlienWildlife(new THREE.Scene(), () => 0, { count: 4, blocked });
  const animal = fauna.actors[0];
  rock = animal.lod.position.clone(); animal.behavior = 'grazing'; animal.timer = 20;
  let previous = animal.lod.position.clone();
  for (let step = 0; step < 900; step++) {
    fauna.update(1 / 60, { position: new THREE.Vector3(0, 30, -30) });
    assert(animal.lod.position.distanceTo(previous) < 0.06);
    previous.copy(animal.lod.position);
  }
  assert(!blocked(animal.lod.position.x, animal.lod.position.z));
});

test('the storm warning sends animals to the lee side of cover before the storm starts', () => {
  const rock = new THREE.Box3(new THREE.Vector3(14, 0, -72), new THREE.Vector3(18, 6, -68));
  const fauna = createAlienWildlife(new THREE.Scene(), () => 0, { count: 4, obstacles: [rock] });
  const position = new THREE.Vector3(0, 30, -30);
  fauna.update(1 / 30, { position, stormWarning: true });
  assert(fauna.actors.every(actor => actor.behavior === 'seeking-shelter'));
  for (let frame = 0; frame < 1800; frame++) fauna.update(1 / 30, { position, stormWarning: true, storm: 0.8 });
  assert(fauna.actors.filter(actor => actor.behavior === 'sheltered').length >= 3);
  for (const actor of fauna.actors) {
    assert(actor.shelter.x > rock.max.x);
    assert(actor.crouch > 0.1);
    assert(wildlifePathClear(actor.lod.position.x, actor.lod.position.z, actor.lod.position.x, actor.lod.position.z, [rock], 1.4 * actor.size));
  }
  const saved = fauna.actors.map(actor => actor.lod.position.toArray());
  fauna.update(0, { position, stormWarning: true });
  assert.deepEqual(fauna.actors.map(actor => actor.lod.position.toArray()), saved);
  fauna.update(1 / 30, { position, stormWarning: false, storm: 0 });
  assert(fauna.actors.every(actor => actor.behavior === 'roaming' && actor.shelter === null));
});

test('eaten animals are pulled into the mouth once, pause correctly and stay gone nearby', () => {
  const fauna = createAlienWildlife(new THREE.Scene(), () => 0, { count: 4 });
  const animal = fauna.actors[0], mouth = animal.lod.position.clone().add(new THREE.Vector3(0, 2, 1));
  assert(fauna.consume(animal.id, mouth));
  assert.equal(fauna.consume(animal.id, mouth), false);
  assert(!fauna.getPreyTargets().some(prey => prey.id === animal.id));
  const start = animal.lod.position.clone();
  const player = new THREE.Vector3(0, 30, -30);
  fauna.update(0, { position: player });
  assert(animal.lod.position.equals(start));
  for (let frame = 0; frame < 15; frame++) fauna.update(1 / 60, { position: player });
  assert(animal.lod.position.distanceTo(mouth) < start.distanceTo(mouth));
  assert(animal.lod.scale.x < animal.size);
  for (let frame = 0; frame < 1000; frame++) fauna.update(1 / 30, { position: player });
  assert.equal(animal.lod.visible, false);
  assert.equal(animal.alive, false);
  fauna.reset(); assert.equal(animal.alive, true); assert.equal(animal.lod.visible, true);
});
