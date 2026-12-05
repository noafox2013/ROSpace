import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { detailMaterial, surfaceFinish } from './surface-detail.js';

const vertical = new THREE.Vector3(0, 1, 0);

function createLaserMount(truck) {
  const turret = new THREE.Group();
  turret.name = 'truck-mining-laser';
  turret.position.set(0, 6.04, 2.75);
  truck.add(turret);
  const makeMaterial = (color, roughness, metalness, finish) => detailMaterial(surfaceFinish(
    new THREE.MeshStandardMaterial({ color, roughness, metalness }), finish,
  ));
  const steel = makeMaterial(0x636d70, 0.43, 0.74, 'metal');
  const paint = makeMaterial(0x68766a, 0.56, 0.44, 'coated');
  const dark = makeMaterial(0x273033, 0.72, 0.56, 'metal');
  const rubber = makeMaterial(0x212428, 0.91, 0.03, 'rubber');
  const warning = makeMaterial(0xc7923e, 0.59, 0.28, 'coated');
  const opticMaterial = detailMaterial(surfaceFinish(new THREE.MeshPhysicalMaterial({
    color: 0x285b4f, metalness: 0.28, roughness: 0.12, clearcoat: 0.9,
    emissive: 0x52e59d, emissiveIntensity: 0.22,
  }), 'glass'));
  function part(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function plate(parent, material, x, y, z, width, height, depth, radius = 0.018) {
    return part(parent, new RoundedBoxGeometry(width, height, depth, 1, radius), material, x, y, z);
  }
  function cylinder(parent, material, radius, depth, x, y, z, axis, segments = 24) {
    const mesh = part(parent, new THREE.CylinderGeometry(radius, radius, depth, segments), material, x, y, z);
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  // The roof plate stays fixed while the bearing and its support arms turn.
  plate(turret, dark, 0, -0.43, 0, 0.79, 0.095, 0.74);
  cylinder(turret, steel, 0.31, 0.12, 0, -0.34, 0);
  for (const x of [-0.31, 0.31]) for (const z of [-0.28, 0.28]) {
    cylinder(turret, steel, 0.033, 0.027, x, -0.37, z, 'y', 6);
  }
  const yaw = new THREE.Group();
  turret.add(yaw);
  cylinder(yaw, rubber, 0.264, 0.065, 0, -0.255, 0);
  plate(yaw, paint, 0, -0.202, 0, 0.57, 0.09, 0.48);
  for (const side of [-1, 1]) {
    plate(yaw, paint, side * 0.264, -0.082, -0.044, 0.095, 0.29, 0.38, 0.035);
    cylinder(yaw, steel, 0.102, 0.074, side * 0.319, 0, 0, 'x');
    cylinder(yaw, dark, 0.059, 0.018, side * 0.365, 0, 0, 'x', 12);
  }
  const cable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.14, -0.22, -0.19), new THREE.Vector3(0.11, -0.15, -0.34),
    new THREE.Vector3(-0.08, -0.10, -0.40), new THREE.Vector3(-0.17, -0.06, -0.31),
  ]);
  part(yaw, new THREE.TubeGeometry(cable, 18, 0.022, 7), rubber, 0, 0, 0);

  const head = new THREE.Group();
  yaw.add(head);
  plate(head, paint, 0, 0.006, -0.067, 0.43, 0.285, 0.62, 0.047);
  plate(head, dark, 0, 0.009, -0.38, 0.31, 0.23, 0.064);
  for (const side of [-1, 1]) {
    plate(head, dark, side * 0.192, 0.039, 0.064, 0.06, 0.165, 0.34);
    for (let index = 0; index < 5; index++) {
      plate(head, steel, side * 0.22, 0.038, -0.075 + index * 0.061, 0.046, 0.145, 0.023, 0.009);
    }
    for (const z of [-0.28, 0.22]) cylinder(head, steel, 0.02, 0.016, side * 0.18, 0.151, z, 'y', 6);
  }
  const topPanel = plate(head, warning, 0, 0.153, -0.16, 0.23, 0.024, 0.24);
  for (const z of [-0.068, 0, 0.068]) {
    const stripe = plate(topPanel, dark, 0, 0.014, z, 0.21, 0.006, 0.025, 0.003);
    stripe.rotation.y = 0.26;
  }
  cylinder(head, dark, 0.148, 0.49, 0, 0, 0.47, 'z');
  for (const z of [0.29, 0.47, 0.62]) cylinder(head, steel, 0.158, 0.033, 0, 0, z, 'z');
  const bezel = part(head, new THREE.TorusGeometry(0.128, 0.031, 12, 32), steel, 0, 0, 0.74);
  bezel.name = 'truck-laser-optic-bezel';
  part(head, new THREE.TorusGeometry(0.098, 0.012, 8, 28), dark, 0, 0, 0.737);
  const lens = part(head, new THREE.SphereGeometry(0.097, 24, 12), opticMaterial, 0, 0, 0.705);
  lens.scale.z = 0.27;
  const outlet = new THREE.Object3D();
  outlet.position.z = 0.775;
  head.add(outlet);
  return { turret, yaw, head, outlet, opticMaterial };
}

