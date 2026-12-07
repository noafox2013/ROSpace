import * as THREE from 'three';
import { controllerLookPixelsPerSecond } from './gamepad.js';

export const partnerKeys = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftRight', 'Enter', 'KeyI', 'KeyK', 'KeyN', 'KeyM', 'Slash',
]);

export function createSplitScreenPartner(scene, astronaut, limbs, terrainHeight, resolveMovement, laser, groundForExplorer = terrainHeight) {
  const avatar = astronaut.clone();
  avatar.name = 'split-screen-astronaut';
  avatar.visible = false;
  scene.add(avatar);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 720);
  camera.visible = false;
  scene.add(camera);
  const copies = new Map();
  function pairNodes(original, copy) {
    copies.set(original, copy);
    original.children.forEach((child, index) => pairNodes(child, copy.children[index]));
  }
  pairNodes(astronaut, avatar);
  const cloneNode = node => copies.get(node);
  const limbRig = limbs.map(rig => ({
    ...Object.fromEntries(Object.entries(rig).map(([key, value]) => [key, value?.isObject3D ? cloneNode(value) : value])),
    fingers: rig.fingers.map(finger => finger.map(cloneNode)),
  }));
  const motionState = { runCycle: 0, gaitBlend: 0, sprintBlend: 0, jetpackBurn: 0 };
  let sprintRequested = false;
  const weapon = cloneNode(laser.group);
  const weaponRest = weapon.quaternion.clone();
  const flash = cloneNode(laser.muzzleFlash);
  flash.material = flash.material.clone();
  flash.material.opacity = 0.7;
  const beam = cloneNode(laser.beam);
  beam.material = beam.material.clone();
  beam.material.onBeforeCompile = laser.beam.material.onBeforeCompile;
  beam.material.customProgramCacheKey = laser.beam.material.customProgramCacheKey;
  beam.material.opacity = 0.98;
  beam.geometry.computeBoundingBox();
  const fullBeamLength = beam.geometry.boundingBox.max.z - beam.geometry.boundingBox.min.z;
  beam.visible = false;
  scene.add(beam);
  const viewWeapon = weapon.clone();
  const viewFlash = viewWeapon.children[weapon.children.indexOf(flash)];
  viewWeapon.position.set(0.24, -0.2, -0.48);
  viewWeapon.visible = false;
  camera.add(viewWeapon);
  const weaponForward = new THREE.Vector3(0, 0, 1);
  const localAim = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const beamEnd = new THREE.Vector3();
  const keys = new Set();
  let yaw = Math.PI;
  let pitch = -0.12;
  let height = 0;
  let velocity = 0;
  let firstPerson = false;

  function aimCamera() {
    const x = Math.sin(yaw);
    const z = Math.cos(yaw);
    const { position } = avatar;
    const flightView = THREE.MathUtils.lerp(1, 1.45, THREE.MathUtils.smoothstep(height, 0.3, 3));
    const offset = firstPerson ? 0.48 : -5 * flightView;
    camera.position.set(position.x + x * offset, position.y + (firstPerson ? 1.25 : 2.8 * flightView), position.z + z * offset);
    camera.position.y = Math.max(camera.position.y, groundForExplorer(camera.position.x, camera.position.z, position) + 0.35);
    camera.rotation.set(pitch, yaw + Math.PI, 0, 'YXZ');
    camera.updateMatrixWorld(true);
  }

  function reset(leader, heading, saved, savedY) {
    yaw = heading;
    pitch = -0.12;
    height = velocity = 0;
    sprintRequested = false;
    Object.assign(motionState, { runCycle: 0, gaitBlend: 0, sprintBlend: 0, jetpackBurn: 0 });
    keys.clear();
    beam.visible = flash.visible = viewWeapon.visible = false;
    const { position } = avatar;
    if (Array.isArray(saved) && saved.length === 4 && saved.every(Number.isFinite)) {
      position.set(saved[0], 0, saved[1]);
      yaw = saved[2];
      height = THREE.MathUtils.clamp(saved[3], 0, 100);
    } else {
      position.set(leader.x + Math.cos(yaw) * 2.5 - Math.sin(yaw) * 1.5, 0,
        leader.z - Math.sin(yaw) * 2.5 - Math.cos(yaw) * 1.5);
    }
    if (Number.isFinite(savedY)) position.y = savedY;
    position.y = groundForExplorer(position.x, position.z, Number.isFinite(savedY) ? position : null) + 1 + height;
    previous.copy(position);
    height = resolveMovement(position, previous, height, height);
    position.y = groundForExplorer(position.x, position.z, previous) + 1 + height;
    Object.assign(motionState, { flightHeight: height, flightVelocity: 0 });
    avatar.rotation.set(0, yaw, 0);
    aimCamera();
  }

  function update(delta, movement, jetpackLevel, pad, applyWeather, allowThrust) {
    const { position } = avatar;
    const forward = THREE.MathUtils.clamp(Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')) - (pad?.y ?? 0), -1, 1);
    const turn = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
    const look = Number(keys.has('KeyI')) - Number(keys.has('KeyK'));
    yaw += (turn * 2.2 - (pad?.lookX ?? 0) * controllerLookPixelsPerSecond.x * 0.002) * delta;
    const minimumPitch = THREE.MathUtils.lerp(-Math.PI / 3, -Math.PI / 2, THREE.MathUtils.smoothstep(height, 0.1, 1));
    pitch = THREE.MathUtils.clamp(pitch + (look - (pad?.lookY ?? 0) * controllerLookPixelsPerSecond.y * 0.0018) * delta,
      minimumPitch, Math.PI / 2);
    previous.copy(position);
    if (pad?.pressed[6]) sprintRequested = !sprintRequested;
    const sprinting = forward > 0.12 && (sprintRequested || keys.has('Slash'));
    const inputLength = Math.abs(forward);
    const distanceStep = movement.depthSpeed * (sprinting ? movement.sprintMultiplier : 1) * delta;
    position.x += Math.sin(yaw) * forward * distanceStep;
    position.z += Math.cos(yaw) * forward * distanceStep;
    const priorHeight = height;
    const tornadoActive = applyWeather(motionState);
    const thrust = allowThrust(!tornadoActive && (keys.has('ShiftRight') || pad?.buttons[0] || pad?.buttons[10]));
    if (tornadoActive) velocity = motionState.flightVelocity;
    else velocity = THREE.MathUtils.clamp(velocity + (thrust ? movement.jetpackLift : -movement.jetpackGravity) * delta,
      -10.875, 5.2 + jetpackLevel);
    const impactVelocity = velocity;
    height = Math.max(0, height + velocity * delta);
    position.y = groundForExplorer(position.x, position.z, previous) + 1 + height;
    const resolvedHeight = resolveMovement(position, previous, height, priorHeight);
    if (resolvedHeight !== height || height === 0) velocity = 0;
    height = resolvedHeight;
    position.y = groundForExplorer(position.x, position.z, previous) + 1 + height;
    avatar.rotation.y = yaw;
    motionState.jetpackBurn = THREE.MathUtils.damp(motionState.jetpackBurn, Number(Boolean(thrust)), thrust ? 18 : 10, delta);
    Object.assign(motionState, {
      depthVelocity: forward, steerVelocity: 0, flightHeight: height, flightVelocity: velocity,
      faceYaw: yaw, cameraOrbitYaw: yaw, cameraPitch: pitch,
    });
    aimCamera();
    return {
      amount: Math.min(1, inputLength), direction: forward < -0.01 ? -1 : 1, sprinting,
      priorHeight, impactVelocity, landed: priorHeight > 0.025 && (height <= 0.025 || resolvedHeight > priorHeight + impactVelocity * delta),
      firing: keys.has('Enter') || Boolean(pad?.buttons[7]),
    };
  }

  function followLift(carry) {
    carry(avatar.position);
    const { x, y, z } = avatar.position;
    height = Math.max(0, y - terrainHeight(x, z) - 1);
    velocity = 0;
    Object.assign(motionState, {
      depthVelocity: 0, steerVelocity: 0, flightHeight: height, flightVelocity: 0, jetpackBurn: 0,
      faceYaw: yaw, cameraOrbitYaw: yaw, cameraPitch: pitch,
    });
    aimCamera();
  }

  function fire(delta, firing, findHit, onHit, onShot) {
    beam.visible = firing && !onShot;
    flash.visible = beam.visible;
    viewWeapon.visible = firing && firstPerson;
    viewFlash.visible = beam.visible;
    if (!firing) {
      weapon.quaternion.copy(weaponRest);
      return;
    }
    camera.getWorldDirection(direction);
    const aim = findHit(camera.position, direction, fullBeamLength);
    if (aim) beamEnd.copy(aim.point);
    else beamEnd.copy(camera.position).addScaledVector(direction, fullBeamLength);
    weapon.parent.worldToLocal(localAim.copy(beamEnd)).sub(weapon.position);
    weapon.quaternion.setFromUnitVectors(weaponForward, localAim.normalize());
    const activeWeapon = firstPerson ? viewWeapon : weapon;
    if (firstPerson) {
      camera.worldToLocal(localAim.copy(beamEnd)).sub(viewWeapon.position);
      viewWeapon.quaternion.setFromUnitVectors(weaponForward, localAim.normalize());
    }
    activeWeapon.localToWorld(shoulder.set(0, 0.018, 0.58));
    direction.subVectors(beamEnd, shoulder);
    const range = direction.length();
    if (range < 0.01) {
      beam.visible = false;
      return;
    }
    direction.divideScalar(range);
    if (onShot) {
      if (onShot(shoulder, direction)) flash.visible = viewFlash.visible = true;
      return;
    }
    const hit = findHit(shoulder, direction, range + 0.05);
    if (hit) beamEnd.copy(hit.point);
    const length = shoulder.distanceTo(beamEnd);
    beam.position.copy(shoulder).lerp(beamEnd, 0.5);
    beam.quaternion.setFromUnitVectors(weaponForward, direction);
    beam.scale.z = length / fullBeamLength;
    if (hit) onHit(hit, delta);
  }

  return {
    avatar, camera, keys, reset, update, fire, followLift, cloneNode, limbRig, motionState,
    get firstPerson() { return firstPerson; },
    setFirstPerson: enabled => { firstPerson = enabled; aimCamera(); },
    stop: () => { keys.clear(); beam.visible = flash.visible = viewWeapon.visible = false; },
    snapshot: () => [avatar.position.x, avatar.position.z, yaw, height],
  };
}
