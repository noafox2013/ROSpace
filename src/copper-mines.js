import * as THREE from 'three';
import { sceneryGridCenters } from './scenery-streaming.js';
import { detailMaterial, surfaceFinish } from './surface-detail.js';
import { copperMineCellSize, copperMineSite } from './desert-landforms.js';
import { createNaturalStoneGeometry, createNaturalStoneMaterial } from './natural-stone.js';

export const COPPER_ORE_YIELD = 20;

function createCopperOreMaterial() {
  const rock = createNaturalStoneMaterial(new THREE.MeshStandardMaterial({ color: 0x625249 }), 8);
  const compileStone = rock.onBeforeCompile;
  rock.onBeforeCompile = shader => {
    compileStone(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 orePoint = stonePosition * 6.5;
      float warped = stoneFbm(orePoint * 1.17);
      float fissure = abs(sin(dot(orePoint, vec3(0.65, 1.06, -0.51)) + warped * 5.1));
      float mineralClusters = smoothstep(0.32, 0.64, stoneFbm(orePoint * 1.48 + 23.0));
      float vein = (1.0 - smoothstep(0.055, 0.19 + fwidth(fissure) * 0.45, fissure)) * mineralClusters;
      float oxidized = (1.0 - smoothstep(0.09, 0.47, fissure))
        * smoothstep(0.42, 0.67, stoneFbm(orePoint * 2.3 - 11.0));
      float exposedCopper = vein * (1.0 - oxidized * 0.86);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.056, 0.195, 0.129), oxidized * 0.82);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.27, 0.085, 0.031), vec3(0.66, 0.25, 0.095), warped), exposedCopper);
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor = 0.78 * exposedCopper;
      roughnessFactor = mix(roughnessFactor, 0.37 + 0.17 * warped, exposedCopper);
    `);
  };
  rock.customProgramCacheKey = () => 'weathered-copper-ore';
  return rock;
}

export function createCopperMines(world, groundHeight, canPlace, lookup = copperMineSite) {
  const root = new THREE.Group();
  root.name = 'copper-mines';
  world.add(root);
  const ore = createCopperOreMaterial();
  const frame = detailMaterial(surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x594d40, metalness: 0.25, roughness: 0.88 }), 'wood'));
  const timber = new THREE.BoxGeometry(0.18, 1.9, 0.22);
  const lintel = new THREE.BoxGeometry(2.6, 0.19, 0.24);
  const core = createNaturalStoneGeometry(78.1, 0.72);
  const sites = new Map();
  const depleted = new Set();
  let previousCenters = '';
  let deposits = [];

  function part(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makeDeposit(id) {
    const deposit = new THREE.Group();
    deposit.userData = { copperId: id, hitRadius: 0.85 };
    const outcrop = part(deposit, core, ore, 0, 0.39, 0);
    outcrop.rotation.set(0.08, -0.30, 0.12);
    outcrop.scale.set(1.12, 0.84, 0.92);
    return deposit;
  }

  function update(position, partner) {
    const centers = sceneryGridCenters(position, partner, copperMineCellSize);
    const key = String(centers);
    if (key === previousCenters) return;
    previousCenters = key;
    const nearby = new Set();
    for (const [cellX, cellZ] of centers) for (let z = cellZ - 2; z <= cellZ + 2; z++) for (let x = cellX - 2; x <= cellX + 2; x++) {
      const site = lookup(x, z);
      if (!site || !canPlace(site.x, site.z)) continue;
      nearby.add(site.id);
      if (sites.has(site.id)) continue;
      const group = new THREE.Group();
      group.position.set(site.x, groundHeight(site.x, site.z), site.z);
      for (const dx of [-1.18, 1.18]) {
        part(group, timber, frame, dx, groundHeight(site.x + dx, site.z) - group.position.y + 0.88, 0);
      }
      part(group, lintel, frame, 0, 1.76, 0);
      const deposit = makeDeposit(site.id);
      deposit.visible = !depleted.has(site.id);
      group.add(deposit);
      root.add(group);
      sites.set(site.id, { group, deposit });
    }
    for (const [id, site] of sites) {
      if (nearby.has(id)) continue;
      root.remove(site.group);
      sites.delete(id);
    }
    deposits = Array.from(sites.values(), site => site.deposit);
  }

  function restore(ids) {
    depleted.clear();
    if (Array.isArray(ids)) {
      for (const id of ids) if (typeof id === 'string' && /^-?\d+,-?\d+$/.test(id)) depleted.add(id);
    }
    for (const [id, site] of sites) {
      site.deposit.visible = !depleted.has(id);
      site.deposit.userData.laserDamage = 0;
    }
  }

  function mine(deposit) {
    if (!deposit.visible) return false;
    depleted.add(deposit.userData.copperId);
    deposit.visible = false;
    deposit.userData.laserDamage = 0;
    return true;
  }

  return { update, restore, mine, snapshot: () => [...depleted], deposits: () => deposits, preview: makeDeposit('') };
}
