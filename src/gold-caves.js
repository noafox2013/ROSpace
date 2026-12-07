import * as THREE from 'three';
import { sceneryGridCenters } from './scenery-streaming.js';
import { createNaturalStoneGeometry, createNaturalStoneMaterial, stoneSupportHeight } from './natural-stone.js';

export const GOLD_YIELD = 8;
const cellSize = 720;
const openingLength = 10;
const length = 42;
const entranceHalfWidth = 5;
const chamberRows = 80;
const wallBands = 14;
const explorerFeet = 1;
const explorerHeight = 2.12;

function hash(x, z, seed) {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function crossSection(site, along) {
  const chamber = THREE.MathUtils.smoothstep(along, openingLength, 18);
  const shoulder = THREE.MathUtils.smoothstep(along, 17, 23);
  const end = THREE.MathUtils.smoothstep(along, 33, length);
  return {
    center: site.x + chamber * Math.sin((along - openingLength) * 0.16 + site.seed) * 1.9 + shoulder * Math.sin(along * 0.43) * 0.48,
    halfWidth: entranceHalfWidth + chamber * (1.2 + Math.sin(along * 0.34) * 1.08) - end * 2.6,
  };
}

function createCaveRockMaterial() {
  const material = createNaturalStoneMaterial(new THREE.MeshStandardMaterial({
    color: 0xa58a77, side: THREE.DoubleSide,
  }), 16);
  const compileStone = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    compileStone(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p = stonePosition;
      float beds = p.y * 3.9 + p.x * 0.33 - p.z * 0.22 + stoneFbm(p * 0.47) * 2.3;
      float laminations = 1.0 - smoothstep(0.11, 0.35 + fwidth(beds), abs(sin(beds)));
      float seams = abs(stoneFbm(p * vec3(0.67, 0.24, 0.55)) - 0.48);
      float fracture = (1.0 - smoothstep(0.009, 0.035 + fwidth(seams), seams))
        * smoothstep(0.33, 0.59, stoneFbm(p * 0.83 + 7.1));
      float oxide = smoothstep(0.42, 0.72, stoneFbm(p * vec3(0.36, 0.72, 0.37) + 16.1));
      diffuseColor.rgb *= mix(vec3(0.75, 0.79, 0.81), vec3(1.06, 0.81, 0.62), oxide);
      diffuseColor.rgb *= 1.0 - 0.26 * laminations - 0.29 * fracture;
    `);
  };
  material.customProgramCacheKey = () => 'weathered-cave-beds';
  return material;
}

function createOreMaterial(inWall = false) {
  const material = createNaturalStoneMaterial(new THREE.MeshStandardMaterial({
    color: 0xab9580, side: THREE.DoubleSide, transparent: inWall,
  }), 18);
  if (inWall) {
    material.depthWrite = false;
    material.forceSinglePass = true;
  }
  const compileStone = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    compileStone(shader);
    if (inWall) {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute float veinCoverage;
        varying float veinEdge;
      `).replace('#include <begin_vertex>', `#include <begin_vertex>
        veinEdge = veinCoverage;
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying float veinEdge;
      `);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 ore = stonePosition * 8.0;
      float folds = stoneFbm(ore * 0.81);
      float fault = abs(sin(dot(ore, vec3(0.72, 1.22, -0.51)) + folds * 5.2));
      float quartz = (1.0 - smoothstep(0.14, 0.65, fault)) * smoothstep(0.26, 0.55, folds);
      float flakes = smoothstep(0.36, 0.60, stoneFbm(ore * 3.2 + 31.0));
      float gold = (1.0 - smoothstep(0.045, 0.19 + 0.35 * fwidth(fault), fault)) * flakes;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.51, 0.46, 0.40), quartz * 0.68);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.77, 0.47, 0.12), gold * 0.91);
      ${inWall ? 'diffuseColor.a *= smoothstep(0.0, 0.49, veinEdge + (folds - 0.54) * 0.27);' : ''}
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, 0.92, gold);
      roughnessFactor = mix(roughnessFactor, 0.29 + 0.19 * folds, gold);
    `);
  };
  material.customProgramCacheKey = () => inWall ? 'wall-quartz-and-native-gold' : 'quartz-and-native-gold';
  return material;
}

export function createGoldCaves(world, terrainHeight, surfaceHeight, canPlace = () => true, terrainSurface = null) {
  const root = new THREE.Group();
  root.name = 'gold-caves';
  world.add(root);
  const cachedSites = new Map();
  const active = new Map();
  const depleted = new Set();
  const limestone = createCaveRockMaterial();
  const rubbleGeometries = [62, 74, 81, 92].map(seed => createNaturalStoneGeometry(seed, 0.94, true));
  const rubbleMaterial = createNaturalStoneMaterial(new THREE.MeshStandardMaterial({
    color: 0x736154, roughness: 0.96,
  }), 21);
  const beamGeometry = new THREE.BoxGeometry(1, 1, 1);
  const timber = createNaturalStoneMaterial(new THREE.MeshStandardMaterial({ color: 0x514033, roughness: 0.94 }), 26);
  const iron = createNaturalStoneMaterial(new THREE.MeshStandardMaterial({
    color: 0x645752,
  }), 34);
  timber.vertexColors = iron.vertexColors = false;
  iron.metalness = 0.52;
  const ore = createOreMaterial();
  const wallOre = createOreMaterial(true);
  const quartz = createNaturalStoneGeometry(29, 0.79);
  const flake = new THREE.IcosahedronGeometry(1, 0);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd99a34, metalness: 0.83, roughness: 0.36 });
  let centersKey = '';
  let deposits = [], surfaces = [];

  function siteInCell(cx, cz) {
    const id = `${cx},${cz}`;
    if (cachedSites.has(id)) return cachedSites.get(id);
    const first = cx === 0 && cz === 0;
    const snap = v => Math.round(v / 2.5) * 2.5;
    const x = first ? 247.5 : snap(cx * cellSize + (hash(cx, cz, 3) - 0.5) * 330);
    const z = first ? -80 : snap(cz * cellSize + (hash(cx, cz, 4) - 0.5) * 330);
    const site = (first || hash(cx, cz, 1) < 0.23) && canPlace(x, z + length / 2)
      ? { id, x, z, seed: hash(cx, cz, 9) * 99 } : null;
    if (cachedSites.size >= 256) cachedSites.delete(cachedSites.keys().next().value);
    cachedSites.set(id, site);
    return site;
  }

  function sitesInBounds(minX, minZ, maxX, maxZ) {
    const result = [];
    for (let cz = Math.round(minZ / cellSize); cz <= Math.round(maxZ / cellSize); cz++) {
      for (let cx = Math.round(minX / cellSize); cx <= Math.round(maxX / cellSize); cx++) {
        const site = siteInCell(cx, cz);
        if (site && site.x + 10 >= minX && site.x - 10 <= maxX && site.z + length >= minZ && site.z <= maxZ) result.push(site);
      }
    }
    return result;
  }

  function siteAt(x, z) {
    const site = siteInCell(Math.round(x / cellSize), Math.round(z / cellSize));
    if (!site || z < site.z || z > site.z + length || Math.abs(x - site.x) > 10) return null;
    const section = crossSection(site, z - site.z);
    return Math.abs(x - section.center) <= section.halfWidth ? site : null;
  }

  function floor(site, x, z) {
    const along = z - site.z;
    const ramp = THREE.MathUtils.smoothstep(along, 0, 3.5);
    const center = site.x + Math.sin(along * 0.53 + site.seed) * 0.53;
    const shoulder = 0.47 + Math.sin(along * 0.85 + site.seed) * 0.09
      + Math.sign(x - center) * Math.sin(along * 0.47 + site.seed * 0.6) * 0.078;
    const edge = Math.abs((x - center) / (entranceHalfWidth - Math.sign(x - center) * (center - site.x)));
    const cut = 1 - THREE.MathUtils.smoothstep(edge, shoulder, 1);
    const excavation = THREE.MathUtils.lerp(cut, 1, THREE.MathUtils.smoothstep(along, openingLength, 15));
    const depth = Math.min(8.8, along * 0.6) * (0.4 + ramp * 0.6) + THREE.MathUtils.smoothstep(along, 16, 34) * 1.4;
    const gravel = ramp * (Math.sin(along * 0.8 + x * 0.79) * 0.13 + Math.sin(x * 2.1 - along * 1.3) * 0.07);
    const ledges = cut * (1 - cut) * Math.sin(along * 2.2 + edge * 12 + site.seed) * 0.64
      * (1 - THREE.MathUtils.smoothstep(along, openingLength, 15));
    return surfaceHeight(x, z) - (depth - gravel - ledges) * excavation;
  }

  function portalStart(site, x) {
    const across = THREE.MathUtils.clamp((x - site.x) / entranceHalfWidth, -1, 1);
    const overhang = 1.42 + Math.sin(across * 4.3 + site.seed) * 0.48 + Math.sin(across * 8.6 - 0.8) * 0.32;
    return openingLength - (1 - across * across) * overhang;
  }

  function ceiling(site, x, z) {
    const along = z - site.z;
    const { center, halfWidth } = crossSection(site, along);
    const across = (x - center) / halfWidth;
    const arch = Math.abs(across + Math.sin(along * 0.48 + site.seed) * 0.13);
    const shelf = Math.sin(along * 1.44 + across * 5.6) * 0.21 + Math.sin(along * 0.69 - across * 9) * 0.26;
    const throat = 1 - THREE.MathUtils.smoothstep(along, openingLength, 15.5);
    return surfaceHeight(x, z) - 0.92 - arch * arch * 2.1 - throat * (0.43 + arch * 0.98) + shelf;
  }

  function wallProfile(site, along, section, side, rise) {
    const z = site.z + along;
    const x = section.center + side * section.halfWidth;
    const seam = THREE.MathUtils.smoothstep(Math.min(along - openingLength, length - along), 0, 2);
    const strata = Math.sin(rise * 15 + along * 0.75 + site.seed) + Math.sin(along * 1.8 - rise * 12);
    const pocket = (0.47 + strata * 0.17) * Math.sin(rise * Math.PI) * seam;
    return [x + side * pocket, THREE.MathUtils.lerp(floor(site, x, z), ceiling(site, x, z), rise), z];
  }

  function wallSurfacePoint(site, along, side, rise) {
    const spacing = (length - openingLength) / chamberRows;
    const row = (along - openingLength) / spacing;
    const band = rise * wallBands;
    const s = openingLength + Math.floor(row) * spacing;
    const t = Math.floor(band) / wallBands;
    const low = crossSection(site, s), high = crossSection(site, s + spacing);
    const u = row - Math.floor(row), v = band - Math.floor(band);
    const b = wallProfile(site, s + spacing, high, side, t);
    const c = wallProfile(site, s, low, side, t + 1 / wallBands);
    const forward = u + v <= 1;
    const a = forward
      ? wallProfile(site, s, low, side, t)
      : wallProfile(site, s + spacing, high, side, t + 1 / wallBands);
    // Use the same diagonal as the visible wall so the ore follows its facets.
    const wa = Math.abs(1 - u - v), wb = forward ? u : 1 - v, wc = forward ? v : 1 - u;
    return [a[0] * wa + b[0] * wb + c[0] * wc, a[1] * wa + b[1] * wb + c[1] * wc, site.z + along];
  }

  function isBelowSurface(position, site = siteAt(position.x, position.z)) {
    return Boolean(site && position.y - explorerFeet < surfaceHeight(position.x, position.z) - 0.36);
  }

  function groundForExplorer(x, z, previous = null) {
    const site = siteAt(x, z);
    if (site && (z - site.z < portalStart(site, x) || (previous && isBelowSurface(previous, siteAt(previous.x, previous.z))))) {
      return floor(site, x, z);
    }
    return terrainHeight(x, z);
  }

  function constrain(position, previous, flightHeight) {
    const oldSite = siteAt(previous.x, previous.z);
    if (oldSite && isBelowSurface(previous, oldSite) && position.z >= oldSite.z) {
      const along = THREE.MathUtils.clamp(position.z - oldSite.z, 0, length - 1.15);
      position.z = oldSite.z + along;
      const { center, halfWidth } = crossSection(oldSite, along);
      position.x = THREE.MathUtils.clamp(position.x, center - halfWidth + 0.43, center + halfWidth - 0.43);
    }
    const site = siteAt(position.x, position.z);
    if (site && position.z - site.z >= portalStart(site, position.x) && oldSite && isBelowSurface(previous, oldSite)) {
      const { center } = crossSection(site, position.z - site.z);
      const clearance = x => ceiling(site, x, position.z) - floor(site, x, position.z);
      if (clearance(position.x) < explorerHeight + 0.16) {
        let outer = position.x, inner = center;
        for (let i = 0; i < 8; i++) {
          const middle = (outer + inner) / 2;
          if (clearance(middle) < explorerHeight + 0.16) outer = middle;
          else inner = middle;
        }
        position.x = inner;
      }
      const limit = ceiling(site, position.x, position.z) - floor(site, position.x, position.z) - explorerHeight;
      return Math.min(flightHeight, Math.max(0, limit));
    }
    return flightHeight;
  }

  function meshChamber(site, ramp = false) {
    const vertices = [], colors = [], indices = [], iceCoverage = [];
    const color = new THREE.Color();
    const bedrock = new THREE.Color(0x795d4c);
    const addSurface = (from, to, rows, widthSegments, vertex) => {
      const offset = vertices.length / 3;
      for (let row = 0; row <= rows; row++) {
        const along = THREE.MathUtils.lerp(from, to, row / rows);
        const section = crossSection(site, along);
        for (let col = 0; col <= widthSegments; col++) {
          const [x, y, z] = vertex(along, section, col / widthSegments);
          vertices.push(x - site.x, y, z - site.z);
          if (ramp && terrainSurface) {
            const height = surfaceHeight(x, z);
            const ice = terrainSurface.appearance(color, x, z, height);
            const exposed = THREE.MathUtils.smoothstep(height - y, 0.08, 3.7);
            const grit = Math.sin(x * 2.6 - z * 1.4) * 0.054 + Math.sin(x * 0.57 + z * 1.32) * 0.075;
            color.lerp(bedrock, exposed * 0.82).multiplyScalar(1 + grit * exposed);
            iceCoverage.push(ice * (1 - exposed * 0.93));
          } else {
            const layers = Math.sin(y * 3.25 + x * 0.3 + Math.sin(z * 0.67) * 1.1);
            const shade = THREE.MathUtils.smoothstep(z - site.z, 9, 31) * 0.22;
            const tone = 0.73 - shade + layers * 0.10 + hash(x, z, site.seed + col) * 0.10;
            color.setRGB(tone, tone * 0.93, tone * 0.88);
          }
          colors.push(color.r, color.g, color.b);
          if (row === rows || col === widthSegments) continue;
          const a = offset + row * (widthSegments + 1) + col;
          const b = a + widthSegments + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    };
    const across = (section, t) => section.center + (2 * t - 1) * section.halfWidth;
    const openingRows = 40, crossSegments = 40;
    const portalSection = crossSection(site, openingLength);
    const overhang = vertex => {
      addSurface(0, 1, 8, crossSegments, (t, _section, u) => {
        const x = across(portalSection, u);
        const z = site.z + THREE.MathUtils.lerp(portalStart(site, x), openingLength, t);
        return [x, vertex(site, x, z), z];
      });
    };
    if (ramp) {
      addSurface(0, openingLength, openingRows, crossSegments, (s, section, t) => {
        const x = across(section, t), z = site.z + s;
        return [x, floor(site, x, z), z];
      });
      overhang((_site, x, z) => surfaceHeight(x, z));
    } else {
      addSurface(openingLength, length, chamberRows, crossSegments, (s, section, t) => {
        const x = across(section, t), z = site.z + s;
        return [x, floor(site, x, z), z];
      });
      for (const side of [-1, 1]) {
        addSurface(openingLength, length, chamberRows, wallBands, (s, section, t) => wallProfile(site, s, section, side, t));
      }
      addSurface(openingLength, length, chamberRows, crossSegments, (s, section, t) => {
        const x = across(section, t), z = site.z + s;
        return [x, ceiling(site, x, z), z];
      });
      overhang(ceiling);
      // The face meets the undisturbed surface at the cut while the inner arch has broken ledges.
      addSurface(0, 1, crossSegments, 10, (u, _section, rise) => {
        const x = across(portalSection, u), z = site.z + portalStart(site, x);
        const edge = Math.sin(u * Math.PI);
        const ledge = Math.sin(rise * Math.PI) * edge *
          (0.48 + Math.sin(x * 1.72 + rise * 10 + site.seed) * 0.25 + Math.sin(x * 4.35 + rise * 6) * 0.11);
        return [x, THREE.MathUtils.lerp(ceiling(site, x, z), surfaceHeight(x, z), rise), z - ledge];
      });
      addSurface(0, 1, crossSegments, 10, (u, _section, rise) => {
        const section = crossSection(site, length);
        const x = across(section, u), z = site.z + length;
        const bulge = Math.sin(u * Math.PI) * Math.sin(rise * Math.PI) * (0.55 + Math.sin(x * 2.4) * 0.25);
        return [x, THREE.MathUtils.lerp(floor(site, x, z), ceiling(site, x, z), rise), z - bulge];
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (iceCoverage.length) geometry.setAttribute('iceCoverage', new THREE.Float32BufferAttribute(iceCoverage, 1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const shell = new THREE.Mesh(geometry, (ramp && terrainSurface?.material) || limestone);
    shell.name = ramp ? 'cave-ramp' : 'cave-rock';
    shell.position.set(site.x, 0, site.z);
    if (ramp) shell.renderOrder = -1;
    shell.castShadow = !ramp;
    shell.receiveShadow = true;
    return shell;
  }

  function addMineDetails(shell, site) {
    const put = (mesh, x, y, z) => {
      mesh.position.set(x - site.x, y, z - site.z);
      mesh.receiveShadow = true;
      shell.add(mesh);
      return mesh;
    };
    for (const [cluster, [along, side]] of [[3.8, -1], [7.5, 1], [13.2, -1], [21.5, 1], [31, -1], [39.1, 1]].entries()) {
      for (let i = 0; i < 7; i++) {
        const s = along + (hash(i, cluster, site.seed) - 0.5) * 2.1;
        const section = crossSection(site, s), z = site.z + s;
        const x = section.center + side * (section.halfWidth - 0.84 - hash(cluster, i, 5) * 1.12);
        const geometry = rubbleGeometries[(cluster + i) % rubbleGeometries.length];
        const stone = put(new THREE.Mesh(geometry, rubbleMaterial), x, 0, z);
        const size = i === 0 ? 0.56 : 0.075 + hash(i, cluster, 16) * 0.22;
        stone.scale.set(size * 1.22, size * 0.64, size);
        stone.rotation.set(i * 0.47, i * 1.71 * side, i * 0.21);
        stone.updateMatrix();
        stone.position.y = floor(site, x, z) + stoneSupportHeight(geometry, stone.matrix) - size * 0.29;
        stone.castShadow = i === 0;
      }
    }
    for (const along of [15.8, 27.8]) {
      const { center, halfWidth } = crossSection(site, along);
      const z = site.z + along, span = halfWidth - 1.33;
      const left = center - span, right = center + span;
      const top = Math.min(ceiling(site, left, z), ceiling(site, right, z)) - 0.25;
      for (const x of [left, right]) {
        const base = floor(site, x, z);
        const post = put(new THREE.Mesh(beamGeometry, timber), x, (base + top) / 2, z);
        post.scale.set(0.32, top - base, 0.31);
        post.rotation.y = 0.12;
        post.castShadow = true;
        const direction = Math.sign(center - x);
        const brace = put(new THREE.Mesh(beamGeometry, timber), x + direction * 0.48, top - 0.67, z);
        brace.scale.set(0.19, 1.74, 0.21);
        brace.rotation.z = -direction * 0.61;
        brace.castShadow = true;
      }
      const cap = put(new THREE.Mesh(beamGeometry, timber), center, top, z);
      cap.scale.set(span * 2 + 0.5, 0.36, 0.37);
      cap.castShadow = true;
    }
    const railPath = (along, side = 0) => {
      const x = crossSection(site, along).center + 1.65 + side * 0.47, z = site.z + along;
      return new THREE.Vector3(x, floor(site, x, z) + 0.12, z);
    };
    for (let along = 17; along <= 33; along += 2) {
      const sleeper = railPath(along);
      put(new THREE.Mesh(beamGeometry, timber), sleeper.x, sleeper.y - 0.085, sleeper.z).scale.set(1.5, 0.13, 0.23);
      if (along === 33) continue;
      for (const side of [-1, 1]) {
        const a = railPath(along, side), b = railPath(along + 2, side);
        const center = a.clone().lerp(b, 0.5);
        const rail = put(new THREE.Mesh(beamGeometry, iron), center.x, center.y, center.z);
        rail.lookAt(b);
        rail.scale.set(0.09, 0.15, a.distanceTo(b) + 0.015);
      }
    }
  }

  function makeDeposit(id) {
    const deposit = new THREE.Group();
    deposit.name = 'gold-bearing-quartz';
    deposit.userData = { goldId: id, hitRadius: 0.85 };
    const host = new THREE.Mesh(quartz, ore);
    host.scale.set(1.15, 1.05, 0.89);
    host.castShadow = host.receiveShadow = true;
    deposit.add(host);
    for (let i = 0; i < 13; i++) {
      const chip = new THREE.Mesh(flake, gold);
      const rise = (i / 12 - 0.5) * 1.14;
      chip.position.set(rise * 0.52, rise, 0.57 - Math.abs(rise) * 0.35);
      chip.scale.set(0.055 + hash(i, 0, 9) * 0.09, 0.03 + hash(i, 3, 2) * 0.055, 0.04);
      chip.rotation.set(i * 0.79, i * 0.46, i * 1.1);
      deposit.add(chip);
    }
    return deposit;
  }

  function makeVein(site, along, side, index) {
    const rise = 0.29;
    const section = crossSection(site, along);
    const [, y, z] = wallSurfacePoint(site, along, side, rise);
    const origin = new THREE.Vector3(section.center + side * (section.halfWidth - 0.24), y, z);
    const vertices = [], colors = [], coverage = [], faces = [];
    const steps = 28, bands = 8;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps * 2 - 1;
      const s = along + u * (1.82 + index * 0.19);
      const middle = rise + u * (side * 0.13) + Math.sin(u * 7 + index) * 0.04 - Math.sin(index) * 0.04;
      const taper = Math.max(0.02, Math.pow(1 - Math.abs(u), 0.58));
      for (let j = 0; j <= bands; j++) {
        const v = j / bands * 2 - 1;
        const edge = Math.sin(i * 1.12 + j * 1.41 + site.seed);
        const width = (0.066 + 0.024 * edge + 0.024 * Math.sin(i * 0.78)) * taper;
        const [px, py, pz] = wallSurfacePoint(site, s, side, middle + v * width);
        const relief = 0.017 + (1 - v * v) * taper * (0.032 + edge * 0.009);
        vertices.push(px - side * relief - origin.x, py - origin.y, pz - origin.z);
        const tone = 0.63 + taper * (1 - Math.abs(v)) * 0.32 + edge * 0.046;
        colors.push(tone, tone * 0.96, tone * 0.90);
        coverage.push(Math.max(0, 1 - Math.abs(v)) * taper);
        if (i < steps && j < bands) {
          const a = i * (bands + 1) + j;
          const b = a + bands + 1;
          faces.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('veinCoverage', new THREE.Float32BufferAttribute(coverage, 1));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const vein = new THREE.Mesh(geometry, wallOre);
    vein.name = 'gold-bearing-quartz';
    vein.userData = { goldId: `${site.id}:${index}`, hitRadius: 0.85 };
    vein.position.copy(origin);
    vein.receiveShadow = true;
    return vein;
  }

  function update(primary, partner) {
    const centers = sceneryGridCenters(primary, partner, cellSize);
    const key = String(centers);
    if (key === centersKey) return;
    centersKey = key;
    const wanted = new Set();
    for (const [cx, cz] of centers) for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
      const site = siteInCell(x, z);
      if (!site) continue;
      wanted.add(site.id);
      if (active.has(site.id)) continue;
      const shell = meshChamber(site);
      const ramp = meshChamber(site, true);
      addMineDetails(shell, site);
      root.add(shell, ramp);
      const veins = [18, 27, 36].map((along, index) => {
        const side = index % 2 ? 1 : -1;
        const vein = makeVein(site, along, side, index);
        vein.visible = !depleted.has(vein.userData.goldId);
        root.add(vein);
        return vein;
      });
      active.set(site.id, { shell, ramp, veins });
    }
    for (const [id, { shell, ramp, veins }] of active) {
      if (wanted.has(id)) continue;
      root.remove(shell, ramp, ...veins);
      shell.geometry.dispose();
      ramp.geometry.dispose();
      for (const vein of veins) vein.geometry.dispose();
      active.delete(id);
    }
    deposits = [...active.values()].flatMap(site => site.veins);
    surfaces = [...active.values()].flatMap(site => [site.shell, site.ramp]);
  }

  function restore(ids) {
    depleted.clear();
    if (Array.isArray(ids)) for (const id of ids) {
      if (typeof id === 'string' && /^-?\d+,-?\d+:[0-2]$/.test(id)) depleted.add(id);
    }
    for (const deposit of deposits) {
      deposit.visible = !depleted.has(deposit.userData.goldId);
      deposit.userData.laserDamage = 0;
    }
  }

  return {
    update, restore, siteAt, groundForExplorer, constrain,
    inside: position => isBelowSurface(position),
    openings: (minX, minZ, maxX, maxZ) => sitesInBounds(minX, minZ, maxX, maxZ).map(site => ({
      minX: site.x - entranceHalfWidth, maxX: site.x + entranceHalfWidth, minZ: site.z, maxZ: site.z + openingLength,
    })),
    mine(deposit) {
      if (!deposit.visible) return false;
      depleted.add(deposit.userData.goldId);
      deposit.visible = false;
      return true;
    },
    deposits: () => deposits,
    surfaces: () => surfaces,
    snapshot: () => [...depleted],
    preview: makeDeposit(''),
  };
}
