import * as THREE from 'three';
import { baseLocation, baseLayout } from '../src/base.js';
import { abandonedLocation } from '../src/abandoned-building.js';
import { spacecraftLocation, spacecraftSpawnZ } from '../src/spacecraft.js';
import { garageLocation, garageGroundEdge, garageFloorClearance } from '../src/service-garage.js';
import { partnerGarageLocation } from '../src/partner-vehicles.js';
import { duneHeight } from '../src/dunes.js';
import { desertLandformHeight } from '../src/desert-landforms.js';
import { sampleIceCoverage } from '../src/terrain-biomes.js';
import { fbm, smoothNoise } from '../src/world-noise.js';

export const iceCoverageAt = (x, z) => sampleIceCoverage(x, z, spacecraftSpawnZ);

function terrainHeight(x, z) {
  const ice = iceCoverageAt(x, z);
  const broadUndulation = Math.sin(x * 0.035 + z * 0.022) * 0.18 + Math.cos(x * 0.026 - z * 0.031) * 0.14;
  const crust = fbm(x, z) * 0.68 + fbm(x + 91, z - 37) * 0.24;
  const lowHillNoise = smoothNoise(x * 0.012 + 11, z * 0.012 - 17);
  const occasionalHill = Math.pow(THREE.MathUtils.smoothstep(lowHillNoise, 0.64, 0.96), 2.4) * 0.72;
  const crackedCrust = (smoothNoise(x * 0.55, z * 0.55) - 0.5) * 0.16;
  const compactedSoil = (smoothNoise(x * 0.11 - 21, z * 0.11 + 13) - 0.5) * 0.07;
  const sandHeight = duneHeight(x, z);
  const sandCover = THREE.MathUtils.smoothstep(sandHeight, 0, 2);
  const relief = desertLandformHeight(x, z);
  const crashSiteClearance = relief === 0 ? 0 : THREE.MathUtils.smoothstep(
    Math.hypot(x - spacecraftLocation.x, z - spacecraftLocation.z), 16, 36);
  const naturalHeight = broadUndulation * (1 - ice * 0.4)
    + (crust + occasionalHill + crackedCrust + compactedSoil) * (1 - sandCover * 0.92) * (1 - ice * 0.65)
    + sandHeight * (1 - ice * 0.26) + relief * crashSiteClearance * (1 - sandCover) * (1 - ice * 0.2) - 1.05;
  const baseBlend = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - baseLocation.x, z - baseLocation.z), 10 * baseLayout.scale, 18 * baseLayout.scale);
  const abandonedBlend = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(x - abandonedLocation.x) / 9, Math.abs(z - abandonedLocation.z) / 11), 1, 1.65);
  const garageBlend = 1 - THREE.MathUtils.smoothstep(garageGroundEdge(x, z), 1, 1.55);
  const outpostGround = THREE.MathUtils.lerp(THREE.MathUtils.lerp(naturalHeight, baseLocation.ground, baseBlend), abandonedLocation.ground, abandonedBlend);
  const partnerGarageBlend = 1 - THREE.MathUtils.smoothstep(garageGroundEdge(x, z, partnerGarageLocation), 1, 1.55);
  return THREE.MathUtils.lerp(outpostGround, garageLocation.ground, Math.max(garageBlend, partnerGarageBlend));
}

export function sampleWorldTerrain(x, z, output) {
  const height = terrainHeight(x, z);
  const baseEdge = Math.max(Math.abs(x - baseLocation.x), Math.abs(z - baseLocation.z));
  const floorClearance = 0.12 * (1 - THREE.MathUtils.smoothstep(baseEdge, 6.1 * baseLayout.scale, 7.1 * baseLayout.scale));
  const abandonedEdge = Math.max(Math.abs(x - abandonedLocation.x) / 8.5, Math.abs(z - abandonedLocation.z) / 10.5);
  const abandonedClearance = 0.16 * (1 - THREE.MathUtils.smoothstep(abandonedEdge, 1, 1.25));
  const garageClearance = Math.max(garageFloorClearance(x, z), garageFloorClearance(x, z, partnerGarageLocation));
  output[0] = Math.round(height * 100);
  output[1] = Math.round(Math.max(floorClearance, abandonedClearance, garageClearance) * 100);
  output[2] = Math.round(iceCoverageAt(x, z) * 255);
}
