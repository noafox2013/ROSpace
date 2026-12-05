export const MIN_ICE_DISTANCE = 9000;
export const ICE_BIOME_COVERAGE = 0.5;
const transitionWidth = 240;
const snowLineWaves = [[0.009, 0, 36], [0.024, 0.7, 21]];

// North is -Z, and every bend starts at least 9 km north of the spawn.
export function sampleIceCoverage(x, z, spawnZ) {
  const distanceNorth = spawnZ - z;
  if (distanceNorth <= MIN_ICE_DISTANCE) return 0;
  let snowLine = MIN_ICE_DISTANCE;
  for (const [frequency, phase, amplitude] of snowLineWaves) {
    snowLine += amplitude * (1 + Math.sin(x * frequency + phase));
  }
  const t = Math.max(0, Math.min(1, (distanceNorth - snowLine) / transitionWidth));
  return t * t * (3 - 2 * t);
}

// Keep the distant planet surface continuous with the streamed terrain.
export function iceCoverageShader(spawnZ) {
  const waves = snowLineWaves.map(([frequency, phase, amplitude]) =>
    `${amplitude.toFixed(1)} * (1.0 + sin(worldXZ.x * ${frequency} + ${phase.toFixed(1)}))`).join(' + ');
  return `
    float planetIceCoverage(vec2 worldXZ) {
      float distanceNorth = ${spawnZ.toFixed(4)} - worldXZ.y;
      float snowLine = ${MIN_ICE_DISTANCE.toFixed(1)} + ${waves};
      return smoothstep(snowLine, snowLine + ${transitionWidth.toFixed(1)}, distanceNorth);
    }
  `;
}
