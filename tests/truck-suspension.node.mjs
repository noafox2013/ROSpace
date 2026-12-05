import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { createTruckDrive, TRUCK_SUSPENSION_BUMP, TRUCK_SUSPENSION_DROOP } from '../src/truck-driving.js';
import { createServiceGarage, garageLocation } from '../src/service-garage.js';

test('a bump under one of the six tires compresses that wheel and the chassis settles', () => {
  let bump = 0;
  const drive = createTruckDrive({ x: 0, y: 0, z: 0 }, (x, z) =>
    x < -1.6 && Math.abs(z + 2) < (bump < 0 ? 1.4 : 0.1) ? bump : 0);
  const step = () => drive.update(1 / 60, 0, 0, false, () => false);
  bump = 0.3;
  step();
  assert(drive.state.wheelTravel[1] > 0.25);
  assert(drive.state.wheelTravel.every((travel, index) => index === 1 || Math.abs(travel) < 0.01));
  const firstHeight = drive.state.y;
  assert(firstHeight > 0 && firstHeight < 0.01);
  for (let i = 0; i < 120; i++) step();
  assert(drive.state.y > firstHeight);
  assert(drive.state.roll < 0);

  bump = 0;
  for (let i = 0; i < 120; i++) step();
  assert(Math.abs(drive.state.y) < 0.00001);
  assert(Math.abs(drive.state.roll) < 0.00001);
  assert(drive.state.wheelTravel.every(travel => Math.abs(travel) < 0.00001));

  bump = 2;
  step();
  assert.equal(drive.state.wheelTravel[1], TRUCK_SUSPENSION_BUMP);
  bump = -2;
  step();
  assert.equal(drive.state.wheelTravel[1], -TRUCK_SUSPENSION_DROOP);
});

function tireGroundClearances(garage, pose, ground) {
  garage.applyTruckPose(pose);
  garage.truck.updateWorldMatrix(true, true);
  const vertex = new Vector3();
  return garage.truck.getObjectsByProperty('name', 'truck-wheel-hub').map(hub => {
    let clearance = Infinity;
    for (const mesh of hub.children[0].children) {
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
        clearance = Math.min(clearance, vertex.y - ground(vertex.x, vertex.z));
      }
    }
    return clearance;
  });
}

test('the tires stay above the ground while turning up a steep slope', () => {
  const ground = (x, z) => Math.max(0, 0.52 * z + 0.37 * x);
  const drive = createTruckDrive({ x: 0, y: 0, z: -12 }, ground);
  const garage = createServiceGarage(new Scene(), ground);
  drive.restore([0, -12, 0.22]);
  for (let i = 0; i < 140; i++) {
    drive.update(1 / 60, 1, 0.19, false, () => false);
    if (i % 4 !== 0) continue;
    const clearances = tireGroundClearances(garage, drive.state, ground);
    assert(Math.min(...clearances) >= -0.01, `Tire intersects slope in frame ${i}`);
  }
  assert(drive.state.y > 5);
});

test('the truck keeps tire contact climbing and descending a dune at speed', () => {
  const ground = (x, z) => Math.max(0, 13 - 0.75 * (Math.hypot(z, 6) - 6));
  const drive = createTruckDrive({ x: 0, y: 0, z: -24 }, ground);
  const garage = createServiceGarage(new Scene(), ground);
  for (let i = 0; i < 280; i++) {
    drive.update(1 / 60, 1, 0, false, () => false);
    if (i % 4 !== 0) continue;
    const { z } = drive.state;
    const clearances = tireGroundClearances(garage, drive.state, ground);
    const closest = Math.min(...clearances);
    assert(closest >= -0.015 && closest <= 0.025, `Truck lost ground contact at z = ${z}`);
    if (Math.abs(z) > 7 && Math.abs(z) < 16) {
      assert(Math.max(...clearances) <= 0.08, `An axle lifted away from the slope at z = ${z}`);
    }
  }
  assert(drive.state.z > 25);
});

test('a ridge between the axles supports the chassis when restoring a parked truck', () => {
  const ground = (x, z) => Math.max(0, 3 - 2 * Math.abs(z - 1.25));
  const drive = createTruckDrive({ x: 0, y: 0, z: -12 }, ground);
  drive.restore([0, 0, 0]);
  assert(drive.state.y + 1.685 >= ground(0, 1.25));
  assert(drive.state.wheelTravel.every(travel => travel === -TRUCK_SUSPENSION_DROOP));
  drive.restore();
  assert.equal(drive.state.y, 0);
});

test('both truck models move the hub and shorten the coil at the compressed corner', () => {
  const scene = new Scene();
  for (const x of [garageLocation.x, garageLocation.x + 34]) {
    const garage = createServiceGarage(scene, () => 0, { ...garageLocation, x });
    const hubs = garage.truck.getObjectsByProperty('name', 'truck-wheel-hub');
    const springs = garage.truck.getObjectsByProperty('name', 'truck-suspension-spring');
    assert.equal(hubs.length, 6);
    assert.equal(springs.length, 6);
    const restHeight = hubs[1].position.y;
    const restLength = springs[1].scale.y;
    const otherLength = springs[0].scale.y;
    garage.applyTruckPose({ ...garage.truckHome, yaw: 0, pitch: 0, roll: 0, steering: 0.3,
      wheelAngle: 1, speed: 0, wheelTravel: [0, 0.3, 0, 0, 0, 0] });
    assert(Math.abs(hubs[1].position.y - restHeight - 0.3) < 1e-8);
    assert(springs[1].scale.y < restLength - 0.2);
    assert.equal(springs[0].scale.y, otherLength);
    assert(hubs[0].rotation.y > 0);
    assert.equal(hubs[1].children[0].rotation.x, 1);
  }
});
