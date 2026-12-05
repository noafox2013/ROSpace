import * as THREE from 'three';
import { controllerLookPixelsPerSecond } from './gamepad.js';
import { createServiceGarage, garageLocation } from './service-garage.js';
import { createSpacecraft, spacecraftLocation } from './spacecraft.js';
import { createTruckDrive } from './truck-driving.js';
import { createTruckView, positionTruckCamera } from './truck-camera.js';

export const partnerGarageLocation = { ...garageLocation, x: garageLocation.x + 34 };
export const partnerSpacecraftLocation = { x: spacecraftLocation.x + 34, z: spacecraftLocation.z };

export function createPartnerVehicles(scene, terrainHeight, truckGroundHeight) {
  const garage = createServiceGarage(scene, terrainHeight, partnerGarageLocation);
  const spacecraft = createSpacecraft(scene, terrainHeight, partnerSpacecraftLocation);
  const drive = createTruckDrive(garage.truckHome, truckGroundHeight);
  const objects = [garage.group, garage.truck, spacecraft.group];
  garage.truck.name = 'space-truck-player-2';
  spacecraft.group.name = 'Kestrel-10';
  const cameraOffset = new THREE.Vector3();
  const cameraTarget = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let truckView = createTruckView();
  let mode = null;
  let exitRequested = false;
  let spacecraftThirdPerson = false;
  let cockpitYaw = 0;
  let cockpitPitch = 0;

  function restore(saved) {
    mode = null;
    exitRequested = false;
    truckView = createTruckView();
    drive.restore(saved?.truck);
    garage.resetTruckDoor();
    garage.applyTruckPose(drive.state);
    spacecraft.setBoarded(false, true);
    spacecraft.resetFlight(saved?.spacecraft);
  }

  function setActive(active) {
    if (active) {
      for (const object of objects) if (object.parent !== scene) scene.add(object);
    } else {
      for (const object of objects) object.removeFromParent();
    }
  }

  function enter(vehicle) {
    mode = vehicle;
    exitRequested = false;
    if (vehicle === 'truck') {
      truckView = createTruckView();
      garage.setTruckDoor(false);
    }
    else {
      spacecraftThirdPerson = false;
      cockpitYaw = cockpitPitch = 0;
      spacecraft.setBoarded(true);
    }
  }

  function leave(findTruckExit) {
    if (mode === 'truck' && Math.abs(drive.state.speed) < 0.05) {
      const exit = findTruckExit();
      if (!exit) return null;
      garage.setTruckDoor(true);
      mode = null;
      return exit;
    }
    if (mode === 'spacecraft' && spacecraft.isLanded() && !exitRequested) {
      spacecraft.setBoarded(false);
      exitRequested = true;
    }
    return null;
  }

  function update(delta, keys, pad, blocked, onRockImpact) {
    garage.updateTruckDoor(delta);
    const forward = keys.has('ArrowUp') || (pad?.y ?? 0) < -0.2;
    const reverse = keys.has('ArrowDown') || (pad?.y ?? 0) > 0.2;
    const brake = keys.has('ShiftRight') || pad?.buttons[0] || pad?.buttons[10];
    if (mode === 'truck') {
      const throttle = Math.max(-1, Math.min(1, Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')) - (pad?.y ?? 0)));
      const steer = Math.max(-1, Math.min(1, Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight')) - (pad?.x ?? 0)));
      const { x, z } = drive.state;
      drive.update(delta, throttle, steer, brake || !garage.isTruckDoorClosed(), blocked);
      if (x !== drive.state.x || z !== drive.state.z) onRockImpact(drive.state);
      garage.applyTruckPose(drive.state);
    }
    if (mode === 'spacecraft' && !exitRequested) {
      const yaw = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
      const pitch = Number(keys.has('KeyK')) - Number(keys.has('KeyI'));
      const yawStep = (yaw - (pad?.lookX ?? 0) * controllerLookPixelsPerSecond.x * 0.002) * delta;
      const pitchStep = (pitch - (pad?.lookY ?? 0) * controllerLookPixelsPerSecond.y * 0.0018) * delta;
      if (!spacecraft.isLanded()) {
        spacecraft.steer(yawStep, pitchStep);
        cockpitYaw = cockpitPitch = 0;
      }
      else if (!spacecraftThirdPerson) {
        cockpitYaw = THREE.MathUtils.clamp(cockpitYaw + yawStep, -1.2, 1.2);
        cockpitPitch = THREE.MathUtils.clamp(cockpitPitch + pitchStep, -0.65, 0.8);
      }
    }
    spacecraft.update(delta, { occupied: mode === 'spacecraft', exitPending: exitRequested, up: forward, down: reverse, brake });
    if (exitRequested && spacecraft.isCanopyOpen()) {
      exitRequested = false;
      mode = null;
      return spacecraft.exit;
    }
    return null;
  }

  function follow(avatar, camera, avoidWalls) {
    if (mode === 'truck') {
      avatar.position.copy(garage.entryPath.at(-1));
      avatar.rotation.y = drive.state.yaw;
      positionTruckCamera(camera, garage, drive.state, truckView, terrainHeight, avoidWalls);
      camera.updateMatrixWorld(true);
      return;
    }
    camera.up.copy(up);
    avatar.position.copy(spacecraft.cockpit);
    avatar.rotation.y = spacecraft.flight.yaw;
    const { group } = spacecraft;
    if (spacecraftThirdPerson) {
      cameraOffset.set(0, 8, -Math.max(24, 16 / camera.aspect)).applyQuaternion(group.quaternion);
      camera.position.copy(group.position).add(cameraOffset);
      camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, camera.position.z) + 2);
      cameraTarget.set(0, 3.1, 0).applyQuaternion(group.quaternion).add(group.position);
      camera.up.applyQuaternion(group.quaternion);
      camera.lookAt(cameraTarget);
    } else {
      camera.position.copy(spacecraft.cockpit);
      if (spacecraft.isLanded()) camera.rotation.set(cockpitPitch, spacecraft.flight.yaw + cockpitYaw + Math.PI, 0, 'YXZ');
      else {
        camera.quaternion.copy(group.quaternion);
        camera.rotateY(Math.PI);
      }
    }
    camera.updateMatrixWorld(true);
  }

  restore();
  return {
    garage, spacecraft, drive, objects, restore, setActive, enter, leave, update, follow,
    get mode() { return mode; },
    get truckView() { return truckView; },
    get spacecraftThirdPerson() { return spacecraftThirdPerson; },
    get cockpitYaw() { return spacecraftThirdPerson ? 0 : cockpitYaw; },
    get exitRequested() { return exitRequested; },
    toggleSpacecraftView: () => { spacecraftThirdPerson = !spacecraftThirdPerson; },
    snapshot: () => ({ truck: drive.snapshot(), spacecraft: spacecraft.parkedPosition() }),
  };
}
