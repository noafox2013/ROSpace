import * as THREE from 'three';
import { detailSceneSurfaces, surfaceFinish } from './surface-detail.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { abandonedLocation } from './abandoned-building.js';
import { truckOverlapsBox, TRUCK_AXLES, TRUCK_FRONT_STEER_ANGLE, TRUCK_SUSPENSION_BUMP, TRUCK_WHEEL_OFFSET, TRUCK_WHEEL_RADIUS } from './truck-driving.js';

export const garageLocation = {
  x: abandonedLocation.x + 24,
  z: abandonedLocation.z,
  ground: abandonedLocation.ground,
};
const halfWidth = 11.7;
const halfDepth = 13.7;
const roofHeight = 8.6;
const doorHalfWidth = 6;
const doorHeight = 6.8;
const truckZ = -2.5;
const truckOutside = new THREE.Vector3(3.9, 1, 1.32);
const ladderZ = 1.32;
const ladderSteps = [[3.48, 0], [3.13, 0.42], [3.033, 0.84], [2.937, 1.26], [2.84, 1.68],
  [2.743, 2.10], [2.647, 2.52], [2.55, 2.94], [2.06, 3.40]];
const ladderRails = [ladderZ - 0.46, ladderZ + 0.46].map(z => [[3.02, 1.30, z], [2.23, 4.63, z]]);
const driverSeat = new THREE.Vector3(0.86, 4.17, 1.46);
const driverView = new THREE.Vector3(0.86, 4.74, 1.71);

export function garageGroundEdge(x, z, location = garageLocation) {
  return Math.max(Math.abs(x - location.x) / 12.5, Math.abs(z - location.z - 2) / 17);
}

export function garageFloorClearance(x, z, location = garageLocation) {
  const localX = Math.abs(x - location.x);
  const localZ = z - location.z;
  const floorEdge = Math.max(localX - 12.2, Math.abs(localZ) - 14.1);
  const apronEdge = Math.max(localX - 6.5, Math.abs(localZ - 16.15) - 2.1);
  return 0.14 * (1 - THREE.MathUtils.smoothstep(Math.min(floorEdge, apronEdge), -0.35, 1.15));
}

function addMesh(group, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function box(group, material, x, y, z, width, height, depth, bevel = 0) {
  const geometry = bevel
    ? new RoundedBoxGeometry(width, height, depth, 1, bevel)
    : new THREE.BoxGeometry(width, height, depth);
  return addMesh(group, geometry, material, x, y, z);
}

function batchMeshes(group) {
  const byMaterial = new Map();
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh) continue;
    const parts = byMaterial.get(mesh.material) ?? [];
    mesh.updateMatrix();
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrix);
    parts.push(geometry);
    byMaterial.set(mesh.material, parts);
    group.remove(mesh);
    mesh.geometry.dispose();
  }
  for (const [material, parts] of byMaterial) {
    addMesh(group, mergeGeometries(parts), material, 0, 0, 0);
    for (const part of parts) part.dispose();
  }
}

