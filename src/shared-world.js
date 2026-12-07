import { bytesPerSample, gridWidth, worldGrids } from './world-grid.js';

let world;

export function decodeWorld(buffer, layout) {
  const heights = new DataView(buffer);
  let offset = 0;
  const grids = worldGrids.map(grid => {
    const width = gridWidth(grid);
    const start = offset;
    offset += width * width * bytesPerSample;
    return { ...grid, width, start };
  });
  if (offset !== buffer.byteLength) throw new Error('Invalid world terrain data');

  function sampleGrid(grid, x, z, channel) {
    const { extent, step, width, start } = grid;
    const u = Math.min(width - 1, Math.max(0, (x + extent) / step));
    const v = Math.min(width - 1, Math.max(0, (z + extent) / step));
    const ix = Math.min(Math.floor(u), width - 2);
    const iz = Math.min(Math.floor(v), width - 2);
    const origin = start + (iz * width + ix) * bytesPerSample + channel;
    const read = index => channel === 0 ? heights.getInt16(index, true) : heights.getUint8(index);
    const a = read(origin);
    const b = read(origin + bytesPerSample);
    const c = read(origin + width * bytesPerSample);
    const d = read(origin + (width + 1) * bytesPerSample);
    const dx = u - ix;
    const dz = v - iz;
    return dx + dz <= 1 ? a + (b - a) * dx + (c - a) * dz
      : d + (c - d) * (1 - dx) + (b - d) * (1 - dz);
  }

  function sample(x, z, channel) {
    const [outer, inner] = grids;
    const margin = inner.extent - Math.max(Math.abs(x), Math.abs(z));
    if (margin >= outer.step) return sampleGrid(inner, x, z, channel);
    const low = sampleGrid(outer, x, z, channel);
    if (margin <= 0) return low;
    return low + (sampleGrid(inner, x, z, channel) - low) * margin / outer.step;
  }

  return {
    layout,
    terrainHeight: (x, z) => sample(x, z, 0) / 100,
    terrainClearance: (x, z) => sample(x, z, 2) / 100,
    iceCoverageAt: (x, z) => sample(x, z, 3) / 255,
  };
}

export async function loadSharedWorld(terrainUrl, layout) {
  const response = await fetch(terrainUrl);
  if (!response.ok) throw new Error(`World download failed (${response.status})`);
  world = decodeWorld(await response.arrayBuffer(), layout);
  document.documentElement.dataset.worldVersion = layout.version;
}

export function sharedWorld() {
  if (!world) throw new Error('Shared world must be loaded before starting the game');
  return world;
}
