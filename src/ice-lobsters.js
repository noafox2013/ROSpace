import * as THREE from 'three';
import { organicGeometry, tubeGeometry } from './alien-wildlife.js';
import { alignLimb, solveLimbJoint } from './astronaut-rig.js';
import { sceneryGridCenters } from './scenery-streaming.js';
import { detailMaterial, surfaceFinish } from './surface-detail.js';

const cellSize = 44;
const fullCircle = 2 * Math.PI;
const legRoots = [0.42, 0.20, -0.04, -0.27];

function random(x, z, salt = 0) {
  const value = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function makeLobsterParts() {
  const shell = detailMaterial(surfaceFinish(new THREE.MeshPhysicalMaterial({
    color: 0x548491, roughness: 0.34, clearcoat: 0.42, clearcoatRoughness: 0.28, vertexColors: true,
  }), 'crystal'));
  const rim = detailMaterial(surfaceFinish(new THREE.MeshPhysicalMaterial({
    color: 0xb5d7db, roughness: 0.49, clearcoat: 0.2, vertexColors: true,
  }), 'crystal'));
  const membrane = detailMaterial(surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x253e4c, roughness: 0.82, vertexColors: true,
  }), 'organic'));
  const eye = new THREE.MeshPhysicalMaterial({ color: 0x101823, roughness: 0.17, clearcoat: 0.9 });
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  sphere.setAttribute('color', new THREE.Float32BufferAttribute(
    new Float32Array(sphere.attributes.position.count * 3).fill(1), 3,
  ));
  function tapered(points, scales) {
    const geometry = tubeGeometry(points, scales, 8);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(
      new Float32Array(geometry.attributes.position.count * 3).fill(1), 3,
    ));
    return geometry;
  }
  return {
    shell, rim, membrane, eye, sphere,
    torso: organicGeometry(0.31, 0.23, 0.53, 19, 24),
    head: organicGeometry(0.24, 0.17, 0.23, 21, 20),
    segment: organicGeometry(1, 1, 1, 27, 16),
    claw: organicGeometry(0.17, 0.112, 0.29, 51, 20),
    arm: tapered([[0, 0, 0], [0.12, -0.12, 0.12], [0.26, -0.16, 0.38]], [0.106, 0.086, 0.058]),
    fixedFinger: tapered([[0.105, 0, 0.13], [0.158, -0.004, 0.30], [0.09, -0.026, 0.44], [0.009, -0.02, 0.49]], [0.083, 0.072, 0.041, 0.003]),
    movingFinger: tapered([[-0.083, 0, 0.12], [-0.127, 0.014, 0.28], [-0.067, 0.018, 0.42], [0.001, -0.007, 0.44]], [0.066, 0.055, 0.03, 0.003]),
    antenna: tapered([[0, 0, 0], [0.11, 0.22, 0.21], [0.20, 0.30, 0.5], [0.31, 0.22, 0.81]], [0.024, 0.016, 0.009, 0.0018]),
    rostrum: tapered([[0, 0, 0], [0, 0.035, 0.14], [0, 0.016, 0.28]], [0.088, 0.055, 0.005]),
  };
}

