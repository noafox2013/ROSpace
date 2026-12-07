import * as THREE from 'three';
import { sceneryGridCenters } from './scenery-streaming.js';
import { detailMaterial, surfaceFinish } from './surface-detail.js';

export const SALT_YIELD = 10;
export const iceCrystalCellSize = 48;

function cellNoise(x, z, salt) {
  const value = Math.sin(x * 127.1 + z * 311.7 + salt * 61.3) * 43758.5453;
  return value - Math.floor(value);
}

export function iceCrystalSite(x, z) {
  if (cellNoise(x, z, 1) < 0.54) return null;
  return {
    x: (x + (cellNoise(x, z, 2) - 0.5) * 0.7) * iceCrystalCellSize,
    z: (z + (cellNoise(x, z, 3) - 0.5) * 0.7) * iceCrystalCellSize,
    yaw: cellNoise(x, z, 4) * Math.PI * 2,
    scale: 0.82 + cellNoise(x, z, 5) * 0.44,
  };
}

export function createIceCrystals(world, groundHeight, canPlace, createCrystalGeometry, lookup = iceCrystalSite) {
  const root = new THREE.Group();
  root.name = 'ice-crystals';
  world.add(root);
  const ice = detailMaterial(surfaceFinish(new THREE.MeshPhysicalMaterial({
    color: 0xe0faff, vertexColors: true, flatShading: true, ior: 1.31,
    roughness: 0.42, clearcoat: 0.36, clearcoatRoughness: 0.37,
    emissive: 0x285e68, emissiveIntensity: 0.19,
  }), 'crystal'));
  const frost = detailMaterial(surfaceFinish(new THREE.MeshStandardMaterial({ color: 0xb0cad6, roughness: 0.88, flatShading: true }), 'mineral'));
  const base = new THREE.DodecahedronGeometry(0.94, 1);
  const shards = [2.2, 1.25, 1.5, 0.85, 1.13].map((height, index) =>
    createCrystalGeometry(1243 + index * 53, height, index === 0 ? 0.32 : 0.21, 0x3c9eaa, 0xeeffff));
  const sites = new Map();
  const depleted = new Set();
  let previousCenters = '';
  let deposits = [];

  function makeDeposit(id) {
    const deposit = new THREE.Group();
    deposit.userData = { iceId: id, hitRadius: 1.05 };
    const footing = new THREE.Mesh(base, frost);
    footing.scale.set(1.1, 0.34, 1);
    footing.castShadow = footing.receiveShadow = true;
    deposit.add(footing);
    shards.forEach((geometry, index) => {
      const shard = new THREE.Mesh(geometry, ice);
      const angle = index * 2.4;
      if (index > 0) {
        shard.position.set(Math.cos(angle) * 0.46, 0, Math.sin(angle) * 0.46);
        shard.rotation.set(Math.sin(angle) * 0.32, angle, -Math.cos(angle) * 0.32);
      }
      shard.castShadow = shard.receiveShadow = true;
      deposit.add(shard);
    });
    return deposit;
  }

  function update(position, partner) {
    const centers = sceneryGridCenters(position, partner, iceCrystalCellSize);
    const key = String(centers);
    if (key === previousCenters) return;
    previousCenters = key;
    const nearby = new Set();
    for (const [cellX, cellZ] of centers) for (let z = cellZ - 2; z <= cellZ + 2; z++) for (let x = cellX - 2; x <= cellX + 2; x++) {
      const site = lookup(x, z);
      if (!site || !canPlace(site.x, site.z)) continue;
      const id = `${x},${z}`;
      nearby.add(id);
      if (sites.has(id)) continue;
      const deposit = makeDeposit(id);
      deposit.visible = !depleted.has(id);
      deposit.position.set(site.x, groundHeight(site.x, site.z) + 0.01, site.z);
      deposit.rotation.y = site.yaw;
      deposit.scale.setScalar(site.scale);
      root.add(deposit);
      sites.set(id, deposit);
    }
    for (const [id, deposit] of sites) {
      if (nearby.has(id)) continue;
      deposit.visible = false;
      root.remove(deposit);
      sites.delete(id);
    }
    deposits = [...sites.values()];
  }

  function restore(ids) {
    depleted.clear();
    if (Array.isArray(ids)) {
      for (const id of ids) if (typeof id === 'string' && /^-?\d+,-?\d+$/.test(id)) depleted.add(id);
    }
    for (const [id, deposit] of sites) {
      deposit.visible = !depleted.has(id);
      deposit.userData.laserDamage = 0;
    }
  }

  function mine(deposit) {
    const id = deposit.userData.iceId;
    if (!deposit.visible || sites.get(id) !== deposit) return false;
    depleted.add(id);
    deposit.visible = false;
    deposit.userData.laserDamage = 0;
    return true;
  }

  return { update, restore, mine, snapshot: () => [...depleted], deposits: () => deposits, preview: makeDeposit('') };
}