export function createTruckMiningLaser(scene, truck) {
  const mount = createLaserMount(truck);

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.041, 1, 10),
    new THREE.MeshBasicMaterial({ color: 0x82ffad, toneMapped: false }));
  beam.visible = false;
  scene.add(beam);
  const aim = new THREE.Vector2();
  const cameraRay = new THREE.Raycaster();
  const target = new THREE.Vector3();
  const localTarget = new THREE.Vector3();
  const muzzle = new THREE.Vector3();
  const direction = new THREE.Vector3();
  let impactCooldown = 0;

  function moveAim(x, y, delta) {
    aim.x = THREE.MathUtils.clamp(aim.x + x * delta * 1.35, -0.85, 0.85);
    aim.y = THREE.MathUtils.clamp(aim.y - y * delta * 1.35, -0.8, 0.8);
  }

  function update(delta, view, firing, findHit, onHit) {
    beam.visible = false;
    impactCooldown -= delta;
    view.updateMatrixWorld(true);
    cameraRay.setFromCamera(aim, view);
    const ray = cameraRay.ray;
    ray.at(90, target);
    if (firing) {
      const aimedHit = findHit(ray.origin, ray.direction, 90, truck);
      if (aimedHit) target.copy(aimedHit.point);
    }
    truck.worldToLocal(localTarget.copy(target)).sub(mount.turret.position);
    if (localTarget.lengthSq() < 0.01) return;
    mount.yaw.rotation.y = Math.atan2(localTarget.x, localTarget.z);
    mount.head.rotation.x = -Math.atan2(localTarget.y, Math.hypot(localTarget.x, localTarget.z));
    mount.opticMaterial.emissiveIntensity = firing ? 3.6 : 0.22;
    if (!firing) return;
    mount.outlet.getWorldPosition(muzzle);
    direction.subVectors(target, muzzle);
    const length = direction.length();
    if (length < 0.02) return;
    direction.divideScalar(length);
    const hit = findHit(muzzle, direction, length + 0.05, truck);
    if (hit) target.copy(hit.point);
    beam.visible = true;
    beam.position.copy(muzzle).lerp(target, 0.5);
    beam.quaternion.setFromUnitVectors(vertical, direction);
    beam.scale.y = muzzle.distanceTo(target);
    if (hit) {
      onHit(hit, delta, impactCooldown <= 0);
      if (impactCooldown <= 0) impactCooldown = 0.065;
    }
  }

  function stop(resetAim = false) {
    beam.visible = false;
    mount.opticMaterial.emissiveIntensity = 0.22;
    if (resetAim) {
      aim.set(0, 0);
      mount.yaw.rotation.y = mount.head.rotation.x = 0;
      impactCooldown = 0;
    }
  }

  return { aim, moveAim, update, stop, isFiring: () => beam.visible };
}
