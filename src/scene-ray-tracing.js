import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export function excludeFromScreenSpaceLighting(material) {
  material.onBeforeCompile = shader => {
    // The half-float lighting buffer can mark emissive sources above the
    // regular alpha range. The default canvas clamps the marker to opaque.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      #include <opaque_fragment>
      gl_FragColor.a = 2.0;
    `);
  };
}

const rayFragment = /* glsl */ `
  uniform sampler2D sceneColor;
  uniform sampler2D sceneDepth;
  uniform mat4 projection;
  uniform mat4 inverseProjection;
  uniform vec2 pixelSize;
  uniform vec3 sunDirection;
  uniform float sunStrength;
  uniform vec3 lampPosition;
  uniform vec3 lampDirection;
  uniform float lampStrength;
  uniform float lampCone;
  uniform float lampRange;
  varying vec2 vUv;

  vec3 viewPosition(vec2 uv, float depth) {
    vec4 position = inverseProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    return position.xyz / position.w;
  }

  float viewDepth(float depth) {
    return 1.0 / (inverseProjection[2].w * (depth * 2.0 - 1.0) + inverseProjection[3].w);
  }

  vec3 surfaceNormal(vec3 position) {
    vec2 x = vec2(pixelSize.x, 0.0);
    vec2 y = vec2(0.0, pixelSize.y);
    vec3 right = viewPosition(vUv + x, texture2D(sceneDepth, vUv + x).r) - position;
    vec3 left = position - viewPosition(vUv - x, texture2D(sceneDepth, vUv - x).r);
    vec3 above = viewPosition(vUv + y, texture2D(sceneDepth, vUv + y).r) - position;
    vec3 below = position - viewPosition(vUv - y, texture2D(sceneDepth, vUv - y).r);
    vec3 dx = abs(right.z) < abs(left.z) ? right : left;
    vec3 dy = abs(above.z) < abs(below.z) ? above : below;
    return normalize(cross(dx, dy));
  }

  // Intersect a ray with visible scene depth. The thickness test rejects rays
  // that pass behind a foreground silhouette rather than through its surface.
  vec3 trace(vec3 origin, vec3 direction, float distance, float thickness) {
    float previousGap = 0.0;
    for (int i = 1; i <= 12; i++) {
      float fraction = float(i) / 12.0;
      vec3 point = origin + direction * distance * fraction * fraction;
      vec4 projected = projection * vec4(point, 1.0);
      if (projected.w <= 0.0) break;
      vec2 uv = projected.xy / projected.w * 0.5 + 0.5;
      vec2 edge = min(uv, 1.0 - uv);
      float border = min(edge.x, edge.y);
      if (border <= 0.0) break;
      float depth = texture2D(sceneDepth, uv).r;
      if (depth >= 0.999999) {
        previousGap = 0.0;
        continue;
      }
      float gap = -viewDepth(depth) - point.z;
      if (i > 1 && gap > 0.0 && gap < thickness && previousGap <= 0.0) {
        return vec3(uv, smoothstep(0.0, 0.08, border) * (1.0 - 0.35 * fraction));
      }
      previousGap = gap;
    }
    return vec3(0.0);
  }

  vec3 hitRadiance(vec3 hit) {
    vec4 sampleColor = texture2D(sceneColor, hit.xy);
    return sampleColor.a > 1.0 ? vec3(0.0) : sampleColor.rgb * hit.z;
  }

  vec3 diffuseRadiance(vec3 hit) {
    vec3 radiance = hitRadiance(hit);
    // A sparse ray sample should not copy a bright, sharp silhouette.
    return radiance / (1.0 + max(max(radiance.r, radiance.g), radiance.b));
  }

  void main() {
    float depth = texture2D(sceneDepth, vUv).r;
    vec4 surface = texture2D(sceneColor, vUv);
    gl_FragColor = vec4(0.0);
    if (depth >= 0.999999 || surface.a > 1.0) return;

    vec3 position = viewPosition(vUv, depth);
    if (position.z < -100.0) return;
    vec3 normal = surfaceNormal(position);
    vec3 eye = normalize(-position);
    float offset = clamp(-position.z * 0.0015, 0.025, 0.15);
    vec3 origin = position + normal * offset;
    float thickness = max(0.12, offset * 3.0);
    float nearFade = 1.0 - smoothstep(55.0, 100.0, -position.z);

    float occlusion = 0.0;
    if (sunStrength > 0.0 && dot(normal, sunDirection) > 0.04) {
      occlusion += trace(origin, sunDirection, 3.0, thickness).z * sunStrength
        * smoothstep(0.04, 0.35, dot(normal, sunDirection));
    }
    vec3 toLamp = lampPosition - position;
    float lampDistance = length(toLamp);
    vec3 lampRay = toLamp / max(lampDistance, 0.001);
    if (lampStrength > 0.0 && lampDistance > 0.2 && lampDistance < lampRange
        && dot(-lampRay, lampDirection) > lampCone && dot(normal, lampRay) > 0.04) {
      float falloff = (1.0 - smoothstep(8.0, lampRange, lampDistance))
        * smoothstep(lampCone, min(0.99, lampCone + 0.07), dot(-lampRay, lampDirection));
      occlusion += trace(origin, lampRay, min(lampDistance - 0.10, 6.0), thickness).z * lampStrength * falloff;
    }

    float bounceMask = smoothstep(0.2, 0.65, surface.a);
    vec3 bounce = vec3(0.0);
    if (bounceMask > 0.0) {
      float gloss = surface.a < 0.99 ? clamp((surface.a - 0.70) / 0.28, 0.0, 1.0) : 0.20;
      vec3 specular = vec3(0.0);
      if (gloss > 0.03) {
        vec3 reflection = reflect(-eye, normal);
        vec3 hit = trace(origin, reflection, mix(5.0, 18.0, gloss), thickness * 2.0);
        float fresnel = pow(1.0 - max(0.0, dot(normal, eye)), 5.0);
        specular = hitRadiance(hit) * mix(0.018, 0.085, fresnel) * gloss;
      }

      // Dry sand uses its existing diffuse lighting. Sparse bounce rays can
      // otherwise project sharp copies of bright objects onto the ground.
      vec3 axis = abs(normal.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 tangent = normalize(cross(axis, normal));
      vec3 bitangent = cross(normal, tangent);
      vec3 diffuseA = trace(origin, normalize(normal * 0.62 + tangent), 3.0, thickness);
      vec3 diffuseB = trace(origin, normalize(normal * 0.62 - tangent * 0.65 + bitangent * 0.75), 3.0, thickness);
      vec3 diffuse = diffuseRadiance(diffuseA) + diffuseRadiance(diffuseB);
      vec3 tint = mix(vec3(0.65), surface.rgb / max(max(surface.r, surface.g), max(surface.b, 0.05)), 0.35);
      bounce = (specular + diffuse * tint * 0.085) * bounceMask;
    }
    gl_FragColor = vec4(bounce * nearFade, min(occlusion, 0.28) * nearFade);
  }
`;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

function makePass(fragmentShader, uniforms) {
  return new FullScreenQuad(new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
  }));
}

export function createSceneRayTracing(renderer) {
  const supported = renderer.extensions.has('EXT_color_buffer_float');
  const size = new THREE.Vector2();
  const target = new THREE.Vector3();
  const writingSurfaceData = { value: false };
  let pipeline;

  function prepareMaterials(scene) {
    if (!supported) return;
    const materials = new Set();
    scene.traverse(object => {
      if (!object.isMesh) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material.isMeshStandardMaterial && !material.transparent) materials.add(material);
      }
    });
    for (const material of materials) {
      const compile = material.onBeforeCompile;
      const key = material.customProgramCacheKey();
      const receivesBounce = { value: material.userData.receiveRayBounce !== false };
      material.onBeforeCompile = function (shader, activeRenderer) {
        compile.call(this, shader, activeRenderer);
        if (activeRenderer !== renderer) return;
        shader.uniforms.writeRaySurface = writingSurfaceData;
        shader.uniforms.receiveRayBounce = receivesBounce;
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
          #include <common>
          uniform bool writeRaySurface;
          uniform bool receiveRayBounce;
        `).replace('#include <dithering_fragment>', `
          #include <dithering_fragment>
          if (writeRaySurface && gl_FragColor.a <= 1.0) {
            float gloss = (1.0 - smoothstep(0.12, 0.72, roughnessFactor)) * mix(0.55, 1.0, metalnessFactor);
            gl_FragColor.a = receiveRayBounce ? 0.70 + 0.28 * gloss : 0.0;
          }
        `);
      };
      material.customProgramCacheKey = () => key + ':ray-surface';
      material.needsUpdate = true;
    }
  }

  function createPipeline() {
    const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
      samples: Math.min(renderer.capabilities.maxSamples, 2),
    });
    const rayTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    const uniforms = {
      sceneColor: { value: sceneTarget.texture },
      sceneDepth: { value: sceneTarget.depthTexture },
      projection: { value: null },
      inverseProjection: { value: null },
      pixelSize: { value: new THREE.Vector2() },
      sunDirection: { value: new THREE.Vector3() },
      sunStrength: { value: 0 },
      lampPosition: { value: new THREE.Vector3() },
      lampDirection: { value: new THREE.Vector3() },
      lampStrength: { value: 0 },
      lampCone: { value: 0 },
      lampRange: { value: 0 },
    };
    const rays = makePass(rayFragment, uniforms);
    const raySize = { value: new THREE.Vector2(1, 1) };
    const composite = makePass(/* glsl */ `
      uniform sampler2D sceneColor;
      uniform sampler2D sceneDepth;
      uniform sampler2D rayEffects;
      uniform mat4 inverseProjection;
      uniform vec2 raySize;
      varying vec2 vUv;
      float viewDepth(float depth) {
        return 1.0 / (inverseProjection[2].w * (depth * 2.0 - 1.0) + inverseProjection[3].w);
      }
      void main() {
        vec4 surface = texture2D(sceneColor, vUv);
        vec4 rays = vec4(0.0);
        float depth = texture2D(sceneDepth, vUv).r;
        if (depth < 0.999999 && surface.a <= 1.0) {
          vec2 texel = vUv * raySize - 0.5;
          vec2 base = floor(texel);
          vec2 blend = fract(texel);
          float center = viewDepth(depth);
          float total = 0.0;
          for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
            vec2 tap = vec2(float(x), float(y));
            vec2 uv = (base + tap + 0.5) / raySize;
            float sampleDepth = texture2D(sceneDepth, uv).r;
            if (sampleDepth >= 0.999999) continue;
            vec2 footprint = mix(1.0 - blend, blend, tap);
            float gap = abs(center - viewDepth(sampleDepth)) / max(0.06, center * 0.018);
            float weight = footprint.x * footprint.y * exp(-gap * gap);
            rays += texture2D(rayEffects, uv) * weight;
            total += weight;
          }
          rays /= max(total, 0.08);
        }
        vec3 bounce = rays.rgb * smoothstep(0.2, 0.65, surface.a);
        gl_FragColor = vec4(surface.rgb * (1.0 - rays.a) + bounce, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `, { sceneColor: uniforms.sceneColor, sceneDepth: uniforms.sceneDepth,
      inverseProjection: uniforms.inverseProjection, raySize, rayEffects: { value: rayTarget.texture } });
    return { sceneTarget, rayTarget, raySize, uniforms, rays, composite };
  }

  function render(scene, camera, sun, lamp, sand) {
    pipeline ??= createPipeline();
    const { sceneTarget, rayTarget, raySize, uniforms, rays, composite } = pipeline;
    renderer.getDrawingBufferSize(size);
    if (sceneTarget.width !== size.x || sceneTarget.height !== size.y) {
      sceneTarget.setSize(size.x, size.y);
      const scale = Math.min(0.5, 640 / size.x, 360 / size.y);
      rayTarget.setSize(Math.max(1, Math.floor(size.x * scale)), Math.max(1, Math.floor(size.y * scale)));
      raySize.value.set(rayTarget.width, rayTarget.height);
      uniforms.pixelSize.value.set(1 / size.x, 1 / size.y);
    }

    renderer.setRenderTarget(sceneTarget);
    // Keep normal RGB blending and use the offscreen alpha channel to mask
    // the sand's light-bounce rays wherever the terrain passes the depth test.
    const { blending, blendSrcAlpha, blendDstAlpha } = sand;
    sand.blending = THREE.CustomBlending;
    sand.blendSrcAlpha = THREE.ZeroFactor;
    sand.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    writingSurfaceData.value = true;
    try {
      renderer.render(scene, camera);
    } finally {
      writingSurfaceData.value = false;
      sand.blending = blending;
      sand.blendSrcAlpha = blendSrcAlpha;
      sand.blendDstAlpha = blendDstAlpha;
    }
    uniforms.projection.value = camera.projectionMatrix;
    uniforms.inverseProjection.value = camera.projectionMatrixInverse;
    uniforms.sunDirection.value.setFromMatrixPosition(sun.matrixWorld)
      .sub(target.setFromMatrixPosition(sun.target.matrixWorld)).transformDirection(camera.matrixWorldInverse);
    uniforms.sunStrength.value = Math.min(0.18, sun.intensity * 0.085);
    uniforms.lampPosition.value.setFromMatrixPosition(lamp.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    uniforms.lampDirection.value.setFromMatrixPosition(lamp.target.matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse).sub(uniforms.lampPosition.value).normalize();
    uniforms.lampStrength.value = Math.min(0.24, lamp.intensity * 0.00048);
    uniforms.lampCone.value = Math.cos(lamp.angle);
    uniforms.lampRange.value = lamp.distance;
    renderer.setRenderTarget(rayTarget);
    rays.render(renderer);
    renderer.setRenderTarget(null);
    composite.render(renderer);
  }

  return { supported, prepareMaterials, render };
}
