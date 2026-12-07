import * as THREE from 'three';
import { surfaceFinish } from './surface-detail.js';

function makeFang() {
  const geometry = new THREE.CylinderGeometry(0.018, 0.15, 1, 8, 7);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const rise = points.getY(i) + 0.5;
    points.setX(i, points.getX(i) + 0.16 * rise ** 2);
    points.setZ(i, points.getZ(i) - 0.36 * rise ** 2.4);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function makeJaw() {
  const points = [], colors = [], indices = [];
  const lengthSegments = 26, rimSegments = 14;
  for (let i = 0; i <= lengthSegments; i++) {
    const along = i / lengthSegments, s = along * 2 - 1;
    const angle = Math.PI / 2 + s * 0.79;
    const taper = 0.19 + Math.sin(along * Math.PI) ** 0.56 * 0.81;
    for (let j = 0; j <= rimSegments; j++) {
      const around = j / rimSegments * Math.PI * 2;
      const fold = 1 + 0.14 * Math.sin(s * 17 + around * 2) + 0.085 * Math.sin(s * 31 - around * 3)
        + 0.047 * Math.sin(s * 46 + around * 5);
      const radius = 2.35 + Math.cos(around) * 0.61 * taper * fold;
      const depth = 0.52 + s * 0.1 + Math.cos(s * 7) * 0.08 + Math.sin(around) * 0.64 * taper * fold;
      points.push(Math.cos(angle) * radius, Math.sin(angle) * radius - 2.4, depth);
      const tendon = Math.pow(Math.max(0, Math.sin(s * 19 - around * 2 + Math.sin(s * 7))), 12);
      const tone = 0.69 + Math.cos(around) * 0.17 + Math.sin(s * 9 - around) * 0.10;
      colors.push(tone - tendon * 0.18, tone * 0.72 - tendon * 0.16, tone * 0.64 - tendon * 0.08);
      if (i === lengthSegments || j === rimSegments) continue;
      const a = i * (rimSegments + 1) + j, b = a + rimSegments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeThroat() {
  const points = [], tightened = [], colors = [], indices = [];
  const length = 35, around = 48;
  for (let row = 0; row <= length; row++) {
    const depth = row / length;
    for (let col = 0; col <= around; col++) {
      const angle = col / around * Math.PI * 2;
      const rib = Math.sin(depth * 26 + Math.sin(angle * 3 + depth * 8) * 0.75);
      const folds = Math.sin(angle * 10 - depth * 6) * 0.056 + Math.cos(angle * 6 + depth * 9) * 0.045;
      const radius = 2.16 - 1.12 * depth ** 0.86 + folds + rib * (0.08 + 0.08 * depth);
      const x = Math.cos(angle) * radius + Math.sin(depth * 3.6) * 0.13;
      const y = Math.sin(angle) * radius * 0.94 + depth * 0.12;
      const z = -0.24 - depth * 1.92 + Math.sin(angle * 4 + depth * 5) * 0.067;
      points.push(x, y, z);
      const squeeze = 0.69 + 0.16 * Math.sin(depth * 5.1 + angle * 0.9) + depth * 0.12;
      tightened.push(x * squeeze, y * squeeze, z + depth * 0.17);
      const shade = (1 - depth * 0.83) * (0.68 + rib * 0.12 + Math.sin(angle * 7 + depth * 14) * 0.10);
      colors.push(shade, shade * 0.62, shade * 0.56);
      if (row < length && col < around) {
        const a = row * (around + 1) + col, b = a + around + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(tightened, 3)];
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Local +Z points out of the mouth; each segment follows the leap trajectory.
export function createSandworm(terrainHeight, onDefeat = () => {}, buildings = [], canEmerge = () => true, onWeakPointHit = () => {}) {
  const worm = new THREE.Group();
  worm.name = 'sandworm';
  worm.visible = false;
  let habitatSuspended = false;
  let active = false;
  // Repeatable pores, wrinkles and mottling without external image downloads.
  const textureSize = 256;
  const pixels = new Uint8Array(textureSize * textureSize * 4);
  for (let y = 0; y < textureSize; y += 1) {
    for (let x = 0; x < textureSize; x += 1) {
      const u = x / textureSize * Math.PI * 2;
      const v = y / textureSize * Math.PI * 2;
      const grain = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      const noise = grain - Math.floor(grain);
      const wrinkles = Math.pow(Math.abs(Math.sin(v * 12 + Math.sin(u * 5) * 0.65)), 14);
      const tone = 144 + Math.sin(u * 3 + Math.sin(v * 2)) * 23
        + Math.sin(u * 11 + v * 7) * 9 + noise * 30 - wrinkles * 48;
      const scar = Math.pow(Math.max(0, Math.sin(u * 2 - v * 5 + Math.sin(v * 4))), 16)
        * (0.5 + 0.5 * Math.sin(u * 7 + v * 10));
      const index = (y * textureSize + x) * 4;
      pixels[index] = tone + scar * 22;
      pixels[index + 1] = tone - scar * 23;
      pixels[index + 2] = tone - scar * 13;
      pixels[index + 3] = 255;
    }
  }
  const hideTexture = new THREE.DataTexture(pixels, textureSize, textureSize);
  hideTexture.wrapS = hideTexture.wrapT = THREE.RepeatWrapping;
  hideTexture.magFilter = THREE.LinearFilter;
  hideTexture.minFilter = THREE.LinearMipmapLinearFilter;
  hideTexture.generateMipmaps = true;
  hideTexture.needsUpdate = true;
  const skin = surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x786859, roughness: 0.94, map: hideTexture, bumpMap: hideTexture, bumpScale: 0.24,
  }), 'native');
  const creases = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x342116, roughness: 1 }), 'organic');
  const horn = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x332522, roughness: 0.79 }), 'organic');
  const gums = surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x632c25, roughness: 0.45, side: THREE.DoubleSide, vertexColors: true,
  }), 'organic');
  const teeth = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0xbeab86, roughness: 0.61 }), 'organic');
  const throat = new THREE.MeshBasicMaterial({ color: 0x080303 });
  const eyeMaterial = surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x755638, emissive: 0x6b3015, emissiveIntensity: 0.16, roughness: 0.18,
  }), 'glass');
  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();
  const size = 2.5;
  const mouthAxis = new THREE.Vector3(0, 0, 1);
  const bodySkin = skin.clone();
  bodySkin.vertexColors = true;
  bodySkin.onBeforeCompile = shader => {
    shader.uniforms.mouthAxis = { value: mouthAxis };
    shader.uniforms.wormScale = { value: size };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 wormLocalPoint;
    `).replace('#include <begin_vertex>', `#include <begin_vertex>
      wormLocalPoint = transformed;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wormLocalPoint;
      uniform vec3 mouthAxis;
      uniform float wormScale;
    `).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 point = wormLocalPoint / wormScale;
      float depth = dot(point, mouthAxis);
      float insideThroat = length(point - depth * mouthAxis);
      float opening = mix(1.14, 2.19, smoothstep(-2.0, -0.15, depth));
      if (depth > -2.2 && depth < 1.6 && insideThroat < opening) discard;
    `);
  };
  bodySkin.customProgramCacheKey = () => 'sandworm-body-throat';
  const segmentCount = 72;
  const segmentDelay = 0.06;
  const body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ visible: false }), segmentCount);
  const joints = Array.from({ length: segmentCount + 1 }, () => ({
    center: new THREE.Vector3(), orientation: new THREE.Quaternion(), radius: 0,
  }));
  const skinRows = segmentCount * 2, skinSides = 30, skinColumns = skinSides + 1;
  const skinGeometry = new THREE.BufferGeometry();
  const skinPoints = new THREE.BufferAttribute(new Float32Array((skinRows + 1) * skinColumns * 3), 3);
  skinPoints.setUsage(THREE.DynamicDrawUsage);
  const skinUvs = [], skinColors = [], skinFaces = [], skinProfiles = [];
  for (let row = 0; row <= skinRows; row++) {
    const joint = row / 2;
    for (let col = 0; col <= skinSides; col++) {
      const angle = col / skinSides * Math.PI * 2;
      const ridge = Math.cos(joint * Math.PI * 2 + Math.sin(angle * 3 + joint * 0.27) * 0.72);
      const shell = 1 + ridge * 0.041 + Math.sin(angle * 9 + joint * 0.86) * 0.019 + Math.sin(angle * 5 - joint * 0.34) * 0.028;
      skinProfiles.push(Math.cos(angle) * shell, Math.sin(angle) * shell * 0.94);
      skinUvs.push(col / skinSides, joint * 0.059);
      const flank = Math.cos(angle - 0.45) * 0.5 + 0.5;
      const tone = 0.70 + ridge * 0.095 + Math.sin(joint * 0.62 + Math.sin(angle * 3)) * 0.08;
      skinColors.push(tone * (0.87 + flank * 0.13), tone * 0.78, tone * 0.73);
      if (row < skinRows && col < skinSides) {
        const a = row * skinColumns + col, b = a + skinColumns;
        skinFaces.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  skinGeometry.setAttribute('position', skinPoints);
  skinGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(skinUvs, 2));
  skinGeometry.setAttribute('color', new THREE.Float32BufferAttribute(skinColors, 3));
  skinGeometry.setIndex(skinFaces);
  const torso = new THREE.Mesh(skinGeometry, bodySkin);
  torso.name = 'sandworm-torso';
  torso.castShadow = torso.receiveShadow = true;
  torso.frustumCulled = false;
  const fangGeometry = makeFang();
  const spineGeometry = fangGeometry.clone().scale(1.5, 1.1, 1.5).translate(0, 0.29, 0);
  const spines = new THREE.InstancedMesh(spineGeometry, horn, segmentCount * 3);
  spines.castShadow = spines.receiveShadow = true;
  for (const mesh of [body, spines]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The animated instance positions span the entire worm, including its buried tail.
    mesh.frustumCulled = false;
    worm.add(mesh);
  }
  worm.add(torso);

  const head = new THREE.Group();
  head.name = 'sandworm-head';
  head.scale.setScalar(size);
  worm.add(head);
  const addMesh = (geometry, material, x, y, z, parent = head) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  addMesh(new THREE.TorusGeometry(2.57, 0.51, 14, 48), skin, 0, 0, -0.48);
  addMesh(new THREE.TorusGeometry(2.42, 0.55, 12, 40), skin, 0, 0, -1.08);
  const throatLining = addMesh(makeThroat(), gums, 0, 0, 0);
  addMesh(new THREE.CircleGeometry(1.24, 32), throat, 0.03, 0.12, -2.15);

  const jawGeometry = makeJaw();
  const jawMaterial = surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x805249, roughness: 0.48, vertexColors: true, side: THREE.DoubleSide,
  }), 'organic');
  const jaws = [];
  const toothColor = new THREE.Color();
  const socketGeometry = new THREE.SphereGeometry(1, 12, 8);
  for (let jawIndex = 0; jawIndex < 4; jawIndex++) {
    const base = new THREE.Group();
    base.rotation.z = jawIndex * Math.PI / 2 + 0.19;
    head.add(base);
    const jaw = new THREE.Group();
    jaw.name = `sandworm-jaw-${jawIndex}`;
    jaw.position.set(0, 2.4, -0.43);
    base.add(jaw);
    jaws.push(jaw);
    addMesh(jawGeometry, jawMaterial, 0, 0, 0, jaw);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.31 + Math.sin(jawIndex * 2.1 + i) * 0.08;
      const y = 0.31 - Math.abs(x) * 0.34;
      const socket = addMesh(socketGeometry, creases, x, y, 1.01 + i * 0.019, jaw);
      socket.scale.set(0.19, 0.14, 0.16);
      const eye = addMesh(socketGeometry, eyeMaterial, x, y, socket.position.z + 0.13, jaw);
      eye.scale.set(0.1 - i * 0.009, 0.065 + i * 0.008, 0.065);
    }
    const fangs = new THREE.InstancedMesh(fangGeometry, teeth, 21);
    fangs.castShadow = true;
    fangs.receiveShadow = true;
    jaw.add(fangs);
    for (let i = 0; i < fangs.count; i++) {
      const inner = i >= 12;
      const index = inner ? i - 12 : i;
      const rhythm = i + jawIndex * 23;
      const angle = Math.PI / 2 + (index / (inner ? 8 : 11) - 0.5) * 1.34 + Math.sin(rhythm * 6.7) * 0.032;
      const radius = (inner ? 1.54 : 1.97) + Math.sin(rhythm * 3.13) * 0.085;
      dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius - 2.4, inner ? 0.06 : 0.83 + Math.sin(rhythm) * 0.14);
      direction.set(-Math.cos(angle), -Math.sin(angle), inner ? 0.64 : 0.36).normalize();
      dummy.quaternion.setFromUnitVectors(up, direction);
      const toothLength = (inner ? 0.59 : 0.98) + Math.sin(rhythm * 5.9) * 0.22 + (i === 2 || i === 8 ? 0.32 : 0);
      dummy.scale.set(0.82 + Math.sin(rhythm * 4.1) * 0.16, toothLength, 1);
      dummy.updateMatrix();
      fangs.setMatrixAt(i, dummy.matrix);
      fangs.setColorAt(i, toothColor.setHSL(0.09 + Math.sin(rhythm) * 0.025, 0.24, 0.58 + Math.cos(rhythm * 4.8) * 0.14));
    }
  }

  const weakPoint = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xff6c24, emissive: 0xff3908,
      emissiveIntensity: 1.5, roughness: 0.45 }),
  );
  weakPoint.name = 'sandworm-weak-point';
  weakPoint.scale.setScalar(size * 0.64);
  const weakPointRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.09, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xffa34b, transparent: true,
      opacity: 0.8, depthWrite: false, toneMapped: false }),
  );
  weakPointRing.name = 'sandworm-weak-point-ring';
  weakPointRing.rotation.x = -Math.PI / 2;
  // The ring marks the target; only the central point counts as a laser hit.
  weakPointRing.raycast = () => {};
  weakPoint.add(weakPointRing);
  worm.add(weakPoint);
  // The visible skin spans the whole animal; the individual segments give local hit tests.
  const laserTargets = [body, spines, head, weakPoint];
  let repelled = false;
  let retreatTime = 0;
  let weakPointHits = 0;
  let weakPointStage = 0;
  let lastWeakPointHit = -Infinity;
  let quakeStrength = 0;
  let lastDawnDay = null;
  const quakeOrigin = new THREE.Vector3();

  function repel(immediate = false) {
    if (repelled) return false;
    repelled = true;
    retreatTime = immediate ? 3.2 : 0;
    weakPoint.material.emissiveIntensity = 0;
    weakPointRing.visible = false;
    if (!immediate) {
      emitDust(worm.position, 80, true);
      onDefeat();
    }
    return true;
  }

  function updateWeakPointGlow() {
    const hitFlash = time - lastWeakPointHit < 0.35;
    weakPoint.material.color.setHex(hitFlash ? 0x56ff85 : 0xff6c24);
    weakPoint.material.emissive.setHex(hitFlash ? 0x16ff4b : 0xff3908);
    weakPoint.material.emissiveIntensity = hitFlash ? 4 : repelled ? 0 : 1.5 + Math.sin(time * 4) * 0.35;
  }

  function hitLaser(object, mode = 'shots') {
    if (!worm.visible || object !== weakPoint || !weakPoint.visible || repelled) return false;
    // A sustained beam counts one hit per pulse; individual projectiles count once each.
    if (mode === 'beam' && time - lastWeakPointHit < 0.6) return false;
    lastWeakPointHit = time;
    weakPointHits += 1;
    if (weakPointHits >= 1) {
      if (weakPointStage === 0) {
        weakPointStage = 1;
        weakPointHits = 0;
        positionWeakPoint();
      } else repel();
    }
    updateWeakPointGlow();
    onWeakPointHit(getMouthPosition(point));
    return true;
  }

  const sandCount = 240;
  const sandPositions = new Float32Array(sandCount * 3);
  const sandGeometry = new THREE.BufferGeometry();
  sandGeometry.setAttribute('position', new THREE.BufferAttribute(sandPositions, 3));
  const sandMaterial = new THREE.PointsMaterial({
    color: 0xc39464, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false,
  });
  const sand = new THREE.Points(sandGeometry, sandMaterial);
  sand.name = 'sandworm-sand';
  sand.frustumCulled = false;
  worm.add(sand);
  const grains = Array.from({ length: sandCount }, () => ({
    position: new THREE.Vector3(), velocity: new THREE.Vector3(), age: 0, life: 0, ground: 0,
  }));
  let grainCursor = 0;
  sandGeometry.setDrawRange(0, 0);

  function emitSand(position, count) {
    for (let i = 0; i < count; i++) {
      const grain = grains[grainCursor];
      grainCursor = (grainCursor + 1) % sandCount;
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * size * 1.5;
      grain.position.set(position.x + Math.cos(angle) * radius, 0, position.z + Math.sin(angle) * radius);
      grain.ground = terrainHeight(grain.position.x, grain.position.z) + 0.08;
      grain.position.y = grain.ground + 0.3;
      const speed = 3 + Math.random() * 8;
      grain.velocity.set(Math.cos(angle) * speed, 3 + Math.random() * 7, Math.sin(angle) * speed);
      grain.age = 0;
      grain.life = 0.8 + Math.random();
    }
  }

  function updateSand(delta) {
    let count = 0;
    for (const grain of grains) {
      grain.age += delta;
      if (grain.age >= grain.life) continue;
      grain.velocity.y -= delta * 9.8;
      grain.position.addScaledVector(grain.velocity, delta);
      if (grain.position.y <= grain.ground) {
        grain.life = 0;
        continue;
      }
      sandPositions[count * 3] = grain.position.x - worm.position.x;
      sandPositions[count * 3 + 1] = grain.position.y - worm.position.y;
      sandPositions[count * 3 + 2] = grain.position.z - worm.position.z;
      count++;
    }
    sandGeometry.setDrawRange(0, count);
    const positions = sandGeometry.attributes.position;
    positions.clearUpdateRanges();
    if (count > 0) {
      positions.addUpdateRange(0, count * 3);
      positions.needsUpdate = true;
    }
  }
  // World-space particle storage keeps dust at the breach after the worm moves on.
  const dustCount = 900;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustOpacity = new Float32Array(dustCount);
  const dustSizes = new Float32Array(dustCount);
  const dustHeights = new Float32Array(dustCount);
  const dustStyles = new Float32Array(dustCount * 3);
  const dustParticles = Array.from({ length: dustCount }, () => ({
    position: new THREE.Vector3(), velocity: new THREE.Vector3(), age: 0, life: 0, size: 0, layer: 0, seed: 0, ground: 0, groundCheck: 0, impact: false,
  }));
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeometry.setAttribute('opacity', new THREE.BufferAttribute(dustOpacity, 1));
  dustGeometry.setAttribute('particleSize', new THREE.BufferAttribute(dustSizes, 1));
  dustGeometry.setAttribute('heightAboveGround', new THREE.BufferAttribute(dustHeights, 1));
  dustGeometry.setAttribute('particleStyle', new THREE.BufferAttribute(dustStyles, 3));
  // Bake the cloud detail once instead of evaluating noise for every covered pixel.
  const cloudResolution = 64;
  const atlasResolution = cloudResolution * 2;
  const cloudPixels = new Uint8Array(atlasResolution * atlasResolution * 4);
  const cloudHash = (x, y) => {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const cloudNoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(cloudHash(ix, iy), cloudHash(ix + 1, iy), u),
      THREE.MathUtils.lerp(cloudHash(ix, iy + 1), cloudHash(ix + 1, iy + 1), u), v);
  };
  // Four asymmetrical, overlapping cloud silhouettes avoid repeated circular stamps.
  for (let variant = 0; variant < 4; variant++) {
    const lobes = Array.from({ length: 6 }, (_, i) => ({
      x: (cloudHash(variant * 17 + i, 3) - 0.5) * 1.05,
      y: (cloudHash(variant * 17 + i, 7) - 0.5) * 1.05,
      radius: 0.2 + cloudHash(variant * 17 + i, 11) * 0.2,
    }));
    for (let y = 0; y < cloudResolution; y++) {
      for (let x = 0; x < cloudResolution; x++) {
        const px = x / (cloudResolution - 1) * 2 - 1;
        const py = y / (cloudResolution - 1) * 2 - 1;
        const offset = variant * 19 + 9;
        const noise = cloudNoise(px * 3.5 + offset, py * 3.5 + offset) * 0.7
          + cloudNoise(px * 8 + offset, py * 8 + offset) * 0.3;
        let density = 0;
        for (const lobe of lobes) {
          const distance = ((px - lobe.x) ** 2 + (py - lobe.y) ** 2) / lobe.radius ** 2;
          density += Math.exp(-distance * 1.7) * 0.65;
        }
        const border = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(px), Math.abs(py)), 0.65, 0.98);
        const atlasX = x + (variant % 2) * cloudResolution;
        const atlasY = y + Math.floor(variant / 2) * cloudResolution;
        const index = (atlasY * atlasResolution + atlasX) * 4;
        cloudPixels[index] = cloudPixels[index + 1] = cloudPixels[index + 2] = noise * 255;
        cloudPixels[index + 3] = Math.min(1, density * 2.4) * border * (0.65 + noise * 0.35) * 255;
      }
    }
  }
  const cloudTexture = new THREE.DataTexture(cloudPixels, atlasResolution, atlasResolution);
  cloudTexture.magFilter = THREE.LinearFilter;
  cloudTexture.minFilter = THREE.LinearFilter;
  cloudTexture.needsUpdate = true;
  const dustMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { pointScale: { value: 600 }, cloudTexture: { value: cloudTexture },
      lightTint: { value: new THREE.Color(0.85, 0.75, 0.65) } },
    vertexShader: `
      attribute float opacity;
      attribute float particleSize;
      attribute float heightAboveGround;
      attribute vec3 particleStyle;
      varying vec3 style;
      varying vec2 rotation;
      varying vec2 cloudTile;
      varying vec3 deformation;
      varying vec2 heightInfo;
      uniform float pointScale;
      varying float alpha;
      void main() {
        alpha = opacity;
        style = particleStyle;
        float tile = floor(style.x * 4.0);
        cloudTile = vec2(mod(tile, 2.0), floor(tile / 2.0));
        float angle = style.x * 6.283 + style.z * 0.07;
        rotation = vec2(cos(angle), sin(angle));
        deformation = vec3(1.0 + sin(style.z * 0.5 + style.x * 12.0) * 0.12,
          1.0 + cos(style.z * 0.4 + style.x * 17.0) * 0.12,
          sin(style.z * 0.35 + style.x * 9.0) * 0.18);
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewPosition;
        gl_PointSize = clamp(particleSize * pointScale / max(1.0, -viewPosition.z), 1.0, 128.0);
        heightInfo = vec2(heightAboveGround,
          gl_PointSize * max(1.0, -viewPosition.z) / pointScale * viewMatrix[1][1]);
        alpha *= smoothstep(0.5, 3.0, -viewPosition.z);
      }`,
    fragmentShader: `
      uniform sampler2D cloudTexture;
      uniform vec3 lightTint;
      varying float alpha;
      varying vec3 style;
      varying vec2 rotation;
      varying vec2 cloudTile;
      varying vec3 deformation;
      varying vec2 heightInfo;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        p.x += p.y * deformation.z;
        p *= deformation.xy;
        p = mat2(rotation.x, -rotation.y, rotation.y, rotation.x) * p;
        if (max(abs(p.x), abs(p.y)) > 1.0) discard;
        vec2 uv = ((p * 0.5 + 0.5) * 63.0 + 0.5) / 128.0 + cloudTile * 0.5;
        vec4 cloud = texture2D(cloudTexture, uv);
        if (cloud.a < 0.01) discard;
        vec3 shade = mix(vec3(0.24, 0.12, 0.055), vec3(0.37, 0.22, 0.11), cloud.r);
        // Denser folds shade themselves, while thin edges catch more light.
        float scattering = mix(0.75, 1.12, 1.0 - cloud.a);
        float opacity = 1.0 - exp(-alpha * cloud.a * 4.5);
        // Fade the lower edge into the locally sampled ground instead of drawing a flat stamp.
        float worldHeight = heightInfo.x + (0.5 - gl_PointCoord.y) * heightInfo.y;
        float groundFade = smoothstep(-0.3, 1.1, worldHeight);
        gl_FragColor = vec4(shade * lightTint * scattering * mix(0.92, 1.08, style.x), opacity * groundFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.name = 'sandworm-dust-clouds';
  dust.frustumCulled = false;
  const dustViewport = new THREE.Vector2();
  dust.onBeforeRender = renderer => {
    dustMaterial.uniforms.pointScale.value = renderer.getDrawingBufferSize(dustViewport).y * 0.85;
  };
  worm.add(dust);
  let dustCursor = 0;
  const breachPoint = new THREE.Vector3();
  const previousBreachPoint = new THREE.Vector3();

  function emitDust(position, count, impact) {
    // Underground movement beneath foundations must not eject dust indoors.
    if (buildings.some(bounds => Math.hypot(
      Math.max(bounds.min.x - position.x, 0, position.x - bounds.max.x),
      Math.max(bounds.min.z - position.z, 0, position.z - bounds.max.z)) < size * 6)) return;
    quakeOrigin.copy(position);
    quakeStrength = Math.max(quakeStrength, count >= 80 ? 3.5 : 0.7);
    emitSand(position, Math.min(100, Math.ceil(count * 0.3)));
    for (let i = 0; i < count; i += 1) {
      const particle = dustParticles[dustCursor];
      dustCursor = (dustCursor + 1) % dustCount;
      particle.impact = impact;
      particle.layer = Math.random() < 0.45 ? 0 : Math.random() < 0.6 ? 1 : 2;
      particle.seed = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * size * (impact ? 1.2 : 2.5);
      particle.position.set(position.x + Math.cos(angle) * radius,
        terrainHeight(position.x, position.z) + 0.4 + Math.random(),
        position.z + Math.sin(angle) * radius);
      const speed = (impact ? 5 : 3) + Math.random() * 8;
      const outwardSpeed = speed * (particle.layer === 0 ? 0.9 : 0.5) * (impact ? 0.9 : 1.7);
      const lift = particle.layer === 0 ? 0.6 + Math.random() * 1.3
        : particle.layer === 1 ? 4 + Math.random() * 11 : 1.5 + Math.random() * 4;
      particle.velocity.set(Math.cos(angle) * outwardSpeed, lift, Math.sin(angle) * outwardSpeed);
      particle.ground = terrainHeight(particle.position.x, particle.position.z) + 0.3;
      particle.groundCheck = Math.random() * 0.3;
      particle.age = 0;
      particle.life = particle.layer === 2 ? 20 + Math.random() * 8
        : particle.layer === 1 ? 13 + Math.random() * 5 : (impact ? 8 : 6) + Math.random() * 3;
      particle.size = size * (6 + Math.random() * 9.6) * (impact ? 1.5 : 1);
    }
  }

  function updateDust(delta) {
    for (let segment = 0; segment <= segmentCount; segment += 1) {
      const delay = segment === 0 ? 0 : (segment + 1) * segmentDelay;
      sampleLeap(cycleTime - delay, breachPoint);
      sampleLeap(cycleTime - delta - delay, previousBreachPoint);
      const height = breachPoint.y - terrainHeight(breachPoint.x, breachPoint.z);
      const earlierHeight = previousBreachPoint.y - terrainHeight(previousBreachPoint.x, previousBreachPoint.z);
      // Emit at the outer surface's first contact, rather than waiting for its center.
      const fraction = Math.max(0, segment - 1) / (segmentCount - 1);
      const contactRadius = segment === 0 ? size * 3.4
        : size * 2.7 * (1 - fraction ** 2 * 0.88);
      const emerging = height > earlierHeight
        && earlierHeight + contactRadius < 0 && height + contactRadius >= 0;
      const impact = height < earlierHeight
        && earlierHeight - contactRadius > 0 && height - contactRadius <= 0;
      if (emerging || impact) {
        // Both breaking out and landing throw up the same dense, lingering cloud.
        emitDust(breachPoint, segment === 0 ? 300 : 7, true);
      }
    }
    updateSand(delta);
    let activeCount = 0;
    for (let i = 0; i < dustCount; i += 1) {
      const particle = dustParticles[i];
      particle.age += delta;
      if (particle.age >= particle.life) {
        continue;
      }
      particle.velocity.multiplyScalar(Math.exp(-delta * (particle.layer === 0 ? 0.7 : 0.5)));
      particle.velocity.y += delta * (particle.layer === 2 ? 0.08 : particle.layer === 0 ? -1.5 : -0.25);
      // Gentle wind and turbulence carry suspended dust away from the impact.
      const wind = particle.impact ? THREE.MathUtils.lerp(0.25, 1, Math.min(1, particle.age / 6)) : 1;
      particle.velocity.x += delta * wind * (0.65 + Math.sin(particle.position.z * 0.06 + time * 0.6) * 0.4);
      particle.velocity.z += delta * wind * (0.2 + Math.cos(particle.position.x * 0.06 - time * 0.5) * 0.35);
      particle.position.addScaledVector(particle.velocity, delta);
      particle.groundCheck -= delta;
      if (particle.groundCheck <= 0 && particle.position.y < particle.ground + 12) {
        particle.ground = terrainHeight(particle.position.x, particle.position.z) + 0.3;
        particle.groundCheck = 0.3;
      }
      if (particle.position.y <= particle.ground) {
        particle.position.y = particle.ground;
        particle.velocity.y = Math.max(0, particle.velocity.y);
        // Heavy dust settles and loses momentum instead of sliding forever.
        if (particle.layer === 0) particle.velocity.multiplyScalar(Math.exp(-delta * 2));
      }
      const renderIndex = activeCount++;
      dustPositions[renderIndex * 3] = particle.position.x - worm.position.x;
      dustPositions[renderIndex * 3 + 1] = particle.position.y - worm.position.y;
      dustPositions[renderIndex * 3 + 2] = particle.position.z - worm.position.z;
      const life = particle.age / particle.life;
      const expansion = 1 + (1 - Math.exp(-particle.age * (particle.layer === 0 ? 0.7 : 0.45))) * 3;
      const thinning = 1 / Math.pow(expansion, particle.layer === 2 ? 0.15 : 0.08);
      dustOpacity[renderIndex] = THREE.MathUtils.smoothstep(particle.age, 0, 0.22) * Math.pow(1 - life, 1.25) * thinning * (particle.layer === 2 ? 0.75 : 1) * (particle.impact ? 1 : 0.65);
      // Deposited heavy dust disperses, while fine suspended dust keeps its long lifetime.
      if (particle.layer === 0 && particle.position.y < particle.ground + 0.5) {
        dustOpacity[renderIndex] *= 1 - THREE.MathUtils.smoothstep(particle.age, 2, 5) * 0.8;
      }
      dustSizes[renderIndex] = particle.size * expansion;
      dustHeights[renderIndex] = particle.position.y - particle.ground;
      dustStyles[renderIndex * 3] = particle.seed;
      dustStyles[renderIndex * 3 + 1] = particle.layer;
      dustStyles[renderIndex * 3 + 2] = particle.age;
    }
    dustGeometry.setDrawRange(0, activeCount);
    for (const attribute of Object.values(dustGeometry.attributes)) {
      attribute.clearUpdateRanges();
      if (activeCount > 0) {
        attribute.addUpdateRange(0, activeCount * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
  }

  let time = 0;
  let cycleTime = 0;
  const leapDuration = 6;
  const cycleDuration = leapDuration + (segmentCount + 1) * segmentDelay + 0.7;
  const launch = new THREE.Vector3();
  const launchAnchor = new THREE.Vector3();
  const landing = new THREE.Vector3();
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  const routeSide = new THREE.Vector3(1, 0, 0);
  const poseSide = new THREE.Vector3(), poseUp = new THREE.Vector3();
  const poseBasis = new THREE.Matrix4();
  const skinCenter = new THREE.Vector3(), skinVertex = new THREE.Vector3();
  const skinOrientation = new THREE.Quaternion();
  const previousPlayer = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const measuredVelocity = new THREE.Vector3();
  let huntedPrey = null, selectPreyPending = true;
  const preyVelocity = new THREE.Vector3();
  const preyMouthOffset = new THREE.Vector3();
  const preyMouthInverse = new THREE.Quaternion();

  // Aim for the descending ground crossing, when the mouth can reach the explorer.
  const strikeProgress = (1 + Math.sqrt(1 - 25 / 64)) / 2;
  const strikeTime = leapDuration * strikeProgress;

  function clearLeapCorridor(offsetX,offsetZ) {
    const margin=size*6+24;
    for(const bounds of buildings) {
      let entry=0,exit=1;
      for(const [axis,offset] of [['x',offsetX],['z',offsetZ]]) {
        const start=launch[axis]+offset,travel=landing[axis]-launch[axis];
        const minimum=bounds.min[axis]-margin,maximum=bounds.max[axis]+margin;
        if(Math.abs(travel)<0.00001) {
          if(start<minimum||start>maximum){entry=2;break;}
        } else {
          const a=(minimum-start)/travel,b=(maximum-start)/travel;
          entry=Math.max(entry,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
        }
      }
      if(entry<=exit)return false;
    }
    return true;
  }

  function routeAroundBuildings() {
    if(clearLeapCorridor(0,0))return;
    // Choose a nearby clear parallel route while the entire worm is underground.
    // Never reshape the rising arc into a forced dive beside a foundation.
    const margin=size*6+24.5,xOffsets=[0],zOffsets=[0];
    for(const bounds of buildings) {
      for(const [axis,offsets] of [['x',xOffsets],['z',zOffsets]]) {
        offsets.push(bounds.min[axis]-margin-Math.max(launch[axis],landing[axis]),
          bounds.max[axis]+margin-Math.min(launch[axis],landing[axis]));
      }
    }
    let bestX=0,bestZ=0,bestDistance=Infinity;
    for(const x of xOffsets)for(const z of zOffsets) {
      const distance=x*x+z*z;
      if(distance>=bestDistance||!clearLeapCorridor(x,z))continue;
      bestX=x;bestZ=z;bestDistance=distance;
    }
    launch.x+=bestX;launch.z+=bestZ;landing.x+=bestX;landing.z+=bestZ;
  }

  function aimLanding(player, yaw, remainingTime, targetVelocity = velocity) {
    launch.copy(launchAnchor);
    const dx = player.x + targetVelocity.x * remainingTime - launch.x;
    const dz = player.z + targetVelocity.z * remainingTime - launch.z;
    const distance = Math.hypot(dx, dz);
    direction.set(distance > 0.01 ? dx / distance : Math.sin(yaw), 0,
      distance > 0.01 ? dz / distance : Math.cos(yaw));
    landing.copy(launch).addScaledVector(direction, THREE.MathUtils.clamp(distance / strikeProgress, 1, 260));
    routeAroundBuildings();
    routeSide.set(direction.z, 0, -direction.x);
  }

  function planLeap(player, yaw, targetVelocity = velocity) {
    launchAnchor.copy(worm.position);
    aimLanding(player, yaw, strikeTime, targetVelocity);
  }

  function selectPrey(player, sheltered, preyTargets) {
    huntedPrey = null;
    let closest = sheltered ? 260 : Math.hypot(player.x - worm.position.x, player.z - worm.position.z) * 0.9;
    for (const prey of preyTargets) {
      if (!prey.alive || !canEmerge(prey.position) || Math.hypot(prey.position.x - player.x, prey.position.z - player.z) > 220) continue;
      const safeAtBuilding = buildings.some(bounds => Math.hypot(
        Math.max(bounds.min.x - prey.position.x, 0, prey.position.x - bounds.max.x),
        Math.max(bounds.min.z - prey.position.z, 0, prey.position.z - bounds.max.z)) < size * 6 + 24);
      if (safeAtBuilding) continue;
      const distance = Math.hypot(prey.position.x - worm.position.x, prey.position.z - worm.position.z);
      if (distance < closest) { huntedPrey = prey; closest = distance; }
    }
    selectPreyPending = false;
  }

  function canSwallow(position, radius = 0.7) {
    if (!worm.visible || repelled || !canEmerge(position)) return false;
    preyMouthInverse.copy(head.quaternion).invert();
    preyMouthOffset.copy(position).sub(worm.position).applyQuaternion(preyMouthInverse).divideScalar(size);
    const reach = THREE.MathUtils.clamp(radius, 0.1, 2) / size;
    return Math.hypot(preyMouthOffset.x, preyMouthOffset.y) < 2.45 + reach
      && preyMouthOffset.z > -1.9 - reach && preyMouthOffset.z < 1.2 + reach;
  }

  function getMouthPosition(target) {
    return target.set(0, 0, -size * 0.8).applyQuaternion(head.quaternion).add(worm.position);
  }

  function sampleLeap(seconds, target) {
    // Continue the route underground before entry and after exit. Clamping
    // time stacks the delayed tail segments and gives them a zero tangent.
    const progress = seconds / leapDuration;
    const arcProgress = THREE.MathUtils.clamp(progress, 0, 1);
    const drive = 0.34 * arcProgress * (1 - arcProgress) * (arcProgress - strikeProgress);
    target.lerpVectors(launch, landing, progress + drive);
    const swing = Math.sin(arcProgress * Math.PI) * Math.sin(arcProgress * Math.PI * 2 + 0.2)
      * (1 - THREE.MathUtils.smoothstep(arcProgress, 0.62, strikeProgress));
    target.addScaledVector(routeSide, swing * 3.1);
    const terrain = terrainHeight(target.x, target.z);
    target.y = terrain - 24 + 64 * 4 * progress * (1 - progress);
    // Use the same continuous underground route for the head and every segment.
    // Clearance includes the mouth, horns, spines and the enlarged weak points.
    for (const bounds of buildings) {
      const distance = Math.hypot(
        Math.max(bounds.min.x - target.x, 0, target.x - bounds.max.x),
        Math.max(bounds.min.z - target.z, 0, target.z - bounds.max.z));
      if (distance >= size * 6 + 22) continue;
      const influence = THREE.MathUtils.smoothstep(distance, size * 6, size * 6 + 22);
      const ground = Math.min(terrain, bounds.min.y);
      const ceiling = THREE.MathUtils.lerp(ground - size * 7, ground + 40, influence);
      // A smooth minimum keeps the whole worm below the clearance ceiling
      // without an abrupt change of slope at the building's approach.
      const difference = target.y - ceiling;
      target.y = (target.y + ceiling - Math.sqrt(difference * difference + 1.44)) * 0.5;
    }
    if (repelled) target.y -= THREE.MathUtils.smoothstep(retreatTime, 0, 3) * 110;
    return target;
  }

  function orientAt(seconds) {
    sampleLeap(seconds + 0.01, tangent);
    sampleLeap(seconds - 0.01, point);
    tangent.sub(point).normalize();
    poseUp.crossVectors(tangent, routeSide).normalize();
    poseSide.crossVectors(poseUp, tangent);
    dummy.quaternion.setFromRotationMatrix(poseBasis.makeBasis(poseSide, poseUp, tangent));
    // Torsion travels down the body along the same route as the head.
    const lift = Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp(seconds / leapDuration, 0, 1)));
    dummy.rotateZ(lift * (0.16 * Math.sin(seconds * 2.15) + 0.06 * Math.sin(seconds * 4.7)));
  }

  function positionWeakPoint() {
    body.getMatrixAt(weakPointStage === 0 ? 10 : 38, dummy.matrix);
    dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
    weakPoint.position.set(0, dummy.scale.x * 0.94 + size * 0.55, 0)
      .applyQuaternion(dummy.quaternion).add(dummy.position);
    weakPoint.quaternion.copy(dummy.quaternion);
    const pulse = (Math.sin(time * 4.5) + 1) * 0.5;
    weakPointRing.scale.setScalar(0.9 + pulse * 0.35);
    weakPointRing.material.opacity = 0.45 + pulse * 0.45;
    updateWeakPointGlow();
  }

  function restoreWeakPointProgress(progress) {
    if (!active || !progress || ![0, 1].includes(progress.stage)
      || !Number.isInteger(progress.hits) || progress.hits < 0
      || progress.hits >= 1) return false;
    weakPointStage = progress.stage;
    weakPointHits = progress.hits;
    lastWeakPointHit = -Infinity;
    positionWeakPoint();
    return true;
  }

  function pose() {
    sampleLeap(cycleTime, worm.position);
    orientAt(cycleTime);
    joints[0].center.set(0, 0, -0.43 * size).applyQuaternion(dummy.quaternion);
    joints[0].orientation.copy(dummy.quaternion);
    joints[0].radius = size * 2.49;
    for (let i = 0; i < segmentCount; i += 1) {
      const fraction = i / (segmentCount - 1);
      const muscle = time * 4.4 - i * 0.21;
      const contraction = 1 + Math.sin(muscle) * 0.042 + Math.sin(muscle * 0.51 + fraction * 9) * 0.022;
      const radius = size * 2.7 * (1 - Math.pow(fraction, 2) * 0.88) * contraction;
      const seconds = cycleTime - (i + 2) * segmentDelay;
      sampleLeap(seconds, dummy.position).sub(worm.position);
      orientAt(seconds);
      dummy.scale.set(radius, radius * 0.94, size * 1.12);
      dummy.updateMatrix();
      body.setMatrixAt(i, dummy.matrix);
      const joint = joints[i + 1];
      joint.center.copy(dummy.position);
      joint.orientation.copy(dummy.quaternion);
      joint.radius = radius * (1 - 0.87 * THREE.MathUtils.smoothstep(fraction, 0.94, 1));
      for (let row = 0; row < 3; row += 1) {
        const angle = (row - 1) * 0.82 + Math.sin(i * 2.31 + row) * 0.18;
        dummy.position.set(Math.sin(angle) * joint.radius, Math.cos(angle) * joint.radius * 0.91, 0)
          .applyQuaternion(joint.orientation).add(joint.center);
        dummy.quaternion.copy(joint.orientation);
        dummy.rotateZ(-angle);
        dummy.rotateX(-0.26 + Math.sin(i * 0.89 + row * 3) * 0.37 + Math.sin(muscle) * 0.08);
        dummy.scale.setScalar(size * (0.28 + (1 - fraction) * (0.38 + 0.42 * Math.abs(Math.cos(i * 0.86 + row)))));
        dummy.updateMatrix();
        spines.setMatrixAt(i * 3 + row, dummy.matrix);
      }
    }
    deformTorso();
    positionWeakPoint();
    for (const mesh of [body, spines]) {
      mesh.instanceMatrix.needsUpdate = true;
      // Raycasts must follow the moving instances instead of a cached old bound.
      mesh.computeBoundingSphere();
    }
    skinGeometry.boundingSphere ??= new THREE.Sphere();
    skinGeometry.boundingSphere.copy(body.boundingSphere).radius += size * 2;
    head.position.set(0, 0, 0);
    orientAt(cycleTime);
    head.quaternion.copy(dummy.quaternion);
    mouthAxis.copy(forward).applyQuaternion(head.quaternion);
    const surge = THREE.MathUtils.smoothstep(cycleTime, 0.29, 1.4);
    const bite = THREE.MathUtils.smoothstep(cycleTime, strikeTime - 0.23, strikeTime + 0.24);
    const gape = (repelled ? 0.36 : surge * (1 - bite)) * (0.95 + Math.sin(time * 5.4) * 0.051);
    for (let i = 0; i < jaws.length; i++) {
      const jaw = jaws[i];
      const lag = Math.sin(i * 2.12) * 0.094;
      const effort = THREE.MathUtils.smoothstep(cycleTime + lag, 0.24, 1.28)
        * (1 - THREE.MathUtils.smoothstep(cycleTime + lag, strikeTime - 0.22, strikeTime + 0.18));
      const spread = repelled ? gape : effort * (0.9 + Math.sin(time * 4.5 + i) * 0.07);
      jaw.rotation.x = 0.28 - spread * 0.73 + Math.sin(time * 9 + i * 2.3) * 0.036 * gape;
      jaw.rotation.y = Math.sin(time * 4 + i * 2.1) * 0.049 * gape;
      jaw.position.z = -0.43 + spread * 0.13;
    }
    throatLining.morphTargetInfluences[0] = (1 - gape) * 0.62 + (0.5 + Math.sin(time * 5.4 - 0.8) * 0.5) * 0.24 * gape;
    throatLining.scale.z = 1 + gape * Math.sin(time * 5.4 - 1.8) * 0.045;
  }

  function deformTorso() {
    for (let row = 0; row <= skinRows; row++) {
      const a = joints[Math.floor(row / 2)], b = joints[Math.ceil(row / 2)];
      skinCenter.copy(a.center).lerp(b.center, 0.5);
      skinOrientation.copy(a.orientation).slerp(b.orientation, 0.5);
      const radius = (a.radius + b.radius) * 0.5;
      for (let col = 0; col <= skinSides; col++) {
        const i = row * skinColumns + col;
        skinVertex.set(skinProfiles[i * 2] * radius, skinProfiles[i * 2 + 1] * radius, 0)
          .applyQuaternion(skinOrientation).add(skinCenter);
        skinPoints.setXYZ(i, skinVertex.x, skinVertex.y, skinVertex.z);
      }
    }
    skinPoints.needsUpdate = true;
    skinGeometry.computeVertexNormals();
    const normals = skinGeometry.attributes.normal;
    for (let row = 0; row <= skinRows; row++) {
      const first = row * skinColumns, last = first + skinSides;
      skinVertex.set(normals.getX(first) + normals.getX(last), normals.getY(first) + normals.getY(last),
        normals.getZ(first) + normals.getZ(last)).normalize();
      normals.setXYZ(first, skinVertex.x, skinVertex.y, skinVertex.z);
      normals.setXYZ(last, skinVertex.x, skinVertex.y, skinVertex.z);
    }
  }

  function awaken(crystals, player, yaw) {
    if (active || crystals < 5) return false;
    reset(player, yaw, true);
    quakeOrigin.copy(worm.position);
    quakeStrength = 0.45;
    return true;
  }

  function reset(player, yaw = Math.PI, startActive = true) {
    active = startActive;
    habitatSuspended = !canEmerge(player);
    worm.visible = active && !habitatSuspended;
    time = 0;
    cycleTime = 0;
    repelled = false;
    retreatTime = 0;
    weakPointHits = 0;
    weakPointStage = 0;
    lastWeakPointHit = -Infinity;
    quakeStrength = 0;
    lastDawnDay = null;
    weakPointRing.visible = true;
    for (const mesh of laserTargets) mesh.visible = true;
    for (const particle of dustParticles) particle.life = 0;
    for (const grain of grains) grain.life = 0;
    sandGeometry.setDrawRange(0, 0);
    dustGeometry.setDrawRange(0, 0);
    dustOpacity.fill(0);
    dustGeometry.attributes.opacity.needsUpdate = true;
    velocity.set(0, 0, 0);
    huntedPrey = null; selectPreyPending = true;
    previousPlayer.copy(player);
    worm.position.set(player.x + Math.sin(yaw) * 50 - Math.cos(yaw) * 10, 0,
      player.z + Math.cos(yaw) * 50 + Math.sin(yaw) * 10);
    worm.rotation.y = 0;
    planLeap(player, yaw);
    pose();
    worm.visible &&= canEmerge(worm.position);
  }

  function update(delta, player, yaw, sheltered = false, preyTargets = [], detectContact = true) {
    if (!active) return null;
    if (!canEmerge(player)) {
      habitatSuspended = true;
      worm.visible = false;
      quakeStrength = 0;
      return null;
    }
    if (habitatSuspended || Math.hypot(player.x - previousPlayer.x, player.z - previousPlayer.z) > 260) {
      habitatSuspended = false;
      cycleTime = 0;
      velocity.set(0, 0, 0);
      previousPlayer.copy(player);
      huntedPrey = null;
      selectPreyPending = true;
      for (const particle of dustParticles) particle.life = 0;
      for (const grain of grains) grain.life = 0;
      worm.position.set(player.x + Math.sin(yaw) * 50 - Math.cos(yaw) * 10, 0,
        player.z + Math.cos(yaw) * 50 + Math.sin(yaw) * 10);
      planLeap(player, yaw);
    }
    quakeStrength *= Math.exp(-delta * 1.7);
    time += delta;
    if (repelled) {
      retreatTime += delta;
      pose();
      worm.visible = canEmerge(worm.position) && retreatTime < 3.2;
      updateDust(delta);
      if (retreatTime >= 3.2) {
        for (const mesh of laserTargets) mesh.visible = false;
        sand.visible = false;
      }
      return null;
    }
    sand.visible = true;
    if (delta > 0) {
      measuredVelocity.set((player.x - previousPlayer.x) / delta, 0, (player.z - previousPlayer.z) / delta);
      measuredVelocity.clampLength(0, 8);
      velocity.lerp(measuredVelocity, 1 - Math.exp(-8 * delta));
    }
    previousPlayer.copy(player);
    if (selectPreyPending) selectPrey(player, sheltered, preyTargets);
    cycleTime += delta;
    while (cycleTime >= cycleDuration) {
      cycleTime -= cycleDuration;
      // The whole body is buried before the next pursuit leap begins.
      worm.position.copy(landing);
      selectPrey(player, sheltered, preyTargets);
      if (huntedPrey) {
        preyVelocity.copy(huntedPrey.velocity).clampLength(0, 8);
        planLeap(huntedPrey.position, huntedPrey.yaw, preyVelocity);
      } else planLeap(player, yaw);
    }
    // Refine the prediction while still underground, then commit to the leap.
    if (cycleTime < 0.35) {
      if (huntedPrey) {
        preyVelocity.copy(huntedPrey.velocity).clampLength(0, 8);
        aimLanding(huntedPrey.position, huntedPrey.yaw, Math.max(0, strikeTime - cycleTime), preyVelocity);
      } else aimLanding(player, yaw, Math.max(0, strikeTime - cycleTime));
    }
    pose();
    worm.visible = canEmerge(worm.position);
    updateDust(delta);
    return detectContact ? contactWithExplorer(player, sheltered) : null;
  }

  function contactWithExplorer(player, sheltered = false) {
    // Keep the worm moving outside without biting or pushing sheltered players.
    if (!worm.visible || repelled || sheltered || !canEmerge(player)) return null;
    // Test the mouth before resolving body contact so a bite always takes priority.
    const localPlayer = new THREE.Vector3().copy(player).sub(worm.position)
      .applyQuaternion(head.quaternion.clone().invert()).divideScalar(size);
    const playerRadius = 0.65 / size;
    if (Math.hypot(localPlayer.x, localPlayer.y) < 2.45 + playerRadius
      && localPlayer.z > -1.9 - playerRadius && localPlayer.z < 1.2 + playerRadius) {
      return 'mouth';
    }
    let contact = null;
    if (Math.hypot(localPlayer.x, localPlayer.y) < 3.4 + playerRadius
      && localPlayer.z > -2.1 - playerRadius && localPlayer.z < 1.3 + playerRadius) {
      contact = 'body';
      const push = new THREE.Vector3(localPlayer.x, localPlayer.y, 0)
        .applyQuaternion(head.quaternion);
      push.y = 0;
      if (push.lengthSq() > 0.0001) player.addScaledVector(push.normalize(), 0.35);
    }
    for (let i = 0; i < segmentCount; i += 1) {
      body.getMatrixAt(i, dummy.matrix);
      dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
      const center = dummy.position.clone().add(worm.position);
      const inverse = dummy.quaternion.clone().invert();
      const offset = new THREE.Vector3();
      let touching = false;
      // Sample the explorer's vertical capsule against the oriented body ellipsoid.
      for (const height of [-0.65, 0, 0.65]) {
        offset.copy(player); offset.y += height;
        offset.sub(center).applyQuaternion(inverse);
        const distance = (offset.x / (dummy.scale.x + 0.5)) ** 2
          + (offset.y / (dummy.scale.y + 0.5)) ** 2
          + (offset.z / (dummy.scale.z + 0.5)) ** 2;
        if (distance < 1) { touching = true; break; }
      }
      if (!touching) continue;
      contact = 'body';
      // Push the explorer to the nearest surface along the contact normal.
      offset.set(offset.x / dummy.scale.x ** 2, offset.y / dummy.scale.y ** 2,
        offset.z / dummy.scale.z ** 2).applyQuaternion(dummy.quaternion);
      offset.y = 0;
      if (offset.lengthSq() < 0.0001) offset.set(1, 0, 0);
      player.addScaledVector(offset.normalize(), 0.35);
    }
    return contact;
  }

  const dustSunTint = new THREE.Color();
  const sandBaseColor = new THREE.Color(0xc39464);
  function setDustLighting(ambient, sunlight) {
    dustMaterial.uniforms.lightTint.value.copy(ambient.color).multiplyScalar(ambient.intensity * 0.32)
      .add(dustSunTint.copy(sunlight.color).multiplyScalar(sunlight.intensity * 0.2));
    sandMaterial.color.copy(sandBaseColor).multiply(dustMaterial.uniforms.lightTint.value);
  }

  function updateDawn(elapsedSeconds, dayLength, player, yaw) {
    const day = Math.floor(Math.max(0, elapsedSeconds) / dayLength);
    const newDawn = lastDawnDay !== null && day > lastDawnDay;
    lastDawnDay = day;
    if (!newDawn || !active || !repelled) return false;
    reset(player, yaw, true);
    lastDawnDay = day;
    quakeOrigin.copy(worm.position);
    quakeStrength = 0.45;
    return true;
  }

  function getGroundShake(player) {
    if (!worm.visible || !canEmerge(player)) return 0;
    const distance = Math.hypot(player.x - quakeOrigin.x, player.z - quakeOrigin.z);
    return quakeStrength * (1 - THREE.MathUtils.smoothstep(distance, 8, 150));
  }

  return { object: worm, reset, update, awaken, hitLaser, repel, setDustLighting, getGroundShake, updateDawn, restoreWeakPointProgress,
    canSwallow, getMouthPosition, contactWithExplorer,
    isPresent: () => worm.visible && !repelled,
    getSoundPhase: () => {
      if (!worm.visible || (repelled && retreatTime >= 3.2)) return 'buried';
      if (repelled || cycleTime >= strikeTime) return 'diving';
      return cycleTime >= leapDuration - strikeTime ? 'emerging' : 'buried';
    },
    getWeakPointProgress: () => ({ stage: weakPointStage, hits: weakPointHits }), isRepelled: () => repelled,
    getLaserTargets: () => worm.visible ? laserTargets.filter(mesh => mesh.visible) : [] };
}
