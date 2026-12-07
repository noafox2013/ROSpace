import * as THREE from 'three';
import { positionWaypoint } from './waypoint.js';

export function createPlayerGraves(scene, container, terrainHeight, itemKeys) {
  const graves = [];
  const sphere = new THREE.SphereGeometry(0.58, 32, 24);
  const seam = new THREE.TorusGeometry(0.567, 0.021, 8, 40);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9ba6ae, metalness: 0.86, roughness: 0.26 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x33414a, metalness: 0.7, roughness: 0.36 });
  const projected = new THREE.Vector3();
  const anchor = new THREE.Vector3();

  function add(owner, x, z, items, equipment, ground) {
    const object = new THREE.Mesh(sphere, steel);
    object.name = 'player-grave';
    object.position.set(x, (Number.isFinite(ground) ? ground : terrainHeight(x, z)) + 0.58, z);
    object.castShadow = object.receiveShadow = true;
    const ring = new THREE.Mesh(seam, darkSteel);
    ring.rotation.x = Math.PI / 2;
    object.add(ring);
    scene.add(object);
    const labels = [0, 1].map(() => {
      const label = document.createElement('div');
      label.className = 'grave-label';
      label.hidden = true;
      container.append(label);
      return label;
    });
    graves.push({ owner, object, labels, items, equipment, ground });
  }

  function remove(grave) {
    graves.splice(graves.indexOf(grave), 1);
    grave.object.removeFromParent();
    for (const label of grave.labels) label.remove();
  }

  function nearest(owner, position) {
    let result = null;
    let distance = Infinity;
    for (const grave of graves) {
      if (grave.owner !== owner) continue;
      const next = position.distanceToSquared(grave.object.position);
      if (next < distance) { result = grave; distance = next; }
    }
    return result;
  }

  function updateLabels(views, names, height) {
    const waypoints = views.map((view, index) => view && nearest(index, view.position));
    for (const grave of graves) {
      anchor.copy(grave.object.position).y += 0.95;
      grave.labels.forEach((label, index) => {
        const view = views[index];
        label.hidden = true;
        if (!view) return;
        const { camera, offset, width, position } = view;
        camera.updateMatrixWorld(true);
        projected.copy(anchor).project(camera);
        const distance = position.distanceTo(grave.object.position);
        const inView = Math.abs(projected.x) < 0.94 && Math.abs(projected.y) < 0.94 && Math.abs(projected.z) < 1;
        const showWaypoint = waypoints[index] === grave && (!inView || distance > 80);
        if (!showWaypoint && (!inView || distance > 80)) return;
        const placement = showWaypoint ? positionWaypoint(anchor, camera, width, height) : {
          x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2,
        };
        const name = `Grab von ${names[grave.owner]}`;
        const text = showWaypoint ? `${name} · ${Math.round(distance)} m` : name;
        if (label.textContent !== text) label.textContent = text;
        label.style.left = `${offset + placement.x}px`;
        label.style.top = `${placement.y}px`;
        label.hidden = false;
      });
    }
  }

  function snapshot() {
    return graves.map(({ owner, object, items, equipment, ground }) => ({ owner, x: object.position.x, z: object.position.z,
      items, equipment, ...(Number.isFinite(ground) ? { ground } : {}) }));
  }

  function clear() {
    for (const grave of [...graves]) remove(grave);
  }

  function restore(saved) {
    clear();
    if (!Array.isArray(saved)) return;
    for (const grave of saved) {
      if (!grave || ![0, 1].includes(grave.owner) || !Number.isFinite(grave.x) || !Number.isFinite(grave.z)) continue;
      const items = Object.fromEntries(itemKeys.filter(key => Number.isSafeInteger(grave.items?.[key]) && grave.items[key] > 0)
        .map(key => [key, grave.items[key]]));
      if (items.blueCrystals) items.blueCrystals = Math.min(items.blueCrystals, items.crystals ?? 0);
      add(grave.owner, grave.x, grave.z, items, grave.equipment === true, grave.ground);
    }
  }

  return { add, remove, nearest, updateLabels, snapshot, restore, clear,
    holdsEquipment: owner => graves.some(grave => grave.owner === owner && grave.equipment),
  };
}
