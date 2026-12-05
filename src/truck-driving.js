import * as THREE from 'three';

export const TRUCK_HALF_WIDTH = 3.24;
export const TRUCK_HALF_LENGTH = 6.5;
export const TRUCK_WHEEL_RADIUS = 1.272;
export const TRUCK_AXLES = [4, -2, -4.67];
export const TRUCK_WHEEL_OFFSET = 2.26;
export const TRUCK_FRONT_STEER_ANGLE = 0.49;
export const TRUCK_SUSPENSION_BUMP = 0.36;
export const TRUCK_SUSPENSION_DROOP = 0.46;
const wheelStations = [-1, 1].flatMap(side => TRUCK_AXLES.map(z => ({ x: side * TRUCK_WHEEL_OFFSET, z })));
const tireProbes = [
  { x: 0, y: -TRUCK_WHEEL_RADIUS, z: 0 },
  ...Array.from({ length: 9 }, (_, index) => (index - 4) * Math.PI / 12).flatMap(angle =>
    [-0.35, 0.35].map(x => ({ x, y: -TRUCK_WHEEL_RADIUS * Math.cos(angle), z: TRUCK_WHEEL_RADIUS * Math.sin(angle) }))),
];
// Sample below the frame rails, bumpers and both sets of steps.
const chassisProbes = [
  ...[-1.05, 0, 1.05].flatMap(x => [-5.8, -3.5, -1.25, 1.25, 3.5, 5.8].map(z => ({ x, y: 1.68, z }))),
  ...[-1.85, 0, 1.85].flatMap(x => [-6, 6.2].map(z => ({ x, y: 1.5, z }))),
  ...[-0.38, 0, 0.38].flatMap(offset => [
    { x: -2.42, y: 0.77, z: 1.3 + offset },
    { x: 3.4, y: 0.33, z: 1.32 + offset },
  ]),
];
const axleCenter = TRUCK_AXLES.reduce((sum, z) => sum + z, 0) / TRUCK_AXLES.length;
const axleSpread = 2 * TRUCK_AXLES.reduce((sum, z) => sum + (z - axleCenter) ** 2, 0);
const wheelbase = TRUCK_AXLES[0] - TRUCK_AXLES.at(-1);
const trackWidth = 2 * TRUCK_WHEEL_OFFSET;
const suspensionTravel = TRUCK_SUSPENSION_BUMP + TRUCK_SUSPENSION_DROOP;

export function truckOverlapsBox(truck, box, halfWidth = TRUCK_HALF_WIDTH, halfLength = TRUCK_HALF_LENGTH) {
  const sin = Math.sin(truck.yaw);
  const cos = Math.cos(truck.yaw);
  const dx = box.x - truck.x, dz = box.z - truck.z;
  const s = Math.abs(sin), c = Math.abs(cos);
  return Math.abs(dx) < box.halfWidth + halfWidth * c + halfLength * s
    && Math.abs(dz) < box.halfLength + halfWidth * s + halfLength * c
    && Math.abs(dx * cos - dz * sin) < halfWidth + box.halfWidth * c + box.halfLength * s
    && Math.abs(dx * sin + dz * cos) < halfLength + box.halfWidth * s + box.halfLength * c;
}

