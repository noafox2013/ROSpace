import * as THREE from 'three';

export function createCloudNoiseTexture() {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const random = (x, y) => {
    const value = Math.imul(x + 95, 0x27d4eb2d) ^ Math.imul(y + 467, 0x165667b1);
    return ((value ^ value >>> 15) >>> 0) / 4294967295;
  };
  function noise(x, y, cells) {
    const u = x * cells / size, v = y * cells / size;
    const i = Math.floor(u), j = Math.floor(v);
    const a = THREE.MathUtils.smoothstep(u - i, 0, 1);
    const b = THREE.MathUtils.smoothstep(v - j, 0, 1);
    const right = (i + 1) % cells, above = (j + 1) % cells;
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(random(i, j), random(right, j), a),
      THREE.MathUtils.lerp(random(i, above), random(right, above), a), b);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      pixels[index] = noise(x, y, 7) * 255;
      pixels[index + 1] = noise(x, y, 18) * 255;
      pixels[index + 2] = noise(x, y, 44) * 255;
      pixels[index + 3] = noise(x, y, 98) * 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export const daylightCloudShader = /* glsl */ `
  uniform sampler2D cloudNoise;

  float cloudDensity(vec2 coord, float level) {
    vec4 scale = texture2D(cloudNoise, coord + vec2(level * 0.031, -level * 0.023));
    return dot(scale, vec4(0.58, 0.24, 0.12, 0.06))
      - 0.53 - 0.14 * pow(abs(level * 2.0 - 1.0), 1.7);
  }

  vec3 blendDaylightClouds(vec3 sky, vec3 ray) {
    if (ray.y < 0.014 || stormStrength > 0.96) return sky;
    float day = smoothstep(-0.20, 0.16, sunDirection.y);
    float side = pow(max(dot(ray, sunDirection), 0.0), 5.0);
    vec3 shade = mix(vec3(0.029, 0.041, 0.067), vec3(0.34, 0.43, 0.53), day);
    vec3 light = mix(vec3(0.07, 0.091, 0.14), vec3(1.45, 1.46, 1.40), day);
    light = mix(light, vec3(1.85, 1.24, 0.69), dawnStrength * (0.35 + side * 0.55));
    vec2 wind = vec2(3.6, 1.2);
    float transmission = 1.0;
    vec3 radiance = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float level = (float(i) + 0.5) / 5.0;
      float altitude = mix(80.0, 110.0, level);
      float distance = (altitude - cameraPosition.y) / ray.y;
      if (distance <= 0.0) continue;
      vec2 worldPoint = cameraPosition.xz + ray.xz * min(distance, 7200.0);
      vec2 coord = (worldPoint - wind * starTime) / 520.0;
      float density = cloudDensity(coord, level);
      float alpha = smoothstep(0.002, 0.12, density) * 0.82;
      if (alpha > 0.001) {
        float ahead = cloudDensity(coord + sunDirection.xz * 0.013, min(level + 0.20, 0.96));
        float illumination = clamp(0.49 + level * 0.3 + (density - ahead) * 4.0, 0.0, 1.0);
        radiance += transmission * alpha * mix(shade, light, illumination);
        transmission *= 1.0 - alpha;
      }
    }
    float haze = smoothstep(0.03, 0.16, ray.y) * (1.0 - stormStrength);
    return mix(sky, sky * transmission + radiance, haze);
  }
`;
