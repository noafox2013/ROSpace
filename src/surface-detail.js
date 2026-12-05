import * as THREE from 'three';

const size = 128;
const textures = new Map();
const detailed = new WeakSet();

// Repetitions per metre, colour variation, relief height and wear strength.
const profiles = {
  coated: [1.2, 0.30, 0.00056, 0.9],
  metal: [2.1, 0.27, 0.00032, 0.8],
  mineral: [1.15, 0.36, 0.0012, 0.35],
  rubber: [3.7, 0.19, 0.00062, 0.25],
  fabric: [4.2, 0.28, 0.00042, 0.16],
  polymer: [4.4, 0.16, 0.00032, 0.22],
  wood: [0.95, 0.31, 0.00078, 0.55],
  glass: [1.3, 0.065, 0.000045, 0.10],
  crystal: [2.0, 0.13, 0.00015, 0.16],
  organic: [2.2, 0.26, 0.0007, 0.25],
};

function hash(x, y) {
  const value = Math.imul(x ^ 0x5c73, 0x45d9f3b) ^ Math.imul(y ^ 0x8891, 0x27d4eb2d);
  return ((value ^ value >>> 15) >>> 0) / 4294967295;
}

function noise(x, y, cellsX, cellsY = cellsX) {
  const sx = x * cellsX / size, sy = y * cellsY / size;
  const ix = Math.floor(sx), iy = Math.floor(sy);
  const u = THREE.MathUtils.smoothstep(sx - ix, 0, 1);
  const v = THREE.MathUtils.smoothstep(sy - iy, 0, 1);
  const right = (ix + 1) % cellsX, bottom = (iy + 1) % cellsY;
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(hash(ix, iy), hash(right, iy), u),
    THREE.MathUtils.lerp(hash(ix, bottom), hash(right, bottom), u), v);
}

const texturePatterns = {
  coated: (x, y, cloud, fine, dust) => [cloud, fine, dust * 0.8, THREE.MathUtils.smoothstep(noise(x, y, 21), 0.72, 0.94)],
  metal: (x, y, cloud, fine, dust) => {
    const brush = noise(x, y, 8, 57);
    return [cloud, brush * 0.45 + fine * 0.55, dust * 0.42, THREE.MathUtils.smoothstep(brush, 0.72, 0.95)];
  },
  mineral: (x, y, cloud, fine, dust) => [cloud, fine * 0.68 + noise(x, y, 22) * 0.32, dust, fine * dust],
  rubber: (x, y, cloud, fine, dust) => [cloud, fine * 0.85 + noise(x, y, 30) * 0.15, dust * 0.55, 0],
  fabric: (x, y, cloud, fine) => {
    const warp = Math.sin(x * Math.PI / 4), weft = Math.sin(y * Math.PI / 4);
    return [cloud, 0.46 + 0.24 * warp * weft + fine * 0.12, (1 + warp * weft) * 0.13, 0];
  },
  polymer: (x, y, cloud, fine, dust) => [cloud, fine, dust * 0.23, 0],
  wood: (x, y, cloud, fine, dust) => {
    const grain = noise(x, y, 24, 5);
    return [grain * 0.7 + cloud * 0.3, grain * 0.74 + fine * 0.26, dust * 0.3, grain * 0.4];
  },
  glass: (x, y, cloud, fine, dust) => [cloud, fine, dust * 0.4, 0],
  crystal: (x, y, cloud, fine, dust) => [noise(x, y, 24, 6) * 0.47 + cloud * 0.53, fine * 0.36, dust * 0.47, 0],
  organic: (x, y, cloud, fine, dust) => [cloud, noise(x, y, 25) * 0.62 + fine * 0.38, dust * 0.7, 0],
};

