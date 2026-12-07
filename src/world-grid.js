// The outer grid includes the polar biome. The landing region keeps the
// original 2.5 m terrain mesh spacing around buildings and other landmarks.
export const worldGrids = [
  { extent: 10240, step: 20 },
  { extent: 800, step: 2.5 },
];
export const bytesPerSample = 4;
export const gridWidth = ({ extent, step }) => 2 * extent / step + 1;