export function createTruckDrive(home, groundHeight) {
  const state = { x: home.x, y: home.y, z: home.z, yaw: 0, pitch: 0, roll: 0, speed: 0, steering: 0,
    wheelAngle: 0, wheelTravel: wheelStations.map(() => 0) };
  const candidate = { x: state.x, z: state.z, y: state.y, yaw: 0 };
  const support = { y: 0, pitch: 0, roll: 0 };
  const springVelocity = { y: 0, pitch: 0, roll: 0 };
  const orientation = new THREE.Quaternion();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const probe = new THREE.Vector3();
  const wheelContacts = wheelStations.map(station => ({ ...station, sin: 0, cos: 1, compressed: 0, extended: 0 }));

  function sampleTerrain(pose) {
    const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
    let heightSum = 0, pitchSum = 0, rollSum = 0;
    for (const { x, z } of wheelStations) {
      const height = groundHeight(pose.x + x * cos + z * sin, pose.z - x * sin + z * cos);
      heightSum += height;
      pitchSum += height * (z - axleCenter);
      rollSum += height * Math.sign(x);
    }
    const longitudinalSlope = pitchSum / axleSpread;
    support.y = heightSum / wheelStations.length - longitudinalSlope * axleCenter;
    const transverseSlope = rollSum / (wheelStations.length * TRUCK_WHEEL_OFFSET);
    support.pitch = THREE.MathUtils.clamp(-Math.atan(longitudinalSlope), -0.9, 0.9);
    support.roll = THREE.MathUtils.clamp(Math.atan(transverseSlope * Math.cos(support.pitch)), -0.75, 0.75);
  }

  function settleChassis(key, frequency, delta) {
    const displacement = state[key] - support[key];
    const drift = springVelocity[key] + frequency * displacement;
    const damping = Math.exp(-frequency * delta);
    state[key] = support[key] + (displacement + drift * delta) * damping;
    springVelocity[key] = (springVelocity[key] - frequency * drift * delta) * damping;
  }

  function minimumBodyHeight(x, y, z) {
    probe.set(x, y, z).applyQuaternion(orientation);
    return groundHeight(state.x + probe.x, state.z + probe.z) - probe.y;
  }

  function tireClearanceHeight(wheel, travel) {
    let height = -Infinity;
    for (const { x, y, z } of tireProbes) {
      height = Math.max(height, minimumBodyHeight(wheel.x + x * wheel.cos + z * wheel.sin,
        TRUCK_WHEEL_RADIUS + travel + y, wheel.z - x * wheel.sin + z * wheel.cos));
    }
    return height;
  }

  function setRideHeight(height) {
    const correction = height - state.y;
    if (Math.abs(correction) < 1e-6) return;
    state.y = height;
    if (springVelocity.y * correction < 0) springVelocity.y = 0;
  }

  function limitSuspensionTilt() {
    const pitchLag = state.pitch - support.pitch;
    const rollLag = state.roll - support.roll;
    const lagAtWheels = Math.abs(pitchLag) * wheelbase + Math.abs(rollLag) * trackWidth;
    // Reserve part of the wheel travel for bumps, even when the ground slope changes quickly.
    const availableTravel = suspensionTravel * 0.5;
    if (lagAtWheels <= availableTravel) return;
    const scale = availableTravel / lagAtWheels;
    state.pitch = support.pitch + pitchLag * scale;
    state.roll = support.roll + rollLag * scale;
  }

  function updateGroundContact() {
    orientation.setFromEuler(angles.set(state.pitch, state.yaw, state.roll));
    const level = state.pitch === 0 && state.roll === 0;
    let chassisFloor = -Infinity;
    for (const { x, y, z } of chassisProbes) {
      chassisFloor = Math.max(chassisFloor, minimumBodyHeight(x, y, z));
    }

    let minimum = chassisFloor, maximum = Infinity;
    for (const wheel of wheelContacts) {
      const steer = wheel.z === TRUCK_AXLES[0] ? state.steering * TRUCK_FRONT_STEER_ANGLE : 0;
      wheel.sin = Math.sin(steer);
      wheel.cos = Math.cos(steer);
      wheel.compressed = tireClearanceHeight(wheel, TRUCK_SUSPENSION_BUMP);
      wheel.extended = level ? wheel.compressed + suspensionTravel : tireClearanceHeight(wheel, -TRUCK_SUSPENSION_DROOP);
      minimum = Math.max(minimum, wheel.compressed);
      maximum = Math.min(maximum, wheel.extended);
    }
    // Keep the ground within suspension reach where possible. Clearance takes priority on sharp crests.
    setRideHeight(THREE.MathUtils.clamp(state.y, minimum, Math.max(minimum, maximum)));

    let contactHeight = chassisFloor;
    for (const [index, wheel] of wheelContacts.entries()) {
      const fraction = (wheel.extended - state.y) / Math.max(1e-6, wheel.extended - wheel.compressed);
      const travel = THREE.MathUtils.clamp(fraction * suspensionTravel - TRUCK_SUSPENSION_DROOP,
        -TRUCK_SUSPENSION_DROOP, TRUCK_SUSPENSION_BUMP);
      state.wheelTravel[index] = travel;
      // Verify contact at the actual tread position when the terrain height changes within the wheel's travel.
      const height = level ? wheel.compressed + TRUCK_SUSPENSION_BUMP - travel : tireClearanceHeight(wheel, travel);
      contactHeight = Math.max(contactHeight, height);
    }
    setRideHeight(contactHeight);
  }

  function restore(saved) {
    const valid = Array.isArray(saved) && saved.length === 3 && saved.every(Number.isFinite);
    const [x, z, yaw] = valid ? saved : [home.x, home.z, 0];
    Object.assign(state, { x, z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), speed: 0, steering: 0, wheelAngle: 0 });
    sampleTerrain(state);
    Object.assign(state, support);
    Object.assign(springVelocity, { y: 0, pitch: 0, roll: 0 });
    updateGroundContact();
  }

  function update(delta, throttle, steer, brake, blocked) {
    delta = THREE.MathUtils.clamp(delta, 0, 0.05);
    state.steering = THREE.MathUtils.damp(state.steering, steer, 7, delta);
    const target = brake ? 0 : throttle * (throttle < 0 ? 8 : 23);
    const changingDirection = target * state.speed < 0;
    const rate = brake || changingDirection ? 18 : target === 0 ? 4.5 : 7;
    const wanted = changingDirection ? 0 : target;
    state.speed += THREE.MathUtils.clamp(wanted - state.speed, -rate * delta, rate * delta);
    if (state.speed) {
      const distance = state.speed * delta;
      const turn = state.steering * distance / (7.8 + Math.abs(state.speed) * 0.44);
      const middleYaw = state.yaw + turn * 0.5;
      candidate.x = state.x + Math.sin(middleYaw) * distance;
      candidate.z = state.z + Math.cos(middleYaw) * distance;
      candidate.yaw = state.yaw + turn;
      sampleTerrain(candidate);
      candidate.y = support.y;
      if (blocked(candidate)) {
        state.speed = 0;
        sampleTerrain(state);
      } else {
        Object.assign(state, { x: candidate.x, z: candidate.z, yaw: candidate.yaw });
        state.wheelAngle = (state.wheelAngle + distance / TRUCK_WHEEL_RADIUS) % (Math.PI * 2);
      }
    } else {
      sampleTerrain(state);
    }
    settleChassis('y', 9, delta);
    settleChassis('pitch', 7, delta);
    settleChassis('roll', 7, delta);
    limitSuspensionTilt();
    updateGroundContact();
  }

  restore();
  return { state, update, restore, snapshot: () => [state.x, state.z, state.yaw] };
}
