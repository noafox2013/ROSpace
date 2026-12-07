import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { baseLayout, baseLocation } from '../src/base.js';
import { abandonedLocation } from '../src/abandoned-building.js';
import { garageGroundEdge, garageLocation } from '../src/service-garage.js';
import { partnerGarageLocation } from '../src/partner-vehicles.js';
import { spacecraftLocation } from '../src/spacecraft.js';
import { treasureLocation } from '../src/space-treasure.js';
import { watchtowerLocation } from '../src/watchtower.js';
import { duneHeight } from '../src/dunes.js';
import { copperMineCellSize, copperMineSite } from '../src/desert-landforms.js';
import { iceCrystalCellSize, iceCrystalSite } from '../src/ice-crystals.js';
import { bytesPerSample, gridWidth, worldGrids } from '../src/world-grid.js';
import { iceCoverageAt, sampleWorldTerrain } from './world-terrain.js';

const output = new URL('../.world/', import.meta.url);
const extent = worldGrids[0].extent;
const landmarks = [baseLocation, abandonedLocation, spacecraftLocation, watchtowerLocation, treasureLocation];

function openGround(x, z, margin) {
  return Math.abs(x) >= 12 * baseLayout.scale + margin || Math.abs(z - baseLocation.z) >= 12 * baseLayout.scale + margin;
}

function clearOfLandmarks(x, z, margin) {
  return openGround(x, z, margin)
    && (Math.abs(x - abandonedLocation.x) >= 14 + margin || Math.abs(z - abandonedLocation.z) >= 17 + margin)
    && [garageLocation, partnerGarageLocation].every(site => garageGroundEdge(x, z, site) >= 1.25 + margin / 10)
    && Math.hypot(x - watchtowerLocation.x, z - watchtowerLocation.z) >= 10 + margin
    && Math.hypot(x - treasureLocation.x, z - treasureLocation.z) >= 6 + margin
    && Math.hypot(x - spacecraftLocation.x, z - spacecraftLocation.z) >= 15 + margin;
}

let randomState = 0x6ac318c7;
function random() {
  randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
  return randomState / 2 ** 32;
}

function placements(count, center, range, margin, accepts = () => true) {
  const result = [];
  while (result.length < count) {
    const x = Math.round((center.x + (random() * 2 - 1) * range) * 100) / 100;
    const z = Math.round((center.z + (random() * 2 - 1) * range) * 100) / 100;
    if (clearOfLandmarks(x, z, margin) && accepts(x, z, result)) result.push([x, z]);
  }
  return result;
}

function sitesByCell(cellSize, siteAt, accepts) {
  const sites = {};
  const cells = Math.ceil(extent / cellSize);
  for (let z = -cells; z <= cells; z++) for (let x = -cells; x <= cells; x++) {
    const site = siteAt(x, z);
    if (site && Math.max(Math.abs(site.x), Math.abs(site.z)) <= extent && accepts(site)) {
      sites[`${x},${z}`] = site;
    }
  }
  return sites;
}

const rocks = placements(150, spacecraftLocation, 146, 3, (x, z) =>
  Math.hypot(x - spacecraftLocation.x, z - spacecraftLocation.z) >= 16);
const clearOfRocks = (x, z) => rocks.every(([rx, rz]) => Math.hypot(x - rx, z - rz) > 6);
const blueCrystals = [
  ...placements(1, spacecraftLocation, 48, 4, clearOfRocks),
];
blueCrystals.push(...placements(7, spacecraftLocation, 146, 4, (x, z, previous) =>
  clearOfRocks(x, z) && [...blueCrystals, ...previous].every(([cx, cz]) => Math.hypot(x - cx, z - cz) > 12)));

const layout = {
  landmarks: { base: baseLocation, abandoned: abandonedLocation, garage: garageLocation,
    partnerGarage: partnerGarageLocation, spacecraft: spacecraftLocation, watchtower: watchtowerLocation, treasure: treasureLocation },
  rocks,
  blueCrystals,
  violetCrystals: [
    ...placements(1, spacecraftLocation, 70, 4, (x, z) => clearOfRocks(x, z)
      && blueCrystals.every(([cx, cz]) => Math.hypot(x - cx, z - cz) > 6)),
    ...placements(19, spacecraftLocation, 310, 4, (x, z, previous) =>
      Math.hypot(x - spacecraftLocation.x, z - spacecraftLocation.z) > 90 && clearOfRocks(x, z)
      && [...blueCrystals, ...previous].every(([cx, cz]) => Math.hypot(x - cx, z - cz) > 12)),
  ],
  grass: placements(660, spacecraftLocation, 115, 0),
  copper: sitesByCell(copperMineCellSize, copperMineSite, ({ x, z }) =>
    garageGroundEdge(x, z) >= 1.15 && duneHeight(x, z) < 0.5
    && landmarks.every(site => Math.hypot(x - site.x, z - site.z) > 28)),
  ice: sitesByCell(iceCrystalCellSize, iceCrystalSite, ({ x, z }) => iceCoverageAt(x, z) >= 0.72),
};

const length = worldGrids.reduce((total, grid) => total + gridWidth(grid) ** 2 * bytesPerSample, 0);
const terrain = Buffer.alloc(length);
const sample = [0, 0, 0];
let offset = 0;
for (const { extent, step } of worldGrids) {
  for (let z = -extent; z <= extent; z += step) for (let x = -extent; x <= extent; x += step) {
    sampleWorldTerrain(x, z, sample);
    terrain.writeInt16LE(sample[0], offset);
    terrain.writeUInt8(sample[1], offset + 2);
    terrain.writeUInt8(sample[2], offset + 3);
    offset += bytesPerSample;
  }
}

const gridDefinition = await readFile(new URL('../src/world-grid.js', import.meta.url));
layout.version = createHash('sha256').update(gridDefinition).update(terrain)
  .update(JSON.stringify(layout)).digest('hex').slice(0, 16);
await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(new URL('terrain.bin', output), terrain),
  writeFile(new URL('layout.json', output), JSON.stringify(layout)),
]);
console.log(`Exported world ${layout.version}`);