function part(parent, geometry, material, x, y, z, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.fromArray(scale);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeLobster(parent, parts) {
  const root = new THREE.Group();
  root.name = 'alien-ice-lobster';
  parent.add(root);
  const body = new THREE.Group();
  root.add(body);
  const { shell, rim, membrane, eye, sphere, segment } = parts;
  part(body, parts.torso, shell, 0, 0.53, 0.05);
  part(body, segment, membrane, 0, 0.38, 0.03, [0.285, 0.095, 0.47]);
  part(body, parts.head, shell, 0, 0.55, 0.47);
  part(body, parts.rostrum, rim, 0, 0.59, 0.53);

  const tail = [];
  let tailRoot = body;
  for (let index = 0; index < 5; index++) {
    const hinge = new THREE.Group();
    hinge.position.set(0, index === 0 ? 0.44 : -0.026, index === 0 ? -0.35 : -0.13);
    tailRoot.add(hinge);
    const width = 0.24 - index * 0.022;
    part(hinge, segment, membrane, 0, -0.033, -0.08, [width * 0.94, 0.084, 0.108]);
    part(hinge, segment, index % 2 ? rim : shell, 0, 0.01, -0.082, [width, 0.103 - index * 0.008, 0.124]);
    tail.push(hinge);
    tailRoot = hinge;
  }
  part(tailRoot, segment, shell, 0, -0.023, -0.22, [0.085, 0.041, 0.18]);
  const claws = [], antennae = [], legs = [];
  for (const side of [-1, 1]) {
    const outerFan = part(tailRoot, segment, rim, side * 0.105, -0.028, -0.22, [0.09, 0.033, 0.164]);
    outerFan.rotation.y = side * -0.39;
    part(body, sphere, membrane, side * 0.17, 0.63, 0.57, [0.036, 0.046, 0.073]).rotation.y = side * 0.38;
    part(body, sphere, eye, side * 0.207, 0.65, 0.63, [0.045, 0.041, 0.042]);
    const antenna = part(body, parts.antenna, rim, side * 0.118, 0.62, 0.63, [side, 1, 1]);
    antenna.castShadow = false;
    antennae.push({ mesh: antenna, side });
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.19, 0.49, 0.29);
    shoulder.scale.x = side;
    body.add(shoulder);
    part(shoulder, parts.arm, shell, 0, 0, 0);
    const claw = new THREE.Group();
    claw.position.set(0.28, -0.17, 0.43);
    claw.scale.setScalar(side < 0 ? 1.09 : 0.88);
    shoulder.add(claw);
    part(claw, parts.claw, shell, 0, 0, 0.08);
    part(claw, parts.fixedFinger, rim, 0, 0, 0.08);
    const pincer = part(claw, parts.movingFinger, shell, -0.02, 0, 0.09);
    claws.push({ shoulder, pincer, side });

    for (const [index, z] of legRoots.entries()) {
      const upper = part(root, sphere, shell, 0, 0, 0, [0.048, 1, 0.051]);
      const lower = part(root, sphere, rim, 0, 0, 0, [0.031, 1, 0.033]);
      const joint = part(root, sphere, membrane, 0, 0, 0, [0.045, 0.045, 0.045]);
      legs.push({
        side, index, upper, lower, joint,
        hip: new THREE.Vector3(side * 0.23, 0.43, z),
        stance: new THREE.Vector3(side * (0.57 + 0.047 * index), 0, z + 0.11 - index * 0.045),
        planted: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(),
      });
    }
  }
  return { root, body, tail, claws, antennae, legs };
}