function makeDetailTexture(finish) {
  const pixels = new Uint8Array(size * size * 4);
  const pattern = texturePatterns[finish];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const cloud = noise(x, y, 6);
    const fine = noise(x, y, 51) * 0.68 + hash(x + 57, y) * 0.32;
    const dust = THREE.MathUtils.smoothstep(noise(x, y, 23), 0.57, 0.86);
    const channels = pattern(x, y, cloud, fine, dust);
    const offset = (y * size + x) * 4;
    for (let channel = 0; channel < 4; channel++) pixels[offset + channel] = channels[channel] * 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function surfaceFinish(material, finish) {
  material.userData.surfaceFinish = finish;
  return material;
}

export function detailMaterial(material) {
  if (detailed.has(material)) return material;
  const finish = material.userData.surfaceFinish ??
    (material.transparent ? 'glass' : material.metalness >= 0.44 ? 'metal' : 'coated');
  if (finish === 'native') return material;
  if (!textures.has(finish)) textures.set(finish, makeDetailTexture(finish));
  const texture = textures.get(finish);
  const profile = new THREE.Vector4(...profiles[finish]);
  if (material.bumpMap || material.normalMap) {
    profile.y *= 0.65;
    profile.z *= 0.3;
  }
  detailed.add(material);
  const priorCompile = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    priorCompile.call(this, shader, renderer);
    shader.uniforms.surfaceDetailMap = { value: texture };
    shader.uniforms.surfaceDetailProfile = { value: profile };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying vec3 detailPosition;
      varying vec3 detailNormal;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      detailPosition = position;
      detailNormal = normal;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 detailPosition;
      varying vec3 detailNormal;
      uniform sampler2D surfaceDetailMap;
      uniform vec4 surfaceDetailProfile;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      // Project in the mesh's rest space to keep wear attached during animation.
      vec3 weight = pow(abs(normalize(detailNormal)), vec3(5.0));
      weight /= max(dot(weight, vec3(1.0)), 0.001);
      vec3 p = detailPosition * surfaceDetailProfile.x;
      vec4 detail = texture2D(surfaceDetailMap, p.zy) * weight.x
        + texture2D(surfaceDetailMap, p.xz + 0.37) * weight.y
        + texture2D(surfaceDetailMap, p.xy + 0.71) * weight.z;
      float scratch = detail.a * surfaceDetailProfile.w;
      float stain = (detail.r - 0.5) * 0.72 + detail.b * 0.28;
      float contrast = surfaceDetailProfile.y;
      diffuseColor.rgb *= (1.0 - contrast * stain + contrast * scratch * 0.17);
      float relief = (detail.g * 0.65 + detail.b * 0.35 - scratch * 0.52) * surfaceDetailProfile.z;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + contrast * (stain * 0.55 + scratch * 0.22), 0.06, 1.0);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 detailDx = dFdx(-vViewPosition);
      vec3 detailDy = dFdy(-vViewPosition);
      vec3 detailCrossX = cross(detailDy, normal);
      vec3 detailCrossY = cross(normal, detailDx);
      float detailDeterminant = dot(detailDx, detailCrossX);
      vec3 detailGradient = dFdx(relief) * detailCrossX + dFdy(relief) * detailCrossY;
      if (abs(detailDeterminant) > 1e-12) {
        normal = normalize(abs(detailDeterminant) * normal - sign(detailDeterminant) * detailGradient);
      }
    `);
  };
  material.customProgramCacheKey = () => priorKey + ':surface-detail:' + finish;
  material.needsUpdate = true;
  return material;
}

export function detailSceneSurfaces(scene) {
  const materials = new Set();
  scene.traverse(object => {
    if (!object.isMesh || !object.geometry.hasAttribute('normal')) return;
    const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of meshMaterials) {
      if (!material.isMeshStandardMaterial || material.alphaTest > 0
          || material.userData.viewOrigin
          || (material.transparent && (!material.isMeshPhysicalMaterial || material.emissiveIntensity > 1))
          || (material.emissiveIntensity > 0.45 && material.emissive.getHex() !== 0)
          || (material.vertexColors && material.bumpMap)) continue;
      materials.add(material);
    }
  });
  for (const material of materials) detailMaterial(material);
}
