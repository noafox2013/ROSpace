import { Vector3 } from 'three';

export function sceneryGridCenters(position, partner, cellSize) {
  return (partner ? [position, partner] : [position]).map(({ x, z }) =>
    [Math.round(x / cellSize), Math.round(z / cellSize)]);
}

export function createTerrainTileWindow(tiles, size, radius, updateTile, createTile) {
  const current = new Map();
  const unused = [...tiles];
  let pending = [];
  let available = [];
  let previous = [];
  return (x, z, budget = Infinity, partner) => {
    const centers = sceneryGridCenters({ x, z }, partner, size);
    if (String(previous) !== String(centers)) {
      // A load or teleport needs complete coverage immediately.
      if (centers.some(([gridX, gridZ], index) => !previous[index]
        || Math.max(Math.abs(gridX - previous[index][0]), Math.abs(gridZ - previous[index][1])) > 1)) {
        budget = Infinity;
      }
      const wanted = new Set();
      pending = [];
      for (const [gridX, gridZ] of centers) for (let tileX = gridX - radius; tileX <= gridX + radius; tileX++) {
        for (let tileZ = gridZ - radius; tileZ <= gridZ + radius; tileZ++) {
          const key = `${tileX},${tileZ}`;
          if (wanted.has(key)) continue;
          wanted.add(key);
          if (!current.has(key)) pending.push({ key, tileX, tileZ });
        }
      }
      available = [...current.keys()].filter(key => !wanted.has(key));
      previous = centers;
    }
    while (pending.length && budget-- > 0) {
      const { key, tileX, tileZ } = pending.pop();
      const oldKey = available.pop();
      const tile = oldKey === undefined ? (unused.pop() ?? createTile()) : current.get(oldKey);
      updateTile(tile, tileX * size, tileZ * size);
      tile.visible = true;
      if (oldKey !== undefined) current.delete(oldKey);
      current.set(key, tile);
    }
    if (!pending.length) {
      for (const key of available) {
        const tile = current.get(key);
        tile.visible = false;
        unused.push(tile);
        current.delete(key);
      }
      available = [];
    }
  };
}

export function wrapSceneryCoordinate(value, origin, range) {
  const offset = value - origin;
  if (Math.abs(offset) <= range) return value;
  const width = range * 2;
  return origin - range + ((offset + range) % width + width) % width;
}

export function fadeSceneryMaterial(material, gameRenderer, origin, start, end, { spatial = false, fadeIn } = {}) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const previewOrigin = new Vector3();
  if (!material.transparent) material.alphaHash = true;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.sceneryFadeOrigin = { value: renderer === gameRenderer ? origin : previewOrigin };
    shader.uniforms.sceneryFadeStart = { value: start };
    shader.uniforms.sceneryFadeEnd = { value: end };
    if (fadeIn) {
      shader.uniforms.sceneryFadeInStart = { value: fadeIn[0] };
      shader.uniforms.sceneryFadeInEnd = { value: fadeIn[1] };
    }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying vec3 sceneryPosition;
    `).replace('#include <project_vertex>', `
      #include <project_vertex>
      sceneryPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 sceneryPosition;
      uniform vec3 sceneryFadeOrigin;
      uniform float sceneryFadeStart;
      uniform float sceneryFadeEnd;
      ${fadeIn ? 'uniform float sceneryFadeInStart, sceneryFadeInEnd;' : ''}
    `).replace('#include <alphahash_fragment>', `
      vec3 sceneryDelta = abs(sceneryPosition - sceneryFadeOrigin);
      float sceneryDistance = ${spatial ? 'length(sceneryDelta)' : 'max(sceneryDelta.x, sceneryDelta.z)'};
      diffuseColor.a *= 1.0 - smoothstep(sceneryFadeStart, sceneryFadeEnd, sceneryDistance);
      ${fadeIn ? 'diffuseColor.a *= smoothstep(sceneryFadeInStart, sceneryFadeInEnd, sceneryDistance);' : ''}
      #include <alphahash_fragment>
    `);
  };
  material.customProgramCacheKey = () => key + ':scenery-fade:' + spatial + ':' + Boolean(fadeIn);
}
