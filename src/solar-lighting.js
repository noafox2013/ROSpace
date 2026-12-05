import * as THREE from 'three';
import { PLANET_RADIUS } from './planet-horizon.js';

export const SUN_ANGULAR_DIAMETER = 1.8;

export function configureSunOcclusion(sun,planetHeight) {
  // Behind all opaque geometry and before translucent terrain, glass and dust.
  sun.renderOrder=-5;
  sun.material.onBeforeCompile=shader=>{
    shader.uniforms.solarPlanetHeight=planetHeight;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 solarWorldRay;`);
    shader.vertexShader=shader.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;',`
      solarWorldRay = inverseTransformDirection(mvPosition.xyz,viewMatrix);
      gl_Position = projectionMatrix * mvPosition;
      // Its apparent size is preserved, but its depth is the sky's far plane.
      gl_Position.z = gl_Position.w;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 solarWorldRay;
      uniform float solarPlanetHeight;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float height=max(0.1,solarPlanetHeight);
      float radius=${PLANET_RADIUS.toFixed(1)};
      float horizon=-sqrt(height*(2.0*radius+height))/(radius+height);
      float elevation=normalize(solarWorldRay).y;
      float edge=max(0.00001,fwidth(elevation)*0.5);
      diffuseColor.a*=smoothstep(horizon-edge,horizon+edge,elevation);
    `);
  };
  sun.material.customProgramCacheKey=()=> 'solar-background-depth-v1';
}

export function solarLighting(elevation,storm=0) {
  const height=THREE.MathUtils.clamp(elevation,-1,1);
  const dust=THREE.MathUtils.clamp(storm,0,1);
  const daylight=THREE.MathUtils.smoothstep(height,-0.18,0.4);
  const transmission=1-Math.exp(-6*Math.max(0,height));
  const direct=THREE.MathUtils.smoothstep(height,-0.015,0.055)*(0.16+transmission*0.84);
  return {
    daylight,
    direct:3.4*direct*(1-dust*0.94),
    ambient:THREE.MathUtils.lerp(0.38,1.15,daylight)*(1-dust*0.35),
    warmth:THREE.MathUtils.smoothstep(height,0,0.65),
    exposure:THREE.MathUtils.lerp(1.05,0.95,daylight),
    environment:THREE.MathUtils.lerp(0.045,0.65,daylight)*(1-dust*0.6),
    sunOpacity:THREE.MathUtils.smoothstep(height,-0.009,0.009)*Math.pow(1-dust,3),
  };
}

// Prefilter the same sky and ground colors used for the visible atmosphere.
export function createDesertEnvironment(renderer) {
  const width = 128, height = 64;
  const data = new Float32Array(width * height * 4);
  const directions = Array.from({ length: width * height }, (_, index) => {
    const latitude = ((Math.floor(index / width) + 0.5) / height - 0.5) * Math.PI;
    const longitude = ((index % width + 0.5) / width - 0.5) * Math.PI * 2;
    const horizontal = Math.cos(latitude);
    return new THREE.Vector3(Math.cos(longitude) * horizontal, Math.sin(latitude), Math.sin(longitude) * horizontal);
  });
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  const generator = new THREE.PMREMGenerator(renderer);
  const color = new THREE.Color();
  const twilight = new THREE.Color(0xffa369);
  const sunlight = new THREE.Color();
  const noonSunlight = new THREE.Color(0xfff4e5);
  const stormColor = new THREE.Color(0x8c7163);
  const previousSun = new THREE.Vector3();
  let previousNight = -1, previousStorm = -1, previousDawn = -1;
  let environment;

  function update(top, horizon, ground, sun, dawn, night, storm) {
    const fullNight = night === 1 && previousNight === 1;
    if ((fullNight || sun.dot(previousSun) > 0.9994) && Math.abs(night - previousNight) < 0.04
        && Math.abs(storm - previousStorm) < 0.05 && Math.abs(dawn - previousDawn) < 0.04) return;
    previousSun.copy(sun);
    previousNight = night;
    previousStorm = storm;
    previousDawn = dawn;
    sunlight.set(0xffb177).lerp(noonSunlight, THREE.MathUtils.smoothstep(sun.y, 0, 0.55));
    const visibility = THREE.MathUtils.smoothstep(sun.y, -0.025, 0.09) * (1 - storm) ** 2;
    for (let i = 0; i < directions.length; i++) {
      const direction = directions[i];
      const elevation = direction.y;
      const alignment = Math.max(0, sun.dot(direction));
      const horizonGlow = Math.exp(-((elevation - 0.04) ** 2) * 75) * alignment ** 4;
      const warmHaze = dawn * horizonGlow * (1 - storm) * 0.48;
      const solarReflection = (alignment ** 256 * 2.4 + alignment ** 28 * 0.12) * visibility;
      color.copy(horizon).lerp(top, THREE.MathUtils.smoothstep(elevation, 0.03, 0.88));
      color.lerp(ground, 1 - THREE.MathUtils.smoothstep(elevation, -0.11, 0.015));
      color.lerp(twilight, warmHaze).lerp(stormColor, storm * (1 - night * 0.8) * 0.4);
      data[i * 4] = color.r + sunlight.r * solarReflection;
      data[i * 4 + 1] = color.g + sunlight.g * solarReflection;
      data[i * 4 + 2] = color.b + sunlight.b * solarReflection;
      data[i * 4 + 3] = 1;
    }
    texture.needsUpdate = true;
    environment = generator.fromEquirectangular(texture, environment);
  }

  update(new THREE.Color(0x729fc7), new THREE.Color(0xc7c7bc), new THREE.Color(0xba8165),
    new THREE.Vector3(0, 1, 0), 0, 0, 0);
  return { texture: environment.texture, update };
}