function solidPanels(rings) {
  const positions = [];
  const uvs = [];
  function triangle(a, b, c) {
    positions.push(...a, ...b, ...c);
    uvs.push(0, 0, 1, 0, 1, 1);
  }
  for (let ring = 1; ring < rings.length; ring++) {
    const rear = rings[ring - 1];
    const front = rings[ring];
    for (let vertex = 0; vertex < front.length; vertex++) {
      const next = (vertex + 1) % front.length;
      triangle(rear[vertex], rear[next], front[next]);
      triangle(rear[vertex], front[next], front[vertex]);
    }
  }
  const rear = rings[0];
  const front = rings.at(-1);
  for (let i = 1; i < rear.length - 1; i++) {
    if (rear !== front) triangle(rear[0], rear[i + 1], rear[i]);
    triangle(front[0], front[i], front[i + 1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Longitudinal sections of the hull, with chamfered armor at the corners.
function hullSection(z, width, bottom, top, bevel) {
  return [
    [-width + bevel, bottom, z], [width - bevel, bottom, z],
    [width, bottom + bevel, z], [width, top - bevel, z],
    [width - bevel, top, z], [-width + bevel, top, z],
    [-width, top - bevel, z], [-width, bottom + bevel, z],
  ];
}

function addTruckContactShadows(truck) {
  const shadows = new THREE.Group();
  truck.add(shadows);
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const radius = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
    const shade = 255 * (1 - THREE.MathUtils.smoothstep(radius, 0.12, 1));
    pixels.fill(shade, (y * size + x) * 4, (y * size + x) * 4 + 4);
  }
  const mask = new THREE.DataTexture(pixels, size, size);
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  const shadow = new THREE.MeshBasicMaterial({
    color: 0x080d12, alphaMap: mask, transparent: true, depthWrite: false, opacity: 0.48,
  });
  const contact = shadow.clone();
  contact.opacity = 0.74;
  function patch(material, x, y, z, width, length) {
    const mesh = addMesh(shadows, new THREE.PlaneGeometry(width, length), material, x, y, z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.renderOrder = 1;
  }
  patch(shadow, 0, 0.007, -0.15, 6.3, 13.5);
  for (const side of [-1, 1]) for (const z of TRUCK_AXLES) {
    patch(contact, side * TRUCK_WHEEL_OFFSET, 0.012, z, 1.73, 2.15);
  }
  return shadows;
}

function makeTruckBumper(steel, dark, accent) {
  const bumper = new THREE.Group();
  box(bumper, steel, 0, 0, 0, 4.54, 0.52, 0.39, 0.10);
  box(bumper, dark, 0, -0.19, 0.21, 2.6, 0.11, 0.09, 0.022);
  for (const side of [-1, 1]) {
    box(bumper, steel, side * 2.02, -0.025, -0.14, 0.65, 0.47, 0.47, 0.08).rotation.y = side * 0.32;
    box(bumper, accent, side * 1.66, 0.055, 0.218, 0.40, 0.17, 0.05, 0.018);
    box(bumper, dark, side * 1.05, -0.025, 0.242, 0.26, 0.21, 0.11, 0.048);
  }
  batchMeshes(bumper);
  return bumper;
}

function truckDisplay(truck, name, position, width, height) {
  const display = new THREE.Group();
  display.name = name;
  display.position.set(...position);
  const driver = new THREE.Vector3(0.86, 4.74, 1.71);
  display.quaternion.setFromRotationMatrix(new THREE.Matrix4()
    .lookAt(driver, display.position, new THREE.Vector3(0, 1, 0)));
  truck.add(display);
  box(display, new THREE.MeshStandardMaterial({ color: 0x253438, roughness: 0.81 }),
    0, 0, 0, width + 0.078, height + 0.072, 0.073, 0.03);
  let map = null, context = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 288;
    context = canvas.getContext('2d');
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
  }
  const face = addMesh(display, new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : 0x18343a, toneMapped: false }), 0, 0, 0.039);
  face.castShadow = false;
  return draw => {
    if (!context) return;
    context.fillStyle = '#071c24';
    context.fillRect(0, 0, 512, 288);
    context.strokeStyle = '#28505a';
    context.strokeRect(10, 10, 492, 268);
    context.fillStyle = '#b9e3db';
    draw(context);
    map.needsUpdate = true;
  };
}

function addTruckDisplays(truck) {
  const drawSpeed = truckDisplay(truck, 'truck-speed-display', [0.86, 4.39, 2.99], 0.64, 0.34);
  let lastSpeed, lastGear;
  function updateSpeed(speed) {
    const kmh = Math.round(Math.abs(speed) * 3.6);
    const gear = speed === 0 ? 'P' : speed > 0 ? 'D' : 'R';
    if (kmh === lastSpeed && gear === lastGear) return;
    lastSpeed = kmh;
    lastGear = gear;
    drawSpeed(context => {
      context.font = 'bold 28px monospace';
      context.fillText('ANTRIEB', 34, 53);
      context.font = 'bold 106px monospace';
      context.fillText(String(kmh), 38, 161);
      context.font = '34px monospace';
      context.fillText('km/h', 177, 155);
      context.fillStyle = '#edc17c';
      context.font = 'bold 72px monospace';
      context.fillText(gear, 388, 154);
      context.font = '24px monospace';
      context.fillText(gear === 'P' ? 'PARKBREMSE' : gear === 'R' ? 'RÜCKWÄRTS' : 'VORWÄRTS', 34, 227);
    });
  }
  updateSpeed(0);
  truckDisplay(truck, 'truck-system-display', [0.16, 4.39, 2.80], 0.55, 0.35)(context => {
    context.font = 'bold 28px monospace';
    context.fillText('BORDSYSTEME', 34, 55);
    context.font = '24px monospace';
    for (const [index, label] of ['STROM', 'LICHT', 'DRUCK'].entries()) {
      const y = 105 + index * 60;
      context.fillStyle = '#b9e3db';
      context.fillText(label, 34, y);
      for (let segment = 0; segment < 6; segment++) {
        context.fillStyle = segment < 4 + index % 2 ? '#528f8c' : '#294451';
        context.fillRect(198 + segment * 46, y - 18, 36, 16);
      }
    }
  });
  truckDisplay(truck, 'truck-navigation-display', [1.46, 4.40, 2.97], 0.43, 0.28)(context => {
    context.font = 'bold 29px monospace';
    context.fillText('KEPLER', 35, 51);
    context.strokeStyle = '#80bdb5';
    context.lineWidth = 4;
    context.strokeRect(155, 81, 201, 129);
    context.strokeRect(213, 210, 85, 38);
    context.beginPath();
    context.moveTo(249, 147);
    context.lineTo(262, 118);
    context.lineTo(275, 147);
    context.closePath();
    context.fill();
    context.font = '23px monospace';
    context.fillText('GARAGE', 35, 245);
  });
  return updateSpeed;
}

function makeTruck(steel, dark, glowRed) {
  const truck = new THREE.Group();
  truck.name = 'space-truck';
  truck.position.z = truckZ;
  const ceramic = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0xc7c7b7, roughness: 0.63, metalness: 0.22 }), 'coated');
  const enamel = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0xb25732, roughness: 0.76, metalness: 0.22 }), 'coated');
  const alloy = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x83918e, roughness: 0.51, metalness: 0.55 }), 'metal');
  const seal = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x232d32, roughness: 0.9 }), 'rubber');
  const tire = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x353739, roughness: 0.93 }), 'rubber');
  const tread = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x484748, roughness: 0.93 }), 'rubber');
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x83b4c2, roughness: 0.27, clearcoat: 0.23, clearcoatRoughness: 0.32,
    specularIntensity: 0.7, transparent: true, opacity: 0.25, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  const diffuser = new THREE.MeshStandardMaterial({ color: 0xacd9df, roughness: 0.55, metalness: 0.17 });
  const headlightLens = diffuser.clone();
  headlightLens.emissive.setHex(0xf4edcf);
  headlightLens.emissiveIntensity = 0;
  const tailLightLens = glowRed.clone();
  tailLightLens.emissiveIntensity = 0;
  const headlights = [];
  const cable = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0xc5774e, roughness: 0.86 }), 'polymer');
  const block = (material, x, y, z, w, h, d, bevel) => box(truck, material, x, y, z, w, h, d, bevel);
  const mesh = (geometry, material, x = 0, y = 0, z = 0) => addMesh(truck, geometry, material, x, y, z);
  const armor = (material, sections) => mesh(solidPanels(sections.map(section => hullSection(...section))), material);
  const axleCylinder = (material, x, y, z, radius, width, segments = 24) => {
    const part = mesh(new THREE.CylinderGeometry(radius, radius, width, segments), material, x, y, z);
    part.rotation.z = Math.PI / 2;
    return part;
  };
  function pipe(material, points, radius, parent = truck) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    return addMesh(parent, new THREE.TubeGeometry(curve, 12, radius, 6, false), material, 0, 0, 0);
  }
  function addPane(parent, corners) {
    const pane = addMesh(parent, solidPanels([corners]), glass, 0, 0, 0);
    pane.castShadow = false;
    return pane;
  }

  // Twin frame rails carry the deck, pressure cabin and independent wheel stations.
  for (const x of [-0.86, 0.86]) block(dark, x, 1.93, 0, 0.46, 0.43, 11.75, 0.07);
  for (const z of [-5.25, -2.0, 1.24, 4.5]) block(steel, 0, 1.93, z, 3.12, 0.25, 0.52, 0.05);
  block(dark, 0, 2.16, -1.28, 3.0, 0.42, 7.5, 0.11);
  armor(steel, [[-6.0, 1.83, 1.62, 2.64, 0.23], [-5.6, 2.22, 1.55, 2.74, 0.2],
    [5.33, 2.27, 1.54, 2.71, 0.26], [6.19, 1.61, 1.84, 2.85, 0.24]]);
  armor(ceramic, [[0.46, 2.04, 2.47, 3.37, 0.20], [2.93, 2.22, 2.47, 3.43, 0.22],
    [4.94, 2.16, 2.44, 3.72, 0.24], [6.10, 1.61, 2.43, 3.19, 0.23]]);

  // Build the cabin from separate panels so the windows and doorway reveal the interior.
  armor(ceramic, [[0.43, 1.70, 4.86, 5.06, 0.085], [1.15, 1.91, 5.16, 5.44, 0.09],
    [2.64, 1.94, 5.28, 5.62, 0.12], [3.43, 1.81, 5.22, 5.45, 0.09]]);
  block(dark, 0, 3.34, 2.02, 3.93, 0.12, 3.15, 0.045);
  block(seal, 0, 4.17, 0.57, 3.75, 1.72, 0.28, 0.11);
  block(ceramic, 0, 3.86, 4.42, 3.52, 0.58, 0.36, 0.10);

  const door = new THREE.Group();
  door.name = 'space-truck-driver-door';
  door.position.set(2.12, 0, 2.67);
  truck.add(door);
  const doorPart = (material, x, y, z, w, h, d, bevel) => box(door, material, x, y, z, w, h, d, bevel);
  doorPart(ceramic, 0, 3.72, -0.88, 0.21, 0.66, 1.68, 0.065);
  doorPart(enamel, 0.12, 3.72, -0.88, 0.05, 0.15, 1.51, 0.02);
  doorPart(alloy, 0.14, 3.96, -1.45, 0.10, 0.09, 0.32, 0.025);
  doorPart(alloy, -0.14, 3.97, -1.39, 0.10, 0.09, 0.26, 0.028);
  doorPart(seal, 0, 5.10, -0.88, 0.17, 0.14, 1.68, 0.045);
  for (const z of [-1.65, -0.112]) {
    doorPart(seal, 0, 4.59, z, 0.16, 1.08, 0.14, 0.035);
  }
  addPane(door, [[0.025, 4.05, -1.59], [0.025, 5.045, -1.59],
    [0.025, 5.045, -0.18], [0.025, 4.05, -0.18]]);

  function windshieldPoint(x, fraction, offset) {
    return [x, 5.30 - fraction * 1.22 + offset, 3.42 + fraction * 1.12 + offset];
  }
  function windscreenPanel(left, right, from, to) {
    return [
      windshieldPoint(right, from, 0), windshieldPoint(left, from, 0),
      windshieldPoint(left, to, 0), windshieldPoint(right, to, 0),
    ];
  }
  for (const [left, right, from, to] of [
    [-1.89, 1.89, 0, 0.16], [-1.77, 1.77, 0.88, 1],
    [-1.86, -1.59, 0.16, 0.88], [-0.085, 0.085, 0.16, 0.88], [1.59, 1.86, 0.16, 0.88],
  ]) {
    mesh(solidPanels([windscreenPanel(left, right, from, to)]), seal);
  }
  for (const side of [-1, 1]) {
    const left = side < 0 ? -1.60 : 0.075;
    const right = side < 0 ? -0.075 : 1.60;
    addPane(truck, windscreenPanel(left, right, 0.15, 0.89));
    pipe(alloy, [windshieldPoint(side * 0.36, 0.88, 0.055), windshieldPoint(side * 0.58, 0.86, 0.055),
      windshieldPoint(side * 1.06, 0.68, 0.055)], 0.021);

    block(seal, side * 2.02, 4.16, 0.84, 0.20, 1.57, 0.25, 0.04);
    block(seal, side * 2.02, 4.14, 2.72, 0.21, 1.55, 0.22, 0.046);
    block(seal, side * 2.011, 5.20, 1.79, 0.21, 0.20, 1.87, 0.045);
    const frontQuarter = [[side * 2.03, 3.39, 2.7], [side * 2.03, 5.22, 2.7],
      [side * 1.72, 5.22, 3.5], [side * 1.7, 4.08, 4.53], [side * 1.93, 3.39, 4.53]];
    if (side < 0) frontQuarter.reverse();
    mesh(solidPanels([frontQuarter]), seal);
    if (side < 0) {
      block(ceramic, -2.12, 3.71, 1.79, 0.21, 0.66, 1.65, 0.065);
      block(enamel, -2.24, 3.72, 1.79, 0.06, 0.15, 1.54, 0.02);
      addPane(truck, [[-2.12, 4.04, 2.59], [-2.12, 5.115, 2.59],
        [-2.12, 5.115, 0.98], [-2.12, 4.04, 0.98]]);
    }
    block(seal, side * 2.29, 4.47, 2.9, 0.52, 0.13, 0.18, 0.025);
    block(alloy, side * 2.56, 4.47, 2.91, 0.25, 0.25, 0.26, 0.043);
    block(diffuser, side * 2.56, 4.47, 3.052, 0.15, 0.105, 0.025, 0.01);
    if (side < 0) {
      for (let rung = 0; rung < 3; rung++) block(alloy, -2.16, 0.82 + rung * 0.40, 1.3, 0.52, 0.09, 0.89, 0.025);
      for (const z of [0.94, 1.66]) block(steel, -2.3, 1.29, z, 0.11, 0.99, 0.09, 0.028);
    }

    const headlight = block(seal, side * 1.37, 3.09, 5.99, 0.79, 0.29, 0.22, 0.055);
    headlight.rotation.y = side * 0.28;
    const beam = new THREE.SpotLight(0xffedce, 0, 58, Math.PI / 7, 0.52, 2);
    beam.name = 'truck-headlight';
    beam.position.set(side * 1.37, 3.10, 6.25);
    beam.target.position.set(side * 2.4, 0.3, 30);
    beam.visible = false;
    truck.add(beam, beam.target);
    headlights.push(beam);
    for (let i = 0; i < 3; i++) {
      if (side > 0 && i === 2) continue;
      block(headlightLens, side * (1.18 + i * 0.165), 3.103, 6.14 - i * 0.046,
        0.142, 0.105, 0.055, 0.017).rotation.y = side * 0.28;
    }
    block(enamel, side * 1.17, 2.31, 6.14, 0.52, 0.15, 0.19, 0.04);
    block(alloy, side * 0.98, 2.16, 6.19, 0.22, 0.23, 0.23, 0.045);
  }
  for (const [x, height] of ladderSteps.slice(1)) {
    block(steel, x, height - 0.044, ladderZ, 0.55, 0.088, 0.82, 0.022);
    block(enamel, x + 0.23, height - 0.012, ladderZ, 0.057, 0.022, 0.76);
    for (const z of [ladderZ - 0.27, ladderZ, ladderZ + 0.27]) {
      block(seal, x - 0.01, height + 0.003, z, 0.33, 0.008, 0.039);
    }
    for (const direction of [-1, 1]) {
      const bracketWidth = x - 1.96;
      block(dark, x - bracketWidth / 2, height - 0.103, ladderZ + direction * 0.36, bracketWidth, 0.13, 0.085);
    }
  }
  for (const [lower, upper] of ladderRails) {
    pipe(alloy, [lower, [2.63, 2.96, lower[2]], upper], 0.038);
    for (const fraction of [0.02, 0.41, 0.76, 0.99]) {
      const x = THREE.MathUtils.lerp(lower[0], upper[0], fraction);
      const y = THREE.MathUtils.lerp(lower[1], upper[1], fraction);
      const width = x - 1.98;
      block(steel, x - width / 2, y, lower[2], width, 0.085, 0.082, 0.013);
    }
  }
  const upholstery = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x57504a, roughness: 0.96 }), 'fabric');
  const instrument = new THREE.MeshStandardMaterial({
    color: 0x79bbb2, emissive: 0x3d8175, emissiveIntensity: 1.2, roughness: 0.58,
  });
  for (const x of [-0.86, 0.86]) {
    block(steel, x, 3.47, 1.68, 0.51, 0.26, 0.55, 0.033);
    block(upholstery, x, 3.70, 1.69, 0.77, 0.23, 0.76, 0.1);
    block(upholstery, x, 4.11, 1.15, 0.74, 0.90, 0.26, 0.10).rotation.x = -0.13;
    block(upholstery, x, 4.60, 1.10, 0.53, 0.26, 0.27, 0.09);
    for (const side of [-1, 1]) block(seal, x + side * 0.34, 3.91, 1.60, 0.13, 0.13, 0.64, 0.045);
  }
  block(dark, 0, 3.92, 3.24, 3.27, 0.49, 0.85, 0.12);
  block(seal, 0, 4.12, 2.96, 3.11, 0.20, 0.57, 0.055).rotation.x = -0.23;
  const updateSpeed = addTruckDisplays(truck);
  for (const x of [-0.28, -0.17, -0.06, 0.05]) block(instrument, x, 4.22, 2.75, 0.045, 0.03, 0.06);
  block(dark, 0.11, 3.89, 2.13, 0.51, 0.30, 0.91, 0.075);
  block(steel, 0.11, 4.045, 2.13, 0.49, 0.075, 0.86, 0.027);
  function lever(x, y, z, length, tilt, grip) {
    const base = new THREE.Vector3(x, y, z);
    const tip = base.clone().add(new THREE.Vector3(0, length * Math.cos(tilt), length * Math.sin(tilt)));
    block(seal, x, y, z, 0.11, 0.075, 0.12, 0.025);
    const shaft = mesh(new THREE.CylinderGeometry(0.019, 0.023, length, 12), alloy,
      x, (base.y + tip.y) / 2, (base.z + tip.z) / 2);
    shaft.rotation.x = tilt;
    block(grip, tip.x, tip.y, tip.z, 0.11, 0.07, 0.082, 0.03).rotation.x = tilt;
  }
  lever(0.21, 4.085, 2.28, 0.31, -0.19, seal);
  lever(0.02, 4.085, 2.13, 0.29, -0.56, enamel);
  lever(0.24, 4.085, 1.86, 0.17, -0.28, alloy);
  lever(1.38, 4.17, 2.72, 0.145, 0.33, seal);
  lever(1.55, 4.17, 2.73, 0.125, -0.28, enamel);
  block(alloy, 0.86, 4.03, 2.77, 0.20, 0.17, 0.60, 0.04).rotation.x = -0.52;
  mesh(new THREE.TorusGeometry(0.245, 0.039, 10, 32), seal, 0.86, 4.27, 2.53).rotation.x = -0.40;
  block(alloy, 0.86, 4.27, 2.53, 0.43, 0.066, 0.06, 0.024);
  block(seal, 0.86, 4.27, 2.50, 0.15, 0.13, 0.08, 0.033);
  block(enamel, 0, 3.16, 5.97, 1.17, 0.10, 0.16, 0.035);
  block(dark, 0, 5.66, 1.93, 0.60, 0.20, 0.64, 0.075);
  block(alloy, 0, 5.82, 1.91, 0.42, 0.16, 0.50, 0.045);
  pipe(alloy, [[-1.29, 5.40, 1.07], [-1.34, 5.76, 0.94], [-1.50, 5.99, 0.78]], 0.032);

  // Recessed drive hubs, open suspension arms and layered, chamfered treads.
  const wheelProfile = [
    [0.61, -0.41], [0.85, -0.47], [1.02, -0.47], [1.13, -0.36], [1.18, -0.23],
    [1.18, 0.23], [1.13, 0.36], [1.02, 0.47], [0.85, 0.47], [0.61, 0.41],
  ].map(([radius, width]) => new THREE.Vector2(radius, width));
  const wheelY = TRUCK_WHEEL_RADIUS + 0.005;
  const fenderY = wheelY + TRUCK_WHEEL_RADIUS + TRUCK_SUSPENSION_BUMP + 0.13;
  const linkAxis = new THREE.Vector3(0, 1, 0);
  const linkDirection = new THREE.Vector3();
  const armGeometry = new THREE.CylinderGeometry(0.095, 0.115, 1, 10);
  const springPath = new THREE.CatmullRomCurve3(Array.from({ length: 73 }, (_, index) => {
    const fraction = index / 72;
    const angle = fraction * 12 * Math.PI;
    return new THREE.Vector3(0.175 * Math.cos(angle), 0.14 + fraction * 0.72, 0.175 * Math.sin(angle));
  }));
  const springGeometry = new THREE.TubeGeometry(springPath, 108, 0.029, 7);
  const pistonGeometry = new THREE.CylinderGeometry(0.064, 0.064, 1, 16);
  const damperGeometry = new THREE.CylinderGeometry(0.108, 0.108, 0.42, 16);
  const mountGeometry = new THREE.SphereGeometry(0.115, 12, 8);

  function addSuspension(side, z) {
    const station = new THREE.Group();
    truck.add(station);
    const coilover = new THREE.Group();
    coilover.name = 'truck-coilover';
    station.add(coilover);
    const spring = addMesh(coilover, springGeometry, enamel, 0, 0, 0);
    spring.name = 'truck-suspension-spring';
    const piston = addMesh(coilover, pistonGeometry, alloy, 0, 0, 0);
    const damper = addMesh(coilover, damperGeometry, dark, 0, 0, 0);
    const topMount = new THREE.Vector3(side * 1.61, 2.60, z - 0.48);
    const bottomMount = new THREE.Vector3(side * 1.96, wheelY + 0.08, z - 0.37);
    const knuckle = new THREE.Vector3(side * 1.89, wheelY, z);
    addMesh(station, mountGeometry, steel, topMount.x, topMount.y, topMount.z);
    addMesh(coilover, mountGeometry, steel, 0, 0, 0);
    const arms = [-0.55, 0.55].map(offset => ({
      mesh: addMesh(station, armGeometry, steel, 0, 0, 0),
      mount: new THREE.Vector3(side * 1.32, 1.64, z + offset),
    }));
    return travel => {
      bottomMount.y = wheelY + 0.08 + travel;
      linkDirection.subVectors(topMount, bottomMount);
      const length = linkDirection.length();
      coilover.position.copy(bottomMount);
      coilover.quaternion.setFromUnitVectors(linkAxis, linkDirection.divideScalar(length));
      spring.scale.y = length;
      piston.scale.y = length;
      piston.position.y = length / 2;
      damper.position.y = length - 0.23;
      knuckle.y = wheelY + travel;
      for (const arm of arms) {
        linkDirection.subVectors(knuckle, arm.mount);
        arm.mesh.position.copy(arm.mount).lerp(knuckle, 0.5);
        arm.mesh.scale.y = linkDirection.length();
        arm.mesh.quaternion.setFromUnitVectors(linkAxis, linkDirection.normalize());
      }
    };
  }

  const wheels = [];
  for (const side of [-1, 1]) for (const z of TRUCK_AXLES) {
    const x = side * TRUCK_WHEEL_OFFSET;
    const wheelStart = truck.children.length;
    const wheel = mesh(new THREE.LatheGeometry(wheelProfile, 40), tire, x, wheelY, z);
    wheel.rotation.z = Math.PI / 2;
    axleCylinder(dark, side * 1.75, wheelY, z, 0.60, 0.46);
    axleCylinder(steel, x + side * 0.36, wheelY, z, 0.76, 0.16);
    axleCylinder(seal, x + side * 0.45, wheelY, z, 0.61, 0.07);
    axleCylinder(alloy, x + side * 0.48, wheelY, z, 0.29, 0.17, 12);
    axleCylinder(enamel, x + side * 0.57, wheelY, z, 0.15, 0.07, 10);

    for (let i = 0; i < 28; i++) {
      const angle = i * Math.PI / 14;
      const y = Math.cos(angle);
      const along = Math.sin(angle);
      for (const row of [-1, 1]) {
        const lug = block(tread, x + row * 0.185, wheelY + y * 1.169, z + along * 1.169,
          0.337, 0.099, 0.212, 0.023);
        lug.rotation.set(angle, 0, row * 0.38, 'XZY');
      }
      if (i % 4 === 0) {
        block(alloy, x + side * 0.465, wheelY + y * 0.47, z + along * 0.47,
          0.09, 0.34, 0.105, 0.025).rotation.x = angle + 0.15;
        axleCylinder(dark, x + side * 0.53, wheelY + y * 0.64, z + along * 0.64, 0.052, 0.084, 6);
      }
    }
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.name = 'truck-wheel-hub';
    pivot.position.set(x, wheelY, z);
    for (const part of truck.children.slice(wheelStart)) {
      part.position.sub(pivot.position);
      spin.add(part);
    }
    batchMeshes(spin);
    pivot.add(spin);
    truck.add(pivot);
    wheels.push({ pivot, spin, restHeight: wheelY, front: z === TRUCK_AXLES[0], applySuspension: addSuspension(side, z) });
    block(seal, x, fenderY, z, 1.26, 0.18, 2.36, 0.07);
    block(ceramic, x, fenderY + 0.1, z + 0.02, 1.28, 0.15, 2.20, 0.06);
    block(enamel, x + side * 0.48, fenderY, z + 1.07, 0.23, 0.22, 0.25, 0.05);
  }

  // The open rear pallet deck has tied-down pressure containers and a thermal panel.
  block(alloy, 0, 2.71, -2.74, 4.5, 0.34, 6.35, 0.10);
  block(dark, 0, 2.92, -2.74, 4.1, 0.08, 6.1);
  for (const x of [-2.15, 2.15]) {
    block(steel, x, 3.03, -2.73, 0.17, 0.28, 6.14, 0.04);
    for (const z of [-5.39, -3.58, -1.85, -0.20]) block(enamel, x, 3.03, z, 0.19, 0.33, 0.19, 0.037);
  }
  for (const x of [-0.98, 0.98]) {
    block(ceramic, x, 3.52, -3.37, 1.64, 1.12, 3.08, 0.17);
    block(dark, x, 3.5, -4.9, 1.35, 0.78, 0.17, 0.07);
    block(enamel, x, 3.48, -4.99, 1.04, 0.31, 0.055, 0.023);
    for (const z of [-4.52, -2.39]) block(alloy, x, 4.04, z, 1.77, 0.15, 0.20, 0.044);
  }
  block(dark, 0, 3.63, -0.35, 3.14, 1.10, 0.62, 0.14);
  for (let i = 0; i < 15; i++) block(alloy, -1.26 + i * 0.18, 3.64, -0.69, 0.075, 0.77, 0.09);
  for (const side of [-1, 1]) {
    block(seal, side * 1.72, 2.65, -5.94, 0.64, 0.29, 0.17, 0.05);
    block(tailLightLens, side * 1.72, 2.65, -6.04, 0.37, 0.10, 0.05, 0.017);
  }

  // An open, buckled power bay exposes loose cables and a damaged connector.
  const damagedBay = new THREE.Group();
  damagedBay.name = 'truck-damaged-power-bay';
  const damagedPart = (material, x, y, z, w, h, d, bevel) => box(damagedBay, material, x, y, z, w, h, d, bevel);
  damagedPart(seal, 2.04, 2.36, -0.65, 0.43, 0.64, 1.29, 0.075);
  damagedPart(alloy, 2.28, 2.57, -0.9, 0.14, 0.17, 0.37, 0.035);
  damagedPart(glowRed, 2.27, 2.53, -0.21, 0.10, 0.105, 0.16, 0.025);
  for (const z of [-1.02, -0.87, -0.72]) {
    pipe(cable, [[2.28, 2.51, z], [2.61, 2.30, z + 0.19], [2.43, 2.02, z + 0.44]], 0.034, damagedBay);
  }
  pipe(alloy, [[2.25, 2.51, -0.42], [2.58, 2.43, -0.24], [2.79, 2.12, -0.19]], 0.026, damagedBay);
  const hatch = damagedPart(enamel, 2.68, 2.23, -0.67, 0.105, 0.61, 1.21, 0.054);
  hatch.rotation.set(0.08, -0.13, 1.03);
  damagedPart(alloy, 2.88, 2.42, -0.63, 0.11, 0.19, 0.54, 0.034).rotation.z = 1.03;
  batchMeshes(damagedBay);
  truck.add(damagedBay);

  const installedParts = new THREE.Group();
  installedParts.name = 'truck-installed-repair-parts';
  const fittedBumper = makeTruckBumper(steel, dark, enamel);
  fittedBumper.position.set(0, 2.24, 6.15);
  installedParts.add(fittedBumper);
  box(installedParts, enamel, 2.29, 2.37, -0.65, 0.13, 0.63, 1.38, 0.06);
  box(installedParts, alloy, 2.37, 2.46, -0.32, 0.055, 0.12, 0.32, 0.018);
  truck.add(installedParts);
  installedParts.visible = false;
  // Leave both the glazing and the door movable, with independent render sorting.
  const panes = truck.children.filter(child => child.material === glass);
  truck.remove(...panes);
  const doorPane = door.children.find(child => child.material === glass);
  door.remove(doorPane);
  batchMeshes(door);
  door.add(doorPane);
  batchMeshes(truck);
  truck.add(...panes);
  const contactShadows = addTruckContactShadows(truck);
  function setLights(brightness) {
    headlightLens.emissiveIntensity = 3.2 * brightness;
    tailLightLens.emissiveIntensity = 1.8 * brightness;
    for (const beam of headlights) {
      beam.visible = brightness > 0;
      beam.intensity = 1250 * brightness;
    }
  }
  return { truck, door, damagedBay, installedParts, wheels, updateSpeed, contactShadows, setLights };
}

