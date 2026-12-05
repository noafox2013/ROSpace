import * as THREE from 'three';

const palette = {
  white: ['Weiss', 0xf4f1e6], silver: ['Silber', 0xbcc9d7], grey: ['Grau', 0x8b939e],
  graphite: ['Graphit', 0x515b65], black: ['Schwarz', 0x262a2d], sand: ['Sandbeige', 0xd5b58b],
  bronze: ['Bronze', 0x966547], rust: ['Kupferrot', 0xc75b36], red: ['Rot', 0xe14a52],
  burgundy: ['Bordeaux', 0x863742], orange: ['Orange', 0xf58d3e], gold: ['Gold', 0xdab24f],
  yellow: ['Gelb', 0xf0d75d], lime: ['Limette', 0xa5cf4a], olive: ['Olivgrün', 0x879664],
  green: ['Grün', 0x5fa581], forest: ['Waldgrün', 0x39704d], mint: ['Mintgrün', 0x8be2be],
  teal: ['Türkis', 0x35c5c5], ice: ['Eisblau', 0x53a6cf], blue: ['Blau', 0x548cd4],
  cobalt: ['Kobaltblau', 0x3556b9], navy: ['Marineblau', 0x293858], violet: ['Violett', 0x936bc2],
  lavender: ['Lavendel', 0xc1a4e5], magenta: ['Magenta', 0xc94c98], pink: ['Rosa', 0xed92b5],
};

function storedColor(value) {
  return typeof value === 'string' && Object.hasOwn(palette, value) ? value : 'original';
}

function createPreview(renderer, astronaut, canvases, environment) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  const model = astronaut.clone();
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.visible = true;
  scene.add(model, new THREE.HemisphereLight(0xfff1dd, 0x928f9f, 1.9));
  const key = new THREE.DirectionalLight(0xffe6cd, 2.1);
  key.position.set(-3, 4, 5);
  scene.add(key);
  const camera = new THREE.OrthographicCamera(-1.048, 1.048, 1.31, -1.31, 0.1, 12);
  camera.position.set(2.5, 0.95, 5);
  camera.lookAt(0, 0.19, 0);
  const { width, height } = canvases[0];
  const target = new THREE.WebGLRenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
  const contexts = canvases.map(canvas => canvas.getContext('2d'));
  const pixels = new Uint8Array(width * height * 4);
  const preview = contexts[0].createImageData(width, height);

  function render(index) {
    const previousTarget = renderer.getRenderTarget();
    const previousFace = renderer.getActiveCubeFace();
    const previousLevel = renderer.getActiveMipmapLevel();
    const previousAlpha = renderer.getClearAlpha();
    try {
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(0);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    } finally {
      renderer.setClearAlpha(previousAlpha);
      renderer.setRenderTarget(previousTarget, previousFace, previousLevel);
    }
    const rowSize = width * 4;
    for (let y = 0; y < height; y++) {
      const start = (height - y - 1) * rowSize;
      preview.data.set(pixels.subarray(start, start + rowSize), y * rowSize);
    }
    contexts[index].putImageData(preview, 0, 0);
  }
  return { model, render };
}