export function createIceLobsters(scene, terrainHeight, canPlace, blocked = () => false) {
  const group = new THREE.Group();
  group.name = 'ice-biome-lobsters';
  scene.add(group);
  const actors = new Map();
  const pooled = [];
  let parts;
  let previousCells = '';
  const foot = new THREE.Vector3();
  const hip = new THREE.Vector3();
  const target = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const inverse = new THREE.Matrix4();

  function sync(explorers) {
    const centers = sceneryGridCenters(explorers[0], explorers[1], cellSize);
    const key = String(centers);
    if (key === previousCells) return;
    previousCells = key;
    const wanted = new Map();
    for (const [cx, cz] of centers) for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 2; x <= cx + 2; x++) {
      if (random(x, z) < 0.52) continue;
      const px = (x + (random(x, z, 1) - 0.5) * 0.7) * cellSize;
      const pz = (z + (random(x, z, 2) - 0.5) * 0.7) * cellSize;
      if (!canPlace(px, pz) || blocked(px, pz)) continue;
      wanted.set(`${x},${z}`, [px, pz, random(x, z, 3)]);
    }
    for (const [id, actor] of actors) {
      if (wanted.has(id)) continue;
      actor.root.visible = false;
      pooled.push(actor);
      actors.delete(id);
    }
    for (const [id, [x, z, seed]] of wanted) {
      if (actors.has(id)) continue;
      const actor = pooled.pop() ?? makeLobster(group, parts ??= makeLobsterParts());
      actor.root.position.set(x, terrainHeight(x, z), z);
      actor.root.scale.setScalar((0.85 + seed * 0.26) * 1.35);
      actor.root.rotation.y = seed * fullCircle;
      actor.root.visible = true;
      Object.assign(actor, { x, z, seed, phase: seed, age: 0, turnAt: 0, yaw: seed * fullCircle, speed: 0, course: seed * fullCircle });
      for (const leg of actor.legs) leg.initialized = false;
      actors.set(id, actor);
    }
  }

  function plantTarget(actor, leg, step) {
    target.copy(leg.stance).applyMatrix4(actor.root.matrixWorld);
    target.x += Math.sin(actor.yaw) * step;
    target.z += Math.cos(actor.yaw) * step;
    target.y = terrainHeight(target.x, target.z) + 0.019;
    return target;
  }

  function pose(actor) {
    const { root, body, age, phase, speed } = actor;
    body.position.y = Math.sin(phase * fullCircle * 2) * speed * 0.016;
    body.rotation.z = Math.sin(phase * fullCircle) * speed * 0.035;
    body.rotation.x = Math.sin(age * 1.7) * 0.013;
    for (const [index, plate] of actor.tail.entries()) {
      plate.rotation.x = Math.sin(age * 2.1 - index * 0.7) * (0.025 + speed * 0.036);
      plate.rotation.y = Math.sin(phase * fullCircle - index * 0.56) * speed * 0.095;
    }
    for (const { mesh, side } of actor.antennae) {
      mesh.rotation.x = Math.sin(age * 2.7 + side) * 0.13;
      mesh.rotation.y = Math.sin(age * 1.9 + side * 2) * 0.21;
    }
    for (const { shoulder, pincer, side } of actor.claws) {
      shoulder.rotation.x = Math.sin(phase * fullCircle + side) * speed * 0.12;
      shoulder.rotation.y = -side * (0.12 + Math.sin(age * 2 + side) * 0.075);
      pincer.rotation.y = -0.1 - (0.5 + Math.sin(age * 2.7 + side)) * 0.25;
    }

    root.updateWorldMatrix(true, false);
    body.updateMatrix();
    inverse.copy(root.matrixWorld).invert();
    for (const leg of actor.legs) {
      const cycle = (phase + leg.index * 0.24 + (leg.side < 0 ? 0.5 : 0)) % 1;
      const swing = speed > 0.06 && cycle >= 0.64;
      if (!leg.initialized) {
        leg.planted.copy(plantTarget(actor, leg, 0));
        leg.swing = false;
        leg.initialized = true;
      }
      if (swing && !leg.swing) {
        leg.from.copy(leg.planted);
        leg.to.copy(plantTarget(actor, leg, 0.12 + speed * 0.18));
      } else if (!swing && leg.swing) leg.planted.copy(leg.to);
      leg.swing = swing;
      foot.copy(leg.planted);
      if (swing) {
        const t = (cycle - 0.64) / 0.36;
        foot.lerpVectors(leg.from, leg.to, t * t * (3 - 2 * t));
        foot.y += Math.sin(t * Math.PI) * 0.095;
      }
      foot.applyMatrix4(inverse);
      hip.copy(leg.hip).applyMatrix4(body.matrix);
      bend.set(leg.side, 0.8, -0.13);
      const knee = solveLimbJoint(hip, foot, 0.36, 0.37, bend);
      alignLimb(leg.upper, hip, knee);
      alignLimb(leg.lower, knee, foot);
      leg.upper.scale.y = hip.distanceTo(knee) * 0.56;
      leg.lower.scale.y = knee.distanceTo(foot) * 0.56;
      leg.joint.position.copy(knee);
    }
  }

  function update(delta, position, partner) {
    const explorers = partner ? [position, partner] : [position];
    sync(explorers);
    for (const actor of actors.values()) {
      const p = actor.root.position;
      if (explorers.every(({ x, z }) => Math.hypot(x - p.x, z - p.z) > 125)) {
        actor.root.visible = false;
        continue;
      }
      actor.root.visible = true;
      actor.age += delta;
      if (actor.age >= actor.turnAt) {
        const pace = random(actor.seed, actor.turnAt, 8);
        const homeDistance = Math.hypot(actor.x - p.x, actor.z - p.z);
        actor.course = homeDistance > 6 ? Math.atan2(actor.x - p.x, actor.z - p.z)
          : actor.yaw + (pace - 0.5) * Math.PI * 1.65;
        actor.turnAt = actor.age + 3 + pace * 5;
      }
      const angle = Math.atan2(Math.sin(actor.course - actor.yaw), Math.cos(actor.course - actor.yaw));
      actor.yaw += THREE.MathUtils.clamp(angle, -1.8 * delta, 1.8 * delta);
      actor.root.rotation.y = actor.yaw;
      const pace = Math.abs(angle) > 1.2 ? 0.15 : 0.49 + 0.31 * actor.seed;
      const x = p.x + Math.sin(actor.yaw) * pace * delta, z = p.z + Math.cos(actor.yaw) * pace * delta;
      const ground = terrainHeight(x, z);
      if (canPlace(x, z) && !blocked(x, z) && Math.abs(ground - p.y) < 0.065) {
        p.set(x, ground, z);
        actor.speed = pace;
      } else {
        actor.speed = 0;
        actor.course = actor.yaw + Math.PI * 0.65;
      }
      actor.phase = (actor.phase + actor.speed * delta * 2.2) % 1;
      pose(actor);
    }
  }

  return { group, update };
}