export function createServiceGarage(scene, terrainHeight, location = garageLocation) {
  const group = new THREE.Group();
  group.name = 'service-garage';
  group.position.set(location.x, location.ground, location.z);
  scene.add(group);
  const wall = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x647477, roughness: 0.88, metalness: 0.19 }), 'coated');
  const steel = new THREE.MeshStandardMaterial({ color: 0x59676b, roughness: 0.72, metalness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x262f34, roughness: 0.82, metalness: 0.32 });
  const concrete = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x62615b, roughness: 0.95 }), 'mineral');
  const hazard = new THREE.MeshStandardMaterial({ color: 0xb78b48, roughness: 0.91 });
  const tubeLight = new THREE.MeshStandardMaterial({ color: 0xd5eeeb, emissive: 0xa2d6d3, emissiveIntensity: 1.6 });
  const glowRed = new THREE.MeshStandardMaterial({ color: 0xc65c38, emissive: 0xff793c, emissiveIntensity: 0.75 });
  const solids = [];
  const slab = (material, x, y, z, w, h, d) => box(group, material, x, y, z, w, h, d);
  function solid(material, x, y, z, w, h, d) {
    solids.push({ x, z, w, d, bottom: y - h / 2, top: y + h / 2 });
    return slab(material, x, y, z, w, h, d);
  }

  slab(concrete, 0, -0.23, 0, 24.4, 0.46, 28.2);
  slab(concrete, 0, -0.15, 16.15, 13, 0.3, 4.2);
  solid(wall, 0, 4.3, -halfDepth, 24, 8.6, 0.62);
  const frontage = halfWidth - doorHalfWidth;
  for (const side of [-1, 1]) {
    solid(wall, side * halfWidth, 4.3, 0, 0.62, 8.6, 27.45);
    solid(wall, side * (doorHalfWidth + frontage / 2), 4.3, halfDepth, frontage, 8.6, 0.72);
    slab(steel, side * (doorHalfWidth + 0.45), 3.4, halfDepth + 0.22, 0.78, 6.8, 0.89);
    slab(dark, side * (doorHalfWidth + 0.45), 0.7, halfDepth + 0.64, 0.72, 1.4, 0.14);
    slab(glowRed, side * (doorHalfWidth + 0.45), 2.25, halfDepth + 0.71, 0.26, 0.36, 0.08);
    for (let i = 0; i < 4; i++) {
      slab(hazard, side * (doorHalfWidth + 0.45), 0.25 + i * 0.3, halfDepth + 0.73, 0.64, 0.12, 0.035)
        .rotation.z = side * 0.23;
    }
    for (const z of [-11.5, -7.5, -3.5, 0.5, 4.5, 8.5, 12.5]) {
      slab(steel, side * (halfWidth + 0.35), 4.3, z, 0.56, 8.5, 0.35);
      slab(dark, side * (halfWidth - 0.35), 4.21, z, 0.21, 8.3, 0.27);
    }
    for (const y of [0.66, 2.62, 4.61, 6.63, 8.05]) {
      slab(y === 2.62 ? hazard : dark, side * (halfWidth + 0.34), y, 0, 0.12, y === 2.62 ? 0.32 : 0.13, 27.6);
    }
    slab(hazard, side * 4.65, 0.016, 1.5, 0.15, 0.028, 23);
    slab(dark, side * 5.72, 0.014, 0, 0.32, 0.02, 24);
    for (let i = 0; i < 12; i++) slab(steel, side * 5.72, 0.027, -11 + i * 2, 0.28, 0.025, 0.076);
    solid(dark, side * 10.65, 0.88, -8.65, 1.16, 1.76, 4);
    slab(steel, side * 10.65, 1.79, -8.65, 1.36, 0.11, 4.2);
    for (const z of [-9.9, -8.65, -7.4]) slab(steel, side * 10.04, 1.19, z, 0.09, 0.11, 0.5);
  }
  solid(dark, 0, (roofHeight + doorHeight) / 2, halfDepth, 12.2, roofHeight - doorHeight, 0.75);
  solid(steel, 0, roofHeight + 0.28, 0, 24.7, 0.56, 28.45);
  slab(steel, 0, 6.95, halfDepth + 0.54, 12.65, 0.34, 0.97);
  slab(tubeLight, 0, 6.83, halfDepth + 0.95, 10.5, 0.085, 0.13);
  for (const z of [-9, -3, 3, 9]) {
    slab(dark, 0, 8.22, z, 22.8, 0.39, 0.36);
    for (const x of [-5.1, 5.1]) {
      slab(tubeLight, x, 7.98, z, 3.7, 0.09, 0.28);
    }
  }
  for (const [x, z] of [[-4.5, 5], [4.5, -6]]) {
    const light = new THREE.PointLight(0xc5dfeb, 160, 17, 2);
    light.position.set(x, 7.3, z);
    group.add(light);
  }
  batchMeshes(group);
  const gate = new THREE.Group();
  gate.name = 'service-garage-gate';
  group.add(gate);
  const gateBounds = { x: 0, z: halfDepth, w: doorHalfWidth * 2 + 0.2, d: 0.4, bottom: 0, top: doorHeight };
  box(gate, steel, 0, doorHeight / 2, halfDepth, gateBounds.w, doorHeight, gateBounds.d);
  for (let y = 0.4; y < doorHeight; y += 0.4) {
    box(gate, dark, 0, y, halfDepth + 0.2, gateBounds.w, 0.045, 0.05);
  }
  box(gate, hazard, 0, 0.2, halfDepth + 0.2, gateBounds.w, 0.22, 0.05);
  batchMeshes(gate);
  const lockedSolids = [...solids, gateBounds];
  const entrance = new THREE.Vector3(location.x, location.ground + 1, location.z + halfDepth + 3);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = '#29353a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#d6b984';
    context.font = 'bold 75px monospace';
    context.textAlign = 'center';
    context.fillText('KEPLER  SERVICE', 384, 89);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    addMesh(group, new THREE.PlaneGeometry(6.1, 1.02),
      new THREE.MeshStandardMaterial({ map, roughness: 0.92 }), 0, 7.78, halfDepth + 0.41);
  }
  const { truck, door, damagedBay, installedParts, wheels, updateSpeed, contactShadows, setLights } = makeTruck(steel, dark, glowRed);
  truck.position.add(group.position);
  scene.add(truck);
  const truckHome = truck.position.clone();
  const bumper = makeTruckBumper(steel, dark, hazard);
  bumper.name = 'truck-spare-bumper';
  bumper.position.set(9.05, 0.86, 1.1);
  bumper.rotation.y = Math.PI / 2;
  group.add(bumper);
  for (const z of [-0.12, 2.32]) {
    box(group, dark, 9.05, 0.31, z, 0.48, 0.62, 0.32);
  }
  detailSceneSurfaces(group);
  detailSceneSurfaces(truck);
  const localPath = [truckOutside, driverSeat];
  const localSteps = ladderSteps.map(([x, y]) => new THREE.Vector3(x, y, ladderZ));
  const localRails = ladderRails.map(rail => rail.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const entryPath = localPath.map(point => point.clone());
  const climbSteps = localSteps.map(point => point.clone());
  const climbRails = localRails.map(rail => rail.map(point => point.clone()));
  const cockpitView = driverView.clone();
  const localPlayer = new THREE.Vector3();
  let doorProgress = 0;
  let doorTarget = 0;
  const truckSolids = [
    { x: 0, z: 0.12, w: 5.65, d: 12.35, bottom: 0, top: 2.96 },
    { x: 0, z: 3.18, w: 4.42, d: 5.42, bottom: 2.81, top: 4.12 },
    { x: 0, z: 2.07, w: 4.16, d: 3.48, bottom: 4.09, top: 5.62 },
    { x: 0, z: -3.37, w: 3.62, d: 3.26, bottom: 2.94, top: 4.11 },
  ];
  const toWorldObstacle = part => ({
    x: part.x + location.x, z: part.z + location.z,
    bottom: part.bottom + location.ground, top: part.top + location.ground,
    halfWidth: part.w / 2, halfLength: part.d / 2,
  });
  const garageObstacles = solids.map(toWorldObstacle);
  const lockedGarageObstacles = [...garageObstacles, toWorldObstacle(gateBounds)];

  function applyTruckPose(pose) {
    truck.position.set(pose.x, pose.y, pose.z);
    truck.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
    truck.updateWorldMatrix(true, false);
    for (const [index, point] of localPath.entries()) entryPath[index].copy(point).applyMatrix4(truck.matrixWorld);
    for (const [index, point] of localSteps.entries()) climbSteps[index].copy(point).applyMatrix4(truck.matrixWorld);
    for (const [index, rail] of localRails.entries()) for (const [end, point] of rail.entries()) {
      climbRails[index][end].copy(point).applyMatrix4(truck.matrixWorld);
    }
    entryPath[0].y = terrainHeight(entryPath[0].x, entryPath[0].z) + 1;
    climbSteps[0].y = terrainHeight(climbSteps[0].x, climbSteps[0].z);
    cockpitView.copy(driverView).applyMatrix4(truck.matrixWorld);
    for (const [index, wheel] of wheels.entries()) {
      const travel = pose.wheelTravel?.[index] ?? 0;
      wheel.pivot.position.y = wheel.restHeight + travel;
      wheel.pivot.rotation.y = wheel.front ? pose.steering * TRUCK_FRONT_STEER_ANGLE : 0;
      wheel.spin.rotation.x = pose.wheelAngle;
      wheel.applySuspension(travel);
    }
    contactShadows.visible = inside(truck.position);
    updateSpeed(pose.speed);
  }
  applyTruckPose({ x: truckHome.x, y: truckHome.y, z: truckHome.z, yaw: 0, pitch: 0, roll: 0, steering: 0, wheelAngle: 0, speed: 0 });

  function inside(player) {
    return Math.abs(player.x - location.x) < halfWidth - 0.31
      && Math.abs(player.z - location.z) < halfDepth - 0.31
      && player.y < location.ground + roofHeight;
  }

  function isLocked() {
    return gate.parent === group;
  }

  function setLocked(locked) {
    if (locked === isLocked()) return;
    if (locked) group.add(gate);
    else gate.removeFromParent();
  }

  function nearLockedGate(player) {
    return isLocked() && Math.abs(player.x - entrance.x) < doorHalfWidth + 1
      && Math.abs(player.z - entrance.z) < 3.5 && player.y < location.ground + doorHeight;
  }

  function nearTruck(player) {
    if (isLocked() && inside(truck.position)) return false;
    truck.worldToLocal(localPlayer.copy(player));
    return Math.abs(localPlayer.x) < 4.45 && Math.abs(localPlayer.z) < 7.6 && localPlayer.y < 3.2;
  }

  function nearTruckDoor(player) {
    if (isLocked() && inside(truck.position)) return false;
    truck.worldToLocal(localPlayer.copy(player));
    return localPlayer.x > 2.75 && localPlayer.x < 5.35 && localPlayer.y < 3.2
      && Math.abs(localPlayer.z - truckOutside.z) < 1.35;
  }

  function nearTruckBumper(player) {
    return !isLocked() && bumper.visible && inside(player) && player.y < location.ground + 2.42
      && Math.abs(player.x - location.x - bumper.position.x) < 1.25
      && Math.abs(player.z - location.z - bumper.position.z) < 2.65;
  }

  function showTruckRepair(bumperCollected, repaired) {
    bumper.visible = !bumperCollected && !repaired;
    damagedBay.visible = !repaired;
    installedParts.visible = repaired;
    for (const part of [bumper, damagedBay, installedParts]) {
      part.traverse(object => {
        if (part.visible) object.layers.enable(0);
        else object.layers.disable(0);
      });
    }
  }

  function updateTruckDoor(delta) {
    const step = delta / 0.78;
    doorProgress += THREE.MathUtils.clamp(doorTarget - doorProgress, -step, step);
    door.rotation.y = THREE.MathUtils.smoothstep(doorProgress, 0, 1) * -1.34;
  }

  function setTruckDoor(open) {
    doorTarget = open ? 1 : 0;
  }

  function resetTruckDoor() {
    doorProgress = doorTarget = 0;
    door.rotation.y = 0;
  }

  function resolve(player, flightHeight, previousPosition) {
    const nearGarage = garageGroundEdge(player.x, player.z, location) <= 1.2;
    const nearTruckBody = Math.hypot(player.x - truck.position.x, player.z - truck.position.z) < 9;
    if (!nearGarage && !nearTruckBody) return flightHeight;
    const height = terrainHeight(player.x, player.z);
    if (nearGarage) {
      localPlayer.copy(player).sub(group.position);
      flightHeight = resolveBoxes(localPlayer, flightHeight, previousPosition.y - location.ground,
        isLocked() ? lockedSolids : solids, height - location.ground);
      player.x = localPlayer.x + group.position.x;
      player.z = localPlayer.z + group.position.z;
    }
    if (!nearTruckBody) return flightHeight;
    const sin = Math.sin(truck.rotation.y), cos = Math.cos(truck.rotation.y);
    const x = player.x - truck.position.x, z = player.z - truck.position.z;
    localPlayer.set(x * cos - z * sin, player.y - truck.position.y, x * sin + z * cos);
    flightHeight = resolveBoxes(localPlayer, flightHeight, previousPosition.y - truck.position.y, truckSolids, height - truck.position.y);
    player.x = truck.position.x + localPlayer.x * cos + localPlayer.z * sin;
    player.z = truck.position.z - localPlayer.x * sin + localPlayer.z * cos;
    return flightHeight;
  }

  function resolveBoxes(player, flightHeight, previousY, boxes, groundY) {
    const foot = player.y - 1;
    const previousFoot = previousY - 1;
    const headHeight = 2.15;
    const margin = 0.38;
    for (const { x, z, w, d, bottom, top } of boxes) {
      const minX = x - w / 2 - margin;
      const maxX = x + w / 2 + margin;
      const minZ = z - d / 2 - margin;
      const maxZ = z + d / 2 + margin;
      if (player.x <= minX || player.x >= maxX || player.z <= minZ || player.z >= maxZ) continue;
      if (foot >= top - 0.0001 || foot + headHeight <= bottom) continue;
      if (previousFoot >= top - 0.001) return Math.max(0, top - groundY);
      if (previousFoot + headHeight <= bottom) {
        return Math.max(0, bottom - headHeight - groundY);
      }
      const dx = player.x - minX < maxX - player.x ? minX - player.x : maxX - player.x;
      const dz = player.z - minZ < maxZ - player.z ? minZ - player.z : maxZ - player.z;
      if (Math.abs(dx) < Math.abs(dz)) player.x += dx;
      else player.z += dz;
    }
    return flightHeight;
  }

  return {
    group, truck, inside, nearTruck, nearTruckDoor, nearTruckBumper, showTruckRepair,
    entrance, nearLockedGate, setLocked, isLocked,
    resolve, updateTruckDoor, setTruckDoor, resetTruckDoor,
    entryPath, cockpitView, climbSteps, climbRails,
    truckHome, applyTruckPose, setLights,
    get garageObstacles() { return isLocked() ? lockedGarageObstacles : garageObstacles; },
    isTruckDoorOpen: () => doorProgress === 1,
    isTruckDoorOpening: () => doorTarget === 1 && doorProgress < 1,
    isTruckDoorClosed: () => doorProgress === 0 && doorTarget === 0,
  };
}
