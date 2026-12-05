import * as THREE from 'three';
import { surfaceFinish } from './surface-detail.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solveLimbJoint, alignLimb } from './astronaut-rig.js';

const TAU = Math.PI * 2;
const mix = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const hash = (a, b = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const species = {
  grazer: { height: 1.36, upper: 0.96, lower: 1, width: 0.55, stance: 0.84,
    rows: [-0.78, 0, 0.78], stride: 1.25, speed: 0.68, flee: 2.7, radius: 1.7 },
  crawler: { height: 0.64, upper: 0.65, lower: 0.73, width: 0.43, stance: 1.04,
    rows: [-0.58, 0, 0.58], stride: 0.78, speed: 0.48, flee: 1.9, radius: 1.45 },
};

function createHideTexture() {
  const size = 256, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x / 16, py = y / 16, ix = Math.floor(px), iy = Math.floor(py);
    let first = 10, second = 10;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const wrapX = (cx + 16) % 16, wrapY = (cy + 16) % 16;
      const distance = Math.hypot(cx + 0.18 + hash(wrapX, wrapY) * 0.64 - px,
        cy + 0.18 + hash(wrapX + 73, wrapY + 19) * 0.64 - py);
      if (distance < first) { second = first; first = distance; }
      else second = Math.min(second, distance);
    }
    const seam = 1 - THREE.MathUtils.smoothstep(second - first, 0.012, 0.08);
    const grain = hash(x + 35, y + 76);
    const value = 186 + Math.sin(px * 0.7 + py * 0.4) * 13 + grain * 18 - seam * 35;
    const index = (y * size + x) * 4;
    data[index] = data[index + 1] = data[index + 2] = value; data[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.5);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.anisotropy = 8; texture.needsUpdate = true;
  return texture;
}

export function organicGeometry(rx, ry, rz, seed = 1, segments = 28) {
  const geometry = new THREE.SphereGeometry(1, segments, 18);
  const positions = geometry.attributes.position, colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const ripple = 1 + Math.sin(z * 21 + seed) * 0.014 * (1 - y * y)
      + Math.sin(x * 12 + y * 8 + seed) * Math.sin(z * 9) * 0.012;
    positions.setXYZ(i, x * rx * ripple, y * ry * ripple, z * rz * ripple);
    const underside = THREE.MathUtils.smoothstep(y, -0.55, 0.45);
    const mottling = Math.sin(x * 14 + z * 8 + seed) * Math.sin(y * 13 - z * 17) * 0.1;
    const markings = Math.sin(z * 13 + Math.sin(y * 5) * 2 + seed) ** 6 * underside * 0.12;
    colors.push(mix(1.16, 0.81, underside) + mottling - markings,
      mix(1.12, 0.84, underside) + mottling - markings, mix(0.99, 0.78, underside) + mottling - markings);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals(); return geometry;
}

