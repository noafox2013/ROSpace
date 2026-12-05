const cellSize = 176;
const cells = new Map();

function curve(value, start, end) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function landformInCell(x, z) {
  const key = `${x},${z}`;
  let feature = cells.get(key);
  if (feature) return feature;
  function random(seed) {
    const hash = Math.sin(x * 172.1 + z * 249.7 + seed * 58.3) * 43758.5453;
    return hash - Math.floor(hash);
  }
  const angle = random(2) * Math.PI * 2;
  const wind = random(9);
  feature = {
    type: Math.floor(random(1) * 4),
    x: x * cellSize + (random(3) - 0.5) * 18,
    z: z * cellSize + (random(4) - 0.5) * 18,
    length: 54 + random(5) * 14,
    width: 26 + random(6) * 14,
    strength: 0.82 + random(7) * 0.36,
    bend: (random(8) - 0.5) * 0.42,
    meander: (wind < 0.5 ? -1 : 1) * (0.35 + random(10) * 0.21),
    meanderFrequency: 3.3 + random(11) * 2.4,
    phase: random(12) * Math.PI * 2,
    hasCopper: random(17) < 0.42,
    cos: Math.cos(angle),
    sin: Math.sin(angle),
  };
  // Evicted cells regenerate from their world coordinates.
  if (cells.size >= 256) cells.delete(cells.keys().next().value);
  cells.set(key, feature);
  return feature;
}

function washCenter(feature, along) {
  const phase = along * feature.meanderFrequency;
  return feature.bend * (1 - along * along) + feature.meander * Math.sin(phase)
    + 0.11 * (Math.sin(phase * 2.1 + feature.phase) - Math.sin(feature.phase));
}

export const copperMineCellSize = cellSize;

export function copperMineSite(cellX, cellZ) {
  const feature = landformInCell(cellX, cellZ);
  if (feature.type !== 1 || !feature.hasCopper) return null;
  const along = (feature.phase / (2 * Math.PI) - 0.5) * 0.54;
  const length = along * feature.length;
  const cross = washCenter(feature, along) * feature.width;
  return { id: `${cellX},${cellZ}`, x: feature.x + length * feature.cos - cross * feature.sin,
    z: feature.z + length * feature.sin + cross * feature.cos };
}

export function desertLandformHeight(x, z) {
  const feature = landformInCell(Math.round(x / cellSize), Math.round(z / cellSize));
  const dx = x - feature.x;
  const dz = z - feature.z;
  const distanceSquared = dx * dx + dz * dz;
  if (distanceSquared >= 76 * 76) return 0;
  const along = (dx * feature.cos + dz * feature.sin) / feature.length;
  const across = (-dx * feature.sin + dz * feature.cos) / feature.width;
  const lengthFade = (1 - curve(Math.abs(along), 0.42, 1)) * (1 - curve(distanceSquared, 70 * 70, 76 * 76));
  const bentAcross = across - feature.bend * (1 - along * along);
  const radius = Math.hypot(along, across);

  switch (feature.type) {
    case 0: {
      // A flat cap with two rounded, eroded terraces.
      const cap = 1 - curve(radius, 0.30, 0.77);
      const apron = 1 - curve(radius, 0.55, 1);
      return (cap * 9 + apron * 4.5) * feature.strength;
    }
    case 1: {
      // Bends alternate direction while the wash widens and narrows downstream.
      const width = 1 + 0.18 * Math.sin(along * 4.7 + feature.phase);
      const side = across - washCenter(feature, along);
      const bankWidth = side < 0 ? 0.90 : 1.12;
      const crossDistance = Math.abs(side) / (width * bankWidth);
      const channel = 1 - curve(crossDistance, 0.10, 0.51);
      const bank = (1 - curve(crossDistance, 0.50, 0.88)) * (1 - channel);
      const depth = 3.9 + 0.6 * Math.cos(along * 4.1 - feature.phase * 0.5);
      return (bank * 0.95 - channel * depth) * lengthFade * feature.strength;
    }
    case 2: {
      // Low, winding ridges with a broken crest.
      const ridge = 1 - curve(Math.abs(bentAcross), 0.03, 0.8);
      const saddle = 0.84 + 0.16 * Math.cos(along * 8);
      return ridge * saddle * lengthFade * 6.1 * feature.strength;
    }
    default:
      return (1 - curve(radius, 0, 0.81)) ** 1.35 * 4.1 * feature.strength;
  }
}
