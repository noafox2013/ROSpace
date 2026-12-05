import { ShaderChunk } from 'three';

let installed = false;

export function installFlashlightShadows(light, lensRadius) {
  const { mapSize, camera } = light.shadow;
  // Perspective depth is proportional to inverse distance. A depth gap
  // therefore gives the projected penumbra directly, in shadow-map texels.
  light.shadow.radius = lensRadius * mapSize.x * (1 / camera.near - 1 / light.distance)
    / (2 * Math.tan(light.angle));

  if (installed) return;
  installed = true;
  ShaderChunk.shadowmap_pars_fragment += /* glsl */ `
    #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
    float getFlashlightShadow(sampler2D shadowMap, vec2 mapSize, float intensity,
                              float bias, float radius, vec4 projected) {
      vec3 coord = projected.xyz / projected.w;
      if (projected.w <= 0.0 || coord.z > 1.0 || any(lessThan(coord.xy, vec2(0.0)))
          || any(greaterThan(coord.xy, vec2(1.0)))) return 1.0;

      float depth = coord.z + bias;
      vec2 texel = 1.0 / mapSize;
      const vec2 samples[12] = vec2[12](
        vec2(-0.87, -0.45), vec2(0.12, -0.96), vec2(0.88, -0.44), vec2(0.91, 0.31),
        vec2(0.38, 0.86), vec2(-0.47, 0.81), vec2(-0.98, 0.19), vec2(-0.36, -0.79),
        vec2(-0.41, -0.18), vec2(0.34, -0.36), vec2(0.41, 0.27), vec2(-0.14, 0.39)
      );

      // Look for nearby blockers so the edge stays sharp at contact and
      // widens as the shadow falls farther behind the object.
      float gap = max(0.0, depth - unpackRGBAToDepth(texture2D(shadowMap, coord.xy)));
      for (int i = 0; i < 8; i += 2) {
        float sampleDepth = unpackRGBAToDepth(texture2D(shadowMap, coord.xy + samples[i] * texel * 4.0));
        gap = max(gap, depth - sampleDepth);
      }
      float width = clamp(radius * gap, 1.0, 4.0);
      if (width <= 1.0) return getShadow(shadowMap, mapSize, intensity, bias, 1.0, projected);

      float lit = texture2DCompare(shadowMap, coord.xy, depth);
      for (int i = 0; i < 12; i++) {
        lit += texture2DCompare(shadowMap, coord.xy + samples[i] * texel * width, depth);
      }
      return mix(1.0, lit / 13.0, intensity);
    }
    #endif
  `;
  ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(
    'getShadow( spotShadowMap[ i ],',
    'getFlashlightShadow( spotShadowMap[ i ],',
  );
}
