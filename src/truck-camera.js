import * as THREE from 'three';

const defaultPitch = -0.14;
const up = new THREE.Vector3(0, 1, 0);
const right = new THREE.Vector3(1, 0, 0);
const lookTarget = new THREE.Vector3();

export function createTruckView() {
  return { thirdPerson: false, lookYaw: 0, lookPitch: defaultPitch };
}

export function moveTruckLook(view, movementX, movementY) {
  view.lookYaw = THREE.MathUtils.clamp(view.lookYaw - movementX * 0.002, -1.5, 1.5);
  view.lookPitch = THREE.MathUtils.clamp(view.lookPitch - movementY * 0.0018, -0.85, 0.68);
}

export function positionTruckCamera(camera, garage, pose, view, terrainHeight, avoidWalls) {
  camera.up.copy(up);
  const { yaw, pitch, roll } = pose;
  if (!view.thirdPerson) {
    camera.position.copy(garage.cockpitView);
    camera.rotation.set(pitch + view.lookPitch, yaw + Math.PI + view.lookYaw, -roll, 'YXZ');
    return;
  }
  camera.position.set(0, 6.5, -13)
    .applyAxisAngle(right, view.lookPitch - defaultPitch)
    .applyAxisAngle(up, yaw + view.lookYaw)
    .add(garage.truck.position);
  camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, camera.position.z) + 2);
  avoidWalls?.();
  lookTarget.copy(garage.truck.position).y += 2.7;
  camera.lookAt(lookTarget);
}