export function tubeGeometry(points, radii, sides = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const count = Math.max(12, points.length * 5), frames = curve.computeFrenetFrames(count, false);
  const positions = [], uv = [], indices = [];
  for (let row = 0; row <= count; row++) {
    const t = row / count, point = curve.getPointAt(t), at = t * (radii.length - 1);
    const radius = mix(radii[Math.floor(at)], radii[Math.min(radii.length - 1, Math.floor(at) + 1)], at % 1);
    for (let side = 0; side <= sides; side++) {
      const angle = side / sides * TAU;
      const vertex = point.clone().addScaledVector(frames.normals[row], Math.cos(angle) * radius)
        .addScaledVector(frames.binormals[row], Math.sin(angle) * radius);
      positions.push(...vertex.toArray()); uv.push(side / sides, t);
      if (row < count && side < sides) {
        const a = row * (sides + 1) + side, b = a + sides + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

function mesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  if (!geometry.attributes.color) {
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3));
  }
  const part = new THREE.Mesh(geometry, material);
  part.position.fromArray(position); part.rotation.fromArray(rotation);
  part.castShadow = part.receiveShadow = true; parent.add(part); return part;
}
const flesh = (parent, material, scale, position, seed = 1) => mesh(parent, organicGeometry(...scale, seed), material, position);

// Bake rigid surface details together; the only separate meshes are moving joints.
function batch(parent, recursive = false) {
  parent.updateMatrixWorld(true);
  const inverse = parent.matrixWorld.clone().invert(), groups = new Map(), originals = [];
  parent.traverse(part => {
    if (!part.isMesh || (!recursive && part.parent !== parent)) return;
    const geometry = part.geometry.clone().applyMatrix4(inverse.clone().multiply(part.matrixWorld));
    const list = groups.get(part.material) || []; list.push(geometry); groups.set(part.material, list);
    originals.push(part);
  });
  for (const part of originals) part.removeFromParent();
  for (const [material, geometries] of groups) {
    const geometry = mergeGeometries(geometries);
    for (const source of geometries) source.dispose();
    mesh(parent, geometry, material);
  }
}

function createModel(kind, materials) {
  const config = species[kind], crawler = kind === 'crawler';
  const root = new THREE.Group(); root.name = `alien-${kind}`;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const skin = crawler ? materials.olive : materials.hide;
  flesh(body, skin, crawler ? [0.59, 0.39, 1.05] : [0.62, 0.61, 1.17], [0, config.height, -0.03], 13);
  flesh(body, skin, crawler ? [0.47, 0.23, 0.84] : [0.5, 0.42, 1.01], [0, config.height - 0.18, 0.03], 39);
  // Overlapping keratin scutes follow the spine instead of forming a smooth toy shell.
  for (let row = 0; row < (crawler ? 7 : 8); row++) {
    const z = -0.94 + row * (crawler ? 0.285 : 0.27);
    const arch = Math.sqrt(Math.max(0.05, 1 - (z / 1.2) ** 2));
    const plate = flesh(body, materials.armor, [arch * (crawler ? 0.58 : 0.42), 0.09, 0.21],
      [0, config.height + arch * (crawler ? 0.34 : 0.55), z], 23 + row);
    plate.rotation.x = -0.13;
    if (!crawler && row < 6) {
      mesh(body, tubeGeometry([[0, config.height + arch * 0.58, z], [0, config.height + arch * 0.58 + 0.21, z - 0.1],
        [0, config.height + arch * 0.58 + 0.28, z - 0.24]], [0.075, 0.045, 0.002]), materials.horn);
    }
  }
  for (const side of [-1, 1]) {
    for (let slit = 0; slit < 5; slit++) {
      flesh(body, materials.fold, [0.017, crawler ? 0.075 : 0.13, 0.022],
        [side * (crawler ? 0.55 : 0.58), config.height + 0.05, 0.25 - slit * 0.13], slit);
    }
    flesh(body, skin, [0.17, 0.3, 0.27], [side * config.width, config.height - 0.08, 0.72], 44);
  }
  const head = new THREE.Group(); head.name = 'head';
  head.position.set(0, config.height + (crawler ? 0.04 : 0.42), crawler ? 0.86 : 0.96); body.add(head);
  if (!crawler) {
    mesh(body, tubeGeometry([[0, config.height + 0.03, 0.55], [0, config.height + 0.16, 0.88],
      [0, config.height + 0.44, 1.12], [0, config.height + 0.68, 1.32]], [0.42, 0.34, 0.23, 0.22], 24), skin);
  }
  flesh(head, skin, crawler ? [0.38, 0.21, 0.43] : [0.29, 0.23, 0.61], crawler ? [0, 0, 0.2] : [0, 0.26, 0.46], 63);
  flesh(head, skin, crawler ? [0.25, 0.08, 0.28] : [0.22, 0.075, 0.4],
    crawler ? [0, -0.13, 0.32] : [0, 0.09, 0.62], 64);
  flesh(head, materials.armor, crawler ? [0.35, 0.08, 0.31] : [0.27, 0.09, 0.4],
    crawler ? [0, 0.18, 0.19] : [0, 0.47, 0.4], 65);
  for (const side of [-1, 1]) {
    for (let pair = 0; pair < 2; pair++) {
      const eyeY = (crawler ? 0.08 : 0.32) + pair * 0.09;
      const eyeZ = (crawler ? 0.38 : 0.66) - pair * 0.22;
      const eyeX = side * (crawler ? 0.3 : 0.255);
      const size = pair ? 0.036 : 0.052;
      flesh(head, materials.fold, [size * 1.27, size * 0.73, size * 1.15], [eyeX, eyeY, eyeZ]);
      flesh(head, materials.eye, [size, size * 0.52, size * 0.9], [eyeX + side * 0.018, eyeY, eyeZ + 0.014]);
      flesh(head, materials.iris, [0.009, size * 0.39, size * 0.46], [eyeX + side * size, eyeY, eyeZ + 0.02]);
      flesh(head, materials.eye, [0.012, size * 0.4, size * 0.15], [eyeX + side * (size + 0.006), eyeY, eyeZ + 0.026]);
    }
    for (let nostril = 0; nostril < 2; nostril++) flesh(head, materials.fold, [0.035, 0.012, 0.065],
      [side * (0.11 + nostril * 0.065), crawler ? 0.01 : 0.26, crawler ? 0.57 : 0.89]);
    const hornPoints = crawler
      ? [[side * 0.24, 0.06, 0.35], [side * 0.46, 0.31, 0.68], [side * 0.43, 0.39, 0.97], [side * 0.35, 0.42, 1.1]]
      : [[side * 0.19, 0.44, 0.28], [side * 0.35, 0.83, 0.12], [side * 0.39, 1.02, -0.2], [side * 0.3, 1.04, -0.41]];
    mesh(head, tubeGeometry(hornPoints, crawler ? [0.022, 0.014, 0.008, 0.001] : [0.095, 0.065, 0.035, 0.001]),
      crawler ? skin : materials.horn);
    if (crawler) mesh(head, tubeGeometry([[side * 0.14, -0.1, 0.48], [side * 0.28, -0.13, 0.68],
      [side * 0.17, -0.11, 0.78]], [0.065, 0.045, 0.004]), materials.horn);
  }
  batch(body); batch(head);
  let tailParent = body;
  for (let part = 0; part < (crawler ? 3 : 5); part++) {
    const segment = new THREE.Group(); segment.name = `tail-${part}`;
    segment.position.set(0, part ? 0 : config.height - 0.05, part ? -0.38 : -1.03);
    tailParent.add(segment);
    const radius = (crawler ? 0.13 : 0.19) * (1 - part / (crawler ? 3.4 : 5.3));
    flesh(segment, skin, [radius, radius * 0.85, 0.29], [0, -0.02, -0.19], part + 81);
    flesh(segment, materials.armor, [radius * 0.9, 0.035, 0.2], [0, radius * 0.72, -0.19]);
    batch(segment); tailParent = segment;
  }
  for (let row = 0; row < 3; row++) for (const side of [-1, 1]) {
    const id = `${row}-${side}`;
    const hip = new THREE.Vector3(side * config.width, config.height - 0.14, config.rows[row]);
    const foot = new THREE.Vector3(side * config.stance, 0.035, config.rows[row] + (row - 1) * 0.15);
    const knee = solveLimbJoint(hip, foot, config.upper, config.lower, new THREE.Vector3(side * 0.9, 0.1, -0.55));
    for (const [name, length, radius, start, end] of [['upper', config.upper, crawler ? 0.07 : 0.12, hip, knee],
      ['lower', config.lower, crawler ? 0.045 : 0.075, knee, foot]]) {
      const bone = new THREE.Group(); bone.name = `${name}-${id}`;
      mesh(bone, new THREE.CapsuleGeometry(radius, length - radius * 2, 5, 12), skin);
      flesh(bone, materials.armor, [radius * 1.16, length * 0.26, radius * 0.54], [0, length * 0.12, -radius * 0.75]);
      flesh(bone, materials.fold, [radius * 1.12, radius * 1.05, radius * 1.12], [0, length / 2 - radius * 0.35, 0]);
      batch(bone); alignLimb(bone, start, end); root.add(bone);
    }
    const pad = new THREE.Group(); pad.name = `foot-${id}`; pad.position.copy(foot); root.add(pad);
    flesh(pad, materials.horn, crawler ? [0.15, 0.04, 0.23] : [0.14, 0.06, 0.23], [0, 0.025, 0.06]);
    for (const toe of [-1, 1]) flesh(pad, materials.horn, [0.045, 0.035, 0.12], [toe * 0.07, 0.02, 0.2]);
    batch(pad);
  }
  return root;
}

function cloneRig(template, kind) {
  const root = template.clone(true), config = species[kind];
  const legs = [];
  for (let row = 0; row < 3; row++) for (const side of [-1, 1]) {
    const id = `${row}-${side}`;
    legs.push({ row, side, upper: root.getObjectByName(`upper-${id}`), lower: root.getObjectByName(`lower-${id}`),
      pad: root.getObjectByName(`foot-${id}`), planted: new THREE.Vector3(), liftOff: new THREE.Vector3(),
      landing: new THREE.Vector3(), foot: new THREE.Vector3(), swinging: false, initialized: false,
      phase: ((row + (side > 0 ? 1 : 0)) % 2) * 0.5,
      hip: new THREE.Vector3(side * config.width, config.height - 0.14, config.rows[row]),
      rest: new THREE.Vector3(side * config.stance, 0, config.rows[row] + (row - 1) * 0.15) });
  }
  return { root, body: root.getObjectByName('body'), head: root.getObjectByName('head'), legs,
    tail: Array.from({ length: kind === 'crawler' ? 3 : 5 }, (_, i) => root.getObjectByName(`tail-${i}`)) };
}

function createDistantModel(kind, materials) {
  const group = new THREE.Group(), config = species[kind], crawler = kind === 'crawler';
  const skin = crawler ? materials.olive : materials.hide;
  const oval = (scale, position, material = skin) => {
    const geometry = new THREE.SphereGeometry(1, 10, 7); geometry.scale(...scale);
    return mesh(group, geometry, material, position);
  };
  const bone = (start, end, radius) => {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const part = mesh(group, new THREE.CylinderGeometry(radius * 0.7, radius, a.distanceTo(b), 6), skin);
    alignLimb(part, a, b);
  };
  oval(crawler ? [0.59, 0.39, 1.05] : [0.62, 0.61, 1.17], [0, config.height, -0.03]);
  oval(crawler ? [0.55, 0.15, 0.91] : [0.4, 0.13, 1], [0, config.height + (crawler ? 0.3 : 0.52), 0], materials.armor);
  if (!crawler) bone([0, config.height, 0.7], [0, config.height + 0.7, 1.32], 0.25);
  oval(crawler ? [0.38, 0.24, 0.43] : [0.29, 0.28, 0.52],
    crawler ? [0, config.height + 0.04, 1.06] : [0, config.height + 0.68, 1.42]);
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
    const hip = new THREE.Vector3(side * config.width, config.height - 0.14, config.rows[row]);
    const foot = new THREE.Vector3(side * config.stance, 0.035, config.rows[row] + (row - 1) * 0.15);
    const knee = solveLimbJoint(hip, foot, config.upper, config.lower, new THREE.Vector3(side * 0.9, 0.1, -0.55));
    bone(hip.toArray(), knee.toArray(), crawler ? 0.07 : 0.12);
    bone(knee.toArray(), foot.toArray(), crawler ? 0.045 : 0.075);
  }
  mesh(group, tubeGeometry([[0, config.height, -0.95], [0, config.height - 0.1, -1.6],
    [0, config.height - 0.17, crawler ? -2.1 : -2.9]], [0.17, 0.09, 0.002], 5), skin);
  batch(group); return group;
}