export function createAstronautCustomizer({ inventories, renderer, environment, astronaut, clonePartnerNode, parts }) {
  const preview = createPreview(renderer, astronaut, inventories.map(({ elements }) => elements['astronaut-preview']), environment);
  const playerColors = [{}, {}];
  const partByKey = new Map(parts.map(part => [part.key, part]));
  const globalParts = new Map();
  const partByMesh = new Map();
  const previewBindings = [];

  for (const part of parts) {
    if (!part.roots) {
      for (const material of part.surfaces) globalParts.set(material, part);
      continue;
    }
    for (const root of part.roots) root.traverse(node => {
      if (!node.isMesh) return;
      const assigned = partByMesh.get(node) ?? new Map();
      for (const surface of part.surfaces) assigned.set(surface, part);
      partByMesh.set(node, assigned);
    });
  }

  const paints = new Map(parts.map(part => [part, new Map()]));
  function getPaint(part, source, inherited) {
    const cache = paints.get(part);
    if (cache.has(source)) return cache.get(source);
    const variants = [source.clone(), source.clone()];
    for (const material of variants) {
      material.onBeforeCompile = source.onBeforeCompile;
      material.customProgramCacheKey = source.customProgramCacheKey;
    }
    const base = part.surfaces[0].color;
    const shade = source === part.surfaces[0] ? 1 : Math.min(1, 0.55 + 0.45 *
      Math.max(source.color.r, source.color.g, source.color.b) / Math.max(base.r, base.g, base.b));
    const original = source.color.clone();
    const inheritedBase = inherited?.surfaces[0].color;
    const inheritedShade = inheritedBase && new THREE.Color(original.r / inheritedBase.r,
      original.g / inheritedBase.g, original.b / inheritedBase.b);
    const paint = { variants, original, shade, inherited, inheritedShade };
    cache.set(source, paint);
    return paint;
  }

  function bindMaterials(node, previewNode) {
    if (node.isMesh) {
      const multiple = Array.isArray(node.material);
      const sources = multiple ? node.material : [node.material];
      const assignments = sources.map(source => {
        const inherited = globalParts.get(source);
        const part = partByMesh.get(node)?.get(source) ?? inherited;
        return part ? getPaint(part, source, inherited) : null;
      });
      if (assignments.some(Boolean)) {
        const partnerNode = clonePartnerNode(node);
        const partnerSources = multiple ? partnerNode.material : [partnerNode.material];
        const variants = [sources, partnerSources].map((originals, index) => {
          const materials = originals.map((source, i) => assignments[i]?.variants[index] ?? source);
          return multiple ? materials : materials[0];
        });
        [node.material, partnerNode.material] = variants;
        previewBindings.push({ node: previewNode, variants });
      }
    }
    node.children.forEach((child, index) => bindMaterials(child, previewNode.children[index]));
  }
  bindMaterials(astronaut, preview.model);

  function applyColors(index) {
    const colors = playerColors[index];
    for (const [part, sources] of paints) {
      const chosen = palette[colors[part.key]];
      for (const { variants, original, shade, inherited, inheritedShade } of sources.values()) {
        const material = variants[index];
        const baseChoice = palette[colors[inherited?.key]];
        if (chosen && inherited === part) material.color.setHex(chosen[1]).multiply(inheritedShade);
        else if (chosen) material.color.setHex(chosen[1]).multiplyScalar(shade);
        else if (baseChoice) material.color.setHex(baseChoice[1]).multiply(inheritedShade);
        else material.color.copy(original);
      }
    }
  }

  function baseColor(part, index) {
    const surface = part.surfaces[0];
    const inherited = globalParts.get(surface);
    const inheritedChoice = palette[playerColors[index][inherited?.key]];
    return part !== inherited && inheritedChoice ? new THREE.Color(inheritedChoice[1]) : surface.color;
  }

  const panels = inventories.map(({ elements }, index) => {
    const toggle = elements['astronaut-customize'];
    const section = elements['astronaut-customizer'];
    const canvas = elements['astronaut-preview'];
    const partList = elements['astronaut-parts'];
    const swatchList = elements['astronaut-palette'];
    const selectedPartLabel = elements['astronaut-selected-part'];
    const selectedColorLabel = elements['astronaut-selected-color'];
    let selected = parts[0];
    let rotation = 0;

    const partButtons = new Map();
    for (const part of parts) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.astronautPart = part.key;
      const chip = document.createElement('span');
      chip.className = 'astronaut-part-color';
      chip.setAttribute('aria-hidden', 'true');
      button.append(part.label, chip);
      partList.append(button);
      partButtons.set(part, { button, chip });
    }
    const swatches = new Map();
    for (const [key, [label, color]] of Object.entries({ original: ['Original', 0], ...palette })) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.astronautColor = key;
      button.setAttribute('aria-label', label);
      button.title = label;
      button.style.setProperty('--paint', `#${color.toString(16).padStart(6, '0')}`);
      const brightness = new THREE.Color(color).getHSL({}).l;
      button.style.setProperty('--check-color', brightness > 0.36 ? '#191513' : '#fff');
      swatchList.append(button);
      swatches.set(key, button);
    }

    function updateControls() {
      for (const [part, { button, chip }] of partButtons) {
        const chosen = palette[playerColors[index][part.key]];
        const color = chosen ? new THREE.Color(chosen[1]) : baseColor(part, index);
        chip.style.setProperty('--paint', `#${color.getHexString()}`);
        button.setAttribute('aria-pressed', String(part === selected));
      }
      const value = playerColors[index][selected.key];
      const original = swatches.get('original');
      const color = baseColor(selected, index);
      original.style.setProperty('--paint', `#${color.getHexString()}`);
      original.style.setProperty('--check-color', color.getHSL({}).l > 0.36 ? '#191513' : '#fff');
      for (const [key, button] of swatches) button.setAttribute('aria-pressed', String(key === value));
      selectedPartLabel.textContent = selected.label;
      selectedColorLabel.textContent = palette[value]?.[0] ?? 'Original';
    }

    function render() {
      for (const { node, variants } of previewBindings) node.material = variants[index];
      preview.model.rotation.y = rotation;
      preview.render(index);
    }

    function setExpanded(expanded) {
      section.hidden = !expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
      if (!expanded) return;
      selected = parts[0];
      partList.scrollTop = 0;
      rotation = 0;
      updateControls();
      render();
      section.scrollIntoView({ block: 'start' });
    }

    partList.addEventListener('click', event => {
      const button = event.target.closest('button[data-astronaut-part]');
      if (!button) return;
      const part = partByKey.get(button.dataset.astronautPart);
      if (Boolean(part.previewBack) !== Boolean(selected.previewBack)) {
        rotation = part.previewBack ? Math.PI : 0;
        render();
      }
      selected = part;
      updateControls();
    });
    swatchList.addEventListener('click', event => {
      const button = event.target.closest('button[data-astronaut-color]');
      if (!button) return;
      playerColors[index][selected.key] = button.dataset.astronautColor;
      applyColors(index);
      updateControls();
      render();
    });
    elements['astronaut-reset'].addEventListener('click', () => {
      restorePlayer(index);
      updateControls();
      render();
    });
    function rotate(angle) {
      rotation += angle;
      render();
    }
    elements['astronaut-turn-left'].addEventListener('click', () => rotate(-Math.PI / 4));
    elements['astronaut-turn-right'].addEventListener('click', () => rotate(Math.PI / 4));
    let drag = null;
    let pendingFrame = null;
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return;
      drag = { id: event.pointerId, x: event.clientX };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id) return;
      rotation += (event.clientX - drag.x) * 0.014;
      drag.x = event.clientX;
      if (pendingFrame !== null) return;
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = null;
        if (!section.hidden) render();
      });
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    toggle.addEventListener('click', () => setExpanded(section.hidden));
    return setExpanded;
  });

  function restorePlayer(index, saved) {
    playerColors[index] = Object.fromEntries(parts.map(({ key }) => [key, storedColor(saved?.[key])]));
    applyColors(index);
  }

  return {
    collapse: index => panels[index](false),
    restore(saved) {
      for (const setExpanded of panels) setExpanded(false);
      playerColors.forEach((_, index) => restorePlayer(index, saved?.[index]));
    },
    snapshot: () => playerColors.map(colors => ({ ...colors })),
  };
}
