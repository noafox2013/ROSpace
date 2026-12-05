import * as THREE from 'three';

// A small proxy box bounds the glowing gas. The shader integrates brightness
// through the volume, so silhouettes fade instead of showing a cone's surface.
const geometry = new THREE.BoxGeometry(0.34, 0.34, 1.08).translate(0, 0, -0.54);

export function createJetpackExhaust(side) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { time: { value: 0 }, burn: { value: 0 }, seed: { value: side * 3.7 } },
    vertexShader: /* glsl */ `
      varying vec3 localPoint;
      varying vec3 localEye;

      void main() {
        localPoint = position;
        localEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 localPoint;
      varying vec3 localEye;
      uniform float time;
      uniform float burn;
      uniform float seed;

      void main() {
        vec3 ray = normalize(localPoint - localEye);
        vec3 inverseRay = sign(ray + vec3(1e-7)) / max(abs(ray), vec3(1e-6));
        vec3 a = (vec3(-0.17, -0.17, -1.08) - localEye) * inverseRay;
        vec3 b = (vec3(0.17, 0.17, 0.0) - localEye) * inverseRay;
        vec3 nearSide = min(a, b);
        vec3 farSide = max(a, b);
        float start = max(0.0, max(nearSide.x, max(nearSide.y, nearSide.z)));
        float end = min(farSide.x, min(farSide.y, farSide.z));
        if (end <= start) discard;

        const int samples = 18;
        float stride = (end - start) / float(samples);
        vec3 light = vec3(0.0);
        for (int i = 0; i < samples; i++) {
          vec3 point = localEye + ray * (start + (float(i) + 0.5) * stride);
          float distance = max(0.0, -point.z);
          float swirl = distance * 21.0 - time * 33.0 + seed;
          vec2 drift = vec2(sin(swirl), cos(swirl * 0.73)) * distance * distance * 0.022;
          vec2 centered = point.xy - drift;
          float radiusSquared = dot(centered, centered);

          float shockCells = 1.0 + 0.15 * cos(distance * 56.0) * exp(-distance * 7.0);
          float coreWidth = mix(0.036, 0.023, smoothstep(0.0, 0.48, distance));
          float core = exp(-radiusSquared / (coreWidth * coreWidth)) * shockCells
            * (1.0 - smoothstep(0.10, 0.51, distance));

          float flutter = 1.0 + sin(swirl * 1.7) * 0.12 * distance;
          float exhaustWidth = (0.040 + distance * 0.082) * flutter;
          float exhaust = exp(-radiusSquared / (exhaustWidth * exhaustWidth))
            * (1.0 - smoothstep(0.22, 1.02, distance)) * exp(-distance * 1.9);

          vec3 coreColor = mix(vec3(0.83, 0.92, 1.0), vec3(0.11, 0.34, 1.0),
            smoothstep(0.015, 0.34, distance));
          vec3 exhaustColor = mix(vec3(0.08, 0.23, 0.75), vec3(0.19, 0.27, 0.37),
            smoothstep(0.24, 1.0, distance));
          float warmCenter = smoothstep(0.17, 0.38, distance) * (1.0 - smoothstep(0.51, 0.76, distance));
          float innerGlow = exp(-radiusSquared / (exhaustWidth * exhaustWidth * 0.42));
          coreColor = mix(coreColor, vec3(1.0, 0.31, 0.07), warmCenter * 0.72);
          exhaustColor = mix(exhaustColor, vec3(1.0, 0.30, 0.065), warmCenter * innerGlow * 0.88);
          light += (coreColor * core * 14.0 + exhaustColor * exhaust * 4.0) * stride;
        }
        vec3 emission = 1.0 - exp(-light);
        gl_FragColor = vec4(emission, burn * burn);
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geometry, material);
}