// Segment/box tests prevent a fast or turning animal crossing a wall between frames.
export function wildlifePathClear(x, z, nextX, nextZ, obstacles, padding = 1.7) {
  for (const box of obstacles) {
    let near = 0, far = 1;
    for (const [origin, direction, low, high] of [[x, nextX - x, box.min.x - padding, box.max.x + padding],
      [z, nextZ - z, box.min.z - padding, box.max.z + padding]]) {
      if (Math.abs(direction) < 0.000001) { if (origin < low || origin > high) { far = -1; break; } }
      else {
        const a = (low - origin) / direction, b = (high - origin) / direction;
        near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
      }
    }
    if (near <= far) return false;
  }
  return true;
}

export const wildlifeRenderDistance = { blendStart: 110, blendEnd: 155, fadeStart: 195, fadeEnd: 290 };

export function createAlienWildlife(scene, terrainHeight, { origin = { x: 0, z: 0 }, obstacles = [], blocked = () => false, habitat = () => true,
  getShelters = () => obstacles.map(bounds => ({ bounds, source: bounds })), count = 16, seed = 731 } = {}) {
  const group = new THREE.Group(); group.name = 'planet-alien-wildlife'; scene.add(group);
  const texture = createHideTexture();
  const hideMaterial = color => surfaceFinish(new THREE.MeshStandardMaterial({ color, map: texture, bumpMap: texture, bumpScale: 0.025,
    roughness: 0.88, metalness: 0, vertexColors: true }), 'native');
  const materials = { hide: hideMaterial(0x968066), olive: hideMaterial(0x6e7460), belly: hideMaterial(0xb7aa8b),
    armor: hideMaterial(0x655d48), fold: surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x36382d, roughness: 0.92 }), 'organic'),
    horn: new THREE.MeshStandardMaterial({ color: 0x65523d, map: texture, bumpMap: texture, bumpScale: 0.009, roughness: 0.68 }),
    eye: surfaceFinish(new THREE.MeshPhysicalMaterial({ color: 0x101510, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.06 }), 'glass'),
    iris: new THREE.MeshStandardMaterial({ color: 0xb68c45, roughness: 0.38 }) };
  const distanceMaterials = { hide: materials.hide.clone(), olive: materials.olive.clone(), armor: materials.armor.clone() };
  const templates = {}, distant = {};
  for (const kind of Object.keys(species)) {
    templates[kind] = createModel(kind, materials);
    distant[kind] = createDistantModel(kind, distanceMaterials);
  }
  const actors = [], homes = Array.from({ length: Math.ceil(count / 4) }, () => new THREE.Vector3());
  let time = 0, shelterRefresh = 0, shelterCache = [];
  const temp = new THREE.Vector3(), hip = new THREE.Vector3(), localFoot = new THREE.Vector3();
  const normal = new THREE.Vector3(), inverse = new THREE.Matrix4();
  const valid = (x, z, radius, escapingRock = false) => habitat(x, z, radius) && wildlifePathClear(x, z, x, z, obstacles, radius)
    && (escapingRock || !blocked(x, z, radius)) && Number.isFinite(terrainHeight(x, z))
    && Math.abs(terrainHeight(x + 1, z) - terrainHeight(x - 1, z)) < 1.4
    && Math.abs(terrainHeight(x, z + 1) - terrainHeight(x, z - 1)) < 1.4;
  function findShelter(actor, wind) {
    let best = null, bestSource = null, bestScore = Infinity;
    const padding = species[actor.kind].radius * actor.size;
    for (const site of shelterCache) {
      const bounds = site.bounds || site;
      const x = (bounds.min.x + bounds.max.x) / 2, z = (bounds.min.z + bounds.max.z) / 2;
      const extent = Math.abs(wind.x) * (bounds.max.x - bounds.min.x) / 2
        + Math.abs(wind.z) * (bounds.max.z - bounds.min.z) / 2;
      const spread = ((actor.id % 4) - 1.5) * 2.5 * actor.size;
      for (let extra = 0; extra <= 6; extra += 1.5) {
        const distance = extent + padding + 1 + extra;
        const sx = x + wind.x * distance - wind.z * spread, sz = z + wind.z * distance + wind.x * spread;
        if (!valid(sx, sz, padding) || !wildlifePathClear(actor.lod.position.x, actor.lod.position.z, sx, sz, obstacles, padding)) continue;
        let score = Math.hypot(sx - actor.lod.position.x, sz - actor.lod.position.z);
        if (score > 320) continue;
        for (const other of actors) if (other !== actor && other.shelter && Math.hypot(other.shelter.x - sx, other.shelter.z - sz) < 3) score += 18;
        if (score < bestScore) {
          bestScore = score; best = new THREE.Vector3(sx, terrainHeight(sx, sz), sz); bestSource = site.source || site;
        }
        break;
      }
    }
    // The lee slope of a dune is a natural fallback away from buildings and rocks.
    if (!best) for (let i = 0; i < 24; i++) {
      const angle = i / 24 * TAU, radius = 12 + (i % 4) * 10;
      const x = actor.lod.position.x + Math.sin(angle) * radius, z = actor.lod.position.z + Math.cos(angle) * radius;
      const height = terrainHeight(x, z);
      if (terrainHeight(x - wind.x * 8, z - wind.z * 8) - height < 1.8 || !valid(x, z, padding)) continue;
      if (radius < bestScore) { best = new THREE.Vector3(x, height, z); bestScore = radius; }
    }
    actor.shelter = best; actor.shelterSource = bestSource; actor.shelterCheck = time + 3;
    if (best) actor.destination.copy(best);
  }
  function chooseDestination(actor) {
    for (let attempt = 0; attempt < 36; attempt++) {
      actor.random = (Math.imul(actor.random, 1664525) + 1013904223) >>> 0;
      const angle = actor.random / 4294967296 * TAU;
      const radius = 8 + hash(actor.random, 12) * 20;
      const x = actor.home.x + Math.sin(angle) * radius, z = actor.home.z + Math.cos(angle) * radius;
      if (valid(x, z, species[actor.kind].radius * actor.size)) { actor.destination.set(x, 0, z); return; }
    }
    actor.destination.copy(actor.lod.position);
  }
  function placeHerd(index, center, initial = false) {
    const home = homes[index];
    const angle = initial ? (index === 0 ? Math.PI : index * 2.1 + 0.7) : hash(seed + time, index) * TAU;
    const distance = initial ? 40 + index * 47 : 305 + hash(index, time) * 24;
    let found = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      const a = angle + attempt * 0.37;
      const x = center.x + Math.sin(a) * (distance + attempt * 1.5);
      const z = center.z + Math.cos(a) * (distance + attempt * 1.5);
      if (valid(x, z, 14)) { home.set(x, terrainHeight(x, z), z); found = true; break; }
    }
    if (!found) return false;
    for (const actor of actors.filter(a => a.herd === index)) {
      if (!actor.alive) continue;
      const a = actor.id * 2.4, spacing = 3 + (actor.id % 4) * 2.1;
      let x = home.x + Math.sin(a) * spacing, z = home.z + Math.cos(a) * spacing;
      if (!valid(x, z, species[actor.kind].radius * actor.size)) { x = home.x; z = home.z; }
      actor.lod.position.set(x, terrainHeight(x, z), z);
      actor.yaw = hash(actor.id, seed) * TAU; actor.lod.rotation.y = actor.yaw;
      actor.speed = 0; actor.phase = hash(actor.id, 31) * 0.1;
      actor.timer = 6 + hash(actor.id, seed) * 10; actor.behavior = 'roaming';
      actor.shelter = null; actor.alert = 0;
      for (const leg of actor.rig.legs) leg.initialized = false;
      chooseDestination(actor);
    }
    return true;
  }
  for (let i = 0; i < count; i++) {
    const herd = Math.floor(i / 4), kind = herd % 2 ? 'crawler' : 'grazer';
    const rig = cloneRig(templates[kind], kind), lod = new THREE.LOD();
    const size = (i % 4 === 3 ? 0.67 : 0.92) + hash(i, seed) * 0.16;
    lod.name = `alien-${kind}-${i}`; lod.scale.setScalar(size);
    lod.autoUpdate = false;
    lod.addLevel(rig.root, 0); lod.addLevel(distant[kind].clone(true), wildlifeRenderDistance.blendStart);
    group.add(lod);
    actors.push({ id: i, herd, kind, rig, lod, size, home: homes[herd], destination: new THREE.Vector3(),
      yaw: 0, speed: 0, phase: 0, timer: 0, behavior: 'roaming', random: (seed + i * 173) >>> 0, alert: 0,
      threat: new THREE.Vector3(), shelter: null, shelterSource: null, shelterCheck: 0, crouch: 0,
      alive: true, swallowing: null, respawnAt: Infinity,
      prey: { id: i, alive: true, position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, radius: (kind === 'grazer' ? 0.9 : 0.6) * size } });
  }
  function pose(actor, delta) {
    const { rig, lod, size } = actor, config = species[actor.kind];
    const sheltered = actor.behavior === 'sheltered';
    const resting = actor.behavior === 'grazing' || sheltered;
    const breath = Math.sin(time * 1.7 + actor.id) * 0.012;
    const gait = Math.sin(actor.phase * TAU * 2) * Math.min(0.025, actor.speed * 0.02);
    actor.crouch = THREE.MathUtils.damp(actor.crouch, sheltered ? (actor.kind === 'grazer' ? 0.18 : 0.08) : 0, 5, delta);
    rig.body.position.y = breath + gait - actor.crouch;
    const x = lod.position.x, z = lod.position.z;
    normal.set(terrainHeight(x - 0.7, z) - terrainHeight(x + 0.7, z), 1.4,
      terrainHeight(x, z - 0.7) - terrainHeight(x, z + 0.7)).normalize();
    const forwardSlope = normal.x * Math.sin(actor.yaw) + normal.z * Math.cos(actor.yaw);
    const crossSlope = normal.x * Math.cos(actor.yaw) - normal.z * Math.sin(actor.yaw);
    const weightTransfer = Math.sin(actor.phase * TAU) * Math.min(0.025, actor.speed * 0.010);
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, clamp(forwardSlope, -0.25, 0.25), 4, delta);
    rig.body.rotation.z = THREE.MathUtils.damp(rig.body.rotation.z,
      clamp(-crossSlope * 0.30 + weightTransfer, -0.10, 0.10), 5, delta);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x,
      resting ? (actor.kind === 'grazer' ? 0.92 : 0.25) : actor.behavior === 'fleeing' ? -0.13 : Math.sin(time * 0.6 + actor.id) * 0.065, 3, delta);
    const scan = Math.sin(time * 0.37 + actor.id * 2) * (actor.behavior === 'alert' ? 0.22 : 0.07);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, scan - weightTransfer * 0.6, 4, delta);
    rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, -rig.body.rotation.z * 0.7, 5, delta);
    for (let i = 0; i < rig.tail.length; i++) {
      rig.tail[i].rotation.y = Math.sin(time * 1.2 - i * 0.7 + actor.id) * (0.055 + actor.speed * 0.025);
      rig.tail[i].rotation.x = 0.025 + Math.sin(time * 0.8 - i * 0.45) * 0.025;
    }
    lod.updateWorldMatrix(true, false); rig.body.updateMatrix(); inverse.copy(lod.matrixWorld).invert();
    for (const leg of rig.legs) {
      const cycle = (actor.phase + leg.phase) % 1;
      const swinging = cycle > 0.64;
      temp.copy(leg.rest); temp.z += config.stride * 0.32;
      temp.applyMatrix4(lod.matrixWorld); temp.y = terrainHeight(temp.x, temp.z) + 0.035 * size;
      if (!leg.initialized) { leg.planted.copy(temp); leg.foot.copy(temp); leg.initialized = true; leg.swinging = false; }
      if (swinging && !leg.swinging) {
        leg.liftOff.copy(leg.foot); leg.landing.copy(temp);
        leg.landing.x += Math.sin(actor.yaw) * config.stride * 0.36 * size;
        leg.landing.z += Math.cos(actor.yaw) * config.stride * 0.36 * size;
        leg.landing.y = terrainHeight(leg.landing.x, leg.landing.z) + 0.035 * size;
      }
      if (swinging) {
        const t = (cycle - 0.64) / 0.36;
        leg.foot.lerpVectors(leg.liftOff, leg.landing, t * t * (3 - 2 * t));
        leg.foot.y += Math.sin(t * Math.PI) ** 2 * (actor.kind === 'grazer' ? 0.27 : 0.17) * size;
      } else {
        if (leg.swinging) leg.planted.copy(leg.landing);
        leg.foot.copy(leg.planted);
      }
      leg.swinging = swinging;
      hip.copy(leg.hip).applyMatrix4(rig.body.matrix);
      localFoot.copy(leg.foot).applyMatrix4(inverse);
      const knee = solveLimbJoint(hip, localFoot, config.upper, config.lower,
        temp.set(leg.side * 0.9, 0.1, -0.55));
      alignLimb(leg.upper, hip, knee); alignLimb(leg.lower, knee, localFoot);
      // A small amount of soft-tissue extension keeps joints closed at full reach.
      leg.upper.scale.y = hip.distanceTo(knee) / config.upper;
      leg.lower.scale.y = knee.distanceTo(localFoot) / config.lower;
      leg.pad.position.copy(localFoot);
      leg.pad.rotation.x = swinging ? -Math.sin((cycle - 0.64) / 0.36 * Math.PI) * 0.24 : 0;
    }
  }
  function reset(center = origin) {
    time = shelterRefresh = 0; shelterCache = [];
    for (const actor of actors) {
      actor.alive = actor.prey.alive = true; actor.swallowing = null; actor.respawnAt = Infinity;
      actor.crouch = 0; actor.lod.visible = true; actor.lod.scale.setScalar(actor.size); actor.lod.rotation.set(0, 0, 0);
    }
    homes.forEach((_, index) => placeHerd(index, center, true));
    for (const actor of actors) {
      const { x, z } = actor.lod.position;
      actor.lod.visible = habitat(x, z, species[actor.kind].radius * actor.size);
      if (actor.lod.visible) pose(actor, 0.04);
      updatePrey(actor);
    }
  }
  function updatePrey(actor) {
    actor.prey.position.copy(actor.lod.position).y += species[actor.kind].height * actor.size * 0.7;
    actor.prey.velocity.set(Math.sin(actor.yaw) * actor.speed, 0, Math.cos(actor.yaw) * actor.speed);
    actor.prey.yaw = actor.yaw;
  }
  function consume(id, mouth) {
    const actor = actors.find(animal => animal.id === id);
    if (!actor?.alive) return false;
    actor.alive = actor.prey.alive = false; actor.speed = 0; actor.prey.velocity.set(0, 0, 0);
    actor.swallowing = { age: 0, start: actor.lod.position.clone(), mouth };
    actor.behavior = 'swallowed'; actor.shelter = null;
    return true;
  }
  function update(delta, { position, jetpack = 0, storm = 0, stormWarning = false,
    wind = { x: 32, z: 12 }, predator = null } = {}) {
    if (!(delta > 0) || !position) return;
    delta = Math.min(delta, 0.05); time += delta;
    const stormDanger = stormWarning || storm > 0.04;
    const windLength = Math.hypot(wind.x, wind.z) || 1;
    const windDirection = { x: wind.x / windLength, z: wind.z / windLength };
    if (stormDanger && time >= shelterRefresh) { shelterCache = getShelters(); shelterRefresh = time + 1.5; }
    homes.forEach((home, index) => {
      if (Math.hypot(home.x - position.x, home.z - position.z) > 430) placeHerd(index, position);
    });
    for (const actor of actors) {
      const config = species[actor.kind], p = actor.lod.position;
      if (!habitat(p.x, p.z, config.radius * actor.size)) {
        actor.lod.visible = false;
        continue;
      }
      if (actor.alive) actor.lod.visible = true;
      if (actor.swallowing) {
        const swallow = actor.swallowing; swallow.age += delta;
        const progress = clamp(swallow.age / 0.55, 0, 1);
        p.lerpVectors(swallow.start, swallow.mouth, progress * progress);
        actor.lod.scale.setScalar(actor.size * (1 - progress * 0.94));
        actor.lod.rotation.x = -progress * 0.8;
        if (progress >= 1) {
          actor.swallowing = null; actor.lod.visible = false;
          actor.respawnAt = time + 100 + hash(actor.id, time) * 70;
        }
        continue;
      }
      if (!actor.alive) {
        if (time < actor.respawnAt || Math.hypot(actor.home.x - position.x, actor.home.z - position.z) < 150) continue;
        if (!valid(actor.home.x, actor.home.z, config.radius * actor.size)) continue;
        actor.alive = actor.prey.alive = true; actor.lod.visible = true;
        actor.lod.scale.setScalar(actor.size); actor.lod.rotation.x = 0;
        p.copy(actor.home); p.y = terrainHeight(p.x, p.z); actor.speed = 0;
        actor.behavior = 'roaming'; actor.timer = 0;
        for (const leg of actor.rig.legs) leg.initialized = false;
      }
      const playerDistance = p.distanceTo(position), horizontalDistance = Math.hypot(p.x - position.x, p.z - position.z);
      actor.timer -= delta;
      const predatorNear = predator && p.distanceTo(predator) < 42;
      if (predatorNear) { actor.behavior = 'fleeing'; actor.threat.copy(predator); actor.alert = 4; }
      else if (playerDistance < 10 + jetpack * 8) { actor.behavior = 'fleeing'; actor.threat.copy(position); actor.alert = 4; }
      else if (actor.alert > 0) { actor.alert -= delta; actor.behavior = 'fleeing'; }
      else if (stormDanger) {
        if ((!actor.shelter && time >= actor.shelterCheck) || (actor.shelter && time >= actor.shelterCheck && (!valid(actor.shelter.x, actor.shelter.z, config.radius * actor.size)
          || (actor.shelterSource && !shelterCache.some(site => (site.source || site) === actor.shelterSource
            && (site.bounds || site).distanceToPoint(actor.shelter) < config.radius * actor.size + 10))))) findShelter(actor, windDirection);
        if (actor.shelter) {
          actor.destination.copy(actor.shelter);
          actor.behavior = Math.hypot(p.x - actor.shelter.x, p.z - actor.shelter.z) < 1.6 * actor.size ? 'sheltered' : 'seeking-shelter';
        } else actor.behavior = 'seeking-shelter';
      }
      else if (actor.behavior === 'sheltered' || actor.behavior === 'seeking-shelter') {
        actor.shelter = null; actor.behavior = 'roaming'; actor.timer = 8; chooseDestination(actor);
      }
      else if (playerDistance < 20) actor.behavior = 'alert';
      else if (actor.behavior === 'fleeing' || actor.behavior === 'alert' || actor.timer <= 0) {
        actor.behavior = hash(actor.random, time) < 0.25 ? 'grazing' : 'roaming';
        actor.timer = 7 + hash(actor.random, time + 3) * 15; chooseDestination(actor);
      }
      // Rocks recycle as the player travels. An animal already overlapping a
      // newly placed rock must be able to walk out rather than becoming stuck.
      const escapingRock = blocked(p.x, p.z, config.radius * actor.size);
      if (escapingRock && actor.behavior !== 'fleeing') actor.behavior = 'roaming';
      let dx = actor.destination.x - p.x, dz = actor.destination.z - p.z;
      if (actor.behavior === 'fleeing') {
        dx = p.x - actor.threat.x; dz = p.z - actor.threat.z;
        if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(actor.yaw); dz = Math.cos(actor.yaw); }
      } else if (actor.behavior === 'roaming' && Math.hypot(dx, dz) < 2.5) chooseDestination(actor);
      const distance = Math.max(0.001, Math.hypot(dx, dz)); dx /= distance; dz /= distance;
      for (const other of actors) {
        if (other === actor || !other.alive) continue;
        const ox = p.x - other.lod.position.x, oz = p.z - other.lod.position.z, separation = Math.hypot(ox, oz);
        if (separation > 0.01 && separation < 3.2 * actor.size) {
          dx += ox / separation * (1 - separation / (3.2 * actor.size)) * 1.8;
          dz += oz / separation * (1 - separation / (3.2 * actor.size)) * 1.8;
        }
      }
      let targetYaw = Math.atan2(dx, dz);
      const probe = 3.5 * actor.size;
      if (!valid(p.x + Math.sin(targetYaw) * probe, p.z + Math.cos(targetYaw) * probe, config.radius * actor.size)) {
        let found = false;
        for (const turn of [0.65, -0.65, 1.25, -1.25, Math.PI]) {
          const angle = actor.yaw + turn;
          if (valid(p.x + Math.sin(angle) * probe, p.z + Math.cos(angle) * probe, config.radius * actor.size)) {
            targetYaw = angle; found = true; break;
          }
        }
        if (!found) targetYaw = actor.yaw + Math.PI;
        if (actor.behavior === 'roaming') chooseDestination(actor);
      }
      const angle = Math.atan2(Math.sin(targetYaw - actor.yaw), Math.cos(targetYaw - actor.yaw));
      const walking = actor.behavior === 'roaming' || actor.behavior === 'fleeing' || actor.behavior === 'seeking-shelter';
      const turn = walking ? clamp(angle, -delta * 1.3, delta * 1.3) : 0;
      actor.yaw += turn;
      const targetSpeed = walking ? (actor.behavior === 'fleeing' ? config.flee
        : actor.behavior === 'seeking-shelter' ? config.speed * 2.5 : config.speed)
        * actor.size * Math.max(0.15, 1 - Math.abs(angle) / Math.PI) : 0;
      actor.speed = THREE.MathUtils.damp(actor.speed, targetSpeed, 3, delta);
      const nextX = p.x + Math.sin(actor.yaw) * actor.speed * delta;
      const nextZ = p.z + Math.cos(actor.yaw) * actor.speed * delta;
      if (valid(nextX, nextZ, config.radius * actor.size, escapingRock)
        && wildlifePathClear(p.x, p.z, nextX, nextZ, obstacles, config.radius * actor.size)) { p.x = nextX; p.z = nextZ; }
      else { actor.speed = 0; actor.timer = 0; }
      p.y = terrainHeight(p.x, p.z); actor.lod.rotation.y = actor.yaw;
      actor.phase += (actor.speed * delta / actor.size + Math.abs(turn) * config.stance * 1.4) / config.stride;
      if (actor.speed < 0.05 && actor.phase % 0.5 > 0.1) actor.phase += delta * 0.6;
      if (horizontalDistance < wildlifeRenderDistance.blendEnd + 20) pose(actor, delta);
      else for (const leg of actor.rig.legs) leg.initialized = false;
      updatePrey(actor);
    }
  }
  reset();
  function updateDetail(cameraPosition) {
    for (const { lod } of actors) {
      const distance = lod.position.distanceTo(cameraPosition);
      lod.levels[0].object.visible = distance < wildlifeRenderDistance.blendEnd + 4;
      lod.levels[1].object.visible = distance > wildlifeRenderDistance.blendStart - 4
        && distance < wildlifeRenderDistance.fadeEnd + 4;
    }
  }
  return { group, actors, update, reset, consume, updateDetail,
    detailMaterials: Object.values(materials), distanceMaterials: Object.values(distanceMaterials),
    getPreyTargets: () => actors.filter(actor => actor.alive && actor.lod.visible).map(actor => actor.prey) };
}
