import { MathUtils } from 'three';

export function hash2(x, z) {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function smoothNoise(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);
  return MathUtils.lerp(MathUtils.lerp(a, b, sx), MathUtils.lerp(c, d, sx), sz);
}

export function fbm(x, z) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 0.055;
  for (let octave = 0; octave < 5; octave += 1) {
    value += (smoothNoise(x * frequency, z * frequency) - 0.5) * amplitude;
    amplitude *= 0.52;
    frequency *= 2.05;
  }
  return value;
}

