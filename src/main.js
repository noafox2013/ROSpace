import './styles.css';
import { controllerLookPixelsPerSecond, createPlayerGamepadReader, createTapHoldButton } from './gamepad.js';
import { createGamepadCursor } from './gamepad-cursor.js';
import { scrollMenuWithWheel } from './menu-scrolling.js';
import { createSplitScreenPartner, partnerKeys } from './split-screen.js';
import { duneHeight } from './dunes.js';
import { desertLandformHeight } from './desert-landforms.js';
import { createCopperMines, COPPER_ORE_YIELD } from './copper-mines.js';
import { createGoldCaves, GOLD_YIELD } from './gold-caves.js';
import { createTerrainTileWindow, fadeSceneryMaterial, wrapSceneryCoordinate } from './scenery-streaming.js';
import { createBuildingVisibility } from './building-visibility.js';
import { createSandstorm } from './sandstorm.js';
import { createTornadoFlight } from './sand-tornado.js';
import { damageHealth, updateHealthRecovery, applyFallDamage, HEALTH_RECOVERY_DELAY } from './player-health.js';
import { activateArchive, recoverFuelTank, repairSpacecraft, spacecraftRepairBlocker, LANDING_STRUT_COPPER_COST, SPACECRAFT_SALT_COST } from './spacecraft-repair.js';
import { canRepairTruck, repairTruck, TRUCK_CANISTER_COUNT, TRUCK_COPPER_COST } from './truck-repair.js';

const tornadoFlight = createTornadoFlight();
const partnerTornadoFlight = createTornadoFlight();
import { abandonedLocation, createAbandonedBuilding } from './abandoned-building.js';
import { createServiceGarage, garageFloorClearance, garageGroundEdge, garageLocation } from './service-garage.js';
import { createTruckClimb } from './truck-boarding.js';
import { createTruckDrive, truckOverlapsBox, TRUCK_HALF_LENGTH, TRUCK_HALF_WIDTH } from './truck-driving.js';
import { createTruckMiningLaser } from './truck-mining-laser.js';
import { createTruckView, moveTruckLook, positionTruckCamera } from './truck-camera.js';
import { createScanner } from './scanner.js';
import { createSpacecraft, spacecraftLocation, spacecraftSpawnZ } from './spacecraft.js';
import { createPartnerVehicles, partnerGarageLocation, partnerSpacecraftLocation } from './partner-vehicles.js';
import { createWatchtower, watchtowerLocation } from './watchtower.js';
import { canRecoverLandingStrut, createSpaceTreasure, treasureLocation } from './space-treasure.js';
import { positionWaypoint } from './waypoint.js';
import { createPlayerGraves } from './player-graves.js';
import { createToolCooldown } from './tool-cooldown.js';
import { solarLighting, createDesertEnvironment, configureSunOcclusion, SUN_ANGULAR_DIAMETER } from './solar-lighting.js';
import { installFlashlightShadows } from './flashlight-shadows.js';
import { createSceneRayTracing } from './scene-ray-tracing.js';
import { createGameAudio } from './audio.js';
const audio = createGameAudio();
let partnerAudio;
for (const event of ['pointerdown', 'keydown']) document.addEventListener(event, () => audio.unlock(), { capture: true });
document.addEventListener('click', event => { if (event.target.closest('button')) audio.play('ui'); });
const soundToggle = document.querySelector('#sound-toggle');
soundToggle.checked = localStorage.getItem('rust-mesa-muted') !== 'true';
audio.setMuted(!soundToggle.checked);
soundToggle.addEventListener('change', () => {
  audio.setMuted(!soundToggle.checked);
  partnerAudio?.setMuted(!soundToggle.checked);
  localStorage.setItem('rust-mesa-muted', String(!soundToggle.checked));
});
import { baseLocation, baseLayout, createPlanetaryBase, catalog, purchase, resourceMarket, resourceAmount, sellResource, positionBaseCamera } from './base.js';
import { transferResource } from './inventory-resources.js';
import { readSaves, writeSave, deleteSave } from './saves.js';
import { setupLanguage } from './language.js';
setupLanguage();
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createSandworm } from './sandworm.js';
import { createAlienWildlife, wildlifeRenderDistance } from './alien-wildlife.js';
import { createIceLobsters } from './ice-lobsters.js';
import { createCurseMessage, isCurseMessage } from './curse-message.js';
import { createNaturalStoneGeometry, createNaturalStoneMaterial, stoneSupportHeight } from './natural-stone.js';
import { createTerrainSurfaceMaterial } from './terrain-surface.js';
import { ICE_BIOME_COVERAGE, sampleIceCoverage } from './terrain-biomes.js';
import { createIceCrystals, SALT_YIELD } from './ice-crystals.js';
import { createCloudNoiseTexture, daylightCloudShader } from './daylight-clouds.js';
import { detailSceneSurfaces, surfaceFinish } from './surface-detail.js';
import { installPlanetHorizon, cameraDrawDistance, TERRAIN_TILE_SIZE, CLEAR_FOG_NEAR, CLEAR_FOG_FAR } from './planet-horizon.js';
import { astronautAnatomy, sampleAstronautStep, sampleAstronautFlight, smoothMinimum, solveLimbJoint, alignLimb, poseAstronautArms, poseAstronautHand } from './astronaut-rig.js';
import { createEquipmentMaterials, createAstronautBoot, createChestConsole, createLifeSupportPack, createAstronautHelmet } from './astronaut-equipment.js';
import { createAstronautCustomizer } from './astronaut-customization.js';
import { createJetpackExhaust } from './jetpack-exhaust.js';
import { createSuitFabric, createClothCapsule, createPaddedPanel, addFabricSeam } from './suit-fabric.js';

const canvas = document.querySelector('#game-canvas');
const archiveMenu = document.querySelector('#archive-menu');
const towerMenu = document.querySelector('#watchtower-menu');
let screenshotMode = false;
let screenshotPending = false;
const screenshotHint = document.querySelector('#screenshot-hint');
function setScreenshotMode(active) {
  if (active === screenshotMode) return;
  if (active) {
    pausedAt = performance.now();
    state.jetpackActive = false;
    activeKeys.clear();
    updateMovementInputs();
    audio.silence();
    partnerAudio?.silence();
  } else {
    if (pausedAt !== null) dayStartedAt += performance.now() - pausedAt;
    pausedAt = null;
  }
  screenshotMode = active;
  document.querySelector('#app').classList.toggle('screenshot-mode', active);
  screenshotHint.hidden = !active;
  screenshotHint.textContent = 'Screenshotmodus · Linksklick: Bild speichern · O: Zurück';
  state.laserActive = false;
}
function saveGameScreenshot() {
  if (screenshotPending) return;
  screenshotPending = true;
  try {
    renderGameScene();
    canvas.toBlob(blob => {
      screenshotPending = false;
      if (!blob) { screenshotHint.textContent = 'Screenshot konnte nicht gespeichert werden.'; return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Rust-Mesa-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      screenshotHint.textContent = 'Screenshot gespeichert.';
    }, 'image/png');
  } catch {
    screenshotPending = false;
    screenshotHint.textContent = 'Screenshot konnte nicht gespeichert werden.';
  }
}
const firstPersonCrosshair = document.querySelector('#first-person-crosshair');
const partnerCrosshair = document.querySelector('#partner-crosshair');
function createRockProgress(selector) {
  const element = document.querySelector(selector);
  return { element, time: element.querySelector('strong'), bar: element.querySelector('progress'), rock: null, hitTime: 0 };
}
const primaryRockProgress = createRockProgress('#rock-progress');
const partnerRockProgress = createRockProgress('#partner-rock-progress');
const rockDestructionTime = 1.5;
const laserRange = 320;
const laserShotSpeed = 34;
const laserShotDamage = 0.06;
const toolCooldownDuration = 0.5;
const playerTools = Array.from({ length: 2 }, () => ({
  jetpack: createToolCooldown(toolCooldownDuration),
  laser: createToolCooldown(toolCooldownDuration),
}));
const [primaryTools, partnerTools] = playerTools;
const playerLaserDamage = 7;
const playerBeamInterval = 0.5;
const spacecraftShotSpeed = 100;
const spacecraftShotInterval = 0.2;
const spacecraftShotDamage = 0.3;

const rockProgressBounds = new THREE.Box3();
const rockProgressPosition = new THREE.Vector3();
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const healthEl = document.querySelector('#health');
const healthBar = document.querySelector('#health-bar');
const overlay = document.querySelector('#overlay');
const overlayTitle = document.querySelector('#overlay-title');
const overlayCopy = document.querySelector('#overlay-copy');
const startButton = document.querySelector('#start-button');
const splitScreenToggle = document.querySelector('#split-screen-toggle');
const singleControllerPlayer = document.querySelector('#single-controller-player');
const singleControllerSetting = document.querySelector('#single-controller-setting');
const controllerConnections = ['#primary-controller-connection', '#partner-controller-connection'].map(selector => document.querySelector(selector));
const partnerControllerConnectHint = document.querySelector('#partner-controller-connect-hint');
const previousControllerConnections = [undefined, undefined];
singleControllerPlayer.value = localStorage.getItem('rust-mesa-single-controller') === '1' ? '1' : '0';
singleControllerPlayer.addEventListener('change', () => localStorage.setItem('rust-mesa-single-controller', singleControllerPlayer.value));
const splitScreenOverlay = document.querySelector('#split-screen-overlay');
const partnerControllerControls = document.querySelector('#partner-controller-controls');
const partnerHealth = document.querySelector('#partner-health');
const partnerHealthBar = document.querySelector('#partner-health-bar');
const partnerCors = document.querySelector('#partner-cors');
const partnerTradeHint = document.querySelector('#partner-trade-hint');
const partnerVehicleHint = document.querySelector('#partner-vehicle-hint');
const graveHint = document.querySelector('#grave-hint');
const nameInputs = [...document.querySelectorAll('[data-player-name]')];
const playerNameLabels = [...document.querySelectorAll('[data-player-name-label]')];
let playerNames = ['Spieler 1', 'Spieler 2'];
const personalItemKeys = ['stones', 'copper', 'gold', 'salt', 'crystals', 'blueCrystals', 'laserLevel', 'jetpackLevel', 'scannerLevel', 'wormHorns',
  'fuelTank', 'landingStrut', 'spacecraftRepaired'];
const emptyPersonalItems = () => Object.fromEntries(personalItemKeys.map(key => [key, 0]));
const graveItemKeys = ['cors', ...personalItemKeys.filter(key => key !== 'spacecraftRepaired')];
const sharedInventoryKeys = ['passKey', 'truckCanister', 'truckBumper'];
const playerDeaths = [null, null];
const partnerVitals = { ...emptyPersonalItems(), running: true, health: 100, cors: 0, healthRecoveryDelay: 0,
  fallDistance: 0, hurtCooldown: 0, hurtFlash: 0, playerBeamCooldown: 0 };
let partnerOnLift = false;
let partnerSeatedBench = null;
let partnerWeaponMode = 'beam';
let partnerSpacecraftShotCooldown = 0;
let partnerVehicles;
let partnerTruckLaser;
let truckLaserFiring = false;
let splitScreenEnabled = false;
const leftControl = document.querySelector('#left-control');
const rightControl = document.querySelector('#right-control');
const inventory = document.querySelector('#inventory');
const inventoryWindows = [inventory, clonePartnerDialog(inventory)].map((dialog, index) => {
  const prefix = index ? 'partner-' : '';
  const elements = Object.fromEntries([...dialog.querySelectorAll('[id]')].map(element =>
    [element.id.slice(prefix.length), element]));
  if (index) elements['inventory-toggle-key'].textContent = 'U';
  return { dialog, elements, partner: Boolean(index) };
});
const pauseMenu = document.querySelector('#pause-menu');
const vehicleCallMenu = document.querySelector('#vehicle-call-menu');
const vehicleCallStatus = document.querySelector('#vehicle-call-status');
const vehicleCallPlayer = document.querySelector('#vehicle-call-player');
const vehicleCallButtons = [...vehicleCallMenu.querySelectorAll('[data-call-vehicle]')];
let vehicleCallPartner = false;
const tradeMenu = document.querySelector('#trade-menu');
const truckRepairMenu = document.querySelector('#truck-repair-menu');
const truckRepairConfirm = document.querySelector('#truck-repair-confirm');
const truckPartHint = document.querySelector('#truck-part-hint');
const sellMenu = document.querySelector('#sell-menu');
function clonePartnerDialog(dialog) {
  const copy = dialog.cloneNode(true);
  const ids = new Map();
  for (const element of [copy, ...copy.querySelectorAll('[id]')]) {
    ids.set(element.id, `partner-${element.id}`);
    element.id = ids.get(element.id);
  }
  const references = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for'];
  const selector = references.map(attribute => `[${attribute}]`).join(',');
  for (const element of [copy, ...copy.querySelectorAll(selector)]) {
    for (const attribute of references) {
      const value = element.getAttribute(attribute);
      if (value) element.setAttribute(attribute, value.split(/\s+/).map(id => ids.get(id) ?? id).join(' '));
    }
  }
  dialog.after(copy);
  return copy;
}
const tradingWindows = [
  { buy: tradeMenu, sell: sellMenu, prefix: '' },
  { buy: clonePartnerDialog(tradeMenu), sell: clonePartnerDialog(sellMenu), prefix: 'partner-' },
];
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('wheel', scrollMenuWithWheel, { passive: false });
}
const terminalHint = document.querySelector('#terminal-hint');
const loadButton = document.querySelector('#load-button');
const saveMessage = document.querySelector('#save-message');
const saveNameInput = document.querySelector('#save-name');
const saveSlot = document.querySelector('#save-slot');
const loadSlot = document.querySelector('#load-slot');
const deleteDialog = document.querySelector('#delete-save-dialog');
let pendingDeleteSlot = null;
let activeSaveSlot = 0;
let seatedBench = null;
let isSleeping = false;
let sleepTimer = null;
let sleepFade = null;
const sleepOverlay = document.querySelector('#sleep-overlay');
const curseMessage = createCurseMessage(document.querySelector('#curse-message'));
const curseWarningText = document.querySelector('#curse-message').textContent;
const stormWarningText = 'HEFTIGER SANDSTURM NÄHERT SICH, BITTE SOFORT SCHUTZ FINDEN!!!';
const blizzardWarningText = 'HEFTIGER BLIZZARD NÄHERT SICH, BITTE SOFORT SCHUTZ FINDEN!!!';
const freedomMessageText = 'DU HAST DEN FLUCH ÜDERWUNDEN UND HAST DEN SANDWURM VERJAGT, DU BIST FREI';
let pausedAt = null;

function openPauseMenu(partner = false) {
  if (!state.running || pauseMenu.open || truckRepairMenu.open || isSleeping) return;
  if (screenshotMode) setScreenshotMode(false);
  pausedAt = performance.now();
  state.laserActive = false;
  state.jetpackActive = false;
  for (const tools of playerTools) {
    tools.jetpack.release();
    tools.laser.release();
  }
  state.mouseSteer = 0;
  state.mouseDepth = 0;
  state.mouseMoveUntil = 0;
  activeKeys.clear();
  updateMovementInputs();
  const messageList = document.querySelector('#game-message-list');
  messageList.replaceChildren();
  const messages = curseMessage.getHistory();
  const hasMessage = messages.length > 0;
  document.querySelector('#game-messages-empty').hidden = hasMessage;
  for (const message of messages) {
    const entry = document.createElement('li');
    entry.textContent = message;
    entry.classList.toggle('is-curse', isCurseMessage(message));
    messageList.append(entry);
  }
  audio.silence(); audio.play('ui');
  pauseMenu.dataset.partner = String(partner);
  pauseMenu.showModal();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function refreshLoadButton() {
  try {
    const saves = readSaves(localStorage);
    const previousLoad = loadSlot.value;
    const previousSave = saveSlot.value;
    saveSlot.replaceChildren();
    loadSlot.replaceChildren();
    saves.forEach((saved, index) => {
      const label = `${index + 1} · ${saved?.name || (document.documentElement.lang === 'en' ? 'Empty' : 'Leer')}`;
      saveSlot.add(new Option(label, String(index)));
      if (saved) loadSlot.add(new Option(label, String(index)));
    });
    if (previousSave !== '') saveSlot.value = previousSave;
    if (previousLoad !== '' && saves[Number(previousLoad)]) loadSlot.value = previousLoad;
    loadButton.hidden = loadSlot.hidden = !saves.some(Boolean);
    document.querySelector('#load-slot-label').hidden = loadSlot.hidden;
    document.querySelector('#load-delete-hint').hidden = loadSlot.hidden;
    updateLoadButton();
  } catch {
    loadButton.hidden = loadSlot.hidden = true;
    document.querySelector('#load-slot-label').hidden = true;
  }
}

function updateLoadButton() {
  const saved = readSaves(localStorage)[Number(loadSlot.value)];
  loadButton.textContent = saved ? `Spielstand laden: ${saved.name}` : 'Spielstand laden';
}

function saveGame() {
  try {
    const name = saveNameInput.value.trim().slice(0, 60) || 'Mein Spielstand';
    saveNameInput.value = name;
    const savedState = {};
    for (const key of ['health', 'healthRecoveryDelay', 'fallDistance', 'score', 'cors', 'stones', 'copper', 'gold', 'salt', 'crystals', 'blueCrystals', 'laserLevel', 'jetpackLevel', 'scannerLevel', 'passKey', 'abandonedUnlocked', 'archiveActivated', 'archiveRead', 'fuelTank', 'landingStrut', 'treasureScanned', 'treasureExcavated', 'treasureOpened', 'spacecraftRepaired', 'truckCanister', 'truckBumper', 'truckRepaired', 'wormHorns', 'elapsed', 'flightHeight', 'flightVelocity',
      'faceYaw', 'cameraOrbitYaw', 'cameraPitch', 'firstPerson', 'weaponMode']) savedState[key] = state[key];
    if (truckRide) Object.assign(savedState, truckRide.previousView);
    if (playerDeaths[0]) Object.assign(savedState, { health: 100, healthRecoveryDelay: 0,
      fallDistance: 0, flightHeight: 0, flightVelocity: 0, faceYaw: Math.PI, cameraOrbitYaw: Math.PI });
    const selectedSlot = activeSaveSlot;
    writeSave(localStorage, selectedSlot, {
      version: 1,
      name,
      state: savedState,
      sandwormRepelled: sandworm.isRepelled(),
      curseMessageSeen: curseMessage.isShown(),
      gameMessages: curseMessage.getHistory(),
      sandstorm: sandstorm.snapshot(),
      tornadoFlight: tornadoFlight.snapshot(),
      towerLift: watchtower.lift.snapshot(),
      partnerOnLift: partnerOnLift && watchtower.lift.isRiding(),
      partnerTornadoFlight: partnerTornadoFlight.snapshot(),
      curseLifted: state.curseLifted,
      sandwormWeakPoint: sandworm.getWeakPointProgress(),
      position: (playerDeaths[0] ? respawnPosition(0) : truckRide ? safeTruckExit() : aboardSpacecraft ? spacecraft.exit : seatedBench ? seatedBench.stand : ship.position).toArray(),
      graves: playerGraves.snapshot(),
      dayElapsed: ((pausedAt ?? performance.now()) - dayStartedAt) / 1000,
      depletedCopperMines: copperMines.snapshot(),
      depletedGoldVeins: caves.snapshot(),
      depletedIceCrystals: iceCrystals.snapshot(),
      truckPosition: truckDrive.snapshot(),
      spacecraftPosition: state.spacecraftRepaired ? spacecraft.parkedPosition() : undefined,
      partner: splitScreenEnabled ? snapshotPartnerPosition() : undefined,
      partnerCaveY: splitScreenEnabled && caves.inside(splitScreenPartner.avatar.position) ? splitScreenPartner.avatar.position.y : undefined,
      partnerFirstPerson: splitScreenPartner.firstPerson,
      partnerWeaponMode,
      partnerVehicles: partnerVehicles?.snapshot(),
      playerNames,
      astronautColors: astronautCustomizer.snapshot(),
      partnerItems: Object.fromEntries(personalItemKeys.map(key => [key, partnerVitals[key]])),
      partnerVitals: { health: playerDeaths[1] ? 100 : partnerVitals.health, cors: partnerVitals.cors,
        healthRecoveryDelay: partnerVitals.healthRecoveryDelay, fallDistance: partnerVitals.fallDistance },
      rocks: snapshotRocks(rocks),
      partnerRocks: partnerRocks.length ? snapshotRocks(partnerRocks) : undefined,
    });
    audio.play('buy');
    refreshLoadButton();
    saveSlot.value = String(selectedSlot);
    loadSlot.value = String(selectedSlot);
    updateLoadButton();
    saveMessage.textContent = 'Spiel gespeichert.';
    return true;
  } catch {
    saveMessage.textContent = 'Speichern fehlgeschlagen. Bitte erlaube dem Browser das Speichern lokaler Daten.';
    return false;
  }
}

function loadGame() {
  try {
    const selectedSlot = Number(loadSlot.value);
    const saved = readSaves(localStorage)[selectedSlot];
    if (saved?.version !== 1 || !saved.state || !Array.isArray(saved.position)
      || saved.position.length !== 3 || !saved.position.every(Number.isFinite)
      || !Number.isFinite(saved.dayElapsed)) throw new Error('Invalid save');
    resetGame();
    activeSaveSlot = selectedSlot;
    playerGraves.restore(saved.graves);
    saveSlot.value = String(selectedSlot);
    saveNameInput.value = typeof saved.name === 'string' ? saved.name.slice(0, 60) : 'Mein Spielstand';
    for (const key of ['health', 'healthRecoveryDelay', 'fallDistance', 'score', 'cors', 'stones', 'copper', 'gold', 'salt', 'crystals', 'blueCrystals', 'laserLevel', 'jetpackLevel', 'scannerLevel', 'passKey', 'abandonedUnlocked', 'archiveActivated', 'archiveRead', 'fuelTank', 'landingStrut', 'treasureScanned', 'treasureExcavated', 'treasureOpened', 'spacecraftRepaired', 'truckCanister', 'truckBumper', 'truckRepaired', 'wormHorns', 'elapsed', 'flightHeight', 'flightVelocity',
      'faceYaw', 'cameraOrbitYaw', 'cameraPitch']) {
      if (Number.isFinite(saved.state[key])) state[key] = saved.state[key];
    }
    state.copper = Math.max(0, Math.floor(state.copper));
    state.gold = Math.max(0, Math.floor(state.gold));
    state.salt = Math.max(0, Math.floor(state.salt));
    state.blueCrystals = Math.floor(THREE.MathUtils.clamp(state.blueCrystals, 0, state.crystals));
    // Preserve currency earned before the name changed to Cors.
    if (!Number.isFinite(saved.state.cors) && Number.isFinite(saved.state.gors)) state.cors = saved.state.gors;
    state.cors = Math.max(0, Math.floor(state.cors));
    setPlayerNames(saved.playerNames);
    astronautCustomizer.restore(saved.astronautColors);
    for (const key of personalItemKeys) {
      const count = saved.partnerItems?.[key];
      if (Number.isFinite(count)) partnerVitals[key] = Math.max(0, Math.floor(count));
    }
    partnerVitals.blueCrystals = Math.min(partnerVitals.blueCrystals, partnerVitals.crystals);
    partnerVitals.laserLevel = Math.min(partnerVitals.laserLevel, 3);
    partnerVitals.jetpackLevel = Math.min(partnerVitals.jetpackLevel, 2);
    partnerVitals.scannerLevel = Math.min(partnerVitals.scannerLevel, 3);
    partnerVitals.spacecraftRepaired = Number(partnerVitals.spacecraftRepaired >= 1);
    partnerVitals.fuelTank = Number(!partnerVitals.spacecraftRepaired && partnerVitals.fuelTank >= 1);
    partnerVitals.landingStrut = Number(!partnerVitals.spacecraftRepaired && partnerVitals.landingStrut >= 1);
    const vitals = saved.partnerVitals;
    if (Number.isFinite(vitals?.health)) partnerVitals.health = THREE.MathUtils.clamp(vitals.health, 1, 100);
    if (Number.isFinite(vitals?.cors)) partnerVitals.cors = Math.max(0, Math.floor(vitals.cors));
    if (Number.isFinite(vitals?.healthRecoveryDelay)) {
      partnerVitals.healthRecoveryDelay = THREE.MathUtils.clamp(vitals.healthRecoveryDelay, 0, HEALTH_RECOVERY_DELAY);
    }
    if (Number.isFinite(vitals?.fallDistance)) partnerVitals.fallDistance = Math.max(0, vitals.fallDistance);
    state.health = THREE.MathUtils.clamp(state.health, 1, 100);
    state.healthRecoveryDelay = Number.isFinite(saved.state.healthRecoveryDelay)
      ? THREE.MathUtils.clamp(state.healthRecoveryDelay, 0, HEALTH_RECOVERY_DELAY)
      : state.health < 100 ? HEALTH_RECOVERY_DELAY : 0;
    state.fallDistance = Math.max(0, state.fallDistance);
    state.laserLevel = Math.floor(THREE.MathUtils.clamp(state.laserLevel, 0, 3));
    state.jetpackLevel = Math.floor(THREE.MathUtils.clamp(state.jetpackLevel, 0, 2));
    state.passKey = state.passKey >= 1 ? 1 : 0;
    state.abandonedUnlocked = state.abandonedUnlocked >= 1 ? 1 : 0;
    state.archiveRead = state.archiveRead >= 1 ? 1 : 0;
    state.archiveActivated = state.archiveActivated >= 1 || state.archiveRead ? 1 : 0;
    garage.setLocked(!state.archiveRead);
    state.spacecraftRepaired = state.spacecraftRepaired >= 1 ? 1 : 0;
    state.truckCanister = Math.floor(THREE.MathUtils.clamp(state.truckCanister, 0, TRUCK_CANISTER_COUNT));
    state.truckBumper = state.truckBumper >= 1 ? 1 : 0;
    state.truckRepaired = state.truckRepaired >= 1 ? 1 : 0;
    setTruckLocation(state.truckRepaired ? saved.truckPosition : undefined);
    syncTruckRepairProps();
    state.fuelTank = !state.spacecraftRepaired && state.fuelTank >= 1 ? 1 : 0;
    state.landingStrut = !state.spacecraftRepaired && state.landingStrut >= 1 ? 1 : 0;
    state.treasureOpened = state.treasureOpened >= 1 || state.spacecraftRepaired || state.landingStrut
      || partnerVitals.spacecraftRepaired || partnerVitals.landingStrut ? 1 : 0;
    state.treasureExcavated = state.treasureExcavated >= 1 || state.treasureOpened ? 1 : 0;
    state.treasureScanned = state.treasureScanned >= 1 || state.treasureExcavated ? 1 : 0;
    spaceTreasure.restore(state);
    spacecraft.setDamaged(!state.spacecraftRepaired);
    if (state.spacecraftRepaired) spacecraft.resetFlight(saved.spacecraftPosition);
    state.scannerLevel = Math.floor(THREE.MathUtils.clamp(state.scannerLevel, 0, 3));
    state.wormHorns = Math.max(0, Math.floor(state.wormHorns));
    state.firstPerson = saved.state.firstPerson === true;
    state.weaponMode = saved.state.weaponMode === 'shots' ? 'shots' : 'beam';
    ship.position.fromArray(saved.position);
    if (state.truckRepaired && truckTouchesStructure(truckDrive.state)) {
      const wasBesideTruck = garage.nearTruck(ship.position);
      setTruckLocation();
      if (wasBesideTruck) {
        ship.position.copy(safeTruckExit());
        state.flightHeight = state.flightVelocity = 0;
      }
    }
    if (garage.isLocked() && garage.inside(ship.position)) {
      ship.position.copy(garage.entrance);
      state.flightHeight = state.flightVelocity = 0;
    }
    setSplitScreen(Array.isArray(saved.partner) && saved.partner.length === 4 && saved.partner.every(Number.isFinite), saved.partner, saved.partnerCaveY);
    splitScreenPartner.setFirstPerson(saved.partnerFirstPerson === true);
    partnerWeaponMode = saved.partnerWeaponMode === 'shots' ? 'shots' : 'beam';
    partnerVehicles?.restore({
      truck: saved.partnerVehicles?.truck,
      spacecraft: partnerVitals.spacecraftRepaired ? saved.partnerVehicles?.spacecraft : undefined,
    });
    syncPartnerVehicleProgress();
    partnerOnLift = splitScreenEnabled && saved.partnerOnLift === true;
    watchtower.lift.restore(saved.towerLift, partnerOnLift ? splitScreenPartner.avatar.position : ship.position);
    if (partnerOnLift && watchtower.lift.isRiding()) splitScreenPartner.followLift(watchtower.lift.carry);
    ship.rotation.y = state.faceYaw;
    astronautMotion.previousYaw = state.faceYaw;
    dayStartedAt = performance.now() - saved.dayElapsed * 1000;
    updateTerrainAroundPlayer();
    resetSceneryAroundPlayer();
    sandstorm.restore(saved.sandstorm);
    tornadoFlight.restore(saved.tornadoFlight);
    partnerTornadoFlight.restore(saved.partnerTornadoFlight);
    sandworm.restoreWeakPointProgress(saved.sandwormWeakPoint);
    state.curseLifted = saved.curseLifted === true;
    if (state.curseLifted) document.querySelector('#curse-message').textContent = freedomMessageText;
    curseMessage.restoreHistory(Array.isArray(saved.gameMessages) ? saved.gameMessages.filter(text => text !== stormWarningText && text !== 'SEVERE SANDSTORM APPROACHING, FIND SHELTER IMMEDIATELY!!!') : []);
    if (saved.curseMessageSeen === true) curseMessage.remember();
    if (saved.sandwormRepelled === true) {
      sandworm.repel(true);
      curseMessage.showOnce(state.curseLifted ? freedomMessageText : curseWarningText);
    }
    restoreRocks(rocks, saved.rocks);
    restoreBlueCrystalGroups(blueCrystalGroups);
    if (Array.isArray(saved.partnerRocks)) {
      if (!partnerRocks.length) createPartnerRocks(splitScreenPartner.avatar.position);
      restoreRocks(partnerRocks, saved.partnerRocks);
      restoreBlueCrystalGroups(partnerBlueCrystalGroups);
    }
    updatePartnerRocks();
    copperMines.restore(saved.depletedCopperMines);
    caves.restore(saved.depletedGoldVeins);
    iceCrystals.restore(saved.depletedIceCrystals);
    updateInventoryResources();
    document.querySelector('#app').classList.toggle('is-first-person', state.firstPerson);
    updateHud();
  } catch {
    overlayCopy.textContent = 'Dieser Spielstand konnte nicht geladen werden.';
  }
}

const playerMovement = {
  startZ: 2.15,
  lateralSpeed: 6,
  depthSpeed: 4.5,
  sprintMultiplier: 2.6,
  jetpackLift: 9.5,
  jetpackGravity: 17.82,
  acceleration: 3.6,
  deceleration: 4.8,
};
const state = {
  running: false,
  health: 100,
  healthRecoveryDelay: 0,
  fallDistance: 0,
  hurtCooldown: 0,
  hurtFlash: 0,
  playerBeamCooldown: 0,
  score: 0,
  cors: 0,
  stones: 0,
  copper: 0,
  gold: 0,
  salt: 0,
  crystals: 0,
  blueCrystals: 0,
  laserLevel: 0,
  jetpackLevel: 0,
  scannerLevel: 0,
  passKey: 0,
  abandonedUnlocked: 0,
  archiveActivated: 0,
  archiveRead: 0,
  fuelTank: 0,
  truckCanister: 0,
  truckBumper: 0,
  truckRepaired: 0,
  landingStrut: 0,
  treasureScanned: 0,
  treasureExcavated: 0,
  treasureOpened: 0,
  spacecraftRepaired: 0,
  wormHorns: 0,
  curseLifted: false,
  best: Number(localStorage.getItem('orbital-drift-best') || 0),
  speed: 13.5,
  elapsed: 0,
  steer: 0,
  steerVelocity: 0,
  depthInput: 0,
  depthVelocity: 0,
  mouseSteer: 0,
  mouseDepth: 0,
  mouseMoveUntil: 0,
  aimX: 0.5,
  aimY: 0.5,
  sprinting: false,
  laserActive: false,
  weaponMode: 'beam',
  shotCooldown: 0,
  beamHitCooldown: 0,
  jetpackActive: false,
  jetpackBurn: 0,
  flightHeight: 0,
  flightVelocity: 0,
  faceYaw: Math.PI,
  cameraOrbitYaw: Math.PI,
  cameraPitch: 0,
  firstPerson: false,
  runCycle: 0,
  gaitBlend: 0,
  sprintBlend: 0,
};
const activeKeys = new Set();
const readPlayerGamepads = createPlayerGamepadReader();
const primaryCallButton = createTapHoldButton();
const partnerCallButton = createTapHoldButton();
let partnerPad = null;
const controllerMenus = ['controller-cursor', 'partner-controller-cursor'].map(id => ({
  cursor: createGamepadCursor(id), direction: 0, repeat: 0, confirmHeld: false,
}));
let controllerUsing = false;
let controllerConnected = false;
let controllerFire = false;
let controllerInput = { x: 0, y: 0, jetpack: false };
let sprintEnabled = false;
const playerGroundOffset = 1.0;
let watchtowerGrounded = false;

bestEl.textContent = String(state.best);

function hash2(x, z) {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function smoothNoise(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, sx), THREE.MathUtils.lerp(c, d, sx), sz);
}

function fbm(x, z) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 0.055;
  for (let octave = 0; octave < 5; octave += 1) {
    value += (smoothNoise(x * frequency, z * frequency) - 0.5) * amplitude;
    amplitude *= 0.52;
    frequency *= 2.05;
  }
  return value;
}

function erosionMask(x, z) {
  const primary = Math.abs(Math.sin(z * 0.07 + fbm(x * 0.8, z * 0.45) * 5.6));
  const secondary = Math.abs(Math.sin(x * 0.11 - z * 0.035 + fbm(x * 0.35 + 22, z * 0.55 - 9) * 4.2));
  const narrowCuts = 1 - THREE.MathUtils.smoothstep(primary, 0.035, 0.26);
  const crossCuts = 1 - THREE.MathUtils.smoothstep(secondary, 0.02, 0.16);
  return THREE.MathUtils.clamp(narrowCuts * 0.62 + crossCuts * 0.3, 0, 1);
}

function iceCoverageAt(x, z) {
  return sampleIceCoverage(x, z, spacecraftSpawnZ);
}

function isInIceBiome(position) {
  return iceCoverageAt(position.x, position.z) >= ICE_BIOME_COVERAGE;
}

function terrainHeight(x, z) {
  const ice = iceCoverageAt(x, z);
  const broadUndulation = Math.sin(x * 0.035 + z * 0.022) * 0.18 + Math.cos(x * 0.026 - z * 0.031) * 0.14;
  const crust = fbm(x, z) * 0.68 + fbm(x + 91, z - 37) * 0.24;
  const lowHillNoise = smoothNoise(x * 0.012 + 11, z * 0.012 - 17);
  const occasionalHill = Math.pow(THREE.MathUtils.smoothstep(lowHillNoise, 0.64, 0.96), 2.4) * 0.72;
  const crackedCrust = (smoothNoise(x * 0.55, z * 0.55) - 0.5) * 0.16;
  const compactedSoil = (smoothNoise(x * 0.11 - 21, z * 0.11 + 13) - 0.5) * 0.07;
  const sandHeight = duneHeight(x, z);
  const sandCover = THREE.MathUtils.smoothstep(sandHeight, 0, 2);
  const relief = desertLandformHeight(x, z);
  const crashSiteClearance = relief === 0 ? 0 : THREE.MathUtils.smoothstep(
    Math.hypot(x - spacecraftLocation.x, z - spacecraftLocation.z), 16, 36);
  const naturalHeight = broadUndulation * (1 - ice * 0.4)
    + (crust + occasionalHill + crackedCrust + compactedSoil) * (1 - sandCover * 0.92) * (1 - ice * 0.65)
    + sandHeight * (1 - ice * 0.26) + relief * crashSiteClearance * (1 - sandCover) * (1 - ice * 0.2) - 1.05;
  const baseBlend = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - baseLocation.x, z - baseLocation.z), 10 * baseLayout.scale, 18 * baseLayout.scale);
  const abandonedBlend = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(x - abandonedLocation.x) / 9, Math.abs(z - abandonedLocation.z) / 11), 1, 1.65);
  const garageBlend = 1 - THREE.MathUtils.smoothstep(garageGroundEdge(x, z), 1, 1.55);
  const outpostGround = THREE.MathUtils.lerp(THREE.MathUtils.lerp(naturalHeight, baseLocation.ground, baseBlend), abandonedLocation.ground, abandonedBlend);
  const partnerGarageBlend = 1 - THREE.MathUtils.smoothstep(garageGroundEdge(x, z, partnerGarageLocation), 1, 1.55);
  return THREE.MathUtils.lerp(outpostGround, garageLocation.ground, Math.max(garageBlend, partnerGarageBlend));
}

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const sceneRayTracing = createSceneRayTracing(renderer);
const rayTracingToggle = document.querySelector('#ray-tracing-toggle');
rayTracingToggle.disabled = !sceneRayTracing.supported;
rayTracingToggle.checked = sceneRayTracing.supported && localStorage.getItem('rust-mesa-ray-tracing') === 'true';
rayTracingToggle.addEventListener('change', () => {
  localStorage.setItem('rust-mesa-ray-tracing', String(rayTracingToggle.checked));
});

const sceneryOrigin = new THREE.Vector3();
const sceneryCameraOrigin = new THREE.Vector3();

function renderGameScene() {
  sceneryOrigin.copy(ship.position);
  sceneryCameraOrigin.copy(camera.position);
  if (isSplitScreenActive()) {
    const width = primaryViewWidth();
    const partnerCamera = splitScreenPartner.camera;
    const partnerVisible = splitScreenPartner.avatar.visible;
    const primaryVisible = ship.visible;
    const primaryCameraVisible = camera.visible;
    const wormVisible = sandworm.object.visible;
    renderer.setScissorTest(true);
    try {
      renderer.setViewport(0, 0, width, innerHeight);
      renderer.setScissor(0, 0, width, innerHeight);
      sandworm.object.visible = wormVisible && !isInIceBiome(ship.position);
      renderer.render(scene, camera);
      ship.visible = (!truckRide && !aboardSpacecraft) || primaryVisible;
      camera.visible = false;
      partnerCamera.visible = true;
      if (!playerDeaths[1] && !partnerVehicles?.mode && splitScreenPartner.firstPerson) splitScreenPartner.avatar.visible = false;
      skyDome.position.copy(partnerCamera.position);
      sceneryOrigin.copy(splitScreenPartner.avatar.position);
      sceneryCameraOrigin.copy(partnerCamera.position);
      materials.ground.userData.viewOrigin.value = splitScreenPartner.avatar.position;
      positionSunAndShadows(partnerCamera.position, splitScreenPartner.avatar.position);
      renderer.setViewport(width, 0, innerWidth - width, innerHeight);
      renderer.setScissor(width, 0, innerWidth - width, innerHeight);
      sandworm.object.visible = wormVisible && !isInIceBiome(splitScreenPartner.avatar.position);
      renderer.render(scene, partnerCamera);
    } finally {
      ship.visible = primaryVisible;
      camera.visible = primaryCameraVisible;
      partnerCamera.visible = false;
      splitScreenPartner.avatar.visible = partnerVisible;
      sandworm.object.visible = wormVisible;
      skyDome.position.copy(camera.position);
      sceneryOrigin.copy(ship.position);
      sceneryCameraOrigin.copy(camera.position);
      materials.ground.userData.viewOrigin.value = ship.position;
      positionSunAndShadows(camera.position, ship.position);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
    }
  } else if (rayTracingToggle.checked) {
    sceneRayTracing.render(scene, camera, keyLight, chestFlashlightBeam, materials.ground);
  } else {
    renderer.render(scene, camera);
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa7bfca);
scene.fog = new THREE.Fog(0xb7a89f, CLEAR_FOG_NEAR, CLEAR_FOG_FAR);
const desertEnvironment = createDesertEnvironment(renderer);
scene.environment = desertEnvironment.texture;
scene.environmentIntensity = 0.65;
function showWeatherNotice(text) {
  curseMessage.show(text, { keepHistory: false });
  document.querySelector('#curse-message').classList.add('storm-warning');
  audio.play('message');
}
const sandstorm = createSandstorm(scene,
  blizzard => showWeatherNotice(blizzard ? blizzardWarningText : stormWarningText),
  blizzard => showWeatherNotice(blizzard ? 'DER BLIZZARD HAT SICH VERZOGEN' : 'DER SANDSTURM HAT SICH VERZOGEN'), terrainHeight);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 720);
scene.add(camera);
camera.position.set(0, 4.7, 12);
camera.lookAt(0, 0.2, -24);

const sunDirection = new THREE.Vector3(0.14, 0.72, -0.68).normalize();
// Twelve real minutes per cycle: seven minutes of daylight and five of night.
const dayDuration = 720;
const nightDuration = 300;
const daylightDuration = dayDuration - nightDuration;
const initialSunAngle = 0;
let dayStartedAt = performance.now();
const sunHorizontalDirection = new THREE.Vector3(sunDirection.x, 0, sunDirection.z).normalize();
const daylightColors = {
  nightSky: new THREE.Color(0x0a1328),
  nightAmbient: new THREE.Color(0x7387ad),
  daySky: new THREE.Color(0x458acf),
  dayAmbient: new THREE.Color(0xc7dbea),
  groundBounce: new THREE.Color(0xa18469),
  nightHorizon: new THREE.Color(0x252c40),
  dayHorizon: new THREE.Color(0xd1dedc),
  sunset: new THREE.Color(0xe99261),
  nightGround: new THREE.Color(0x292639),
  dayGround: new THREE.Color(0xba8165),
  warmSun: new THREE.Color(0xffa05b),
  noonSun: new THREE.Color(0xfff4e6),
};
const keyLightDistance = 76;

const hemi = new THREE.HemisphereLight(0xc7dbe5, 0x6b3d2b, 1.65);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xf4c086, 2.7);
keyLight.position.copy(sunDirection).multiplyScalar(keyLightDistance);
keyLight.castShadow = true;
// Thin grass blades need finer shadow texels to avoid disappearing between samples.
keyLight.shadow.mapSize.set(4096, 4096);
keyLight.shadow.bias = -0.000025;
keyLight.shadow.normalBias = 0.018;
keyLight.shadow.radius = 3.2;
keyLight.shadow.camera.near = 0.5;
// Include nearby ground in the player's shadow coverage.
keyLight.shadow.camera.far = keyLightDistance + 48;
keyLight.shadow.camera.left = -32;
keyLight.shadow.camera.right = 32;
keyLight.shadow.camera.top = 32;
keyLight.shadow.camera.bottom = -32;
scene.add(keyLight);
scene.add(keyLight.target);
const shadowRight=new THREE.Vector3().crossVectors(sunHorizontalDirection,new THREE.Vector3(0,1,0)).normalize();
const shadowUp=new THREE.Vector3();

const accentLight = new THREE.PointLight(0xffa067, 9, 36);
accentLight.position.set(8, 5, -14);
scene.add(accentLight);

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(145, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x96b8c8) },
      horizonColor: { value: new THREE.Color(0xc6b5aa) },
      groundGlow: { value: new THREE.Color(0xba8165) },
      nightStrength: { value: 0 },
      starTime: { value: 0 },
      starAngle: { value: 0 },
      sunDirection: { value: sunDirection },
      dawnStrength: { value: 0 },
      stormStrength: { value: 0 },
      stormSnow: { value: 0 },
      cloudNoise: { value: createCloudNoiseTexture() },
    },
    vertexShader: `
      varying vec3 vLocalPosition;
      void main() {
        vLocalPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vLocalPosition;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundGlow;
      uniform float nightStrength;
      uniform float starTime;
      uniform float starAngle;
      uniform vec3 sunDirection;
      uniform float dawnStrength;
      uniform float stormStrength;
      uniform float stormSnow;
      float starHash(vec2 cell) {
        return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      }
      float stormHash(vec2 p) {
        vec3 v = fract(vec3(p.xyx) * 0.1031);
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
      float stormNoise(vec2 p) {
        vec2 cell = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(stormHash(cell), stormHash(cell + vec2(1.0, 0.0)), f.x),
          mix(stormHash(cell + vec2(0.0, 1.0)), stormHash(cell + vec2(1.0)), f.x), f.y);
      }
      float stormBillows(vec2 p) {
        float value = 0.0, amplitude = 0.55;
        for (int octave = 0; octave < 4; octave++) {
          value += stormNoise(p) * amplitude;
          p = mat2(1.6, -1.2, 1.2, 1.6) * p + vec2(13.7, 7.1);
          amplitude *= 0.48;
        }
        return value;
      }
      ${daylightCloudShader}
      void main() {
        vec3 direction = normalize(vLocalPosition);
        float h = direction.y;
        vec3 sky = mix(horizonColor, topColor, smoothstep(0.01, 0.46, h));
        sky = mix(groundGlow, sky, smoothstep(-0.18, 0.18, h));
        float sunAlignment = clamp(dot(direction, sunDirection), -1.0, 1.0);
        float sunAngle = acos(sunAlignment);
        // Atmospheric paths grow toward the horizon; warmth spreads in azimuth
        // while the zenith stays blue and the opposite horizon turns mauve.
        vec2 horizonSun = sunDirection.xz / max(length(sunDirection.xz), 0.0001);
        vec2 horizonView = direction.xz / max(length(direction.xz), 0.0001);
        float azimuth = dot(horizonSun, horizonView);
        float sunSide = pow(max(azimuth * 0.5 + 0.5, 0.0), 3.0);
        float horizonBand = exp(-pow((h - 0.025) / 0.14, 2.0));
        float sunsetHaze = horizonBand * sunSide * dawnStrength * (1.0 - stormStrength);
        sky = mix(sky, vec3(0.68, 0.24, 0.085), sunsetHaze * 0.64);
        float dawnGlow = exp(-sunAngle * sunAngle / 0.13)
          * exp(-abs(h) * 9.0) * dawnStrength * (1.0 - stormStrength);
        sky += vec3(1.38, 0.76, 0.27) * dawnGlow;
        float backlight = pow(max(sunAlignment, 0.0), 40.0) * dawnStrength;
        sky += vec3(1.15, 0.73, 0.32) * backlight * (1.0 - stormStrength);
        float opposite = pow(max(-azimuth, 0.0), 2.0) * dawnStrength;
        float twilightBelt = exp(-pow((h - 0.10) / 0.065, 2.0));
        sky = mix(sky, vec3(0.24, 0.15, 0.23), opposite * twilightBelt * 0.3);
        // Forward scattering in dusty air: a soft aureole, without painted rays.
        float solarVisibility = smoothstep(-0.025, 0.06, sunDirection.y);
        float aureole = pow(max(sunAlignment, 0.0), 96.0) * 0.13
          + pow(max(sunAlignment, 0.0), 8.0) * 0.025;
        sky += mix(vec3(1.0, 0.48, 0.19), vec3(1.0, 0.94, 0.79),
          smoothstep(0.0, 0.5, sunDirection.y)) * aureole * solarVisibility * (1.0 - stormStrength);
        // Rotate the celestial sphere with the day/night cycle around a tilted pole.
        // Only the stars move; the horizon and dawn glow stay in world coordinates.
        vec3 pole = vec3(0.0, 0.8, 0.6);
        float c = cos(starAngle);
        float s = sin(starAngle);
        vec3 starDirection = direction * c + cross(pole, direction) * s
          + pole * dot(pole, direction) * (1.0 - c);
        vec2 starGrid = vec2(
          atan(starDirection.z, starDirection.x) / 6.2831853 + 0.5,
          asin(clamp(starDirection.y, -1.0, 1.0)) / 3.1415927 + 0.5
        ) * vec2(360.0, 180.0);
        vec2 cell = floor(starGrid);
        float seed = starHash(cell);
        float latitudeScale = max(0.04, sqrt(max(0.0, 1.0 - starDirection.y * starDirection.y)));
        vec2 center = vec2(starHash(cell + 17.0), starHash(cell + 43.0)) * 0.76 + 0.12;
        // Correct longitude compression and density towards the celestial poles.
        vec2 offset = (fract(starGrid) - center) * vec2(latitudeScale, 1.0);
        float distanceToStar = length(offset);
        float magnitude = pow(starHash(cell + 71.0), 8.0);
        float radius = mix(0.018, 0.075, magnitude);
        // Pixel filtering keeps tiny stars stable instead of flickering during camera motion.
        vec2 footprint = fwidth(starGrid) * vec2(latitudeScale, 1.0);
        float pixelWidth = max(0.012, max(footprint.x, footprint.y));
        float apparentRadius = max(radius, pixelWidth * 0.6);
        float core = exp(-distanceToStar * distanceToStar / (apparentRadius * apparentRadius));
        core *= min(1.0, radius * radius / (apparentRadius * apparentRadius));
        float glow = exp(-distanceToStar * distanceToStar / (radius * radius * 5.0)) * magnitude * 0.07;
        float atmosphere = smoothstep(0.0, 0.32, h);
        float twinkleAmount = mix(0.12, 0.025, atmosphere);
        float twinkle = 1.0 + twinkleAmount * sin(starTime * (1.1 + seed * 1.7) + seed * 90.0)
          * sin(starTime * 0.73 + seed * 37.0);
        float stars = (core + glow) * step(1.0 - 0.065 * latitudeScale, seed)
          * mix(0.35, 3.0, magnitude) * twinkle * atmosphere * nightStrength;
        float temperature = starHash(cell + 91.0);
        vec3 starColor = temperature < 0.22
          ? mix(vec3(1.0, 0.78, 0.57), vec3(1.0, 0.94, 0.86), temperature / 0.22)
          : mix(vec3(1.0, 0.98, 0.94), vec3(0.76, 0.86, 1.0), (temperature - 0.22) / 0.78);
        sky += starColor * stars * 2.5;
        sky = blendDaylightClouds(sky, direction);
        if (stormStrength > 0.001) {
          // Project onto a broad ceiling: no spherical seams or isolated sprite puffs.
          vec2 ceiling = direction.xz / max(0.16, direction.y + 0.22) * 2.2;
          vec2 drift = vec2(starTime * 0.027, starTime * 0.011);
          vec2 warp = vec2(stormNoise(ceiling * 0.7 + drift), stormNoise(ceiling * 0.7 - drift + 34.0));
          float density = stormBillows(ceiling + warp * 1.5 + drift);
          float underlayer = stormBillows(ceiling * 2.1 - drift * 1.4 + 71.0);
          float litDensity = stormBillows(ceiling + warp * 1.5 + drift + sunDirection.xz * 0.35);
          float daylight = smoothstep(-0.2, 0.3, sunDirection.y);
          vec3 underside = mix(vec3(0.075, 0.085, 0.11), vec3(0.21, 0.20, 0.185), daylight);
          vec3 dustLight = mix(vec3(0.16, 0.15, 0.14), vec3(0.48, 0.40, 0.31), daylight);
          underside = mix(underside, mix(vec3(0.076, 0.105, 0.16), vec3(0.32, 0.42, 0.52), daylight), stormSnow);
          dustLight = mix(dustLight, mix(vec3(0.145, 0.20, 0.28), vec3(0.7, 0.81, 0.9), daylight), stormSnow);
          float relief = clamp(0.45 + (litDensity - density) * 3.2 + underlayer * 0.25, 0.05, 0.95);
          vec3 overcast = mix(underside, dustLight, relief);
          overcast *= 0.82 + density * 0.28;
          // At the horizon the cloud ceiling merges into the airborne sand wall.
          overcast = mix(dustLight * 0.83, overcast, smoothstep(-0.08, 0.25, h));
          float closing = smoothstep(0.0, 0.85, stormStrength);
          float rollingEdge = smoothstep(0.14, 0.7, stormStrength + density * 0.42);
          sky = mix(sky, overcast, mix(rollingEdge, 1.0, closing) * smoothstep(0.0, 0.4, stormStrength));
        }
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }),
);
installPlanetHorizon(skyDome,terrainHeight,spacecraftSpawnZ);
skyDome.frustumCulled = false;
scene.add(skyDome);

function createSunTexture() {
  const size=512,center=size/2,textureCanvas=document.createElement('canvas');
  textureCanvas.width=textureCanvas.height=size;
  const context=textureCanvas.getContext('2d');
  const halo=context.createRadialGradient(center,center,62,center,center,center);
  halo.addColorStop(0,'rgba(255,250,229,0.42)');
  halo.addColorStop(0.15,'rgba(255,239,210,0.17)');
  halo.addColorStop(0.5,'rgba(255,231,195,0.018)');
  halo.addColorStop(1,'rgba(255,231,195,0)');
  context.fillStyle=halo;context.fillRect(0,0,size,size);
  const disc=context.createRadialGradient(center,center,0,center,center,65);
  disc.addColorStop(0,'rgba(255,255,250,1)');
  disc.addColorStop(0.8,'rgba(255,252,239,1)');
  disc.addColorStop(0.97,'rgba(255,244,219,1)');
  disc.addColorStop(1,'rgba(255,244,219,0)');
  context.fillStyle=disc;context.beginPath();context.arc(center,center,65,0,Math.PI*2);context.fill();
  const texture=new THREE.CanvasTexture(textureCanvas);texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

const sunDistance = 600;
const sun = new THREE.Sprite(new THREE.SpriteMaterial({
  map: createSunTexture(),
  color: 0xffffff,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
}));
// The disc occupies one quarter of the texture; scale it for a clearly visible sun.
const sunSize = 2 * sunDistance * Math.tan(THREE.MathUtils.degToRad(SUN_ANGULAR_DIAMETER) / 2) / 0.25;
sun.scale.set(sunSize, sunSize, 1);
configureSunOcclusion(sun,skyDome.material.uniforms.planetHeight);
sun.frustumCulled = false;
scene.add(sun);

function updateSunAndKeyLight() {
  // Use real elapsed time, independent of movement and the capped physics delta.
  // Expensive terrain updates must not slow down the sun when the player walks.
  const elapsedSeconds = state.running ? ((pausedAt ?? performance.now()) - dayStartedAt) / 1000 : 0;
  const cycleSeconds = (initialSunAngle / Math.PI * daylightDuration + elapsedSeconds) % dayDuration;
  // Repeat sunrise → daylight → sunset → a shorter night → sunrise.
  const sunAngle = cycleSeconds < daylightDuration
    ? cycleSeconds / daylightDuration * Math.PI
    : Math.PI + (cycleSeconds - daylightDuration) / nightDuration * Math.PI;
  sunDirection.copy(sunHorizontalDirection).multiplyScalar(Math.cos(sunAngle));
  sunDirection.y = Math.sin(sunAngle);
  const daylight = THREE.MathUtils.smoothstep(sunDirection.y, -0.18, 0.4);
  const upperSkyDaylight = THREE.MathUtils.smoothstep(sunDirection.y, -0.04, 0.45);

  const sunset = (1 - THREE.MathUtils.smoothstep(Math.abs(sunDirection.y - 0.055), 0.028, 0.33))
    * THREE.MathUtils.smoothstep(sunDirection.y, -0.14, 0.01);
  const colors = daylightColors;
  const sky = skyDome.material.uniforms;
  sky.nightStrength.value = 1 - THREE.MathUtils.smoothstep(sunDirection.y, -0.25, 0.02);
  const truckLightLevel = THREE.MathUtils.smoothstep(sky.nightStrength.value, 0.08, 0.75);
  garage.setLights(truckLightLevel);
  if (isSplitScreenActive()) partnerVehicles?.garage.setLights(truckLightLevel);
  sky.starTime.value = elapsedSeconds;
  const stormCover = sandstorm.getIntensity();
  const lighting = solarLighting(sunDirection.y,stormCover);
  sky.stormStrength.value = stormCover;
  sky.stormSnow.value = Number(sandstorm.isBlizzard());
  sky.starAngle.value = sunAngle;
  const visorReflection = THREE.MathUtils.lerp(0.54, 0.26, sky.nightStrength.value);
  visor.material.envMapIntensity = clonePartnerNode(visor).material.envMapIntensity = visorReflection;
  sky.dawnStrength.value = sunset;
  sky.topColor.value.copy(colors.nightSky).lerp(colors.daySky, upperSkyDaylight)
    .multiplyScalar(THREE.MathUtils.lerp(1,0.88,upperSkyDaylight));
  sky.horizonColor.value.copy(colors.nightHorizon).lerp(colors.dayHorizon, daylight)
    .multiplyScalar(THREE.MathUtils.lerp(1,0.9,daylight));
  sky.groundGlow.value.copy(colors.nightGround).lerp(colors.dayGround, daylight);
  scene.fog.color.copy(sky.horizonColor.value);
  scene.background.copy(sky.topColor.value);
  hemi.intensity = lighting.ambient;
  hemi.color.copy(colors.nightAmbient).lerp(colors.dayAmbient, daylight);
  hemi.groundColor.copy(colors.nightGround).lerp(colors.groundBounce,daylight);
  renderer.toneMappingExposure = lighting.exposure;
  scene.environmentIntensity = lighting.environment;
  desertEnvironment.update(sky.topColor.value, sky.horizonColor.value, sky.groundGlow.value,
    sunDirection, sunset, sky.nightStrength.value, stormCover);
  crystalMaterial.emissiveIntensity = THREE.MathUtils.lerp(5.5, 0.4, daylight);
  blueCrystalMaterial.emissiveIntensity = THREE.MathUtils.lerp(3.5, 0.35, daylight);
  for (const material of [...crystalDebrisMaterials, ...blueCrystalDebrisMaterials]) {
    material.emissiveIntensity = THREE.MathUtils.lerp(1.4, 0.15, daylight);
  }
  keyLight.intensity = lighting.direct;
  keyLight.color.copy(colors.warmSun).lerp(colors.noonSun,lighting.warmth);
  sun.material.color.copy(keyLight.color);
  sun.material.opacity = lighting.sunOpacity;
  sun.visible = sun.material.opacity > 0;
  positionSunAndShadows(camera.position, ship.position);
}

function positionSunAndShadows(viewPosition, playerPosition) {
  sun.position.copy(viewPosition).addScaledVector(sunDirection, sunDistance);
  // Stabilize the shadow map in light space as the explorer walks.
  shadowUp.crossVectors(shadowRight,sunDirection).normalize();
  const texel=64/keyLight.shadow.mapSize.x;
  keyLight.target.position.copy(playerPosition);
  for(const axis of [shadowRight,shadowUp]) {
    const coordinate=playerPosition.dot(axis);
    keyLight.target.position.addScaledVector(axis,Math.round(coordinate/texel)*texel-coordinate);
  }
  keyLight.position.copy(keyLight.target.position).addScaledVector(sunDirection,keyLightDistance);
  keyLight.target.updateMatrixWorld();
}

const materials = {
  ship: new THREE.MeshStandardMaterial({
    color: 0xf1f4eb,
    roughness: 0.58,
    metalness: 0.08,
    emissive: 0x141714,
    emissiveIntensity: 0.08,
  }),
  canopy: new THREE.MeshStandardMaterial({
    color: 0xd69b24,
    roughness: 0.12,
    metalness: 0.86,
    emissive: 0x4a2a03,
    emissiveIntensity: 0.26,
    side: THREE.DoubleSide,
  }),
  wing: new THREE.MeshStandardMaterial({
    color: 0xf36e3b,
    roughness: 0.42,
    metalness: 0.2,
    emissive: 0x431004,
    emissiveIntensity: 0.2,
  }),
  suitTrim: new THREE.MeshStandardMaterial({
    color: 0xd8ded2,
    roughness: 0.66,
    metalness: 0.04,
  }),
  suitPanel: new THREE.MeshStandardMaterial({
    color: 0xe4e7df,
    roughness: 0.9,
    metalness: 0.02,
  }),
  suitDust: new THREE.MeshStandardMaterial({
    color: 0xb7835a,
    roughness: 1,
    metalness: 0,
  }),
  suitShadow: new THREE.MeshStandardMaterial({
    color: 0xb8c0b8,
    roughness: 0.82,
    metalness: 0.02,
  }),
  fabricCrease: new THREE.MeshStandardMaterial({
    color: 0x9da49e,
    roughness: 0.96,
    metalness: 0,
  }),
  darkSuit: new THREE.MeshStandardMaterial({
    color: 0x2c3135,
    roughness: 0.55,
    metalness: 0.1,
  }),
  rubber: surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x15191d,
    roughness: 0.78,
    metalness: 0.02,
  }), 'rubber'),
  metalTrim: new THREE.MeshStandardMaterial({
    color: 0xb8c1c0,
    roughness: 0.36,
    metalness: 0.54,
  }),
  bootTread: surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x080a0c,
    roughness: 0.88,
    metalness: 0.03,
  }), 'rubber'),
  laserGun: new THREE.MeshStandardMaterial({
    color: 0x20262d,
    roughness: 0.46,
    metalness: 0.54,
  }),
  laserEmitter: new THREE.MeshStandardMaterial({
    color: 0x74f5ff,
    roughness: 0.16,
    metalness: 0.22,
    emissive: 0x1fc9ff,
    emissiveIntensity: 1.7,
  }),
  laserBeam: new THREE.MeshBasicMaterial({
    color: 0x58ff63,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
  laserShot: new THREE.MeshBasicMaterial({
    color: 0x34a8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
  laserShotCore: new THREE.MeshBasicMaterial({
    color: 0xd4f5ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  }),
  jetpackFlame: new THREE.MeshBasicMaterial({
    color: 0xff8a24,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
  jetpackCore: new THREE.MeshBasicMaterial({
    color: 0xfff0a8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
  backpack: new THREE.MeshStandardMaterial({
    color: 0xc8d0c7,
    roughness: 0.5,
    metalness: 0.22,
  }),
  ground: createTerrainSurfaceMaterial({ iceBiomes: true }),
  distantGround: new THREE.MeshStandardMaterial({
    roughness: 0.99,
    metalness: 0,
    vertexColors: true,
    fog: false,
  }),
  hill: surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x8e5137,
    roughness: 0.98,
    metalness: 0,
    emissive: 0x3a160d,
    emissiveIntensity: 0.08,
  }), 'mineral'),
  grass: new THREE.MeshStandardMaterial({
    color: 0x5d5a36,
    roughness: 0.96,
    metalness: 0,
    side: THREE.DoubleSide,
  }),
  grassPale: new THREE.MeshStandardMaterial({
    color: 0x8a7a4a,
    roughness: 0.97,
    metalness: 0,
    side: THREE.DoubleSide,
  }),
  grassDark: new THREE.MeshStandardMaterial({
    color: 0x3f442c,
    roughness: 0.98,
    metalness: 0,
    side: THREE.DoubleSide,
  }),
  grassSeed: new THREE.MeshStandardMaterial({
    color: 0xb49a68,
    roughness: 0.98,
    metalness: 0,
  }),
  rock: new THREE.MeshStandardMaterial({
    color: 0x684a3a,
    roughness: 0.98,
    metalness: 0.02,
    flatShading: true,
  }),
  rockDark: new THREE.MeshStandardMaterial({
    color: 0x3f3029,
    roughness: 0.99,
    metalness: 0.02,
    flatShading: true,
  }),
  rockLight: new THREE.MeshStandardMaterial({
    color: 0x8a674f,
    roughness: 0.98,
    metalness: 0.02,
    flatShading: true,
  }),
  rockStrata: new THREE.MeshStandardMaterial({
    color: 0xa17655,
    roughness: 0.99,
    metalness: 0.01,
    flatShading: true,
  }),
  mountain: surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x8f4a35,
    roughness: 0.99,
    metalness: 0,
    flatShading: true,
    fog: false,
  }), 'mineral'),
  mountainDark: surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x5f2d22,
    roughness: 1,
    metalness: 0,
    flatShading: true,
    fog: false,
  }), 'mineral'),
  scree: surfaceFinish(new THREE.MeshStandardMaterial({
    color: 0x9b573a,
    roughness: 1,
    metalness: 0,
    flatShading: true,
    fog: false,
  }), 'mineral'),
  mesaStrata: new THREE.MeshStandardMaterial({
    color: 0x6d3828,
    roughness: 1,
    metalness: 0,
    flatShading: true,
    fog: false,
  }),
  dust: new THREE.MeshStandardMaterial({
    color: 0xd49a65,
    roughness: 0.88,
    metalness: 0,
    transparent: true,
    opacity: 0.32,
  }),
  footprint: new THREE.MeshBasicMaterial({
    color: 0x3f241a,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  footDust: new THREE.MeshStandardMaterial({
    color: 0xf1c08c,
    roughness: 0.94,
    metalness: 0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  }),
};

const world = new THREE.Group();
scene.add(world);
const planetaryBase = createPlanetaryBase(scene);
const spacecraft = createSpacecraft(scene, terrainHeight);
spacecraft.setDamaged(true);
const previousSpacecraftPosition = new THREE.Vector3();
let aboardSpacecraft = false;
let spacecraftThirdPerson = false;
let spacecraftExitRequested = false;
let spacecraftView = null;
const spacecraftHint = document.createElement('button');
spacecraftHint.id = 'spacecraft-hint';
spacecraftHint.type = 'button';
spacecraftHint.hidden = true;
document.querySelector('#app').append(spacecraftHint);
spacecraftHint.addEventListener('click', toggleSpacecraft);

function toggleSpacecraft() {
  if (!state.running || playerPanel() || globalDialog()) return;
  if (aboardSpacecraft) {
    if (!spacecraft.isLanded()) return;
    if (!spacecraftExitRequested) {
      spacecraftExitRequested = true;
      state.laserActive = false;
      spacecraft.setBoarded(false);
      audio.play('canopy');
    }
    return;
  }
  if (!spacecraft.nearEntrance(ship.position) || seatedBench) return;
  if (!state.spacecraftRepaired) {
    repairSpacecraftForPlayer();
    return;
  }
  aboardSpacecraft = true;
  spacecraftThirdPerson = false;
  spacecraft.setBoarded(aboardSpacecraft);
  audio.play('canopy');
  if (aboardSpacecraft) {
    spacecraftView = { firstPerson: state.firstPerson, yaw: state.faceYaw, orbit: state.cameraOrbitYaw, pitch: state.cameraPitch };
    ship.position.copy(spacecraft.exit);
    state.faceYaw = state.cameraOrbitYaw = 0;
    state.cameraPitch = 0;
  }
  state.depthVelocity = state.steerVelocity = state.flightHeight = state.flightVelocity = 0;
  state.laserActive = state.jetpackActive = false;
  if (aboardSpacecraft) {
    state.jetpackBurn = 0;
    for (const flame of jetpackFlames.children) flame.visible = false;
    applySeatedPose();
    ship.rotation.set(0, 0, 0);
  }
  activeKeys.clear();
  updateMovementInputs();
  setDefaultCameraPerspective();
  captureGameMouse();
}
function repairSpacecraftForPlayer(partner = false) {
  const items = partner ? partnerVitals : state;
  const craft = partner ? partnerVehicles.spacecraft : spacecraft;
  const effectsAudio = partner ? partnerAudio : audio;
  const result = repairSpacecraft(items);
  if (result === 'success') {
    craft.setDamaged(false);
    effectsAudio.play('buy');
    curseMessage.show('Raumschiff repariert · Bereit zum Abheben');
    updateInventoryResources();
  } else {
    effectsAudio.play('ui');
    curseMessage.show(result === 'tank' ? 'Lies das Notfallarchiv im verlassenen Gebäude und berge den Treibstofftank.'
      : result === 'landing-strut' ? 'Nutze Trasure Scan im Wachturm und berge die Landestütze aus der Space-Schatztruhe.'
      : result === 'copper' ? 'Für die Reparatur der Landestütze brauchst du 20 Kupfer aus einer Kupfermine.'
      : result === 'salt' ? 'Für die Reparatur brauchst du 100 Salz aus Eiskristallen.'
      : 'Für die Reparatur brauchst du 30 Kristalle plus 20 blaue Kristalle.');
  }
}

function completeSpacecraftExit() {
  aboardSpacecraft = false;
  spacecraftThirdPerson = false;
  spacecraftExitRequested = false;
  audio.setCockpit(false);
  ship.position.copy(spacecraft.exit);
  state.firstPerson = spacecraftView.firstPerson;
  state.faceYaw = spacecraftView.yaw;
  state.cameraOrbitYaw = spacecraftView.orbit;
  state.cameraPitch = spacecraftView.pitch;
  activeKeys.clear();
  updateMovementInputs();
  setDefaultCameraPerspective();
  captureGameMouse();
}
const abandonedBuilding = createAbandonedBuilding(scene);
const garage = createServiceGarage(scene, terrainHeight);
const primaryTruckLaser = createTruckMiningLaser(scene, garage.truck);
syncTruckRepairProps();
const spaceTruckHint = document.querySelector('#space-truck-hint');
const garageLockHint = document.querySelector('#garage-lock-hint');
const truckDrivingHint = document.querySelector('#truck-driving-hint');
const truckTouchControls = document.querySelector('#truck-touch-controls');
const truckTouchInput = new Map();
let truckRide = null;
const watchtower = createWatchtower(scene,terrainHeight);
const spaceTreasure = createSpaceTreasure(scene,terrainHeight);
const playerGraves = createPlayerGraves(scene, document.querySelector('#app'), terrainHeight, [...graveItemKeys, ...sharedInventoryKeys]);
const buildings = [planetaryBase.group, abandonedBuilding.group, watchtower.group, garage.group];
const buildingAndTruck = [...buildings, garage.truck];
const updateBuildingVisibility = createBuildingVisibility(buildings);
const wormBuildingBounds = buildings.map(building => new THREE.Box3().setFromObject(building));
const truckBuildingObstacles = wormBuildingBounds.slice(0, -1).map(bounds => ({
  x: (bounds.min.x + bounds.max.x) / 2, z: (bounds.min.z + bounds.max.z) / 2,
  halfWidth: (bounds.max.x - bounds.min.x) / 2, halfLength: (bounds.max.z - bounds.min.z) / 2,
  bottom: bounds.min.y, top: bounds.max.y,
}));
const truckSpacecraftBounds = new THREE.Box3();
const truckRockBounds = new THREE.Box3();
const sandworm = createSandworm(terrainHeight, () => { if (curseMessage.showOnce(curseWarningText)) audio.play('message'); },
  wormBuildingBounds, position => !isInIceBiome(position), position => audio.play('wormHurt', 2.1, position));
world.add(sandworm.object);

const rustDark = new THREE.Color(0x623727);
const rustBase = new THREE.Color(0x9a4e32);
const rustLight = new THREE.Color(0xb76843);
const ochre = new THREE.Color(0x8f7651);
const washDark = new THREE.Color(0x6c3f30);
const paleDust = new THREE.Color(0xc08a5d);
const paleClay = new THREE.Color(0xb99c7a);
const glacierIce = new THREE.Color(0x8fb9ce);
const snow = new THREE.Color(0xe4edf1);
const regionalColor = new THREE.Color();
const terrainTileSize = TERRAIN_TILE_SIZE;
const terrainTileSegments = 128;
const truckDrive = createTruckDrive(garage.truckHome, footprintGroundHeight);
const terrainTiles = [];
const terrainTileRadius = 3;
const caves = createGoldCaves(world, terrainHeight, footprintGroundHeight, (x, z) =>
  [baseLocation, abandonedLocation, spacecraftLocation, partnerSpacecraftLocation, garageLocation,
    partnerGarageLocation, watchtowerLocation, treasureLocation].every(site => Math.hypot(x - site.x, z - site.z) > 65),
  { material: materials.ground, appearance: terrainSurfaceAppearance });

function cutCaveEntrances(tile, centerX, centerZ) {
  const left = centerX - terrainTileSize / 2, front = centerZ - terrainTileSize / 2;
  const openings = caves.openings(left, front, left + terrainTileSize, front + terrainTileSize);
  const original = tile.userData.terrainIndex;
  const spacing = terrainTileSize / terrainTileSegments;
  const holes = openings.filter(hole => hole.minX < left + terrainTileSize && hole.maxX > left
    && hole.minZ < front + terrainTileSize && hole.maxZ > front);
  if (!holes.length) {
    tile.geometry.setIndex(original);
    return;
  }
  const indices = [];
  for (let row = 0; row < terrainTileSegments; row++) for (let col = 0; col < terrainTileSegments; col++) {
    const x = left + (col + 0.5) * spacing, z = front + (row + 0.5) * spacing;
    if (holes.some(hole => x > hole.minX && x < hole.maxX && z > hole.minZ && z < hole.maxZ)) continue;
    const start = 6 * (row * terrainTileSegments + col);
    for (let i = start; i < start + 6; i++) indices.push(original.array[i]);
  }
  tile.geometry.setIndex(indices);
}

function terrainSurfaceAppearance(color, worldX, worldZ, height) {
  const wash = erosionMask(worldX, worldZ);
  color.copy(rustBase);
  const mineralNoise = smoothNoise(worldX * 0.075 + 18, worldZ * 0.075 - 4);
  const surfaceNoise = smoothNoise(worldX * 0.23, worldZ * 0.23);
  const saltPatch = smoothNoise(worldX * 0.032 - 8, worldZ * 0.032 + 31);
  const ironBand = Math.abs(Math.sin(worldX * 0.027 + worldZ * 0.019 + fbm(worldX * 0.18, worldZ * 0.18) * 1.8));
  const grit = smoothNoise(worldX * 1.35 + 7, worldZ * 1.35 - 19);
  const mica = smoothNoise(worldX * 0.68 - 23, worldZ * 0.68 + 41);
  color.lerp(height > 0.35 ? ochre : rustLight, THREE.MathUtils.clamp((height + 1.2) / 5.2, 0, 0.26));
  color.lerp(rustDark, THREE.MathUtils.clamp((surfaceNoise - 0.3) * 0.55, 0, 0.34));
  color.lerp(paleDust, THREE.MathUtils.clamp((mineralNoise - 0.54) * 0.44, 0, 0.2));
  color.lerp(paleClay, THREE.MathUtils.clamp((saltPatch - 0.72) * 0.36, 0, 0.12));
  color.lerp(washDark, wash * 0.12 + THREE.MathUtils.clamp((ironBand - 0.78) * 0.16, 0, 0.08));
  color.lerp(rustDark, THREE.MathUtils.clamp((grit - 0.82) * 0.28, 0, 0.08));
  color.lerp(paleClay, THREE.MathUtils.clamp((mica - 0.86) * 0.18, 0, 0.05));
  const ice = iceCoverageAt(worldX, worldZ);
  let surfaceIce = ice;
  if (ice > 0) {
    const drifts = smoothNoise(worldX * 0.042 + 51, worldZ * 0.033 - 12);
    surfaceIce += ice * (1 - ice) * (drifts * 2 - 1);
    const snowCover = THREE.MathUtils.smoothstep(mineralNoise - wash * 0.24, 0.14, 0.7);
    const frost = regionalColor.copy(glacierIce).lerp(snow, snowCover).multiplyScalar(0.9 + surfaceNoise * 0.14);
    color.lerp(frost, surfaceIce);
  }
  return surfaceIce;
}

function updateTerrainTileGeometry(tile, centerX, centerZ) {
  const positions = tile.geometry.attributes.position;
  const colors = tile.geometry.attributes.color;
  const iceCoverages = tile.geometry.attributes.iceCoverage;
  const color = new THREE.Color();

  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const localZ = positions.getZ(i);
    const worldX = x + centerX;
    const worldZ = localZ + centerZ;
    // Keep terrain below building floors; include a margin for terrain triangles.
    // Walking height stays on the floor through terrainHeight().
    const baseEdge = Math.max(Math.abs(worldX - baseLocation.x), Math.abs(worldZ - baseLocation.z));
    const floorClearance = 0.12 * (1 - THREE.MathUtils.smoothstep(baseEdge, 6.1 * baseLayout.scale, 7.1 * baseLayout.scale));
    const abandonedEdge = Math.max(Math.abs(worldX - abandonedLocation.x) / 8.5, Math.abs(worldZ - abandonedLocation.z) / 10.5);
    const abandonedClearance = 0.16 * (1 - THREE.MathUtils.smoothstep(abandonedEdge, 1, 1.25));
    const garageClearance = Math.max(garageFloorClearance(worldX, worldZ), garageFloorClearance(worldX, worldZ, partnerGarageLocation));
    const height = terrainHeight(worldX, worldZ) - Math.max(floorClearance, abandonedClearance, garageClearance);
    positions.setY(i, height);

    const surfaceIce = terrainSurfaceAppearance(color, worldX, worldZ, height);
    iceCoverages.setX(i, surfaceIce);
    colors.setXYZ(i, color.r, color.g, color.b);
  }

  positions.needsUpdate = true;
  colors.needsUpdate = true;
  iceCoverages.needsUpdate = true;
  cutCaveEntrances(tile, centerX, centerZ);
  tile.geometry.computeVertexNormals();
  tile.geometry.computeBoundingBox();
  tile.geometry.computeBoundingSphere();
  tile.position.set(centerX, 0, centerZ);
}

function createTerrainTile() {
  const geometry = new THREE.PlaneGeometry(terrainTileSize, terrainTileSize, terrainTileSegments, terrainTileSegments);
  geometry.rotateX(-Math.PI / 2);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3));
  geometry.setAttribute('iceCoverage', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count), 1));

  const tile = new THREE.Mesh(geometry, materials.ground);
  tile.userData.terrainIndex = geometry.index;
  // Blend terrain before dust and other transparent effects; keep ground depth.
  tile.renderOrder = -1;
  tile.receiveShadow = true;
  terrainTiles.push(tile);
  world.add(tile);
  return tile;
  return tile;
}

for (let i = 0; i < (terrainTileRadius * 2 + 1) ** 2; i++) createTerrainTile();
const updateTerrainWindow = createTerrainTileWindow(terrainTiles, terrainTileSize, terrainTileRadius, updateTerrainTileGeometry, createTerrainTile);

function updateTerrainAroundPlayer(budget) {
  const partner = partnerWorldPosition();
  caves.update(ship.position, partner);
  updateTerrainWindow(ship.position.x, ship.position.z, budget, partner);
}

const dustGeometry = new THREE.BufferGeometry();
const desertDustColor = new THREE.Color(0xc58b5d);
const iceDustColor = new THREE.Color(0xd0e5ed);
const dustCount = 520;
const dustPositions = new Float32Array(dustCount * 3);
const dustDrift = new Float32Array(dustCount * 2);
for (let i = 0; i < dustCount; i += 1) {
  const x = THREE.MathUtils.randFloatSpread(120);
  const z = playerMovement.startZ + THREE.MathUtils.randFloat(-132, 26);
  dustPositions[i * 3] = x;
  dustPositions[i * 3 + 1] = terrainHeight(x, z) + THREE.MathUtils.randFloat(0.45, 3.2);
  dustPositions[i * 3 + 2] = z;
  dustDrift[i * 2] = THREE.MathUtils.randFloat(-0.025, 0.055);
  dustDrift[i * 2 + 1] = THREE.MathUtils.randFloat(0.045, 0.16);
}
dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
const dust = new THREE.Points(
  dustGeometry,
  new THREE.PointsMaterial({
    color: desertDustColor,
    size: 0.105,
    transparent: true,
    opacity: 0.24,
  }),
);
scene.add(dust);

const hills = [];
function createHillGeometry(radius, height, seed) {
  const rings = 9;
  const segments = 22;
  const positions = [];
  const indices = [];

  positions.push(0, height, 0);
  for (let ring = 1; ring <= rings; ring += 1) {
    const rNorm = ring / rings;
    const falloff = Math.pow(Math.max(0, 1 - rNorm * rNorm), 1.35);
    for (let segment = 0; segment < segments; segment += 1) {
      const angle = (segment / segments) * Math.PI * 2;
      const edgeNoise = 1 + (smoothNoise(Math.cos(angle) * 2.3 + seed, Math.sin(angle) * 2.3 - seed) - 0.5) * 0.2;
      const r = radius * rNorm * edgeNoise;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = height * falloff + (smoothNoise(x * 0.18 + seed, z * 0.18 - seed) - 0.5) * height * 0.16 * (1 - rNorm);
      positions.push(x, y, z);
    }
  }

  for (let segment = 0; segment < segments; segment += 1) {
    indices.push(0, 1 + segment, 1 + ((segment + 1) % segments));
  }

  for (let ring = 1; ring < rings; ring += 1) {
    const current = 1 + (ring - 1) * segments;
    const next = 1 + ring * segments;
    for (let segment = 0; segment < segments; segment += 1) {
      const a = current + segment;
      const b = current + ((segment + 1) % segments);
      const c = next + segment;
      const d = next + ((segment + 1) % segments);
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

for (let i = 0; i < 0; i += 1) {
  const side = i % 2 === 0 ? -1 : 1;
  const x = side * THREE.MathUtils.randFloat(18, 54);
  const z = THREE.MathUtils.randFloat(-104, 34);
  const hill = new THREE.Mesh(
    createHillGeometry(THREE.MathUtils.randFloat(3.6, 8.5), THREE.MathUtils.randFloat(0.32, 0.92), i * 3.17),
    materials.hill,
  );
  hill.rotation.y = THREE.MathUtils.randFloat(0, Math.PI * 2);
  hill.position.set(x, terrainHeight(x, z) + 0.025, z);
  hill.castShadow = false;
  hill.receiveShadow = false;
  hill.userData = { speedFactor: THREE.MathUtils.randFloat(0.45, 0.75) };
  hills.push(hill);
  world.add(hill);
}

const mountains = [];

function createMountainGeometry(radius, height, seed) {
  const rings = 12;
  const segments = 28;
  const positions = [];
  const indices = [];

  positions.push(0, height * 0.74, 0);
  for (let ring = 1; ring <= rings; ring += 1) {
    const rNorm = ring / rings;
    const shelf = Math.sin(rNorm * Math.PI * 5.5 + seed) * 0.045;
    const plateau = rNorm < 0.24 ? 0.74 : THREE.MathUtils.lerp(0.74, 0, Math.pow((rNorm - 0.24) / 0.76, 0.7));
    const terrace = Math.floor(plateau * 6) / 6;
    for (let segment = 0; segment < segments; segment += 1) {
      const angle = (segment / segments) * Math.PI * 2;
      const ridgeNoise = smoothNoise(Math.cos(angle) * 3.5 + seed, Math.sin(angle) * 3.5 - seed);
      const jagged = 1 + (ridgeNoise - 0.5) * 0.18 + shelf;
      const r = radius * rNorm * jagged * (1.15 + rNorm * 0.42);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const weathering = (smoothNoise(x * 0.08 + seed, z * 0.08 - seed) - 0.5) * height * 0.09;
      const y = height * Math.max(0, terrace) + weathering * Math.max(0.15, 1 - rNorm);
      positions.push(x, Math.max(0, y), z);
    }
  }

  for (let segment = 0; segment < segments; segment += 1) {
    indices.push(0, 1 + segment, 1 + ((segment + 1) % segments));
  }

  for (let ring = 1; ring < rings; ring += 1) {
    const current = 1 + (ring - 1) * segments;
    const next = 1 + ring * segments;
    for (let segment = 0; segment < segments; segment += 1) {
      const a = current + segment;
      const b = current + ((segment + 1) % segments);
      const c = next + segment;
      const d = next + ((segment + 1) % segments);
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createMountainCluster(seed) {
  const group = new THREE.Group();
  const peakCount = THREE.MathUtils.randInt(4, 7);
  const colliders = [];

  for (let peak = 0; peak < peakCount; peak += 1) {
    const radius = THREE.MathUtils.randFloat(14.5, 26.5) * (peak === 0 ? 1.28 : 0.92);
    const height = THREE.MathUtils.randFloat(8.5, 18.5) * (peak === 0 ? 1.18 : 0.9);
    const positionX = (peak - peakCount / 2) * THREE.MathUtils.randFloat(14, 24) + THREE.MathUtils.randFloatSpread(6);
    const positionZ = THREE.MathUtils.randFloatSpread(22);
    const mountain = new THREE.Mesh(
      createMountainGeometry(radius, height, seed + peak * 7.31),
      peak % 2 === 0 ? materials.mountain : materials.mountainDark,
    );
    mountain.position.set(positionX, 0, positionZ);
    mountain.scale.set(1.55 + peak * 0.05, 0.58 + peak * 0.02, 1.2);
    mountain.rotation.y = THREE.MathUtils.randFloat(0, Math.PI * 2);
    mountain.castShadow = true;
    mountain.receiveShadow = true;
    group.add(mountain);
    colliders.push({
      x: positionX,
      z: positionZ,
      radius: radius * 1.08,
    });
  }

  for (let stone = 0; stone < 24; stone += 1) {
    const angle = THREE.MathUtils.randFloat(0, Math.PI * 2);
    const distance = THREE.MathUtils.randFloat(20, 58);
    const scree = new THREE.Mesh(
      new THREE.DodecahedronGeometry(THREE.MathUtils.randFloat(0.28, 1.85), stone % 4 === 0 ? 0 : 1),
      materials.scree,
    );
    scree.position.set(Math.cos(angle) * distance, THREE.MathUtils.randFloat(0.04, 0.18), Math.sin(angle) * distance);
    scree.scale.set(THREE.MathUtils.randFloat(1.6, 4.8), THREE.MathUtils.randFloat(0.25, 0.75), THREE.MathUtils.randFloat(1.2, 3.9));
    scree.rotation.set(THREE.MathUtils.randFloat(0, Math.PI), THREE.MathUtils.randFloat(0, Math.PI), THREE.MathUtils.randFloat(0, Math.PI));
    scree.castShadow = true;
    scree.receiveShadow = true;
    group.add(scree);
  }

  group.userData = {
    speedFactor: 1,
    colliders,
  };
  return group;
}

function createMesaRidgeGeometry(width, depth, height, seed) {
  const segments = 28;
  const verticalSegments = 10;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const positions = [];
  const indices = [];
  const topHeights = [];

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const x = THREE.MathUtils.lerp(-halfWidth, halfWidth, t);
    const plateau = Math.floor(smoothNoise(seed + i * 0.39, seed - 4) * 4) / 4;
    const weathering = (smoothNoise(seed - 10 + i * 0.7, seed + i * 0.21) - 0.5) * height * 0.12;
    const edgeDrop = Math.pow(Math.abs(t - 0.5) * 2, 1.7) * height * 0.34;
    topHeights.push(THREE.MathUtils.clamp(height * (0.76 + plateau * 0.1) - edgeDrop + weathering, height * 0.18, height * 0.94));
  }

  function addCliffFace(z, zSign) {
    const start = positions.length / 3;
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const x = THREE.MathUtils.lerp(-halfWidth, halfWidth, t);
      const topY = topHeights[i];
      const cliffCut = (smoothNoise(seed + i * 0.31, seed + zSign * 8.7) - 0.5) * 1.8;
      const edgeSign = t < 0.5 ? -1 : 1;
      const edgeFan = Math.pow(Math.abs(t - 0.5) * 2, 1.55) * width * 0.08 * edgeSign;

      for (let j = 0; j <= verticalSegments; j += 1) {
        const v = j / verticalSegments;
        const skirt = Math.pow(1 - v, 1.35);
        const ledge = Math.sin(v * Math.PI * 9.5 + seed + i * 0.28) * 0.42 * (1 - v * 0.22);
        const faceRelief = (smoothNoise(seed + i * 0.44, seed + j * 0.53 + zSign * 3.2) - 0.5) * 1.1;
        const y = topY * Math.pow(v, 0.86);
        positions.push(
          x + cliffCut * skirt * 0.35 + edgeFan * skirt,
          y,
          z + (ledge + faceRelief + skirt * depth * 0.22) * zSign,
        );
      }
    }

    for (let i = 0; i < segments; i += 1) {
      for (let j = 0; j < verticalSegments; j += 1) {
        const a = start + i * (verticalSegments + 1) + j;
        const b = a + 1;
        const c = start + (i + 1) * (verticalSegments + 1) + j;
        const d = c + 1;
        if (zSign > 0) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    return start;
  }

  const frontStart = addCliffFace(halfDepth, 1);
  const backStart = addCliffFace(-halfDepth, -1);

  for (let i = 0; i < segments; i += 1) {
    const frontA = frontStart + i * (verticalSegments + 1) + verticalSegments;
    const frontB = frontStart + (i + 1) * (verticalSegments + 1) + verticalSegments;
    const backA = backStart + i * (verticalSegments + 1) + verticalSegments;
    const backB = backStart + (i + 1) * (verticalSegments + 1) + verticalSegments;
    indices.push(frontA, frontB, backA, frontB, backB, backA);
  }

  const frontLeftBottom = frontStart;
  const frontLeftTop = frontStart + verticalSegments;
  const backLeftBottom = backStart;
  const backLeftTop = backStart + verticalSegments;
  const frontRightBottom = frontStart + segments * (verticalSegments + 1);
  const frontRightTop = frontRightBottom + verticalSegments;
  const backRightBottom = backStart + segments * (verticalSegments + 1);
  const backRightTop = backRightBottom + verticalSegments;
  indices.push(frontLeftBottom, frontLeftTop, backLeftBottom, frontLeftTop, backLeftTop, backLeftBottom);
  indices.push(frontRightBottom, backRightBottom, frontRightTop, frontRightTop, backRightBottom, backRightTop);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createMesaApronGeometry(width, depth, height, seed) {
  const segments = 28;
  const apronRows = 5;
  const halfWidth = width / 2;
  const positions = [];
  const indices = [];

  function addApron(zSign) {
    const start = positions.length / 3;

    for (let row = 0; row <= apronRows; row += 1) {
      const u = row / apronRows;
      const spread = 1 + u * 0.34;
      const z = zSign * (depth / 2 + depth * (0.22 + u * 0.82));
      for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        const edgeFade = THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0.01, 0.12);
        const x = THREE.MathUtils.lerp(-halfWidth, halfWidth, t) * spread;
        const rumple = (smoothNoise(seed + i * 0.43, seed + row * 0.71 + zSign * 12) - 0.5) * height * 0.035;
        const fanHeight = height * 0.105 * Math.pow(1 - u, 1.55) * edgeFade;
        positions.push(x, fanHeight + rumple - u * 0.22, z);
      }
    }

    for (let row = 0; row < apronRows; row += 1) {
      for (let i = 0; i < segments; i += 1) {
        const a = start + row * (segments + 1) + i;
        const b = a + 1;
        const c = start + (row + 1) * (segments + 1) + i;
        const d = c + 1;
        if (zSign > 0) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
  }

  addApron(1);
  addApron(-1);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createMesaRange(seed, width, depth, height, material) {
  const group = new THREE.Group();
  const main = new THREE.Mesh(createMesaRidgeGeometry(width, depth, height, seed), material);
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  const apron = new THREE.Mesh(createMesaApronGeometry(width * 1.04, depth, height, seed + 31), materials.scree);
  apron.position.y = -0.12;
  apron.castShadow = false;
  apron.receiveShadow = true;
  group.add(apron);

  const cap = new THREE.Mesh(
    createMesaRidgeGeometry(width * 0.3, depth * 0.48, height * 0.24, seed + 17),
    materials.mountainDark,
  );
  cap.position.set(width * (smoothNoise(seed + 3, seed + 9) - 0.5) * 0.42, height * 0.55, -depth * 0.16);
  cap.scale.y = 0.62;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  for (let band = 0; band < 9; band += 1) {
    const bandWidth = width * THREE.MathUtils.randFloat(0.28, 0.86);
    const strata = new THREE.Mesh(new THREE.BoxGeometry(bandWidth, 0.38, 0.26), materials.mesaStrata);
    strata.position.set(
      THREE.MathUtils.randFloatSpread(width * 0.18),
      height * THREE.MathUtils.lerp(0.18, 0.73, band / 8),
      depth / 2 + 0.34 + band * 0.015,
    );
    strata.rotation.z = THREE.MathUtils.randFloatSpread(0.018);
    strata.castShadow = false;
    strata.receiveShadow = true;
    group.add(strata);
  }

  for (let wash = 0; wash < 12; wash += 1) {
    const washHeight = height * THREE.MathUtils.randFloat(0.22, 0.62);
    const ravine = new THREE.Mesh(new THREE.BoxGeometry(THREE.MathUtils.randFloat(0.45, 1.1), washHeight, 0.38), materials.mountainDark);
    ravine.position.set(
      THREE.MathUtils.randFloatSpread(width * 0.78),
      washHeight * 0.46 + height * THREE.MathUtils.randFloat(0.05, 0.16),
      depth / 2 + 0.54,
    );
    ravine.rotation.z = THREE.MathUtils.randFloatSpread(0.18);
    ravine.castShadow = false;
    ravine.receiveShadow = true;
    group.add(ravine);
  }

  for (let toe = 0; toe < 6; toe += 1) {
    const toeWidth = width * THREE.MathUtils.randFloat(0.06, 0.14);
    const toeMesh = new THREE.Mesh(
      createHillGeometry(toeWidth, height * THREE.MathUtils.randFloat(0.055, 0.12), seed + toe * 5.9),
      toe % 2 === 0 ? materials.scree : materials.mountain,
    );
    toeMesh.position.set(
      THREE.MathUtils.randFloatSpread(width * 0.86),
      -0.04,
      depth * THREE.MathUtils.randFloat(0.48, 0.92),
    );
    toeMesh.scale.set(1.8, 0.82, THREE.MathUtils.randFloat(0.5, 0.9));
    toeMesh.rotation.y = THREE.MathUtils.randFloatSpread(0.42);
    toeMesh.castShadow = false;
    toeMesh.receiveShadow = true;
    group.add(toeMesh);
  }

  return group;
}

function createDistantMesaGround(width, depth, centerZ) {
  const geometry = new THREE.PlaneGeometry(width, depth, 64, 14);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  for (let i = 0; i < positions.count; i += 1) {
    const worldX = positions.getX(i);
    const worldZ = positions.getZ(i) + centerZ;
    const lowRise = THREE.MathUtils.clamp((fbm(worldX * 0.45 + 11, worldZ * 0.35 - 7) + 0.55) * 0.75, 0, 1);
    positions.setY(i, terrainHeight(worldX, worldZ) - 0.18 + lowRise * 0.42);

    const color = rustBase.clone();
    const mineralNoise = smoothNoise(worldX * 0.04 + 5, worldZ * 0.04 - 12);
    color.lerp(rustLight, THREE.MathUtils.clamp((mineralNoise - 0.3) * 0.28, 0, 0.18));
    color.lerp(washDark, THREE.MathUtils.clamp((1 - mineralNoise) * 0.18, 0, 0.14));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const ground = new THREE.Mesh(geometry, materials.distantGround);
  ground.position.z = centerZ;
  ground.receiveShadow = true;
  return ground;
}

const mesaRangeLayout = [];

for (const [x, z, width, depth, height, seed] of mesaRangeLayout) {
  const mesa = createMesaRange(seed, width, depth, height, materials.mountain);
  mesa.position.set(x, terrainHeight(x, z) - 0.18, z);
  mesa.rotation.y = (smoothNoise(seed, seed + 4) - 0.5) * 0.16;
  world.add(mesa);
}

const naturalRockMaterials = [materials.rock, materials.rockDark, materials.rockLight]
  .map((base,index) => createNaturalStoneMaterial(base,index));

const rocks = [];
const partnerRocks = [];
const partnerBlueCrystalGroups = [];
const stonePlacement = { height: 0.18, spawnRange: 146, minimumDistance: 14, streamRange: 184 };
const copperMines = createCopperMines(world, footprintGroundHeight, (x, z) =>
  garageGroundEdge(x, z) >= 1.15 && duneHeight(x, z) < 0.5 && [baseLocation, abandonedLocation, spacecraftLocation, watchtowerLocation, treasureLocation]
    .every(site => Math.hypot(x - site.x, z - site.z) > 28));
const iceCrystals = createIceCrystals(world, terrainHeight,
  (x, z) => iceCoverageAt(x, z) >= 0.72, createCrystalGeometry);
const miningTargets = () => [...rocks, ...partnerRocks, ...copperMines.deposits(), ...iceCrystals.deposits(), ...caves.deposits()];
for (let i = 0; i < 150; i += 1) {
  const side = i % 2 === 0 ? -1 : 1;
  const x = side * THREE.MathUtils.randFloat(4.6, 40);
  const z = THREE.MathUtils.randFloat(-116, 24);
  const rockRadius = THREE.MathUtils.randFloat(0.18, 1.25);
  const geometry = createNaturalStoneGeometry(i * 7.13,rockRadius);
  const rock = new THREE.Mesh(geometry, naturalRockMaterials[i % naturalRockMaterials.length]);
  rock.scale.set(THREE.MathUtils.randFloat(1, 1.85), THREE.MathUtils.randFloat(i % 5 === 0 ? 0.42 : 0.7, i % 5 === 0 ? 0.7 : 1.3), THREE.MathUtils.randFloat(0.75, 1.7));
  rock.rotation.set(THREE.MathUtils.randFloatSpread(0.2), THREE.MathUtils.randFloat(0, Math.PI * 2), THREE.MathUtils.randFloatSpread(0.2));
  rock.updateMatrix();
  const groundOffset = stoneSupportHeight(geometry,rock.matrix) - Math.min(0.08,rockRadius * 0.15);
  rock.position.set(x,footprintGroundHeight(x,z)+groundOffset,z);
  rock.castShadow = true;
  rock.receiveShadow = true;
  rock.userData = {
    speedFactor: THREE.MathUtils.randFloat(0.82, 1.04),
    hitRadius: rockRadius * Math.max(rock.scale.x, rock.scale.y, rock.scale.z) * 1.35,
    groundOffset,
    stoneMaterialIndex: i % naturalRockMaterials.length,
  };


  rocks.push(rock);
  world.add(rock);
}

// One rare violet deposit shares the area with ordinary rocks and small blue crystals.
const crystalMaterial = surfaceFinish(new THREE.MeshPhysicalMaterial({
  color: 0xc3a0e8, emissive: 0x351452, emissiveIntensity: 0.4,
  roughness: 0.22, metalness: 0, flatShading: true,
  clearcoat: 0.65, clearcoatRoughness: 0.16,
  ior: 1.54, specularIntensity: 1, vertexColors: true,
}), 'crystal');
// Preserve mineral variations in the glow instead of washing out the facets at night.
crystalMaterial.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    #ifdef USE_COLOR
      totalEmissiveRadiance *= mix(vec3(0.55), vColor.rgb, 0.65);
    #endif`,
  );
};

function createCrystalGeometry(seed, height, radius, tint = 0x7945ae, highlight = 0xe5d9f0) {
  const positions = [];
  const colors = [];
  const rings = [];
  const faceColor = new THREE.Color();
  const mineral = new THREE.Color(tint);
  const quartz = new THREE.Color(highlight);
  const radii = Array.from({ length: 6 }, (_, side) => radius * (0.83 + hash2(seed, side) * 0.27));
  for (let ring = 0; ring < 4; ring += 1) {
    rings.push(Array.from({ length: 6 }, (_, side) => {
      const angle = side / 6 * Math.PI * 2;
      const taper = [0.8, 1, 0.94, 0.72][ring];
      const y = [0, height * 0.12, height * 0.78, height * 0.91][ring];
      return new THREE.Vector3(
        Math.cos(angle) * radii[side] * taper + ring * radius * 0.025,
        y + (ring > 1 ? (hash2(seed + ring, side) - 0.5) * height * 0.065 : 0),
        Math.sin(angle) * radii[side] * taper,
      );
    }));
  }
  function triangle(a, b, c, side, ring) {
    for (const vertex of [a, b, c]) {
      positions.push(vertex.x, vertex.y, vertex.z);
      const inclusion = smoothNoise(vertex.x * 13 + seed, vertex.y * 8 + vertex.z * 5);
      const band = Math.pow(0.5 + 0.5 * Math.sin(vertex.y * 24 + seed), 12) * 0.12;
      faceColor.copy(mineral).lerp(quartz, 0.12 + inclusion * 0.36 + band + (ring === 3 ? 0.12 : 0));
      faceColor.multiplyScalar(0.66 + hash2(seed + 31, side) * 0.52);
      colors.push(faceColor.r, faceColor.g, faceColor.b);
    }
  }
  for (let side = 0; side < 6; side += 1) {
    const next = (side + 1) % 6;
    for (let ring = 0; ring < 3; ring += 1) {
      triangle(rings[ring][side], rings[ring + 1][side], rings[ring][next], side, ring);
      triangle(rings[ring][next], rings[ring + 1][side], rings[ring + 1][next], side, ring);
    }
    triangle(rings[3][side], new THREE.Vector3(radius * 0.12, height * 1.12, -radius * 0.08), rings[3][next], side, 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

const crystals = [];
for (let i = 0; i < 1; i += 1) {
  const deposit = new THREE.Group();
  const matrix = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), naturalRockMaterials[0]);
  matrix.scale.set(1.3, 0.32, 1.1);
  matrix.position.y = 0.03;
  matrix.castShadow = matrix.receiveShadow = true;
  deposit.add(matrix);
  for (let shard = 0; shard < 13; shard += 1) {
    const seed = 43 + shard * 7.3;
    const height = shard === 0 ? 3.8 : 0.55 + hash2(seed, 2) * 2.15;
    const radius = shard === 0 ? 0.47 : 0.15 + hash2(seed, 5) * 0.23;
    const crystal = new THREE.Mesh(createCrystalGeometry(seed, height, radius), crystalMaterial);
    const angle = shard * 2.39996;
    if (shard > 0) {
      const spread = 0.45 + hash2(seed, 9) * 0.65;
      crystal.position.set(Math.cos(angle) * spread, 0, Math.sin(angle) * spread);
      crystal.rotation.set(Math.sin(angle) * 0.32, angle, -Math.cos(angle) * 0.32);
    }
    crystal.castShadow = crystal.receiveShadow = true;
    deposit.add(crystal);
  }
  const angle = i * 2.4;
  deposit.position.set(Math.cos(angle) * (45 + i * 18), 0, Math.sin(angle) * (45 + i * 18));
  deposit.position.y = terrainHeight(deposit.position.x, deposit.position.z) + 0.18;
  deposit.userData = { isCrystal: true, hitRadius: 1.8, speedFactor: 1 };
  crystals.push(deposit);
  rocks.push(deposit);
  world.add(deposit);
}

const blueCrystalMaterial = crystalMaterial.clone();
blueCrystalMaterial.color.setHex(0x92dfff);
blueCrystalMaterial.emissive.setHex(0x0b438a);
blueCrystalMaterial.onBeforeCompile = crystalMaterial.onBeforeCompile;
const blueCrystalGroups = [];
for (let index = 0; index < 8; index++) {
  const cluster = { x: 0, z: 0, placed: false, members: [] };
  blueCrystalGroups.push(cluster);
  const count = 5 + Math.floor(hash2(index + 71, 13) * 4);
  for (let member = 0; member < count; member++) {
    // Stable member counts and shapes preserve the object order in saved games.
    const seed = 801 + index * 37 + member * 5.7;
    const height = 0.38 + hash2(seed, 2) * 0.5;
    const radius = 0.1 + hash2(seed, 5) * 0.1;
    const crystal = new THREE.Mesh(createCrystalGeometry(seed, height, radius, 0x197fdf, 0xc5f1ff), blueCrystalMaterial);
    const angle = member * 2.39996 + hash2(index, 43) * Math.PI * 2;
    const spread = Math.sqrt((member + 0.5) / count) * 2.4;
    crystal.rotation.set((hash2(seed, 7) - 0.5) * 0.2, angle, (hash2(seed, 9) - 0.5) * 0.2);
    crystal.castShadow = crystal.receiveShadow = true;
    crystal.userData = { isCrystal: true, isBlueCrystal: true, cluster: index, hitRadius: radius * 1.4,
      offsetX: Math.cos(angle) * spread, offsetZ: Math.sin(angle) * spread };
    cluster.members.push(crystal);
    rocks.push(crystal);
    world.add(crystal);
  }
}

function placeBlueCrystalGroup(cluster, origin, range = 146, minDistance = 18, entering = false) {
  // Keep a nearby group discoverable; spread the others across the surrounding world.
  const nearby = cluster === blueCrystalGroups[0] || cluster === partnerBlueCrystalGroups[0];
  const scatterRange = !entering && nearby ? Math.min(range, 48) : range;
  const groups = [...blueCrystalGroups, ...partnerBlueCrystalGroups];
  const solidRocks = [...rocks, ...partnerRocks].filter(rock => !rock.userData.isBlueCrystal && rock.visible);
  for (let attempt = 0; attempt < 120; attempt++) {
    const { x, z } = scatterOffset(scatterRange, entering);
    const px = origin.x + x;
    const pz = origin.z + z;
    if (Math.hypot(px - origin.x, pz - origin.z) < minDistance) continue;
    if (groups.some(other => other !== cluster && other.placed && Math.hypot(px - other.x, pz - other.z) < 10)) continue;
    const blocked = cluster.members.some(crystal => {
      const cx = px + crystal.userData.offsetX, cz = pz + crystal.userData.offsetZ;
      return (Math.abs(cx - baseLocation.x) < 12 * baseLayout.scale + 3 && Math.abs(cz - baseLocation.z) < 12 * baseLayout.scale + 3)
        || (Math.abs(cx - abandonedLocation.x) < 14 && Math.abs(cz - abandonedLocation.z) < 17)
        || garageGroundEdge(cx, cz) < 1.15
        || Math.hypot(cx - spacecraft.group.position.x, cz - spacecraft.group.position.z) < 12
        || Math.hypot(cx-watchtowerLocation.x,cz-watchtowerLocation.z)<8
        || Math.hypot(cx-treasureLocation.x,cz-treasureLocation.z)<4
        || solidRocks.some(rock => Math.hypot(cx - rock.position.x, cz - rock.position.z) < (rock.userData.hitRadius || 1) + 0.5);
    });
    if (blocked) continue;
    cluster.x = px; cluster.z = pz; cluster.placed = true;
    for (const crystal of cluster.members) {
      const cx = px + crystal.userData.offsetX, cz = pz + crystal.userData.offsetZ;
      crystal.position.set(cx, terrainHeight(cx, cz) + 0.04, cz);
      crystal.visible = true;
      crystal.userData.depleted = false;
      crystal.userData.laserDamage = 0;
      clearRockProgress(crystal);
    }
    return;
  }
}

function resetBlueCrystalGroups(origin) {
  for (const cluster of blueCrystalGroups) cluster.placed = false;
  for (const cluster of blueCrystalGroups) placeBlueCrystalGroup(cluster, origin);
}

function restoreBlueCrystalGroups(groups) {
  for (const cluster of groups) {
    cluster.x = cluster.members.reduce((sum, crystal) => sum + crystal.position.x - crystal.userData.offsetX, 0) / cluster.members.length;
    cluster.z = cluster.members.reduce((sum, crystal) => sum + crystal.position.z - crystal.userData.offsetZ, 0) / cluster.members.length;
    cluster.placed = true;
  }
}

function snapshotRocks(deposits) {
  return deposits.map(rock => ({ position: rock.position.toArray(), damage: rock.userData.laserDamage || 0,
    ...(rock.userData.isBlueCrystal ? { visible: !rock.userData.depleted } : {}) }));
}

function restoreRocks(deposits, saved) {
  if (!Array.isArray(saved)) return;
  saved.forEach((entry, index) => {
    const rock = deposits[index];
    if (!rock || !Array.isArray(entry?.position) || entry.position.length !== 3 || !entry.position.every(Number.isFinite)) return;
    rock.position.fromArray(entry.position);
    if (!rock.userData.isCrystal) {
      rock.position.y = footprintGroundHeight(rock.position.x, rock.position.z) + rock.userData.groundOffset;
    }
    rock.userData.laserDamage = Number.isFinite(entry.damage) ? entry.damage : 0;
    if (rock.userData.isBlueCrystal) {
      rock.userData.depleted = entry.visible === false;
      rock.visible = !rock.userData.depleted;
    }
  });
}
resetBlueCrystalGroups({ x: 0, z: playerMovement.startZ });

// Render the inventory thumbnail from the same geometry and material as the world.
const inventoryImages = new Map();
function getStoneInventoryImage(kind = 'stone') {
  if (inventoryImages.has(kind)) return inventoryImages.get(kind);
  const previewRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  previewRenderer.setSize(192, 144);
  previewRenderer.outputColorSpace = renderer.outputColorSpace;
  previewRenderer.toneMapping = renderer.toneMapping;
  previewRenderer.toneMappingExposure = renderer.toneMappingExposure;
  const previewScene = new THREE.Scene();
  const sources = {
    copper: copperMines.preview, gold: caves.preview, salt: iceCrystals.preview, 'blue-crystal': blueCrystalGroups[0].members[0],
    crystal: crystals[0], stone: rocks[2],
  };
  const previewRock = sources[kind].clone();
  previewRock.visible = true;
  previewRock.position.set(0, 0, 0);
  const bounds = new THREE.Box3().setFromObject(previewRock);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const scale = 2 / Math.max(size.x, size.y, size.z);
  previewRock.scale.multiplyScalar(scale);
  previewRock.position.copy(center).multiplyScalar(-scale);
  previewScene.add(previewRock);
  previewScene.add(new THREE.HemisphereLight(0xffe9cf, 0x5c3927, 2));
  const light = new THREE.DirectionalLight(0xffeed8, 3);
  light.position.set(-3, 5, 4);
  previewScene.add(light);
  const previewCamera = new THREE.PerspectiveCamera(35, 192 / 144, 0.1, 20);
  previewCamera.position.set(2.5, 1.8, 3.5);
  previewCamera.lookAt(0, 0, 0);
  previewRenderer.render(previewScene, previewCamera);
  const image = previewRenderer.domElement.toDataURL('image/png');
  inventoryImages.set(kind, image);
  previewRenderer.dispose();
  return image;
}

const rockFragments = [];
const rockFragmentGeometry = new THREE.DodecahedronGeometry(0.18, 0);
const stoneFragmentGeometries = Array.from({length:12},(_,i) => createNaturalStoneGeometry(317+i*17,0.18,true));
const stoneFragmentMaterials = [materials.rock,materials.rockDark,materials.rockLight]
  .map((material,i) => createNaturalStoneMaterial(material,i,true));
const crystalFragmentGeometry = new THREE.OctahedronGeometry(0.18, 0);
const blackCrystalDebrisMaterial = new THREE.MeshStandardMaterial({
  color: 0x15121a, roughness: 0.72, metalness: 0.05, flatShading: true,
});
const crystalDebrisMaterials = [0x8a42c9, 0xad66df, 0x6930a2].map((color) =>
  new THREE.MeshPhysicalMaterial({
    color, emissive: 0x52127d, emissiveIntensity: 0.15,
    roughness: 0.24, metalness: 0, clearcoat: 0.6, flatShading: true,
  }),
);
const blueCrystalDebrisMaterials = [0x168ee0, 0x63d6ff, 0x2466c4].map(color => {
  const material = crystalDebrisMaterials[0].clone();
  material.color.setHex(color);
  material.emissive.setHex(0x0b438a);
  return material;
});
const iceCrystalDebrisMaterials = [0xbcebf1, 0x78c8d5, 0xe3f8f9].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.46, flatShading: true }));

function getCrystalDebris(rock) {
  if (rock?.userData.iceId) return iceCrystalDebrisMaterials;
  if (rock?.userData.isBlueCrystal) return blueCrystalDebrisMaterials;
  return rock?.userData.isCrystal ? crystalDebrisMaterials : null;
}

for (let i = 0; i < 512; i += 1) {
  const fragment = new THREE.Mesh(stoneFragmentGeometries[i % stoneFragmentGeometries.length],stoneFragmentMaterials[i % stoneFragmentMaterials.length]);
  fragment.castShadow = true;
  fragment.receiveShadow = true;
  fragment.visible = false;
  fragment.userData = {
    stoneMaterial: fragment.material,
    stoneGeometry: fragment.geometry,
    stoneDebris: true,
    age: 0,
    lifetime: 0.9,
    velocity: new THREE.Vector3(),
    rotationVelocity: new THREE.Vector3(),
  };
  rockFragments.push(fragment);
  world.add(fragment);
}

const impactSparks = [];
const sparkGeometry = new THREE.SphereGeometry(0.018, 6, 4);
for (let i = 0; i < 96; i += 1) {
  const spark = new THREE.Mesh(sparkGeometry, new THREE.MeshBasicMaterial({
    color: 0xffc65a, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  spark.visible = false;
  spark.userData = { age: 0, lifetime: 0.4, velocity: new THREE.Vector3() };
  impactSparks.push(spark);
  scene.add(spark);
}
let impactSparkIndex = 0;
const rockImpactRay = new THREE.Raycaster();
const rockImpactNormal = new THREE.Vector3();
const rockImpactNormalMatrix = new THREE.Matrix3();
const impactFlightDirection = new THREE.Vector3();
const shotPreviousPosition = new THREE.Vector3();
// This collider stays independent of the avatar's visibility in either camera.
const playerLaserCollider = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 1.34, 5, 12),
  new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

function findWeaponSurfaceHit(origin, direction, distance, ignore = null, shooter = null) {
  rockImpactRay.set(origin, direction);
  rockImpactRay.far = distance;
  const targets = miningTargets();
  for (const rock of targets) rock.updateWorldMatrix(true, true);
  const activeTerrain = terrainTiles.filter(tile => tile.visible);
  for (const tile of activeTerrain) tile.updateWorldMatrix(true, false);
  sandworm.object.updateWorldMatrix(true, true);
  planetaryBase.group.updateWorldMatrix(true, true);
  const wormTargets = sandworm.getLaserTargets();
  const caveSurfaces = caves.surfaces();
  for (const surface of caveSurfaces) surface.updateWorldMatrix(true, true);
  const hit = rockImpactRay.intersectObjects([...targets.filter(rock => rock.visible), ...activeTerrain, ...caveSurfaces, ...mountains, ...buildingAndTruck.filter(object => object !== ignore), ...(state.treasureExcavated?[spaceTreasure.body]:[]), ...wormTargets], true)[0];
  if (shooter && isSplitScreenActive()) {
    const target = shooter === state ? partnerVitals : state;
    const occupied = target === state ? truckRide || aboardSpacecraft : partnerVehicles?.mode;
    if (!occupied && target.health > 0) {
      const avatar = target === state ? ship : splitScreenPartner.avatar;
      const seated = target === state ? seatedBench : partnerSeatedBench;
      playerLaserCollider.position.copy(avatar.position).y += seated ? -0.15 : 0.2;
      playerLaserCollider.updateMatrixWorld();
      const [playerHit] = rockImpactRay.intersectObject(playerLaserCollider, false);
      if (playerHit && (!hit || playerHit.distance < hit.distance)) {
        playerHit.player = target;
        return playerHit;
      }
    }
  }
  if (!hit) return null;
  let ancestor = hit.object;
  while (ancestor && ancestor !== sandworm.object) ancestor = ancestor.parent;
  hit.worm = ancestor === sandworm.object;
  let rock = hit.object;
  while (rock.parent && !targets.includes(rock)) rock = rock.parent;
  hit.rock = targets.includes(rock) ? rock : null;
  rockImpactNormalMatrix.getNormalMatrix(hit.object.matrixWorld);
  rockImpactNormal.copy(hit.face.normal).applyMatrix3(rockImpactNormalMatrix).normalize();
  if (rockImpactNormal.dot(direction) > 0) rockImpactNormal.negate();
  return hit;
}

function applyPlayerLaserHit(hit, beam = false) {
  const target = hit.player;
  if (!target) return false;
  if (beam && target.playerBeamCooldown > 0) return true;
  if (beam) target.playerBeamCooldown = playerBeamInterval;
  damageHealth(target, playerLaserDamage);
  target.hurtFlash = 0.55;
  (target === state ? audio : partnerAudio).play('hurt', 1, hit.point);
  if (target.health === 0) {
    if (target === state) gameOver('Du wurdest von Spieler 2 mit dem Laser getroffen.');
    else beginPlayerDeath(1);
  } else if (target === state) updateHud();
  else updatePartnerHud();
  return true;
}

function emitRockImpact(hit, effectsAudio = audio) {
  effectsAudio.play(terrainTiles.includes(hit.object) ? 'groundImpact' : 'impact', 1, hit.point);
  for (let i = 0; i < 2; i += 1) {
    const chip = rockFragments[rockFragmentIndex];
    rockFragmentIndex = (rockFragmentIndex + 1) % rockFragments.length;
    const crystalPalette = getCrystalDebris(hit.rock);
    const isCrystal = Boolean(crystalPalette);
    chip.material = isCrystal ? crystalPalette[rockFragmentIndex % crystalPalette.length]
      : hit.rock ? stoneFragmentMaterials[hit.rock.userData.stoneMaterialIndex ?? 0] : chip.userData.stoneMaterial;
    chip.geometry = isCrystal ? crystalFragmentGeometry : chip.userData.stoneGeometry;
    chip.userData.stoneDebris = !isCrystal;
    if (!hit.rock) {
      if (!chip.userData.soilMaterial) {
        chip.userData.soilMaterial = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true });
      }
      chip.material = chip.userData.soilMaterial;
      const colors = hit.object.geometry.attributes.color;
      const { a, b, c } = hit.face;
      if (colors) chip.material.color.setRGB(
        (colors.getX(a) + colors.getX(b) + colors.getX(c)) / 3,
        (colors.getY(a) + colors.getY(b) + colors.getY(c)) / 3,
        (colors.getZ(a) + colors.getZ(b) + colors.getZ(c)) / 3,
      );
      else chip.material.color.copy(hit.object.material.color || rustBase);
    }
    chip.position.copy(hit.point).addScaledVector(rockImpactNormal, 0.025);
    chip.scale.setScalar(THREE.MathUtils.randFloat(0.12, 0.3));
    chip.visible = true;
    chip.userData.age = 0;
    chip.userData.lifetime = hit.rock ? THREE.MathUtils.randFloat(8, 12) : 1.5;
    chip.userData.velocity.copy(rockImpactNormal).multiplyScalar(THREE.MathUtils.randFloat(0.8, 2));
    chip.userData.velocity.x += THREE.MathUtils.randFloatSpread(1.2);
    chip.userData.velocity.y += THREE.MathUtils.randFloat(0.5, 1.8);
    chip.userData.velocity.z += THREE.MathUtils.randFloatSpread(1.2);
    chip.userData.rotationVelocity.set(Math.random() * 7, Math.random() * 9, Math.random() * 7);
  }
  for (let i = 0; i < 9; i += 1) {
    const spark = impactSparks[impactSparkIndex];
    impactSparkIndex = (impactSparkIndex + 1) % impactSparks.length;
    spark.position.copy(hit.point).addScaledVector(rockImpactNormal, 0.035);
    spark.visible = true;
    spark.userData.age = 0;
    spark.userData.lifetime = THREE.MathUtils.randFloat(0.18, 0.45);
    spark.userData.velocity.set(THREE.MathUtils.randFloatSpread(4), THREE.MathUtils.randFloat(0.3, 3.2), THREE.MathUtils.randFloatSpread(4));
    spark.userData.velocity.addScaledVector(rockImpactNormal, 2.5);
    spark.material.opacity = 1;
  }
}

function updateImpactSparks(delta) {
  for (const spark of impactSparks) {
    if (!spark.visible) continue;
    spark.userData.age += delta;
    const progress = spark.userData.age / spark.userData.lifetime;
    if (progress >= 1) { spark.visible = false; continue; }
    spark.position.addScaledVector(spark.userData.velocity, delta);
    spark.userData.velocity.y -= 5 * delta;
    impactFlightDirection.copy(spark.userData.velocity).normalize();
    spark.quaternion.setFromUnitVectors(laserForwardLocal, impactFlightDirection);
    spark.scale.set(1 - progress * 0.7, 1 - progress * 0.7, 3 + spark.userData.velocity.length() * 0.7);
    spark.material.opacity = (1 - progress) * (1 - progress);
    spark.material.color.setRGB(1, 0.8 - progress * 0.5, 0.15 * (1 - progress));
  }
}

const grassTufts = [];
const grassPlacement = { height: 0.015, spawnRange: 100, minimumDistance: 3, streamRange: 132, fadeStart: 76, fadeEnd: 127 };
const partnerGrass = new THREE.Group();
partnerGrass.visible = false;
world.add(partnerGrass);
const grassWindTime = { value: 0 };
const naturalGrassMaterial = surfaceFinish(new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.94, metalness: 0, side: THREE.DoubleSide,
}), 'organic');
// Use the same wind deformation for visible blades and their shadow silhouettes.
function applyGrassWind(shader) {
  shader.uniforms.grassWindTime = grassWindTime;
  shader.vertexShader = `uniform float grassWindTime;
${shader.vertexShader}`.replace(
    '#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 grassWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      float flexibility = pow(clamp(position.y / 1.2, 0.0, 1.0), 2.0);
      float gust = sin(grassWorld.x * 0.19 + grassWorld.z * 0.13 - grassWindTime * 1.7);
      float flutter = sin(grassWorld.x * 1.3 + grassWorld.z * 0.7 + grassWindTime * 3.2);
      transformed.x += (gust * 0.07 + flutter * 0.018) * flexibility;
      transformed.z += gust * 0.035 * flexibility;
    `,
  );
}
naturalGrassMaterial.onBeforeCompile = applyGrassWind;
const grassDepthMaterial = new THREE.MeshDepthMaterial({
  depthPacking: THREE.RGBADepthPacking,
  side: THREE.DoubleSide,
});
grassDepthMaterial.onBeforeCompile = applyGrassWind;

for (let i = 0; i < 660; i += 1) {
  const positions = [];
  const colors = [];
  const indices = [];
  const bladeCount = THREE.MathUtils.randInt(11, 18);
  const tuftHeight = THREE.MathUtils.randFloat(0.5, 1.05);
  const rootColor = new THREE.Color(0x333c20);
  const green = new THREE.Color(0x737b42);
  const straw = new THREE.Color(0xb5a16a);
  for (let blade = 0; blade < bladeCount; blade += 1) {
    const angle = Math.random() * Math.PI * 2;
    const outwardX = Math.sin(angle);
    const outwardZ = Math.cos(angle);
    const rootX = THREE.MathUtils.randFloatSpread(0.22);
    const rootZ = THREE.MathUtils.randFloatSpread(0.22);
    const height = tuftHeight * THREE.MathUtils.randFloat(0.45, 1.25);
    const width = THREE.MathUtils.randFloat(0.018, 0.038);
    const bend = THREE.MathUtils.randFloat(0.14, 0.46);
    const tipColor = green.clone().lerp(straw, THREE.MathUtils.randFloat(0.1, 0.95));
    const start = positions.length / 3;
    // Folded, tapered ribbons curve outward from a tightly rooted crown.
    for (let segment = 0; segment <= 6; segment += 1) {
      const t = segment / 6;
      const spread = bend * t * t;
      const halfWidth = width * Math.pow(1 - t, 0.8) * 0.5;
      const color = rootColor.clone().lerp(tipColor, Math.pow(t, 0.65));
      for (let edge = -1; edge <= 1; edge += 1) {
        const ridge = edge === 0 ? width * 0.22 * Math.sin(t * Math.PI) : 0;
        positions.push(
          rootX + outwardX * spread + outwardZ * halfWidth * edge,
          height * (t - 0.12 * t * t * t) + ridge,
          rootZ + outwardZ * spread - outwardX * halfWidth * edge,
        );
        colors.push(color.r, color.g, color.b);
      }
      if (segment < 6) {
        for (let strip = 0; strip < 2; strip += 1) {
          const v = start + segment * 3 + strip;
          indices.push(v, v + 3, v + 1, v + 1, v + 3, v + 4);
        }
      }
    }
    // Sparse seed barbs at the tips break up the silhouette of the tallest stems.
    if (blade % 6 === 0) {
      for (let seed = 0; seed < 4; seed += 1) {
        const t = 0.78 + seed * 0.045;
        const x = rootX + outwardX * bend * t * t;
        const z = rootZ + outwardZ * bend * t * t;
        const y = height * (t - 0.12 * t * t * t);
        const side = seed % 2 ? 1 : -1;
        const v = positions.length / 3;
        positions.push(x, y, z, x + outwardZ * side * 0.045, y + 0.025, z - outwardX * side * 0.045, x, y + 0.04, z);
        for (let c = 0; c < 3; c += 1) colors.push(straw.r, straw.g, straw.b);
        indices.push(v, v + 1, v + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 0.12;
  const tuft = new THREE.Mesh(geometry, naturalGrassMaterial);
  const x = THREE.MathUtils.randFloatSpread(150);
  const z = THREE.MathUtils.randFloatSpread(190);
  tuft.position.set(x, terrainHeight(x, z) + grassPlacement.height, z);
  tuft.rotation.y = Math.random() * Math.PI * 2;
  tuft.castShadow = true;
  // Folded, wind-deformed ribbons otherwise shadow themselves with unstable
  // depth comparisons. Keep their cast shadows on the terrain instead.
  tuft.receiveShadow = false;
  tuft.customDepthMaterial = grassDepthMaterial;
  grassTufts.push(tuft);
  world.add(tuft);
}

const alienWildlife = createAlienWildlife(scene, terrainHeight, {
  origin: spacecraft.exit,
  obstacles: [...wormBuildingBounds, new THREE.Box3().setFromObject(spacecraft.group)],
  habitat: (x, z, radius) => iceCoverageAt(x, z) < ICE_BIOME_COVERAGE
    && iceCoverageAt(x - radius, z) < ICE_BIOME_COVERAGE
    && iceCoverageAt(x + radius, z) < ICE_BIOME_COVERAGE
    && iceCoverageAt(x, z - radius) < ICE_BIOME_COVERAGE
    && iceCoverageAt(x, z + radius) < ICE_BIOME_COVERAGE,
  blocked: (x, z, radius) => rocks.some(rock => rock.visible
    && Math.hypot(x - rock.position.x, z - rock.position.z) < (rock.userData.hitRadius || 1.2) + radius),
  getShelters: () => [
    ...buildings.map(building => ({
      source: building, bounds: new THREE.Box3().setFromObject(building),
    })),
    ...rocks.filter(rock => rock.visible && !rock.userData.isCrystal && !rock.userData.isBlueCrystal
      && rock.userData.hitRadius > 1.7).map(rock => ({ source: rock, bounds: new THREE.Box3().setFromObject(rock) })),
  ],
});
const iceLobsters = createIceLobsters(scene, terrainHeight,
  (x, z) => iceCoverageAt(x, z) >= ICE_BIOME_COVERAGE,
  (x, z) => [...rocks, ...partnerRocks, ...iceCrystals.deposits()].some(rock =>
    rock.visible && Math.hypot(x - rock.position.x, z - rock.position.z) < (rock.userData.hitRadius || 1) + 0.88));
const wildlifeMouth = new THREE.Vector3();
function feedSandworm() {
  sandworm.getMouthPosition(wildlifeMouth);
  for (const prey of alienWildlife.getPreyTargets()) {
    if (sandworm.canSwallow(prey.position, prey.radius)) alienWildlife.consume(prey.id, wildlifeMouth);
  }
}

const suitFabric = createSuitFabric(renderer);
const equipment = createEquipmentMaterials();
materials.ship = suitFabric.shell;
materials.suitTrim = suitFabric.panel;
materials.suitPanel = suitFabric.panel;
materials.suitShadow = suitFabric.reinforcement;

const helmetShellMaterial = surfaceFinish(new THREE.MeshPhysicalMaterial({
  color: 0xdedfd5, roughness: 0.42, metalness: 0.04,
  clearcoat: 0.28, clearcoatRoughness: 0.34,
}), 'coated');
const visorMaterial = surfaceFinish(new THREE.MeshPhysicalMaterial({
  color: 0x9a733c, metalness: 0.74, roughness: 0.29,
  clearcoat: 0.6, clearcoatRoughness: 0.21,
  envMap: desertEnvironment.texture, envMapIntensity: 0.54,
}), 'glass');


// Sample the same moving star field as the sky using the visor's reflected view.
visorMaterial.onBeforeCompile = (shader) => {
  const sky = skyDome.material.uniforms;
  shader.uniforms.nightStrength = sky.nightStrength;
  shader.uniforms.starTime = sky.starTime;
  shader.uniforms.starAngle = sky.starAngle;
  shader.uniforms.stormStrength = sky.stormStrength;
  const skySource = skyDome.material.fragmentShader;
  const starField = skySource.slice(skySource.indexOf('// Rotate the celestial sphere'),
    skySource.indexOf('        sky += starColor'));
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
    #include <common>
    uniform float nightStrength;
    uniform float stormStrength;
    uniform float starTime;
    uniform float starAngle;
    float starHash(vec2 cell) {
      return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    }
  `).replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    {
      vec3 direction = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float h = direction.y;
      ${starField}
      totalEmissiveRadiance += starColor * stars * 1.8 * (1.0 - stormStrength);
    }
  `);
};
visorMaterial.customProgramCacheKey = () => 'visor-moving-star-reflection-v3';

const ship = new THREE.Group();
// Apply lean and banking in the explorer's heading, rather than world axes.
ship.rotation.order = 'YXZ';
ship.scale.setScalar(0.8778);
ship.rotation.y = state.faceYaw;

const torso = new THREE.Mesh(createClothCapsule(0.36, 0.45, 1, { lower: 0.88, upper: 1.02 }), materials.ship);
torso.position.set(0, 0.55, 0);
torso.scale.set(0.99, 0.91, 0.71);
torso.castShadow = true;
ship.add(torso);

const waistSeal = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.038, 10, 32), materials.rubber);
waistSeal.position.set(0, -0.28, 0);
waistSeal.rotation.x = Math.PI / 2;
waistSeal.scale.set(1.18, 0.84, 1);
waistSeal.castShadow = true;
ship.add(waistSeal);

const hipPacks = [];
for (const side of [-1, 1]) {
  const hipPack = createPaddedPanel(0.16, 0.22, 0.12, suitFabric);
  hipPack.position.set(side * 0.38, -0.24, 0.05);
  hipPack.rotation.set(0.06, side * -0.22, side * -0.06);
  hipPack.castShadow = true;
  ship.add(hipPack);
  hipPacks.push(hipPack);

  const hipPackLatch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.018), materials.metalTrim);
  hipPackLatch.position.set(side * 0.38, -0.17, 0.12);
  hipPackLatch.rotation.z = side * -0.08;
  hipPackLatch.castShadow = true;
  ship.add(hipPackLatch);
}

const upperTorsoPanel = createPaddedPanel(0.54, 0.30, 0.038, suitFabric);
upperTorsoPanel.position.set(0, 0.52, 0.265);
upperTorsoPanel.scale.set(1, 1, 0.72);
upperTorsoPanel.castShadow = true;
ship.add(upperTorsoPanel);

const lowerTorsoPanel = createPaddedPanel(0.48, 0.26, 0.045, suitFabric);
lowerTorsoPanel.position.set(0, -0.05, 0.292);
lowerTorsoPanel.castShadow = true;
ship.add(lowerTorsoPanel);

const { root: chestPanel, flashlight: chestFlashlight, lensMaterial: flashlightLensMaterial } = createChestConsole(equipment);
chestPanel.position.set(0, 0.3, 0.345);
ship.add(chestPanel);
// Keep the light outside the body so it also works with the hidden first-person suit.
function createExplorerLight() {
  const beam = new THREE.SpotLight(0xffedcc, 0, 65, Math.PI / 7, 0.65, 2);
  beam.shadow.mapSize.set(1024, 1024);
  beam.shadow.bias = -0.00005;
  beam.shadow.normalBias = 0.01;
  beam.shadow.intensity = 0.96;
  installFlashlightShadows(beam, 0.04);
  const spill = new THREE.PointLight(0xffedcc, 0, 2.5, 2);
  scene.add(beam, beam.target, spill);
  return { beam, spill };
}
const primaryLight = createExplorerLight();
const chestFlashlightBeam = primaryLight.beam;
const flashlightForward = new THREE.Vector3();

function updateExplorerLight({ beam, spill }, lamp, lens, yaw, brightness, underground = false) {
  beam.intensity = brightness * 500;
  beam.castShadow = brightness > 0;
  spill.intensity = brightness * (underground ? 23 : 2.5);
  spill.distance = underground ? 6 : 2.5;
  lens.emissiveIntensity = brightness * 2.5;
  if (brightness === 0) return;
  lamp.localToWorld(beam.position.set(0, 0, 0.09));
  flashlightForward.set(Math.sin(yaw), 0, Math.cos(yaw));
  const target = beam.target.position.copy(beam.position).addScaledVector(flashlightForward, 24);
  // Aim relative to the lamp so the beam rises with the explorer in flight.
  target.y -= 1.2;
  spill.position.copy(beam.position);
  beam.target.updateMatrixWorld();
}

function updateChestFlashlight() {
  const darkness = skyDome.material.uniforms.nightStrength.value;
  const brightness = state.running ? THREE.MathUtils.smoothstep(darkness, 0.1, 0.7) : 0;
  const underground = state.running && caves.inside(ship.position);
  const yaw = underground && !state.firstPerson && isPlayerStandingStill() ? state.cameraOrbitYaw : state.faceYaw;
  updateExplorerLight(primaryLight, chestFlashlight, flashlightLensMaterial, yaw,
    isInsideBaseBuilding() ? 0 : underground ? 1 : brightness, underground);
  if (partnerLight) {
    const { position, rotation } = splitScreenPartner.avatar;
    const active = isSplitScreenActive() && !partnerVehicles?.mode && !isInsideBaseBuilding(position);
    const underground = active && caves.inside(position);
    updateExplorerLight(partnerLight, partnerFlashlight, partnerLensMaterial, rotation.y,
      underground ? 1 : active ? brightness : 0, underground);
  }
}

// Tailored side seams sit on the moving torso; doubled stitches catch the light.
for (const side of [-1, 1]) {
  for (const offset of [-0.007, 0.007]) {
    addFabricSeam(torso, [
      [side * (0.25 + offset), -0.33, 0.245],
      [side * (0.28 + offset), -0.12, 0.228],
      [side * (0.28 + offset), 0.12, 0.228],
      [side * (0.24 + offset), 0.34, 0.253],
    ], suitFabric);
  }
}

// Fit the chest equipment and belt to the shorter torso before the head and
// limbs are added. Their sizes and attachment points change together.
for (const part of ship.children) {
  if (part === torso) continue;
  part.position.multiply(new THREE.Vector3(0.87, 0.8, 0.9));
  part.position.y += 0.4;
  part.scale.multiply(new THREE.Vector3(0.87, 0.8, 0.9));
}
const pelvis = new THREE.Mesh(createClothCapsule(0.24, 0.08, 6), suitFabric.shell);
pelvis.scale.set(1.15, 0.6, 1);
pelvis.castShadow = true;
ship.add(pelvis);

const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.055, 12, 36), materials.metalTrim);
neckRing.position.set(0, 0.98, 0);
neckRing.scale.setScalar(0.74);
neckRing.rotation.x = Math.PI / 2;
neckRing.castShadow = true;
ship.add(neckRing);

const upperNeckRing = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 12, 36), materials.metalTrim);
upperNeckRing.position.copy(neckRing.position).y += 0.12;
upperNeckRing.scale.copy(neckRing.scale);
upperNeckRing.rotation.copy(neckRing.rotation);
upperNeckRing.castShadow = true;
ship.add(upperNeckRing);

const neckHeight = upperNeckRing.position.y - neckRing.position.y;
const neckGeometry = new THREE.CylinderGeometry(0.15, 0.17, neckHeight, 40, 12);
const neckPositions = neckGeometry.attributes.position;
const neckUV = neckGeometry.attributes.uv;
for (let vertex = 0; vertex < neckPositions.count; vertex += 1) {
  const x = neckPositions.getX(vertex), y = neckPositions.getY(vertex), z = neckPositions.getZ(vertex);
  const height = (y + neckHeight / 2) / neckHeight;
  const angle = Math.atan2(z, x);
  const fold = 1 + Math.sin(height * Math.PI * 6 + Math.cos(angle * 2) * 0.5)
    * Math.sin(height * Math.PI) * 0.015;
  neckPositions.setXYZ(vertex, x * fold, y, z * fold);
  neckUV.setXY(vertex, neckUV.getX(vertex) * Math.PI * 2 * 0.16, height * neckHeight);
}
neckGeometry.computeVertexNormals();
const neck = new THREE.Mesh(neckGeometry, suitFabric.reinforcement);
neck.position.copy(neckRing.position).y += neckHeight / 2;
neck.castShadow = neck.receiveShadow = true;
ship.add(neck);

const lowerNeckSeal = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.025, 8, 32), materials.rubber);
lowerNeckSeal.position.set(0, 0.925, 0);
lowerNeckSeal.scale.setScalar(0.78);
lowerNeckSeal.rotation.x = Math.PI / 2;
lowerNeckSeal.castShadow = true;
ship.add(lowerNeckSeal);

const { root: helmetAssembly, helmet, visor } = createAstronautHelmet(equipment, helmetShellMaterial, visorMaterial);
helmetAssembly.position.set(0, 1.28, 0.032);
ship.add(helmetAssembly);

const backpackRig = new THREE.Group();
backpackRig.position.copy(torso.position);
ship.add(backpackRig);

const { root: backpack, nozzles: jetpackNozzles } = createLifeSupportPack(equipment);
backpack.position.set(0, 0.08, -0.385);
backpackRig.add(backpack);

const jetpackFlames = new THREE.Group();
const jetpackExhaustPoint = new THREE.Vector3();
const jetpackExhaustDirection = new THREE.Vector3();
const jetpackRearAxis = new THREE.Vector3(0, 0, -1);
const jetpackTargetRotation = new THREE.Quaternion();
for (const side of [-1, 1]) {
  const flame = new THREE.Group();
  const exhaust = createJetpackExhaust(side);
  const glow = new THREE.PointLight(0x9fbdff, 0, 1.4, 2);
  glow.position.z = -0.20;
  flame.userData = { exhaust, side, glow };
  flame.visible = false;
  flame.add(exhaust, glow);
  jetpackFlames.add(flame);
}
backpackRig.add(jetpackFlames);


const laserBeamGeometry = new THREE.CylinderGeometry(0.031185, 0.054054, laserRange, 32, 1, false);
laserBeamGeometry.rotateX(Math.PI / 2);
let handLaser = null;
const laserBaseRotation = new THREE.Euler(0.14, -0.06, -0.1);
const laserGripPosition = new THREE.Vector3(0.045,-0.065,0);
const laserHolster = new THREE.Group();
laserHolster.name = 'jetpack-laser-holster';
laserHolster.position.set(-0.34, 0.17, -0.145);
laserHolster.rotation.x = Math.PI / 2;
backpack.add(laserHolster);
for (const y of [0.17, -0.04]) {
  const bracket = new THREE.Mesh(new RoundedBoxGeometry(0.105, 0.045, 0.078, 2, 0.008), equipment.darkMetal);
  bracket.position.set(-0.277, y, -0.112);
  backpack.add(bracket);
  const catchPlate = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.068, 0.085, 2, 0.009), equipment.rubber);
  catchPlate.position.set(-0.326, y, -0.145);
  backpack.add(catchPlate);
}
function shouldStowLaser() {
  return state.running && (truckRide !== null || (!aboardSpacecraft && state.sprinting && state.depthVelocity > 0.12));
}
const laserShotCoreGeometry = new THREE.SphereGeometry(0.075, 20, 14);
const laserShotTrailGeometry = new THREE.CylinderGeometry(0.06, 0.001, 1.2, 20, 1, true);
laserShotTrailGeometry.rotateX(Math.PI / 2);
const laserShots = [];
let laserShotIndex = 0;
const laserMuzzleWorld = new THREE.Vector3();
const laserShotDirection = new THREE.Vector3();
const laserShotTarget = new THREE.Vector3();
const spacecraftShotDirection = new THREE.Vector3();
const laserForwardLocal = new THREE.Vector3(0, 0, 1);
const laserForwardBasis = new THREE.Vector3(0, 0, 1);
const laserBeamOrigin = new THREE.Vector3();
const laserBeamDirection = new THREE.Vector3();
const laserAimRay = new THREE.Raycaster();
laserAimRay.far = laserRange;
const laserAimScreen = new THREE.Vector2();
const laserAimTarget = new THREE.Vector3();
const laserAimLocal = new THREE.Vector3();
const laserAimParentInverse = new THREE.Matrix4();
const laserAimParentTarget = new THREE.Vector3();
const laserAimParentMuzzle = new THREE.Vector3();
const laserAimParentForward = new THREE.Vector3();
const laserAimDirection = new THREE.Vector3();
const laserAimCorrection = new THREE.Quaternion();
const rockHitOffset = new THREE.Vector3();
const rockFragmentVelocity = new THREE.Vector3();
let rockFragmentIndex = 0;

const shotsPerPlayer = Math.ceil(laserRange / laserShotSpeed / toolCooldownDuration)
  + 2 * Math.ceil(laserRange / spacecraftShotSpeed / spacecraftShotInterval) + 2;
for (let i = 0; i < 2 * shotsPerPlayer; i += 1) {
  const shot = new THREE.Group();
  const core = new THREE.Mesh(laserShotCoreGeometry, materials.laserShotCore.clone());
  const trail = new THREE.Mesh(laserShotTrailGeometry, materials.laserShot.clone());
  const halo = new THREE.Mesh(laserShotCoreGeometry, materials.laserShot.clone());
  core.scale.set(0.8, 0.8, 2.1);
  halo.scale.set(1.7, 1.7, 2.8);
  halo.material.opacity = 0;
  trail.material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying float vTrailFade;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvTrailFade = uv.y;',
    );
    shader.fragmentShader = `varying float vTrailFade;\n${shader.fragmentShader}`.replace(
      '#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= smoothstep(0.0, 0.8, vTrailFade);',
    );
  };

  core.material.opacity = 0;
  trail.material.opacity = 0;
  trail.position.z = -0.6;
  shot.add(core, trail, halo);
  shot.visible = false;
  shot.userData = {
    age: 0,
    lifetime: 0.78,
    velocity: new THREE.Vector3(),
    core,
    trail,
    halo,
  };
  laserShots.push(shot);
  scene.add(shot);
}
const limbRig = [];

for (const side of [-1, 1]) {
  const shoulder = new THREE.Mesh(createClothCapsule(0.14, 0, side), materials.suitTrim);
  shoulder.position.set(side * 0.38, 0.84, 0.02);
  shoulder.scale.set(0.96, 0.87, 1.10);
  shoulder.castShadow = true;
  ship.add(shoulder);

  const shoulderRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 8, 24), materials.metalTrim);
  shoulderRing.position.set(side * 0.39, 0.8, 0.04);
  shoulderRing.rotation.set(Math.PI / 2, 0, side * 0.46);
  shoulderRing.castShadow = true;
  ship.add(shoulderRing);

  const upperArm = new THREE.Mesh(createClothCapsule(0.104, 0.19, side * 2, { lower: 0.87, upper: 1.10 }), materials.ship);
  upperArm.position.set(side * 0.42, 0.655, 0.02);
  upperArm.rotation.z = side * 0.35;
  upperArm.castShadow = true;
  ship.add(upperArm);

  const upperArmPatch = createPaddedPanel(0.08, 0.16, 0.025, suitFabric);
  upperArmPatch.position.set(0, 0.04, 0.1);
  upperArmPatch.rotation.z = side * -0.18;
  upperArmPatch.castShadow = true;
  upperArm.add(upperArmPatch);

  const elbowPad = createPaddedPanel(0.15, 0.09, 0.035, suitFabric, suitFabric.reinforcement);
  elbowPad.position.set(0, -0.15, -0.085);
  elbowPad.rotation.y = Math.PI;
  elbowPad.scale.set(1.2, 1, 1);
  elbowPad.castShadow = true;
  upperArm.add(elbowPad);

  const forearm = new THREE.Mesh(createClothCapsule(0.098, 0.18, side * 7, { lower: 0.84, upper: 1.02 }), materials.ship);
  forearm.position.set(side * 0.47, 0.33, 0.05);
  forearm.castShadow = true;
  ship.add(forearm);

  const elbow = new THREE.Mesh(createClothCapsule(0.098, 0, side * 9), materials.ship);
  elbow.scale.y = 0.92;
  elbow.castShadow = true;
  ship.add(elbow);

  const wristRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 20), materials.metalTrim);
  wristRing.position.set(side * 0.48, 0.17, 0.12);
  wristRing.rotation.set(Math.PI / 2, 0, side * 0.25);
  wristRing.castShadow = true;
  ship.add(wristRing);

  // A flattened palm and individually curled fingers replace the round mitten.
  const palmGeometry = new THREE.SphereGeometry(0.105, 24, 18);
  palmGeometry.scale(0.87, 0.91, 0.64);
  palmGeometry.rotateY(-side*Math.PI/2);
  const glove = new THREE.Mesh(palmGeometry, equipment.rubber);
  glove.name=side<0?'astronaut-hand-right':'astronaut-hand-left';
  glove.position.set(side * 0.49, 0.08, 0.14);
  glove.castShadow = glove.receiveShadow = true;
  ship.add(glove);
  // Turn the visible hand at the wrist, keeping the arm animation and weapon mount stable.
  const handShape=new THREE.Group();
  handShape.rotation.y=-side*Math.PI/2;
  glove.add(handShape);
  const fingerLengths = [0.105, 0.12, 0.112, 0.085];
  const fingerRig = [];
  for (let finger = 0; finger < 4; finger++) {
    const x = (finger - 1.5) * 0.036 * side;
    const length = fingerLengths[finger];
    const joints = [new THREE.Vector3(x, -0.045, 0.018),
      new THREE.Vector3(x, -0.045 - length * 0.48, 0.028),
      new THREE.Vector3(x, -0.045 - length * 0.82, 0.052),
      new THREE.Vector3(x, -0.045 - length * 0.94, 0.075)];
    const pivots = [];
    let parent = handShape;
    for (let segment = 0; segment < 3; segment++) {
      const start = joints[segment], end = joints[segment + 1];
      const pivot = new THREE.Group();
      pivot.position.copy(start);
      if (segment > 0) pivot.position.sub(joints[segment - 1]);
      parent.add(pivot);
      parent = pivot;
      pivots.push(pivot);
      const radius = 0.018 - segment * 0.002;
      const part = new THREE.Mesh(new THREE.CapsuleGeometry(radius,
        Math.max(0.001, start.distanceTo(end) - radius), 5, 10), equipment.rubber);
      part.position.copy(end).sub(start).multiplyScalar(0.5);
      part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
      part.castShadow = part.receiveShadow = true;
      pivot.add(part);
    }
    fingerRig.push(pivots);
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), suitFabric.reinforcement);
    knuckle.scale.set(1, 0.8, 0.45);
    knuckle.position.set(x, -0.04, -0.054);
    handShape.add(knuckle);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.065, 6, 12), equipment.rubber);
  thumb.position.set(side * 0.087, -0.025, 0.021);
  thumb.rotation.set(-0.5, 0, side * -0.55);
  thumb.castShadow = true;
  handShape.add(thumb);

  if (side < 0) {
    const laserGroup = new THREE.Group();
    laserGroup.rotation.copy(laserBaseRotation);
    glove.add(laserGroup);

    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x59636d, roughness: 0.38, metalness: 0.72 });
    const gunGreen = new THREE.MeshStandardMaterial({ color: 0x527342, roughness: 0.6, metalness: 0.28 });
    const gripRubber = surfaceFinish(new THREE.MeshStandardMaterial({ color: 0x242930, roughness: 0.92, metalness: 0.04 }), 'rubber');
    const barrelMetal = new THREE.MeshStandardMaterial({ color: 0x303a43, roughness: 0.3, metalness: 0.8 });
    function gunBox(width, height, depth, x, y, z, material, bevel = 0.006) {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, bevel), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      laserGroup.add(mesh);
      return mesh;
    }
    function gunCylinder(radius, length, z, material, innerRadius = radius) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, innerRadius, length, 24), material);
      mesh.position.set(0, 0.018, z);
      mesh.rotation.x = Math.PI / 2;
      mesh.castShadow = true;
      laserGroup.add(mesh);
      return mesh;
    }

    const grip = gunBox(0.072, 0.17, 0.085, 0, -0.075, -0.005, gripRubber, 0.012);
    grip.rotation.x = -0.32;
    laserGroup.position.copy(laserGripPosition).sub(grip.position.clone().applyEuler(laserBaseRotation));
    gunBox(0.085, 0.022, 0.095, 0, -0.15, -0.028, barrelMetal);
    // Beveled receiver, separate slide and rear end cap catch the sunlight.
    gunBox(0.13, 0.092, 0.3, 0, 0.015, 0.095, gunGreen, 0.014);
    gunBox(0.108, 0.032, 0.27, 0, 0.068, 0.105, barrelMetal);
    gunBox(0.112, 0.065, 0.018, 0, 0.02, -0.061, barrelMetal);
    gunBox(0.095, 0.052, 0.12, 0, -0.04, 0.2, gripRubber);

    // Raised grip texture, inset side panels and small fasteners.
    for (const side of [-1, 1]) {
      gunBox(0.008, 0.052, 0.14, side * 0.065, 0.012, 0.085, gunGreen, 0.003);
      for (let rib = 0; rib < 6; rib += 1) {
        if (side < 0) {
          const texture = gunBox(0.077, 0.007, 0.068, 0, -0.045 - rib * 0.016, 0.005 - rib * 0.005, gunMetal, 0.002);
          texture.rotation.x = -0.32;
        }
        gunBox(0.006, 0.035, 0.006, side * 0.071, 0.022, 0.12 + rib * 0.014, gripRubber, 0.002);
      }
      for (const z of [0.025, 0.14]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.004, 12), materials.metalTrim);
        screw.rotation.z = Math.PI / 2;
        screw.position.set(side * 0.072, 0.012, z);
        laserGroup.add(screw);
        gunBox(0.005, 0.002, 0.009, side * 0.075, 0.012, z, gripRubber, 0.0005);
      }
    }
    // Open trigger guard and curved trigger below the receiver.
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 24), barrelMetal);
    guard.rotation.y = Math.PI / 2;
    guard.scale.set(1.15, 0.75, 1);
    guard.position.set(0, -0.055, 0.085);
    laserGroup.add(guard);
    const trigger = gunBox(0.012, 0.035, 0.012, 0, -0.047, 0.075, gunMetal, 0.004);
    trigger.rotation.x = -0.35;

    gunCylinder(0.031, 0.28, 0.36, barrelMetal);
    for (const z of [0.255, 0.3, 0.345, 0.39, 0.435]) {
      gunCylinder(0.04, 0.014, z, gunMetal);
    }
    gunCylinder(0.045, 0.042, 0.492, barrelMetal);
    gunCylinder(0.035, 0.006, 0.516, gripRubber);
    const emitter = gunCylinder(0.023, 0.008, 0.522, materials.laserEmitter);

    // Paired rear sight blades leave a clear notch aligned with the front post.
    for (const side of [-1, 1]) {
      gunBox(0.018, 0.024, 0.024, side * 0.035, 0.094, -0.018, barrelMetal, 0.003);
      gunBox(0.006, 0.006, 0.004, side * 0.035, 0.098, -0.032, materials.laserEmitter, 0.001);
    }
    gunBox(0.015, 0.025, 0.025, 0, 0.087, 0.218, barrelMetal, 0.003);
    gunBox(0.005, 0.006, 0.005, 0, 0.1, 0.207, materials.laserEmitter, 0.001);

    const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.038, 24, 16), materials.laserBeam.clone());
    muzzleFlash.position.set(0, 0.018, 0.545);
    muzzleFlash.visible = false;
    laserGroup.add(muzzleFlash);

    const beam = new THREE.Mesh(laserBeamGeometry, materials.laserBeam.clone());
    beam.material.blending = THREE.NormalBlending;
    beam.material.side = THREE.DoubleSide;
    beam.material.forceSinglePass = true;
    beam.material.depthWrite = true;
    const beamTime = { value: 0 };
    // Shade inside the existing beam silhouette; no separate outer glow shell.
    beam.material.onBeforeCompile = (shader) => {
      shader.uniforms.laserTime = beamTime;
      shader.vertexShader = `varying float vLaserLength;
        varying vec3 vLaserNormal;
        varying vec3 vLaserAxis;
        varying vec3 vLaserView;
        ${shader.vertexShader}`.replace('#include <project_vertex>', `
          #include <project_vertex>
          vLaserLength = position.z;
          vLaserNormal = normalize(normalMatrix * normal);
          vLaserAxis = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, 1.0));
          vLaserView = -mvPosition.xyz;
        `);
      shader.fragmentShader = `uniform float laserTime;
        varying float vLaserLength;
        varying vec3 vLaserNormal;
        varying vec3 vLaserAxis;
        varying vec3 vLaserView;
        ${shader.fragmentShader}`.replace('#include <color_fragment>', `
          #include <color_fragment>
          float shimmer = 0.9 + 0.09 * sin(vLaserLength * 7.0 - laserTime * 19.0)
            + 0.06 * sin(vLaserLength * 17.0 + laserTime * 27.0);
          vec3 axis = normalize(vLaserAxis);
          vec3 view = normalize(vLaserView);
          vec3 radialView = view - axis * dot(view, axis);
          float facing = abs(dot(normalize(vLaserNormal), radialView / max(length(radialView), 0.0001)));
          float radialDistance = sqrt(max(0.0, 1.0 - facing * facing));
          float narrowedFacing = sqrt(max(0.0, 1.0 - pow(radialDistance / 0.9, 2.0)));
          float core = pow(smoothstep(0.0, 1.0, narrowedFacing), 2.0);
          diffuseColor.rgb = mix(vec3(0.07, 0.74, 0.12), vec3(0.78, 1.0, 0.7), core) * shimmer;
        `);
    };
    beam.position.set(0, 0.018, 44.55);
    beam.visible = false;
    laserGroup.add(beam);

    handLaser = {
      group: laserGroup, grip, beam, muzzleFlash, emitter, beamTime,
      parent: glove,
      restingPosition: laserGroup.position.clone(),
      raiseAmount: 0,
      aimHeld: false,
      aimFirstPerson: false,
      heldAimRotation: new THREE.Quaternion(),
      stowed: false,
    };
  }

  const hip = new THREE.Mesh(createClothCapsule(0.14, 0, side * 4), materials.suitTrim);
  hip.position.set(side * 0.18, 0.02, 0.02);
  hip.castShadow = true;
  ship.add(hip);

  const thighRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 8, 24), materials.metalTrim);
  thighRing.position.set(side * 0.18, -0.08, 0.04);
  thighRing.rotation.set(Math.PI / 2, 0, side * -0.08);
  thighRing.castShadow = true;
  ship.add(thighRing);

  const upperLeg = new THREE.Mesh(createClothCapsule(0.13, 0.3, side * 3, { lower: 0.88, upper: 1.08 }), materials.ship);
  upperLeg.position.set(side * 0.18, -0.25, 0.055);
  upperLeg.rotation.z = side * -0.06;
  upperLeg.castShadow = true;
  ship.add(upperLeg);

  const leg = new THREE.Mesh(createClothCapsule(0.11, 0.3, side * 5, { lower: 0.78, upper: 1.11 }), materials.ship);
  leg.position.set(side * 0.19, -0.76, 0.03);
  leg.rotation.z = side * -0.09;
  leg.castShadow = true;
  ship.add(leg);

  const shinPlate = createPaddedPanel(0.15, 0.22, 0.035, suitFabric);
  shinPlate.position.set(0, -0.04, 0.108);
  shinPlate.castShadow = true;
  leg.add(shinPlate);

  const calfHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.19, 10), materials.metalTrim);
  calfHinge.position.set(side * -0.075, -0.08, 0.055);
  calfHinge.rotation.z = Math.PI / 2;
  calfHinge.castShadow = true;
  leg.add(calfHinge);

  const kneePad = createPaddedPanel(0.18, 0.11, 0.035, suitFabric, suitFabric.reinforcement);
  kneePad.position.set(side * 0.19, -0.5, 0.17);
  kneePad.scale.set(1.05, 1, 1);
  kneePad.castShadow = true;
  ship.add(kneePad);

  const knee = new THREE.Mesh(createClothCapsule(0.108, 0, side * 11), materials.ship);
  knee.castShadow = true;
  ship.add(knee);

  const ankleRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 22), materials.metalTrim);
  ankleRing.position.set(side * 0.2, -0.99, 0.04);
  ankleRing.rotation.set(Math.PI / 2, 0, side * -0.06);
  ankleRing.castShadow = true;
  ship.add(ankleRing);

  const { boot, sole: bootSole } = createAstronautBoot(side, equipment, suitFabric);
  boot.position.set(side * 0.2, -1.08, 0.12);
  boot.rotation.z = side * -0.04;
  boot.scale.set(0.94, 1, 0.96);
  ship.add(boot);
  bootSole.position.set(side * 0.2, -1.17, 0.14);
  bootSole.rotation.z = side * -0.04;
  bootSole.scale.copy(boot.scale);
  ship.add(bootSole);

  limbRig.push({
    side,
    shoulder,
    shoulderRing,
    upperArm,
    elbowPad,
    forearm,
    elbow,
    wristRing,
    glove,
    handShape,
    fingers: fingerRig,
    thumb,
    thumbRestPosition: thumb.position.clone(),
    thumbRestRotation: thumb.rotation.clone(),
    handGrip: 0,
    hip,
    thighRing,
    upperLeg,
    leg,
    kneePad,
    knee,
    ankleRing,
    boot,
    bootSole,
    base: {
      shoulderPosition: shoulder.position.clone(),
      shoulderRingPosition: shoulderRing.position.clone(),
      shoulderRingRotation: shoulderRing.rotation.clone(),
      upperArmPosition: upperArm.position.clone(),
      upperArmRotation: upperArm.rotation.clone(),
      wristRingPosition: wristRing.position.clone(),
      wristRingRotation: wristRing.rotation.clone(),
      glovePosition: glove.position.clone(),
      hipPosition: hip.position.clone(),
      thighRingPosition: thighRing.position.clone(),
      thighRingRotation: thighRing.rotation.clone(),
      upperLegPosition: upperLeg.position.clone(),
      upperLegRotation: upperLeg.rotation.clone(),
      legPosition: leg.position.clone(),
      legRotation: leg.rotation.clone(),
      kneePadPosition: kneePad.position.clone(),
      kneePadRotation: kneePad.rotation.clone(),
      ankleRingPosition: ankleRing.position.clone(),
      ankleRingRotation: ankleRing.rotation.clone(),
      bootPosition: boot.position.clone(),
      bootRotation: boot.rotation.clone(),
      bootSolePosition: bootSole.position.clone(),
      bootSoleRotation: bootSole.rotation.clone(),
    },
  });
}

// Longitudinal seams follow the animated sleeves and trouser legs.
for (const rig of limbRig) {
  for (const [part, radius, bottom, top] of [
    [rig.upperArm, 0.108, -0.095, 0.095],
    [rig.forearm, 0.101, -0.09, 0.09],
    [rig.upperLeg, 0.133, -0.15, 0.15],
    [rig.leg, 0.113, -0.15, 0.15],
  ]) {
    for (const sign of [-1, 1]) {
      addFabricSeam(part, [
        [sign * radius * 0.72, bottom, radius * 0.73],
        [sign * radius * 0.74, (bottom + top) * 0.5, radius * 0.72],
        [sign * radius * 0.72, top, radius * 0.73],
      ], suitFabric, 0.0012);
    }
  }
  const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.094, 0.06, 24), materials.suitTrim);
  wristCuff.position.set(0, 0.08, 0);
  rig.glove.add(wristCuff);
  const knucklePad = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.06, 0.02, 2, 0.012), materials.suitTrim);
  knucklePad.position.set(0, 0.015, -0.064);
  rig.handShape.add(knucklePad);
}
// A seated pose lowers the complete upper body onto the bench together.
const upperBody = new THREE.Group();
const limbParts = new Set(limbRig.flatMap(rig => [rig.shoulder, rig.shoulderRing,
  rig.upperArm, rig.forearm, rig.elbow, rig.wristRing, rig.glove, rig.hip, rig.thighRing,
  rig.upperLeg, rig.leg, rig.kneePad, rig.knee, rig.ankleRing, rig.boot, rig.bootSole]));
for (const part of [...ship.children]) {
  if (!limbParts.has(part)) upperBody.add(part);
}
ship.add(upperBody);
for (const rig of limbRig) poseAstronautArms(rig);

// Keep the suit, chest equipment and backpack together as the spine turns.
const chestRig = new THREE.Group();
chestRig.position.copy(torso.position);
const chestRestPosition = chestRig.position.clone();
for (const part of [...upperBody.children]) {
  if (part === pelvis || part === waistSeal || part.position.y < 0.25) continue;
  part.position.sub(chestRig.position);
  chestRig.add(part);
}
upperBody.add(chestRig);
const headRig = new THREE.Group();
headRig.position.set(0, 1.08 - chestRestPosition.y, 0);
helmetAssembly.position.sub(headRig.position);
headRig.add(helmetAssembly);
chestRig.add(headRig);
function createAstronautMotion() {
  return {
    motionTime: 0,
    flightBlend: 0,
    flightDirection: new THREE.Vector2(),
    previousYaw: state.faceYaw,
    flightPose: { tuck: 0, trail: 0, armSpread: 0, landing: 0, thrust: 0 },
    groundDirection: new THREE.Vector2(1, 0),
    previousForward: 0,
    accelerationLean: 0,
    previousFlight: 0,
    landingCompression: 0,
    landingVelocity: 0,
  };
}
const astronautMotion = createAstronautMotion();

const bodyRig = {
  torso: {
    mesh: torso,
    position: torso.position.clone(),
    rotation: torso.rotation.clone(),
  },
  waistSeal: {
    mesh: waistSeal,
    position: waistSeal.position.clone(),
    rotation: waistSeal.rotation.clone(),
  },

};

function placePlayerAtSpacecraft() {
  ship.position.copy(spacecraft.exit);
  ship.position.y = terrainHeight(ship.position.x, ship.position.z) + playerGroundOffset;
  astronautMotion.previousYaw = state.faceYaw;
  ship.rotation.set(0, state.faceYaw, 0);
}
placePlayerAtSpacecraft();
scene.add(ship);
const splitScreenPartner = createSplitScreenPartner(scene, ship, limbRig, terrainHeight, resolvePartnerMovement, handLaser, caves.groundForExplorer);
const clonePartnerNode = splitScreenPartner.cloneNode;
const clothPaint = [suitFabric.shell, suitFabric.panel, suitFabric.reinforcement];
const astronautCustomizer = createAstronautCustomizer({ inventories: inventoryWindows, renderer, environment: scene.environment,
  astronaut: ship, clonePartnerNode,
  parts: [
    { key: 'suit', label: 'Anzug', surfaces: [suitFabric.shell, suitFabric.panel] },
    { key: 'accent', label: 'Akzente', surfaces: [equipment.accent] },
    { key: 'helmet', label: 'Helm', roots: [helmetAssembly], surfaces: [helmetShellMaterial, equipment.shell] },
    { key: 'visor', label: 'Visier', roots: [visor], surfaces: [visorMaterial] },
    { key: 'jetpack', label: 'Jetpack', roots: [backpack], surfaces: [equipment.shell, equipment.metal], previewBack: true },
    { key: 'jetpack-accent', label: 'Jetpack-Akzente', roots: [backpack], surfaces: [equipment.accent], previewBack: true },
    { key: 'neck', label: 'Hals', roots: [neck, neckRing, upperNeckRing, lowerNeckSeal],
      surfaces: [suitFabric.reinforcement, materials.metalTrim, materials.rubber] },
    { key: 'torso', label: 'Oberkörper', roots: [torso, upperTorsoPanel, lowerTorsoPanel, chestPanel],
      surfaces: [...clothPaint, equipment.shell] },
    { key: 'hips', label: 'Hüfte', roots: [pelvis, waistSeal, ...hipPacks], surfaces: [...clothPaint, materials.rubber] },
    ...[...limbRig].reverse().flatMap(rig => {
      const direction = rig.side > 0 ? 'left' : 'right';
      const side = rig.side > 0 ? 'links' : 'rechts';
      return [
        ['shoulder', 'Schulter', [rig.shoulder, rig.shoulderRing], [suitFabric.panel, materials.metalTrim]],
        ['upper-arm', 'Oberarm', [rig.upperArm], clothPaint],
        ['elbow', 'Ellbogen', [rig.elbow, rig.elbowPad], clothPaint],
        ['forearm', 'Unterarm', [rig.forearm, rig.wristRing], [...clothPaint, materials.metalTrim]],
        ['glove', 'Handschuh', [rig.glove], [equipment.rubber, suitFabric.panel, suitFabric.reinforcement]],
        ['thigh', 'Oberschenkel', [rig.hip, rig.thighRing, rig.upperLeg], [...clothPaint, materials.metalTrim]],
        ['knee', 'Knie', [rig.knee, rig.kneePad], clothPaint],
        ['shin', 'Unterschenkel', [rig.leg], clothPaint],
        ['boot', 'Stiefel', [rig.boot, rig.ankleRing], [suitFabric.panel, suitFabric.reinforcement, equipment.rubber, materials.metalTrim]],
      ].map(([key, label, roots, surfaces]) => ({ key: `${direction}-${key}`, label: `${label} ${side}`, roots, surfaces }));
    }),
  ],
});
const partnerFlashlight = clonePartnerNode(chestFlashlight);
const partnerLensMaterial = flashlightLensMaterial.clone();
partnerFlashlight.traverse(node => { if (node.material === flashlightLensMaterial) node.material = partnerLensMaterial; });
let partnerLight;
const partnerPose = {
  state: splitScreenPartner.motionState,
  ship: splitScreenPartner.avatar,
  motion: createAstronautMotion(),
  limbRig: splitScreenPartner.limbRig,
  chestRig: clonePartnerNode(chestRig),
  headRig: clonePartnerNode(headRig),
  pelvis: clonePartnerNode(pelvis),
  waistSeal: clonePartnerNode(waistSeal),
  upperBody: clonePartnerNode(upperBody),
  laserHand: clonePartnerNode(handLaser.parent),
};
const partnerFlames = clonePartnerNode(jetpackFlames);
const partnerNozzles = jetpackNozzles.map(clonePartnerNode);
for (const original of jetpackFlames.children) {
  const flame = clonePartnerNode(original);
  const { side, exhaust, glow } = original.userData;
  flame.userData = { side, exhaust: clonePartnerNode(exhaust), glow: clonePartnerNode(glow) };
  flame.userData.exhaust.material = exhaust.material.clone();
}
let partnerImpactCooldown = 0;
materials.ground.userData.viewOrigin.value=ship.position;
updateTerrainAroundPlayer();

// A shared dust mask keeps the pooled prints inexpensive while showing boot tread.
const soleCanvas = document.createElement('canvas');
soleCanvas.width = 128;
soleCanvas.height = 256;
const soleContext = soleCanvas.getContext('2d');
let soleSeed = 731;
function soleRandom() {
  soleSeed = (soleSeed * 1664525 + 1013904223) >>> 0;
  return soleSeed / 4294967296;
}
soleContext.fillStyle = 'rgba(255,255,255,0.22)';
soleContext.beginPath();
soleContext.moveTo(29, 153);
soleContext.bezierCurveTo(13, 103, 12, 35, 34, 17);
soleContext.bezierCurveTo(50, 4, 87, 4, 101, 23);
soleContext.bezierCurveTo(118, 55, 111, 119, 95, 153);
soleContext.closePath();
soleContext.fill();
soleContext.fillRect(30, 173, 65, 66);
soleContext.fillStyle = 'rgba(255,255,255,0.85)';
for (let row = 0; row < 7; row += 1) {
  const y = 28 + row * 17;
  const inset = row === 0 ? 9 : 0;
  for (const side of [-1, 1]) {
    soleContext.beginPath();
    soleContext.moveTo(64 + side * 5, y + 9);
    soleContext.lineTo(64 + side * (43 - inset), y);
    soleContext.lineTo(64 + side * (41 - inset), y + 9);
    soleContext.lineTo(64 + side * 5, y + 18);
    soleContext.closePath();
    soleContext.fill();
  }
}
for (let row = 0; row < 4; row += 1) {
  soleContext.fillRect(34, 177 + row * 15, 25, 9);
  soleContext.fillRect(68, 177 + row * 15, 23, 9);
}
// Break up the impression with fine regolith grains, including its outer edge.
soleContext.globalCompositeOperation = 'destination-out';
for (let i = 0; i < 2200; i += 1) {
  soleContext.globalAlpha = 0.2 + soleRandom() * 0.65;
  soleContext.fillRect(soleRandom() * 128, soleRandom() * 256, 1 + soleRandom() * 2, 1 + soleRandom() * 3);
}
const soleTexture = new THREE.CanvasTexture(soleCanvas);
// The canvas stores the tread in its alpha channel, not in the green channel.
materials.footprint.map = soleTexture;
materials.footprint.alphaMap = null;
const footprintGeometry = new THREE.PlaneGeometry(0.24, 0.40, 8, 14);
footprintGeometry.rotateX(-Math.PI / 2);
// Canvas top is the toe; the astronaut's toes point along local +Z.
footprintGeometry.rotateY(Math.PI);
const footprintPool = [];
let footprintIndex = 0;

for (let i = 0; i < 120; i += 1) {
  const group = new THREE.Group();
  const mark = new THREE.Mesh(footprintGeometry.clone(), materials.footprint.clone());
  group.add(mark);
  group.visible = false;
  group.userData = { age: 0, lifetime: 45, marks: [mark], strength: 0.65 };
  footprintPool.push(group);
  world.add(group);
}

const footDustGeometry = new THREE.SphereGeometry(1, 8, 6);
const footDustPuffs = [];
let footDustIndex = 0;

for (let i = 0; i < 72; i += 1) {
  const material = materials.footDust.clone();
  const puff = new THREE.Mesh(footDustGeometry, material);
  puff.visible = false;
  puff.userData = {
    age: 0,
    lifetime: 0.72,
    velocity: new THREE.Vector3(),
    startScale: 0.12,
    endScale: 0.7,
  };
  footDustPuffs.push(puff);
  scene.add(puff);
}

const footWorldPosition = new THREE.Vector3();
const footForward = new THREE.Vector3();
const stepDustVelocity = new THREE.Vector3();

function resetFootEffects() {
  footprintIndex = 0;
  footDustIndex = 0;
  for (const rig of limbRig) {
    rig.wasFootPlanted = false;
  }
  for (const footprint of footprintPool) {
    footprint.visible = false;
    footprint.userData.age = 0;
  }
  for (const puff of footDustPuffs) {
    puff.visible = false;
    puff.userData.age = 0;
    puff.material.opacity = 0;
  }
}

function getSpacecraftObjective(items = state) {
  const english = document.documentElement.lang === 'en';
  if (items.spacecraftRepaired) return english ? 'Spacecraft repaired · Ready for takeoff' : 'Raumschiff repariert · Bereit zum Abheben';
  const tank = items.fuelTank
    ? (english ? 'Fuel tank recovered' : 'Treibstofftank geborgen')
    : (english ? 'Recover a fuel tank after reading the archive in the abandoned building' : 'Notfallarchiv im verlassenen Gebäude lesen und Treibstofftank bergen');
  const otherCrystals = items.crystals - Math.min(items.blueCrystals, 20);
  const strut = items.landingStrut
    ? (english ? 'Landing strut recovered' : 'Landestütze geborgen')
    : (english ? 'Watchtower: Trasure Scan → excavate space treasure chest → recover landing strut' : 'Wachturm: Trasure Scan → Space-Schatztruhe ausgraben → Landestütze bergen');
  return english
    ? `Crashed spacecraft · ${tank} · ${strut} · ${otherCrystals}/30 other crystals + ${items.blueCrystals}/20 blue crystals · ${items.copper}/${LANDING_STRUT_COPPER_COST} copper for the landing strut · ${items.salt}/${SPACECRAFT_SALT_COST} salt`
    : `Raumschiff abgestürzt · ${tank} · ${strut} · ${otherCrystals}/30 weitere Kristalle + ${items.blueCrystals}/20 blaue Kristalle · ${items.copper}/${LANDING_STRUT_COPPER_COST} Kupfer für die Landestütze · ${items.salt}/${SPACECRAFT_SALT_COST} Salz`;
}

function updateInventoryResources() {
  for (const view of inventoryWindows) {
    if (!view.partner || view.dialog.open) updateInventoryWindow(view);
  }
  refreshOpenTradingWindows();
}

function updateInventoryWindow(view) {
  const { elements, partner } = view;
  const items = partner ? partnerVitals : state;
  const equipmentLost = playerGraves.holdsEquipment(Number(partner));
  for (const id of ['laser-equipment', 'jetpack-equipment', 'sleeping-bag']) elements[id].hidden = equipmentLost;
  const { fuelTank, landingStrut } = items;
  elements['inventory-player-name'].hidden = !isSplitScreenActive();
  elements['inventory-player-name'].textContent = playerNames[Number(partner)];
  elements['inventory-cors'].textContent = `${items.cors} Cors`;
  elements['worm-horn'].hidden = items.wormHorns === 0;
  elements['worm-horn-count'].textContent = `${items.wormHorns} Stück`;
  elements['fuel-tank'].hidden = fuelTank === 0;
  elements['landing-strut'].hidden = landingStrut === 0;
  const canister = !partner && !state.truckRepaired && state.truckCanister > 0;
  const bumper = !partner && !state.truckRepaired && state.truckBumper === 1;
  elements['truck-canister-item'].hidden = !canister;
  elements['truck-bumper-item'].hidden = !bumper;
  const recoveredParts = Number(canister) + Number(bumper);
  elements['equipment-title'].querySelector('span').textContent = `${(equipmentLost ? 0 : 3) + (items.wormHorns > 0 ? 1 : 0) + fuelTank + landingStrut + recoveredParts} Gegenstände`;
  elements['spacecraft-objective'].textContent = getSpacecraftObjective(items);
  for (const [kind, count, label] of [
    ['stone', items.stones, 'Stein'],
    ['copper', items.copper, 'Kupfer'],
    ['gold', items.gold, 'Gold'],
    ['salt', items.salt, 'Salz'],
    ['crystal', items.crystals - items.blueCrystals, 'Violetter Kristall'],
    ['blue-crystal', items.blueCrystals, 'Blauer Kristall'],
  ]) {
    const slot = elements[`inventory-${kind}`];
    slot.classList.toggle('empty', count === 0);
    if (!slot.querySelector('img')) {
      slot.innerHTML = '<span class="resource-kind"></span><img class="stone-thumbnail"><strong></strong><small></small>';
      slot.querySelector('img').src = getStoneInventoryImage(kind);
      slot.querySelector('img').alt = label;
      slot.querySelector('strong').textContent = label;
      slot.querySelector('.resource-kind').textContent = ['stone', 'copper', 'salt'].includes(kind) ? 'Mineral' : 'Selten';
    }
    slot.querySelector('small').textContent = count > 0 ? `${count} Stück` : 'Noch nicht gesammelt';
  }
  elements['inventory-total'].textContent = `${items.stones + items.copper + items.gold + items.salt + items.crystals} gesammelt`;
  updateResourceTransfer(view);
}

function updateResourceTransfer({ elements, partner }) {
  const form = elements['resource-transfer'];
  form.hidden = !isSplitScreenActive();
  if (form.hidden) return;
  const english = document.documentElement.lang === 'en';
  const name = playerNames[Number(!partner)];
  const items = partner ? partnerVitals : state;
  const available = resourceAmount(items, elements['resource-transfer-kind'].value);
  elements['resource-transfer-recipient'].textContent = english ? `Give to ${name}` : `An ${name} geben`;
  elements['resource-transfer-available'].textContent = english ? `Available · ${available}` : `Verfügbar · ${available}`;
  const input = elements['resource-transfer-amount'];
  input.max = String(Math.max(1, available));
  const amount = input.valueAsNumber;
  elements['resource-transfer-send'].disabled = !Number.isSafeInteger(amount) || amount < 1 || amount > available;
}

for (const view of inventoryWindows) {
  const { dialog, elements, partner } = view;
  const kind = elements['resource-transfer-kind'];
  const input = elements['resource-transfer-amount'];
  for (const field of [kind, input]) {
    field.addEventListener('input', () => updateResourceTransfer(view));
    field.addEventListener('change', () => updateResourceTransfer(view));
  }

  elements['resource-transfer'].addEventListener('submit', event => {
    event.preventDefault();
    if (!isSplitScreenActive() || !dialog.open) return;
    const source = partner ? partnerVitals : state;
    const recipient = partner ? state : partnerVitals;
    const amount = input.valueAsNumber;
    if (!transferResource(source, recipient, kind.value, amount)) return;
    const english = document.documentElement.lang === 'en';
    const name = playerNames[Number(!partner)];
    const label = kind.selectedOptions[0].textContent;
    elements['resource-transfer-status'].textContent = english ? `${amount} × ${label} given to ${name}.` : `${amount} × ${label} an ${name} gegeben.`;
    updateInventoryResources();
    (partner ? partnerAudio : audio)?.play('buy');
  });
}

function getRockDestructionTime(rock) {
  return rockDestructionTime * Math.max(1, rock.userData.hitRadius || 1);
}

function getRockStoneYield(rock) {
  return THREE.MathUtils.clamp(Math.round((rock.userData.hitRadius || 1) * 2), 1, 5);
}

function clearRockProgress(rock) {
  for (const target of [primaryRockProgress, partnerRockProgress]) {
    if (target.rock === rock) target.rock = null;
  }
}

function damageRock(rock, amount, effectsAudio = audio, progress = primaryRockProgress, items = state) {
  if (!rock.visible) return;
  amount *= 1 + items.laserLevel * 0.35;
  const duration = getRockDestructionTime(rock);
  rock.userData.laserDamage = Math.min(duration, (rock.userData.laserDamage || 0) + amount);
  progress.rock = rock;
  progress.hitTime = performance.now();
  if (rock.userData.laserDamage >= duration - 0.00001) {
    if (rock.userData.iceId) {
      if (!iceCrystals.mine(rock)) return;
      items.salt += SALT_YIELD;
    } else if (rock.userData.goldId) {
      if (!caves.mine(rock)) return;
      items.gold += GOLD_YIELD;
    } else if (rock.userData.isCrystal) {
      items.crystals += rock.userData.isBlueCrystal ? 1 : 3;
      if (rock.userData.isBlueCrystal) items.blueCrystals += 1;
      const explorer = items === state ? ship : splitScreenPartner.avatar;
      sandworm.awaken(items.crystals, explorer.position, explorer.rotation.y);
    }
    else if (rock.userData.copperId) items.copper += COPPER_ORE_YIELD;
    else items.stones += getRockStoneYield(rock);
    updateInventoryResources();
    shatterRock(rock, rock.position, effectsAudio);
    clearRockProgress(rock);
  }
}

function updateRockProgress(progress, view, offset, width, baseRate, active, laserLevel = state.laserLevel) {
  const { element, rock, hitTime, time, bar } = progress;
  element.hidden = !active || !rock?.visible || performance.now() - hitTime > 1000;
  if (element.hidden) return;
  element.querySelector('span').textContent = rock.userData.iceId ? 'Eiskristall abbauen'
    : rock.userData.goldId ? 'Gold abbauen' : rock.userData.copperId ? 'Kupfer abbauen'
      : rock.userData.isCrystal ? 'Kristall abbauen' : 'Stein zerstören';
  rock.updateWorldMatrix(true, true);
  rockProgressBounds.setFromObject(rock);
  rockProgressBounds.getCenter(rockProgressPosition);
  rockProgressPosition.y = rockProgressBounds.max.y + 0.35;
  view.updateMatrixWorld(true);
  rockProgressPosition.project(view);
  if (Math.abs(rockProgressPosition.x) > 1 || Math.abs(rockProgressPosition.y) > 1
      || rockProgressPosition.z < -1 || rockProgressPosition.z > 1) {
    element.hidden = true;
    return;
  }
  element.style.left = `${offset + (rockProgressPosition.x * 0.5 + 0.5) * width}px`;
  element.style.top = `${(0.5 - rockProgressPosition.y * 0.5) * innerHeight}px`;
  const damage = rock.userData.laserDamage || 0;
  const duration = getRockDestructionTime(rock);
  const remaining = Math.max(0, duration - damage) / (baseRate * (1 + laserLevel * 0.35));
  time.textContent = `${remaining.toFixed(1).replace('.', ',')} s`;
  bar.max = duration;
  bar.value = damage;
}

function shatterRock(rock, impactPosition, effectsAudio = audio) {
  const crystalPalette = getCrystalDebris(rock);
  const isCrystal = Boolean(crystalPalette);
  const isIceCrystal = Boolean(rock.userData.iceId);
  const isSmallCrystal = isIceCrystal || rock.userData.isBlueCrystal === true;
  effectsAudio.play(isCrystal ? 'crystal' : 'rock', 1, impactPosition, rock.userData.hitRadius || 1);
  const fragmentCount = isSmallCrystal ? 12 : isCrystal ? 30 : getRockStoneYield(rock);
  const baseRadius = rock.userData.hitRadius || 1;

  for (let i = 0; i < fragmentCount; i += 1) {
    const fragment = rockFragments[rockFragmentIndex];
    rockFragmentIndex = (rockFragmentIndex + 1) % rockFragments.length;
    fragment.material = isCrystal
      ? (i % 5 === 0 && !isIceCrystal ? blackCrystalDebrisMaterial : crystalPalette[i % crystalPalette.length])
      : stoneFragmentMaterials[rock.userData.stoneMaterialIndex ?? 0];
    fragment.geometry = isCrystal ? (i >= 8 ? crystalFragmentGeometry : rockFragmentGeometry) : fragment.userData.stoneGeometry;
    fragment.userData.stoneDebris = !isCrystal;
    const angle = THREE.MathUtils.randFloat(0, Math.PI * 2);
    const lift = THREE.MathUtils.randFloat(1.1, 2.7);
    const spread = THREE.MathUtils.randFloat(1.8, 4.8);

    fragment.position.set(
      impactPosition.x + THREE.MathUtils.randFloatSpread(baseRadius * 0.45),
      caves.groundForExplorer(impactPosition.x, impactPosition.z, impactPosition) + THREE.MathUtils.randFloat(0.18, isSmallCrystal ? 0.9 : isCrystal ? 2.8 : 0.58),
      impactPosition.z + THREE.MathUtils.randFloatSpread(baseRadius * 0.45),
    );
    fragment.rotation.set(THREE.MathUtils.randFloat(0, Math.PI), THREE.MathUtils.randFloat(0, Math.PI), THREE.MathUtils.randFloat(0, Math.PI));
    fragment.scale.setScalar(THREE.MathUtils.randFloat(0.45, 1.25) * Math.min(1.8, baseRadius));
    if (isCrystal) {
      const size = i < 8 ? THREE.MathUtils.randFloat(0.9, 1.8) : THREE.MathUtils.randFloat(0.18, 0.65);
      fragment.scale.set(size, size * THREE.MathUtils.randFloat(1.1, 2), size * 0.8);
      if (isSmallCrystal) fragment.scale.multiplyScalar(0.4);
    }
    fragment.visible = true;
    fragment.userData.age = 0;
    fragment.userData.lifetime = THREE.MathUtils.randFloat(10, 15);
    fragment.userData.velocity.set(Math.cos(angle) * spread, lift, Math.sin(angle) * spread);
    fragment.userData.rotationVelocity.set(
      THREE.MathUtils.randFloatSpread(4.8),
      THREE.MathUtils.randFloatSpread(5.8),
      THREE.MathUtils.randFloatSpread(4.8),
    );
  }

  if (isIceCrystal || rock.userData.goldId) return;
  if (rock.userData.copperId) {
    copperMines.mine(rock);
  } else if (rock.userData.isBlueCrystal) {
    rock.userData.depleted = true;
    rock.visible = false;
    rock.userData.laserDamage = 0;
  } else if (rock.userData.partnerScenery && rock.userData.isCrystal) {
    placePartnerRock(rock, splitScreenPartner.avatar.position);
  } else {
    const { x, z } = scatterOffset(stonePlacement.streamRange, true);
    const origin = rock.userData.partnerScenery ? splitScreenPartner.avatar.position : ship.position;
    moveGroundObject(rock, stonePlacement.height, origin.x + x, origin.z + z);
  }
}

function findRockHitByPoint(position, extraRadius = 0.25) {
  for (const rock of miningTargets()) {
    if (!rock.visible) continue;
    const dx = position.x - rock.position.x;
    const dz = position.z - rock.position.z;
    const horizontalDistance = Math.hypot(dx, dz);
    const radius = (rock.userData.hitRadius || 1) + extraRadius;
    if (horizontalDistance > radius) continue;

    const rockSurfaceY = terrainHeight(rock.position.x, rock.position.z) + 1.35;
    if (Math.abs(position.y - rockSurfaceY) > 2.2) continue;
    return rock;
  }

  return null;
}

function findRockHitByRay(origin, direction, maxDistance = 28) {
  let closestRock = null;
  let closestDistance = maxDistance;
  const directionLengthSq = direction.x * direction.x + direction.z * direction.z;
  if (directionLengthSq <= 0.0001) return null;

  for (const rock of rocks) {
    if (!rock.visible) continue;
    rockHitOffset.subVectors(rock.position, origin);
    const along = THREE.MathUtils.clamp((rockHitOffset.x * direction.x + rockHitOffset.z * direction.z) / directionLengthSq, 0, maxDistance);
    if (along >= closestDistance) continue;

    const closestX = origin.x + direction.x * along;
    const closestZ = origin.z + direction.z * along;
    const horizontalDistance = Math.hypot(rock.position.x - closestX, rock.position.z - closestZ);
    if (horizontalDistance > (rock.userData.hitRadius || 1) + 0.2) continue;

    const beamY = origin.y + direction.y * along;
    const rockSurfaceY = terrainHeight(rock.position.x, rock.position.z) + 1.35;
    if (Math.abs(beamY - rockSurfaceY) > 2.6) continue;

    closestRock = rock;
    closestDistance = along;
  }

  return closestRock;
}

function updateRockFragments(delta) {
  updateImpactSparks(delta);
  for (const fragment of rockFragments) {
    if (!fragment.visible) continue;
    fragment.userData.age += delta;
    fragment.position.addScaledVector(fragment.userData.velocity, delta);
    fragment.userData.velocity.y -= 6.2 * delta;
    fragment.rotation.x += fragment.userData.rotationVelocity.x * delta;
    fragment.rotation.y += fragment.userData.rotationVelocity.y * delta;
    fragment.rotation.z += fragment.userData.rotationVelocity.z * delta;

    fragment.updateMatrix();
    const support = fragment.userData.stoneDebris ? Math.max(0.015,stoneSupportHeight(fragment.geometry,fragment.matrix)-0.015) : 0.08;
    const { x, z } = fragment.position;
    const groundY = (caves.inside(fragment.position) ? caves.groundForExplorer(x, z, fragment.position) : footprintGroundHeight(x, z)) + support;
    if (fragment.position.y < groundY) {
      fragment.position.y = groundY;
      fragment.userData.velocity.y = Math.abs(fragment.userData.velocity.y) < 0.45 ? 0 : fragment.userData.velocity.y * -0.24;
      fragment.userData.velocity.x *= 0.76;
      fragment.userData.velocity.z *= 0.76;
      fragment.userData.rotationVelocity.multiplyScalar(Math.exp(-10 * delta));
    }

    const progress = THREE.MathUtils.clamp(fragment.userData.age / fragment.userData.lifetime, 0, 1);
    if (progress > 0.9) fragment.scale.multiplyScalar(Math.exp(-3 * delta));
    if (progress >= 1) {
      fragment.visible = false;
    }
  }
}

function isInsideBaseBuilding(position = ship.position) {
  return planetaryBase.inside(position) && position.y < baseLocation.ground + baseLayout.height;
}

function poseLaserArm(arm, wristRotation = arm.glove.quaternion) {
  const { upperArm, forearm } = astronautAnatomy;
  // A right triangle fixes the elbow bend while the wrist tracks the crosshair.
  const wristTarget = new THREE.Vector3(arm.side * 0.035, -upperArm, forearm)
    .setLength(Math.hypot(upperArm, forearm)).applyQuaternion(chestRig.quaternion)
    .add(arm.shoulder.position);
  poseAstronautArms(arm, { wristRotation, wristTarget });
}

function alignLaserWithTarget(firstPersonWeapon) {
  const aimingPart = firstPersonWeapon ? handLaser.group : handLaser.parent;
  const arm = firstPersonWeapon ? null : limbRig.find(rig => rig.glove === aimingPart);
  if (arm) poseLaserArm(arm);
  aimingPart.parent.updateWorldMatrix(true, false);
  laserAimParentInverse.copy(aimingPart.parent.matrixWorld).invert();
  laserAimParentTarget.copy(laserAimTarget).applyMatrix4(laserAimParentInverse);
  // Aim from the muzzle, correcting for its offset from the wrist. Re-solve the
  // elbow after turning the hand so both the grip and the arm stay connected.
  for (let step = 0; step < 6; step += 1) {
    handLaser.group.updateWorldMatrix(true, false);
    laserAimParentMuzzle.set(0, 0.018, 0.55).applyMatrix4(handLaser.group.matrixWorld)
      .applyMatrix4(laserAimParentInverse);
    laserAimDirection.subVectors(laserAimParentTarget, laserAimParentMuzzle);
    if (laserAimDirection.lengthSq() < 0.000001) break;
    laserAimDirection.normalize();
    laserAimParentForward.copy(laserForwardLocal).transformDirection(handLaser.group.matrixWorld)
      .transformDirection(laserAimParentInverse);
    laserAimCorrection.setFromUnitVectors(laserAimParentForward, laserAimDirection);
    aimingPart.quaternion.premultiply(laserAimCorrection);
    if (arm) poseLaserArm(arm);
  }
}

function updateLaser(delta) {
  if (!handLaser) return;
  const stowed=shouldStowLaser();
  handLaser.stowed=stowed;
  const indoors = aboardSpacecraft || Boolean(truckRide) || isInsideBaseBuilding() || watchtower.inside(ship.position) || garage.inside(ship.position);
  if (indoors || stowed || !state.running || handLaser.aimFirstPerson !== state.firstPerson) {
    handLaser.aimHeld = false;
  }
  if (indoors || stowed) {
    if (!aboardSpacecraft || stowed) state.laserActive = false;
    handLaser.beam.visible = handLaser.muzzleFlash.visible = false;
    handLaser.beam.material.opacity = 0;
  }
  const raisingWeapon = !indoors && !stowed && state.firstPerson && state.running && (state.laserActive || handLaser.aimHeld);
  handLaser.raiseAmount = THREE.MathUtils.damp(
    handLaser.raiseAmount, raisingWeapon ? 1 : 0, raisingWeapon ? 12 : 7, delta,
  );
  if (stowed || aboardSpacecraft || !state.firstPerson || !state.running || (!raisingWeapon && handLaser.raiseAmount < 0.002)) {
    handLaser.raiseAmount = 0;
  }
  const firstPersonWeapon = state.firstPerson && state.running && (raisingWeapon || handLaser.raiseAmount > 0);
  const movementSway = firstPersonWeapon
    ? Math.min(1, Math.hypot(state.depthVelocity, state.steerVelocity))
      * (1 - THREE.MathUtils.smoothstep(state.flightHeight, 0.02, 0.25))
      * (state.sprinting ? 1.9 : 1)
    : 0;
  const weaponSway = Math.sin(state.runCycle) * movementSway;
  const weaponBob = Math.sin(state.runCycle * 2) * movementSway;
  const weaponParent = stowed ? laserHolster : firstPersonWeapon ? camera : handLaser.parent;
  if (handLaser.group.parent !== weaponParent) {
    weaponParent.add(handLaser.group);
    handLaser.group.position.copy(handLaser.restingPosition);
    handLaser.group.rotation.copy(laserBaseRotation);
    if (firstPersonWeapon) handLaser.group.rotation.set(0, Math.PI, 0);
  }
  if (stowed) {
    handLaser.group.position.set(0,0,0);
  } else if (firstPersonWeapon) {
    camera.updateMatrixWorld(true);
    // Keep the actual firing weapon in view, so beams and shots leave its muzzle.
    const loweredAmount = 1 - handLaser.raiseAmount;
    handLaser.group.position.set(0.24 + loweredAmount * 0.08, -0.2 - loweredAmount * 1.1, -0.48);
    handLaser.group.position.x += weaponSway * 0.012;
    handLaser.group.position.y += weaponBob * 0.009;
  }
  if (stowed) handLaser.group.rotation.set(0,0,0);
  else if (firstPersonWeapon) handLaser.group.rotation.set(0, Math.PI, 0);
  else handLaser.group.rotation.copy(laserBaseRotation);

  handLaser.canFire = !indoors && !stowed && !playerDeaths[0] && !playerGraves.holdsEquipment(0);
  const firing = state.running && state.laserActive && handLaser.canFire;
  const beamActive = primaryTools.laser.hold(firing && state.weaponMode === 'beam');
  let beamLength = laserRange;
  if (firing) {
    camera.updateMatrixWorld(true);
    laserAimScreen.set(state.aimX * 2 - 1, 1 - state.aimY * 2);
    laserAimRay.setFromCamera(laserAimScreen, camera);
    world.updateMatrixWorld(true);
    const ray = laserAimRay.ray;
    const aimHit = findWeaponSurfaceHit(ray.origin, ray.direction, laserRange, null, state);
    if (aimHit) laserAimTarget.copy(aimHit.point);
    else laserAimRay.ray.at(laserRange, laserAimTarget);

    alignLaserWithTarget(firstPersonWeapon);
    handLaser.aimHeld = true;
    handLaser.aimFirstPerson = state.firstPerson;
    handLaser.heldAimRotation.copy((firstPersonWeapon ? handLaser.group : handLaser.parent).quaternion);
    handLaser.group.updateWorldMatrix(true, false);
    laserAimLocal.copy(laserAimTarget);
    handLaser.group.worldToLocal(laserAimLocal);
    laserAimLocal.sub(new THREE.Vector3(0, 0.018, 0.55));
    beamLength = Math.max(0.01, laserAimLocal.length());
  } else if (handLaser.aimHeld) {
    if (firstPersonWeapon) handLaser.group.quaternion.copy(handLaser.heldAimRotation);
    else {
      const arm = limbRig.find(rig => rig.glove === handLaser.parent);
      poseLaserArm(arm, handLaser.heldAimRotation);
    }
  }

  const targetOpacity = beamActive ? 0.98 : 0;
  const currentOpacity = handLaser.beam.material.opacity;
  const nextOpacity = THREE.MathUtils.damp(currentOpacity, targetOpacity, 24, delta);
  const pulse = targetOpacity > 0 ? 0.82 + Math.sin(clock.elapsedTime * 32) * 0.18 : 0;

  handLaser.beam.visible = nextOpacity > 0.02;
  handLaser.muzzleFlash.visible = nextOpacity > 0.02;
  handLaser.beam.material.opacity = nextOpacity;
  handLaser.beamTime.value = clock.elapsedTime;
  handLaser.muzzleFlash.material.opacity = nextOpacity * 0.72 * pulse;
  // Preserve the last beam transform while fading out or aiming behind the player.
  // Resetting it here used to visibly snap the beam back to the barrel axis.
  if (beamActive) {
    handLaser.beam.scale.set(1, 1, beamLength / laserRange);
    laserAimLocal.normalize();
    handLaser.beam.quaternion.setFromUnitVectors(laserForwardLocal, laserAimLocal);
    handLaser.beam.position.set(0, 0.018, 0.55).addScaledVector(laserAimLocal, beamLength / 2);
  }
  handLaser.muzzleFlash.scale.setScalar(0.78 + pulse * 0.45);
  handLaser.emitter.material.emissiveIntensity = 1.5 + nextOpacity * 3.8 + (state.weaponMode === 'shots' && state.laserActive ? 1.4 : 0);

  if (state.beamHitCooldown > 0) {
    state.beamHitCooldown -= delta;
  }

  if (beamActive) {
    handLaser.group.updateMatrixWorld(true);
    handLaser.group.localToWorld(laserBeamOrigin.set(0, 0.018, 0.58));
    laserBeamDirection.copy(laserForwardLocal).transformDirection(handLaser.group.matrixWorld).normalize();
    laserBeamDirection.copy(laserAimTarget).sub(laserBeamOrigin).normalize();
    const hit = findWeaponSurfaceHit(laserBeamOrigin, laserBeamDirection, laserRange, null, state);
    if (hit) {
      if (state.beamHitCooldown <= 0 && !hit.worm && !hit.player) {
        emitRockImpact(hit);
        state.beamHitCooldown = 0.065;
      }
      // End the visible beam on the surface, where the fragments and sparks start.
      laserAimLocal.copy(hit.point);
      handLaser.group.worldToLocal(laserAimLocal);
      laserAimLocal.sub(new THREE.Vector3(0, 0.018, 0.55));
      const length = laserAimLocal.length();
      laserAimLocal.normalize();
      handLaser.beam.quaternion.setFromUnitVectors(laserForwardLocal, laserAimLocal);
      handLaser.beam.scale.z = length / laserRange;
      handLaser.beam.position.set(0, 0.018, 0.55).addScaledVector(laserAimLocal, length / 2);
      if (applyPlayerLaserHit(hit, true)) return;
      if (hit.worm) sandworm.hitLaser(hit.object, 'beam');
      if (hit.rock) damageRock(hit.rock, delta);
    }
  }
}

function emitLaserShot() {
  if (!handLaser || !handLaser.canFire || isInsideBaseBuilding() || watchtower.inside(ship.position) || garage.inside(ship.position)) return;
  audio.play('shot');
  handLaser.group.updateMatrixWorld(true);
  handLaser.group.localToWorld(laserMuzzleWorld.set(0, 0.018, 0.58));
  laserShotDirection.copy(laserForwardLocal).transformDirection(handLaser.group.matrixWorld).normalize();
  laserShotDirection.copy(laserAimTarget).sub(laserMuzzleWorld).normalize();
  laserShotDirection.normalize();

  spawnLaserShot(laserMuzzleWorld, laserShotDirection);
}

function spawnLaserShot(origin, direction, speed = laserShotSpeed, damage = laserShotDamage, scale = 1, source = 'hand', partner = false) {
  const shot = laserShots[laserShotIndex];
  laserShotIndex = (laserShotIndex + 1) % laserShots.length;
  shot.position.copy(origin);
  shot.quaternion.setFromUnitVectors(laserForwardBasis, direction);
  shot.visible = true;
  shot.userData.age = 0;
  shot.userData.lifetime = laserRange / speed;
  shot.userData.velocity.copy(direction).multiplyScalar(speed);
  shot.userData.damage = damage;
  shot.userData.source = source;
  shot.userData.partner = partner;
  shot.userData.core.material.opacity = 1;
  shot.userData.trail.material.opacity = 0.58;
  shot.userData.halo.material.opacity = 0.18;
  shot.scale.setScalar(scale);
}

function emitSpacecraftShots(craft = spacecraft, effectsAudio = audio, partner = false) {
  spacecraftShotDirection.copy(laserForwardLocal).applyQuaternion(craft.group.quaternion);
  for (const muzzle of craft.weaponMuzzles) {
    spawnLaserShot(muzzle, spacecraftShotDirection, spacecraftShotSpeed, spacecraftShotDamage, 2.4, 'spacecraft', partner);
  }
  craft.flashWeapons();
  effectsAudio?.play('shot', 1.3, craft.group.position);
}

function emitPartnerLaserShot(origin, direction) {
  if (!partnerTools.laser.trigger()) return false;
  spawnLaserShot(origin, direction, laserShotSpeed, laserShotDamage, 1, 'hand', true);
  partnerAudio?.play('shot');
  return true;
}

function updateLaserShots(delta) {
  const spacecraftCanFire = aboardSpacecraft && !spacecraftExitRequested;
  if (state.running && state.laserActive && spacecraftCanFire) {
    state.shotCooldown -= delta;
    if (state.shotCooldown <= 0) {
      emitSpacecraftShots();
      state.shotCooldown = spacecraftShotInterval;
    }
  } else {
    state.shotCooldown = Math.min(state.shotCooldown, 0.02);
  }
  if (state.running && state.laserActive && !aboardSpacecraft && handLaser?.canFire && state.weaponMode === 'shots'
    && primaryTools.laser.trigger()) emitLaserShot();

  for (const shot of laserShots) {
    if (!shot.visible) continue;
    shot.userData.age += delta;
    const progress = THREE.MathUtils.clamp(shot.userData.age / shot.userData.lifetime, 0, 1);
    shotPreviousPosition.copy(shot.position);
    shot.position.addScaledVector(shot.userData.velocity, delta);
    laserShotTarget.copy(shot.userData.velocity).normalize();
    shot.quaternion.setFromUnitVectors(laserForwardBasis, laserShotTarget);
    const fade = 1 - THREE.MathUtils.smoothstep(progress, 0.65, 1);
    const pulse = 0.94 + Math.sin(shot.userData.age * 48) * 0.06;
    shot.userData.core.material.opacity = fade;
    shot.userData.trail.material.opacity = 0.6 * fade * pulse;
    shot.userData.halo.material.opacity = 0.18 * fade * pulse;
    const shooter = shot.userData.partner ? partnerVitals : state;
    const hit = findWeaponSurfaceHit(shotPreviousPosition, laserShotTarget, shot.userData.velocity.length() * delta, null, shooter);
    if (hit) {
      shot.visible = false;
      if (applyPlayerLaserHit(hit)) continue;
      if (hit.worm) sandworm.hitLaser(hit.object);
      else emitRockImpact(hit, shot.userData.partner ? partnerAudio : audio);
      if (hit.rock) {
        if (shot.userData.partner) damageRock(hit.rock, shot.userData.damage, partnerAudio, partnerRockProgress, partnerVitals);
        else damageRock(hit.rock, shot.userData.damage);
      }
      continue;
    }
    if (progress >= 1) {
      shot.visible = false;
    }
  }
}

function footprintGroundHeight(x, z) {
  // Match the rendered terrain triangles instead of the unsampled noise surface.
  const spacing = terrainTileSize / terrainTileSegments;
  const halfTile = terrainTileSize / 2;
  const x0 = Math.floor((x + halfTile) / spacing) * spacing - halfTile;
  const z0 = Math.floor((z + halfTile) / spacing) * spacing - halfTile;
  const u = (x - x0) / spacing;
  const v = (z - z0) / spacing;
  const a = terrainHeight(x0, z0);
  const b = terrainHeight(x0, z0 + spacing);
  const c = terrainHeight(x0 + spacing, z0 + spacing);
  const d = terrainHeight(x0 + spacing, z0);
  return u + v <= 1 ? a + (d - a) * u + (b - a) * v
    : c + (b - c) * (1 - u) + (d - c) * (1 - v);
}

function emitFootprint(position, yaw, side) {
  const footprint = footprintPool[footprintIndex];
  footprintIndex = (footprintIndex + 1) % footprintPool.length;
  const ice = iceCoverageAt(position.x, position.z);

  const groundHeight = caves.inside(ship.position)
    ? (x, z) => caves.groundForExplorer(x, z, ship.position) : footprintGroundHeight;
  footprint.position.set(position.x, groundHeight(position.x, position.z) + 0.028, position.z);
  footprint.rotation.set(0, yaw, 0);
  footprint.userData.strength = 0.62 + Math.random() * 0.1;
  footprint.visible = true;
  footprint.userData.age = 0;

  for (const mark of footprint.userData.marks) {
    mark.material.opacity = footprint.userData.strength;
    mark.material.color.copy(materials.footprint.color).lerp(glacierIce, ice * 0.76);
    const vertices = mark.geometry.attributes.position;
    const uv = mark.geometry.attributes.uv;
    const baseUv = footprintGeometry.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setX(i, side < 0 ? 1 - baseUv.getX(i) : baseUv.getX(i));
    }
    uv.needsUpdate = true;
    const angle = footprint.rotation.y;
    for (let i = 0; i < vertices.count; i += 1) {
      const x = vertices.getX(i);
      const z = vertices.getZ(i);
      const worldX = position.x + x * Math.cos(angle) + z * Math.sin(angle);
      const worldZ = position.z - x * Math.sin(angle) + z * Math.cos(angle);
      vertices.setY(i, groundHeight(worldX, worldZ) + 0.025 - footprint.position.y);
    }
    vertices.needsUpdate = true;
    mark.geometry.computeBoundingSphere();
  }
}

function emitFootDust(position, movementAmount) {
  const puffCount = movementAmount > 0.72 ? 2 : 1;
  const ice = iceCoverageAt(position.x, position.z);
  for (let i = 0; i < puffCount; i += 1) {
    const puff = footDustPuffs[footDustIndex];
    footDustIndex = (footDustIndex + 1) % footDustPuffs.length;

    const spread = 0.1 + movementAmount * 0.14;
    puff.position.set(
      position.x + THREE.MathUtils.randFloatSpread(spread),
      caves.groundForExplorer(position.x, position.z, ship.position) + THREE.MathUtils.randFloat(0.08, 0.2),
      position.z + THREE.MathUtils.randFloatSpread(spread),
    );
    puff.scale.setScalar(0.075 + movementAmount * 0.04);
    puff.material.color.copy(materials.footDust.color).lerp(iceDustColor, ice);
    puff.material.opacity = 0.34;
    puff.visible = true;
    puff.userData.age = 0;
    puff.userData.lifetime = THREE.MathUtils.randFloat(0.48, 0.72);
    puff.userData.startScale = puff.scale.x;
    puff.userData.endScale = THREE.MathUtils.randFloat(0.38, 0.68);
    stepDustVelocity.set(
      -Math.sin(state.faceYaw) * THREE.MathUtils.randFloat(0.45, 1.0) + THREE.MathUtils.randFloatSpread(0.32),
      THREE.MathUtils.randFloat(0.18, 0.52),
      -Math.cos(state.faceYaw) * THREE.MathUtils.randFloat(0.45, 1.0) + THREE.MathUtils.randFloatSpread(0.32),
    );
    puff.userData.velocity.copy(stepDustVelocity);
  }
}

function emitStepEffects(movementAmount) {
  if (movementAmount < 0.16 || isPlayerStandingStill() || watchtowerGrounded || garage.inside(ship.position)) return;

  ship.updateMatrixWorld(true);

  for (const rig of limbRig) {
    if (rig.isFootPlanted && !rig.wasFootPlanted) {
      rig.bootSole.localToWorld(footWorldPosition.set(0, -0.03, 0));
      rig.bootSole.getWorldDirection(footForward);
      emitFootprint(footWorldPosition, Math.atan2(footForward.x, footForward.z), rig.side);
      emitFootDust(footWorldPosition, movementAmount);
    }
    rig.wasFootPlanted = rig.isFootPlanted;
  }
}

function updateFootEffects(delta) {
  for (const footprint of footprintPool) {
    if (!footprint.visible) continue;
    footprint.userData.age += delta;
    const fade = 1 - THREE.MathUtils.smoothstep(footprint.userData.age, footprint.userData.lifetime * 0.62, footprint.userData.lifetime);
    for (const mark of footprint.userData.marks) {
      mark.material.opacity = footprint.userData.strength * fade;
    }
    if (footprint.userData.age >= footprint.userData.lifetime) {
      footprint.visible = false;
    }
  }

  for (const puff of footDustPuffs) {
    if (!puff.visible) continue;
    puff.userData.age += delta;
    const progress = THREE.MathUtils.clamp(puff.userData.age / puff.userData.lifetime, 0, 1);
    puff.position.addScaledVector(puff.userData.velocity, delta);
    puff.userData.velocity.y += delta * 0.12;
    puff.scale.setScalar(THREE.MathUtils.lerp(puff.userData.startScale, puff.userData.endScale, progress));
    puff.material.opacity = 0.34 * (1 - progress);
    if (progress >= 1) {
      puff.visible = false;
    }
  }
}

const clock = new THREE.Clock();

function resetGame() {
  for (const { dialog } of inventoryWindows) dialog.close();
  astronautCustomizer.restore();
  for (const rock of partnerRocks) rock.removeFromParent();
  partnerRocks.length = 0;
  partnerBlueCrystalGroups.length = 0;
  partnerGrass.clear();
  partnerGrass.visible = false;
  for (const { buy, sell } of tradingWindows) {
    sell.close();
    buy.close();
  }
  truckLaserFiring = false;
  primaryTruckLaser.stop(true);
  partnerTruckLaser?.stop(true);
  truckRide = null;
  garage.resetTruckDoor();
  setTruckLocation();
  aboardSpacecraft = false;
  spacecraftThirdPerson = false;
  spacecraftExitRequested = false;
  spacecraft.setBoarded(false, true);
  spacecraft.resetFlight();
  audio.setCockpit(false);
  playerDeaths.fill(null);
  playerGraves.clear();
  clearTimeout(sleepTimer);
  sleepTimer = null;
  sleepFade?.cancel();
  sleepFade = null;
  isSleeping = false;
  sleepOverlay.hidden = true;
  seatedBench = null;
  partnerSeatedBench = null;
  partnerWeaponMode = 'beam';
  partnerSpacecraftShotCooldown = 0;
  for (const tools of playerTools) {
    tools.jetpack.reset();
    tools.laser.reset();
  }
  splitScreenPartner.setFirstPerson(false);
  scanner.clear();
  partnerScanner.clear();
  curseMessage.reset();
  sandstorm.reset();
  alienWildlife.reset(spacecraft.exit);
  tornadoFlight.reset();
  partnerTornadoFlight.reset();
  state.health = 100;
  state.healthRecoveryDelay = state.fallDistance = 0;
  state.hurtCooldown = 0;
  state.hurtFlash = 0;
  state.playerBeamCooldown = 0;
  document.querySelector('#app').style.setProperty('--hurt-opacity', 0);
  splitScreenOverlay.style.setProperty('--partner-hurt-opacity', 0);
  saveNameInput.value = 'Mein Spielstand';
  refreshLoadButton();
  try {
    const emptySlot = readSaves(localStorage).findIndex((saved) => !saved);
    activeSaveSlot = emptySlot < 0 ? 0 : emptySlot;
    saveSlot.value = String(activeSaveSlot);
  } catch { /* Saving reports storage errors in the pause menu. */ }
  dayStartedAt = performance.now();
  state.cors = 0;
  Object.assign(partnerVitals, emptyPersonalItems(), { health: 100, cors: 0, healthRecoveryDelay: 0,
    fallDistance: 0, hurtCooldown: 0, hurtFlash: 0, playerBeamCooldown: 0 });
  state.stones = 0;
  state.crystals = 0;
  state.blueCrystals = 0;
  state.copper = 0;
  state.gold = 0;
  state.salt = 0;
  copperMines.restore();
  caves.restore();
  iceCrystals.restore();
  state.laserLevel = 0;
  state.jetpackLevel = 0;
  state.scannerLevel = 0;
  state.passKey = 0;
  state.abandonedUnlocked = 0;
  state.archiveActivated = state.archiveRead = state.fuelTank = state.spacecraftRepaired = 0;
  garage.setLocked(true);
  partnerVehicles?.restore();
  state.truckCanister = state.truckBumper = state.truckRepaired = 0;
  syncTruckRepairProps();
  state.landingStrut = state.treasureScanned = state.treasureExcavated = state.treasureOpened = 0;
  watchtowerGrounded = false;
  watchtower.lift.reset();
  partnerOnLift = false;
  spaceTreasure.restore(state);
  spacecraft.setDamaged(true);
  syncPartnerVehicleProgress();
  state.wormHorns = 0;
  state.curseLifted = false;
  document.querySelector('#curse-message').textContent = curseWarningText;
  updateInventoryResources();
  primaryRockProgress.rock = partnerRockProgress.rock = null;
  for (const shot of laserShots) shot.visible = false;
  for (const rock of rocks) rock.userData.laserDamage = 0;
  state.running = true;
  document.querySelector('#app').classList.add('is-playing');
  state.score = 0;
  state.speed = 13.5;
  state.elapsed = 0;
  state.steer = 0;
  state.steerVelocity = 0;
  state.depthInput = 0;
  state.depthVelocity = 0;
  state.mouseSteer = 0;
  state.mouseDepth = 0;
  state.mouseMoveUntil = 0;
  state.aimX = 0.5;
  state.aimY = 0.5;
  state.sprinting = false;
  sprintEnabled = false;
  state.laserActive = false;
  state.shotCooldown = 0;
  state.beamHitCooldown = 0;
  state.jetpackActive = false;
  state.jetpackBurn = 0;
  state.flightHeight = 0;
  state.flightVelocity = 0;
  state.faceYaw = Math.PI;
  state.cameraOrbitYaw = Math.PI;
  state.cameraPitch = 0;
  state.runCycle = 0;
  state.gaitBlend = 0;
  state.sprintBlend = 0;
  astronautMotion.flightBlend = 0;
  astronautMotion.flightDirection.set(0, 0);
  for (const key of Object.keys(astronautMotion.flightPose)) astronautMotion.flightPose[key] = 0;
  for (const rig of limbRig) {
    rig.armSwing = 0;
    rig.armSideSwing = 0;
    rig.handGrip = 0;
    poseAstronautHand(rig, 0);
  }
  astronautMotion.groundDirection.set(1, 0);
  astronautMotion.previousForward = 0;
  astronautMotion.accelerationLean = 0;
  astronautMotion.previousFlight = 0;
  astronautMotion.landingCompression = 0;
  astronautMotion.landingVelocity = 0;
  astronautMotion.previousYaw = state.faceYaw;
  headRig.rotation.set(0, 0, 0);
  activeKeys.clear();
  placePlayerAtSpacecraft();
  splitScreenPartner.reset(ship.position, state.faceYaw);
  syncSplitScreenLayout();
  updateTerrainAroundPlayer();
  resetSceneryAroundPlayer();
  resetFootEffects();
  overlayTitle.textContent = 'Rust Mesa';
  overlayCopy.textContent = 'Roam across rust-red terrain, dry grass, weathered rocks, low hills, and eroded desert washes.';
  startButton.textContent = 'Start run';
  overlay.classList.remove('visible');
  updateHud();
}

function gameOver(reason) {
  if (beginPlayerDeath(0) && reason) curseMessage.show(reason, { keepHistory: false });
}

function beginPlayerDeath(owner) {
  if (!state.running || playerDeaths[owner]) return false;
  const partner = owner === 1;
  const avatar = partner ? splitScreenPartner.avatar : ship;
  const items = partner ? partnerVitals : state;
  const position = avatar.position.clone();
  playerDeaths[owner] = { elapsed: 0, position, yaw: avatar.rotation.y };
  playerTools[owner].jetpack.release();
  playerTools[owner].laser.release();
  const keys = partner ? graveItemKeys : [...graveItemKeys, ...sharedInventoryKeys];
  const carried = {};
  for (const key of keys) {
    if (!partner && state.truckRepaired && (key === 'truckCanister' || key === 'truckBumper')) continue;
    if (items[key] > 0) carried[key] = items[key];
    items[key] = 0;
  }
  const caveGround = caves.inside(position) ? caves.groundForExplorer(position.x, position.z, position) : undefined;
  playerGraves.add(owner, position.x, position.z, carried, !playerGraves.holdsEquipment(owner), caveGround);
  items.health = 0;
  const { buy, sell } = tradingWindows[owner];
  sell.close();
  buy.close();
  inventoryWindows[owner].dialog.close();
  if (watchtower.lift.isRiding() && partnerOnLift === partner) {
    watchtower.lift.restore({ ...watchtower.lift.snapshot(), riding: false });
    partnerOnLift = false;
  }
  if (partner) {
    partnerSeatedBench = null;
    splitScreenPartner.stop();
    partnerTruckLaser?.stop();
    partnerScanner.clear();
  } else {
    if (truckRide) finishTruckExit(true);
    if (aboardSpacecraft) completeSpacecraftExit();
    seatedBench = null;
    state.laserActive = state.jetpackActive = false;
    state.jetpackBurn = 0;
    activeKeys.clear();
    clearControllerInput();
    updateMovementInputs();
    primaryTruckLaser.stop();
    scanner.clear();
    syncTruckRepairProps();
  }
  for (const flame of (partner ? partnerFlames : jetpackFlames).children) flame.visible = false;
  (partner ? partnerAudio : audio).play('death');
  updateInventoryResources();
  updateHud();
  return true;
}

const deathCameraTarget = new THREE.Vector3();

function respawnPosition(owner) {
  const x = baseLocation.x + (owner === 1 ? 2 : -2);
  const z = baseLocation.z + baseLayout.halfSize + 5;
  return new THREE.Vector3(x, terrainHeight(x, z) + playerGroundOffset, z);
}

function updatePlayerDeaths(delta) {
  playerDeaths.forEach((death, owner) => {
    if (!death) return;
    const partner = owner === 1;
    const avatar = partner ? splitScreenPartner.avatar : ship;
    const view = partner ? splitScreenPartner.camera : camera;
    const { yaw, position } = death;
    death.elapsed += delta;
    const fall = THREE.MathUtils.smoothstep(death.elapsed, 0, 0.85);
    avatar.position.copy(position);
    avatar.position.y = THREE.MathUtils.lerp(position.y, caves.groundForExplorer(position.x, position.z, position) + 0.43, fall);
    avatar.rotation.set(Math.sin(fall * Math.PI) * 0.22, yaw, -fall * Math.PI / 2, 'YXZ');
    view.position.set(position.x + Math.cos(yaw) * 3.2 - Math.sin(yaw) * 4,
      avatar.position.y + 2.1, position.z - Math.sin(yaw) * 3.2 - Math.cos(yaw) * 4);
    deathCameraTarget.copy(avatar.position).y += 0.5;
    view.lookAt(deathCameraTarget);
    avatar.visible = !partner || isSplitScreenActive();
    if (death.elapsed < 1.6) return;
    playerDeaths[owner] = null;
    const spawn = respawnPosition(owner);
    const items = partner ? partnerVitals : state;
    Object.assign(items, { health: 100, healthRecoveryDelay: 0, fallDistance: 0, hurtFlash: 0,
      hurtCooldown: 2, playerBeamCooldown: 0 });
    if (partner) {
      splitScreenPartner.reset(ship.position, state.faceYaw, [spawn.x, spawn.z, Math.PI, 0]);
      partnerPose.motion = createAstronautMotion();
      partnerTornadoFlight.reset();
    } else {
      restoreDeathPosition({ x: spawn.x, z: spawn.z, yaw: Math.PI });
      tornadoFlight.reset();
      setDefaultCameraPerspective();
    }
    updateHud();
  });
}

function nearbyPlayerGrave(owner) {
  if (playerDeaths[owner] || (owner === 1 ? partnerVehicles?.mode || partnerOnLift : truckRide || aboardSpacecraft || primaryRidingLift())) return null;
  const position = owner === 1 ? splitScreenPartner.avatar.position : ship.position;
  const grave = playerGraves.nearest(owner, position);
  return grave && position.distanceToSquared(grave.object.position) < 2.8 ** 2 ? grave : null;
}

const graveItemLimits = { laserLevel: 3, jetpackLevel: 2, scannerLevel: 3, fuelTank: 1, landingStrut: 1,
  passKey: 1, truckCanister: TRUCK_CANISTER_COUNT, truckBumper: 1 };

function recoverPlayerGrave(owner) {
  const grave = nearbyPlayerGrave(owner);
  if (!grave) return false;
  const items = owner === 1 ? partnerVitals : state;
  for (const [key, amount] of Object.entries(grave.items)) {
    if (items.spacecraftRepaired && (key === 'fuelTank' || key === 'landingStrut')) continue;
    if (state.truckRepaired && (key === 'truckCanister' || key === 'truckBumper')) continue;
    items[key] = Math.min((items[key] ?? 0) + amount, graveItemLimits[key] ?? Number.MAX_SAFE_INTEGER);
  }
  playerGraves.remove(grave);
  if (owner === 0) syncTruckRepairProps();
  updateInventoryResources();
  updateHud();
  (owner === 1 ? partnerAudio : audio).play('buy');
  return true;
}
graveHint.addEventListener('click', () => recoverPlayerGrave(0));

function updateHud() {
  const balance = document.querySelector('#cors-hud');
  const cors = `${state.cors} Cors`;
  const health = String(Math.ceil(state.health));
  const tradeChanged = healthEl.textContent !== health || balance.textContent !== cors;
  if (tradeChanged && playerTradeWindow()) refreshTradingTerminal();
  balance.textContent = cors;
  healthEl.textContent = health;
  updatePartnerHud();
  healthBar.value = state.health;
  scoreEl.textContent = String(Math.floor(state.score));
  bestEl.textContent = String(state.best);
}

function updatePartnerHud() {
  const health = String(Math.ceil(partnerVitals.health));
  const cors = `${partnerVitals.cors} Cors`;
  const tradeChanged = partnerHealth.textContent !== health || partnerCors.textContent !== cors;
  if (tradeChanged && playerTradeWindow(true)) refreshTradingTerminal(true);
  if (partnerHealth.textContent !== health) partnerHealth.textContent = health;
  if (partnerCors.textContent !== cors) partnerCors.textContent = cors;
  partnerHealthBar.value = partnerVitals.health;
}

function updatePlayerBeamCooldowns(delta) {
  state.playerBeamCooldown = Math.max(0, state.playerBeamCooldown - delta);
  partnerVitals.playerBeamCooldown = Math.max(0, partnerVitals.playerBeamCooldown - delta);
}

function updateToolCooldowns(delta) {
  for (const tools of playerTools) {
    tools.jetpack.advance(delta);
    tools.laser.advance(delta);
  }
}

function updatePlayerDamageFeedback(delta) {
  state.hurtFlash = Math.max(0, state.hurtFlash - delta * 2.5);
  partnerVitals.hurtFlash = Math.max(0, partnerVitals.hurtFlash - delta * 2.5);
  document.querySelector('#app').style.setProperty('--hurt-opacity', state.hurtFlash);
  splitScreenOverlay.style.setProperty('--partner-hurt-opacity', partnerVitals.hurtFlash);
}

function animateJetpackExhaust(delta, actorState, flames, nozzles) {
  const controlMagnitude = Math.max(1, Math.hypot(actorState.depthVelocity, actorState.steerVelocity));
  const thrustForward = actorState.depthVelocity / controlMagnitude;
  const thrustSideways = -actorState.steerVelocity / controlMagnitude;

  for (const flame of flames.children) {
    const drift = Math.sin(clock.elapsedTime * 8.5 + flame.userData.side * 2) * 0.025;
    flame.visible = actorState.jetpackBurn > 0.025;
    flame.scale.z = 0.32 + actorState.jetpackBurn * (0.83 + drift);
    // Exhaust points down and opposite the requested horizontal motion. Blend
    // the gimbal rotation so reversing or combining directions stays smooth.
    if (actorState.jetpackBurn > 0.025) {
      jetpackExhaustDirection.set(-thrustSideways * 0.82 + flame.userData.side * 0.07,
        -1, -thrustForward * 0.9).normalize();
    } else {
      jetpackExhaustDirection.copy(jetpackRearAxis);
    }
    jetpackTargetRotation.setFromUnitVectors(jetpackRearAxis, jetpackExhaustDirection);
    flame.quaternion.slerp(jetpackTargetRotation, 1 - Math.exp(-8 * delta));
    const nozzle = nozzles[flame.userData.side < 0 ? 0 : 1];
    nozzle.quaternion.copy(flame.quaternion);
    nozzle.localToWorld(jetpackExhaustPoint.set(0, 0, -0.1));
    flame.position.copy(flames.worldToLocal(jetpackExhaustPoint));
    const uniforms = flame.userData.exhaust.material.uniforms;
    uniforms.time.value = clock.elapsedTime;
    uniforms.burn.value = actorState.jetpackBurn;
    flame.userData.glow.intensity = actorState.jetpackBurn ** 2 * (0.12 + drift * 0.25);

  }
}

function updateJetpack(delta, tornadoActive = false) {
  const thrusting = primaryTools.jetpack.hold(state.running && state.jetpackActive && !tornadoActive && !playerGraves.holdsEquipment(0));
  const targetBurn = thrusting ? 1 : 0;
  state.jetpackBurn = THREE.MathUtils.damp(state.jetpackBurn, targetBurn, thrusting ? 18 : 10, delta);
  animateJetpackExhaust(delta, state, jetpackFlames, jetpackNozzles);

  if (!state.running) {
    state.flightHeight = THREE.MathUtils.damp(state.flightHeight, 0, 8, delta);
    state.flightVelocity = 0;
    return;
  }

  if (!tornadoActive) {
    if (thrusting) {
      state.flightVelocity += playerMovement.jetpackLift * delta;
    } else {
      state.flightVelocity -= playerMovement.jetpackGravity * delta;
    }

    state.flightVelocity = THREE.MathUtils.clamp(state.flightVelocity, -10.875, 5.2 + state.jetpackLevel);
  }
  const impactVelocity = state.flightVelocity;
  state.flightHeight += state.flightVelocity * delta;

  if (state.flightHeight <= 0) {
    if (state.flightVelocity < -1) audio.play(isInsideBaseBuilding() || abandonedBuilding.inside(ship.position) ? 'metalStep' : 'step', 1.5);
    state.flightHeight = 0;
    state.flightVelocity = Math.max(0, state.flightVelocity);
  }
  return impactVelocity;
}

function minimumCameraPitch() {
  const airborne = THREE.MathUtils.smoothstep(state.flightHeight, 0.1, 1);
  return THREE.MathUtils.lerp(-Math.PI / 3, -Math.PI / 2, airborne);
}

const buildingCameraRay = new THREE.Raycaster();
const buildingCameraOrigin = new THREE.Vector3();
const buildingCameraDirection = new THREE.Vector3();
const spacecraftCameraTarget = new THREE.Vector3();
const jetpackCameraTarget = new THREE.Vector3();

function preventCameraWallClipping(obstacles = buildingAndTruck, view = camera, position = ship.position) {
  if (caves.inside(position)) obstacles = [...obstacles, ...caves.surfaces()];
  buildingCameraOrigin.copy(position).y += 1.25;
  buildingCameraDirection.subVectors(view.position, buildingCameraOrigin);
  const distance = buildingCameraDirection.length();
  if (distance < 0.001) return;
  buildingCameraDirection.divideScalar(distance);
  buildingCameraRay.set(buildingCameraOrigin, buildingCameraDirection);
  buildingCameraRay.far = distance + 0.35;
  for (const building of obstacles) building.updateWorldMatrix(true, true);
  const hit = buildingCameraRay.intersectObjects(obstacles, true)
    .find(hit => hit.object.isMesh && !hit.object.material.transparent);
  if (hit) {
    // Leave room for the near plane so it cannot slice through the hull.
    view.position.copy(buildingCameraOrigin).addScaledVector(buildingCameraDirection, Math.max(0, hit.distance - 0.35));
  }
}

function setDefaultCameraPerspective() {
  camera.up.set(0, 1, 0);
  if (truckRide) {
    const lookingFromSeat = truckRide.phase === 'seated' || truckRide.phase === 'opening-exit';
    ship.visible = !lookingFromSeat || truckRide.thirdPerson;
    if (lookingFromSeat) {
      positionTruckCamera(camera, garage, truckDrive.state, truckRide, terrainHeight,
        () => preventCameraWallClipping(buildings));
    } else {
      camera.position.copy(truckClimbCameraOffset).applyAxisAngle(camera.up, truckDrive.state.yaw).add(garage.entryPath[0]);
      preventCameraWallClipping(buildings);
      truckClimbLookTarget.copy(ship.position).y += 0.45;
      camera.lookAt(truckClimbLookTarget);
    }
    return;
  }
  if (aboardSpacecraft) {
    ship.visible = false;
    if (spacecraftThirdPerson) {
      // Follow the hull's local rear and up axes, including pitch and banking.
      const followDistance = Math.max(24, 16 / camera.aspect);
      camera.position.set(0, 8, -followDistance).applyQuaternion(spacecraft.group.quaternion).add(spacecraft.group.position);
      camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, camera.position.z) + 2);
      spacecraftCameraTarget.set(0, 3.1, 0).applyQuaternion(spacecraft.group.quaternion).add(spacecraft.group.position);
      camera.up.applyQuaternion(spacecraft.group.quaternion);
      camera.lookAt(spacecraftCameraTarget);
      return;
    }
    camera.position.copy(spacecraft.cockpit);
    if (spacecraft.isLanded()) {
      camera.rotation.set(state.cameraPitch, spacecraft.flight.yaw + state.cameraOrbitYaw + Math.PI, 0, 'YXZ');
    } else {
      camera.quaternion.copy(spacecraft.group.quaternion);
      camera.rotateY(Math.PI);
    }
    return;
  }
  // Restore the ground limit on landing, even without another mouse movement.
  state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch, minimumCameraPitch(), Math.PI / 2);
  // The first-person laser is attached to the camera, outside the hidden body.
  ship.visible = !state.firstPerson;
  if(primaryRidingLift()&&!state.firstPerson) {
    camera.position.set(ship.position.x+6,ship.position.y+3.1,ship.position.z+5);
    camera.lookAt(ship.position.x,ship.position.y+0.6,ship.position.z);
    return;
  }
  if (state.firstPerson) {
    const viewYaw = seatedBench ? state.cameraOrbitYaw : state.faceYaw;
    const forwardX = Math.sin(viewYaw);
    const forwardZ = Math.cos(viewYaw);
    camera.position.set(
      ship.position.x + forwardX * 0.48,
      ship.position.y + 1.25,
      ship.position.z + forwardZ * 0.48,
    );
    preventCameraWallClipping();
    // Explicit yaw keeps the view stable even when looking exactly straight up.
    camera.rotation.set(state.cameraPitch, viewYaw + Math.PI, 0, 'YXZ');
    return;
  }
  const isStandingStill = isPlayerStandingStill();
  const cameraYaw = isStandingStill ? state.cameraOrbitYaw : state.faceYaw;
  const inBase = isInsideBaseBuilding();
  const indoors = inBase || watchtower.inside(ship.position) || garage.inside(ship.position);
  const flightCamera = indoors ? 0 : THREE.MathUtils.smoothstep(state.flightHeight, 0.3, 3);
  const cameraDistanceScale = THREE.MathUtils.lerp(1, 1.45, flightCamera);
  const followDistance = (innerWidth < 720 ? 6 : 5) * cameraDistanceScale;
  // Keep the viewing angle stable when starting or stopping movement.
  const lookAhead = (innerWidth < 720 ? 9 : 10) * cameraDistanceScale;
  // Follow the explorer's actual elevation, including dunes, roofs and flight.
  const height = ship.position.y + (innerWidth < 720 ? 3.25 : 2.8) * cameraDistanceScale;
  const forwardX = Math.sin(cameraYaw);
  const forwardZ = Math.cos(cameraYaw);
  const restingPitch = indoors ? -0.32 : -Math.atan2((innerWidth < 720 ? 2.9 : 2.45) * cameraDistanceScale, followDistance + lookAhead);
  const orbitRadius = followDistance / Math.cos(restingPitch);
  const targetHeight = height + Math.tan(restingPitch) * followDistance;
  const lowestCameraHeight = ship.position.y - THREE.MathUtils.lerp(0.55, 4.8, flightCamera);
  const lowestViewPitch = Math.asin(THREE.MathUtils.clamp((targetHeight - lowestCameraHeight) / orbitRadius, 0, 1));
  const upwardLookStart = Math.PI / 3;
  const lowerOrbit = THREE.MathUtils.clamp(state.cameraPitch / upwardLookStart, 0, 1);
  // On the ground, move below the pack; in flight, orbit directly below the explorer.
  const viewPitch = state.cameraPitch >= 0
    ? THREE.MathUtils.lerp(restingPitch, lowestViewPitch, lowerOrbit)
    : THREE.MathUtils.lerp(restingPitch, -Math.PI / 2, -state.cameraPitch / (Math.PI / 2));

  // Orbit around the explorer while preserving the resting follow view.
  const horizontalDistance = Math.cos(viewPitch) * orbitRadius;
  camera.position.x = ship.position.x - forwardX * horizontalDistance;
  camera.position.z = ship.position.z - forwardZ * horizontalDistance;
  backpack.getWorldPosition(jetpackCameraTarget);
  const underJetpack = THREE.MathUtils.smoothstep(lowerOrbit, 0, 1);
  const lowerAnchorX = THREE.MathUtils.lerp(jetpackCameraTarget.x, ship.position.x, flightCamera);
  const lowerAnchorZ = THREE.MathUtils.lerp(jetpackCameraTarget.z, ship.position.z, flightCamera);
  const jetpackDistance = THREE.MathUtils.lerp(1.2, 0, flightCamera);
  // Leave viewing room behind the pack so its underside cannot cover the whole screen.
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, lowerAnchorX - Math.sin(state.faceYaw) * jetpackDistance, underJetpack);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, lowerAnchorZ - Math.cos(state.faceYaw) * jetpackDistance, underJetpack);
  camera.position.y = Math.max(
    targetHeight - Math.sin(viewPitch) * orbitRadius,
    caves.groundForExplorer(camera.position.x, camera.position.z, ship.position) + 0.35,
  );
  if (watchtower.inside(ship.position)) watchtower.positionCamera(ship.position,cameraYaw,camera.position);
  else if (inBase) positionBaseCamera(ship.position, cameraYaw, camera.position);
  preventCameraWallClipping();
  const jetpackLookOffset = THREE.MathUtils.lerp(0.7, 0, flightCamera);
  const targetX = THREE.MathUtils.lerp(ship.position.x, lowerAnchorX - Math.sin(state.faceYaw) * jetpackLookOffset, underJetpack);
  const targetZ = THREE.MathUtils.lerp(ship.position.z, lowerAnchorZ - Math.cos(state.faceYaw) * jetpackLookOffset, underJetpack);
  const lowerTargetHeight = THREE.MathUtils.lerp(jetpackCameraTarget.y, ship.position.y + 0.4, flightCamera);
  const targetY = THREE.MathUtils.lerp(targetHeight, lowerTargetHeight, underJetpack);
  const targetDistance = Math.hypot(targetX - camera.position.x, targetZ - camera.position.z);
  const actualPitch = Math.atan2(targetY - camera.position.y, targetDistance);
  const upwardLook = THREE.MathUtils.clamp((state.cameraPitch - upwardLookStart) / (Math.PI / 2 - upwardLookStart), 0, 1);
  const lookPitch = THREE.MathUtils.lerp(actualPitch, Math.PI / 2, upwardLook);
  const lookYaw = targetDistance > 0.001
    ? Math.atan2(targetX - camera.position.x, targetZ - camera.position.z) : cameraYaw;
  camera.rotation.set(lookPitch, lookYaw + Math.PI, 0, 'YXZ');
}

function isPlayerStandingStill() {
  return Math.abs(state.depthInput) + Math.abs(state.steer) + Math.abs(state.depthVelocity) + Math.abs(state.steerVelocity) < 0.04;
}

function updateMovementInputs() {
  if (!state.running) return;
  if (seatedBench || aboardSpacecraft || truckRide || primaryRidingLift() || playerTradeWindow()) {
    state.depthInput = state.steer = 0;
    state.sprinting = state.jetpackActive = false;
    return;
  }
  const forward = activeKeys.has('w') || activeKeys.has('arrowup');
  const backward = activeKeys.has('s') || activeKeys.has('arrowdown');
  const left = activeKeys.has('a') || activeKeys.has('arrowleft');
  const right = activeKeys.has('d') || activeKeys.has('arrowright');
  const jetpack = activeKeys.has('space') || controllerInput.jetpack;

  const startingToMove = state.depthInput === 0 && state.steer === 0
    && (forward || backward || left || right || controllerInput.x || controllerInput.y);
  if (startingToMove && !state.firstPerson) {
    state.faceYaw = state.cameraOrbitYaw;
    ship.rotation.y = state.faceYaw;
  }
  state.depthInput = THREE.MathUtils.clamp((forward ? 1 : 0) + (backward ? -1 : 0) - controllerInput.y, -1, 1);
  state.steer = THREE.MathUtils.clamp((right ? 1 : 0) + (left ? -1 : 0) + controllerInput.x, -1, 1);
  state.sprinting = state.depthInput > 0 && sprintEnabled;
  if (!jetpack) primaryTools.jetpack.release();
  state.jetpackActive = jetpack;
}

function anyInventoryOpen() {
  return inventoryWindows.some(({ dialog }) => dialog.open);
}

function playerTradeWindow(partner = false) {
  const { buy, sell } = tradingWindows[Number(partner)];
  return sell.open ? sell : buy.open ? buy : null;
}

function playerPanel(partner = false) {
  const { dialog } = inventoryWindows[Number(partner)];
  return playerTradeWindow(partner) ?? (dialog.open ? dialog : null);
}

function globalDialog() {
  return [...document.querySelectorAll('dialog:modal')].at(-1) ?? null;
}

function moveWithMouse(event) {
  if (screenshotMode) return;
  if (isSleeping) return;
  if (playerPanel() || globalDialog() || event.target?.closest?.('.trading-window, .inventory-window')) return;
  updateAimFromPointer(event);
  if (!state.running || event.pointerType === 'touch') return;
  const movementX = event.movementX || 0;
  const movementY = event.movementY || 0;
  if (truckRide) {
    moveTruckLook(truckRide, movementX, movementY);
    return;
  }
  if (aboardSpacecraft) {
    if (!spacecraft.isLanded()) {
      if (!spacecraftExitRequested) spacecraft.steer(-movementX * 0.002, -movementY * 0.0018);
      state.cameraOrbitYaw = state.cameraPitch = 0;
      return;
    }
    if (spacecraftThirdPerson) return;
    state.cameraOrbitYaw = THREE.MathUtils.clamp(state.cameraOrbitYaw - movementX * 0.002, -1.2, 1.2);
    state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch - movementY * 0.0018, -0.65, 0.8);
    return;
  }
  if (Math.abs(movementX) + Math.abs(movementY) < 0.5) return;

  const isStandingStill = isPlayerStandingStill();
  if (seatedBench || (isStandingStill && !state.firstPerson && !state.laserActive)) {
    state.cameraOrbitYaw -= movementX * 0.002;
  } else {
    // Rotate the explorer itself without a yaw limit; the follow camera stays behind.
    state.faceYaw -= movementX * 0.002;
    ship.rotation.y = state.faceYaw;
    state.cameraOrbitYaw = state.faceYaw;
  }
  state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch - movementY * 0.0018, minimumCameraPitch(), Math.PI / 2);
  state.mouseSteer = 0;
  state.mouseDepth = 0;
  state.mouseMoveUntil = performance.now() + 140;
  updateMovementInputs();
}

function setTouchSteer(direction) {
  if (!state.running || truckRide || playerPanel() || globalDialog()) return;
  state.steer = direction;
}

function updateAimFromPointer() {
  state.aimX = 0.5;
  state.aimY = 0.5;
}

function setLaserActive(event, active) {
  if (playerDeaths[0]) return;
  if (screenshotMode) {
    state.laserActive = false;
    if (active && event.button === 0 && event.target === canvas && state.running) {
      event.preventDefault();
      saveGameScreenshot();
    }
    return;
  }
  if (!active) truckLaserFiring = false;
  if (!active && (event.type === 'pointercancel' || (event.button === 0 && event.pointerType !== 'touch'))) {
    primaryTools.laser.release();
    state.laserActive = false;
    return;
  }
  if (isSleeping) return;
  if (playerPanel() || globalDialog() || event.target?.closest?.('.trading-window')) return;
  if (event.button !== 0 || event.pointerType === 'touch') return;
  if (active && (event.target?.closest?.('.inventory-window[open]') || event.target === partnerTradeHint)) return;
  if (truckRide) {
    truckLaserFiring = active && state.running && truckRide.phase === 'seated' && event.target === canvas;
    return;
  }
  if (aboardSpacecraft) {
    if (active && event.target !== canvas) return;
    if (active && state.running) captureGameMouse();
    state.laserActive = active && state.running && !spacecraftExitRequested;
    return;
  }
  if (active && state.running && !seatedBench && !state.firstPerson && isPlayerStandingStill()) {
    state.faceYaw = state.cameraOrbitYaw;
    ship.rotation.y = state.faceYaw;
  }
  if (active && state.running && event.target === canvas) {
    captureGameMouse();
  }
  updateAimFromPointer(event);
  state.laserActive = active && state.running && !isInsideBaseBuilding() && !watchtower.inside(ship.position) && !garage.inside(ship.position);

}

function scatterOffset(range, atEdge = false) {
  let x = THREE.MathUtils.randFloatSpread(range * 2);
  let z = THREE.MathUtils.randFloatSpread(range * 2);
  if (atEdge) {
    const edge = THREE.MathUtils.randFloat(range - 4, range);
    if (Math.abs(x) > Math.abs(z)) x = Math.sign(x) * edge;
    else z = Math.sign(z) * edge;
  }
  return { x, z };
}

function getScatterPositionAroundPlayer(range, minDistance, origin) {
  let x = origin.x;
  let z = origin.z;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const offset = scatterOffset(range);
    x = origin.x + offset.x;
    z = origin.z + offset.z;
    if (Math.hypot(x - origin.x, z - origin.z) >= minDistance) break;
  }

  return { x, z };
}

function placeGroundObjectAroundPlayer(object, yOffset, range = 128, minDistance = 12, origin = ship.position) {
  const { x, z } = getScatterPositionAroundPlayer(range, minDistance, origin);
  moveGroundObject(object, yOffset, x, z);
}

function moveGroundObject(object, yOffset, x, z) {
  if (object.userData.laserDamage !== undefined) object.userData.laserDamage = 0;
  clearRockProgress(object);
  positionGroundObject(object, yOffset, x, z);
}

function positionGroundObject(object, yOffset, x, z) {
  object.position.x = x;
  object.position.z = z;
  const ground = object.userData.groundOffset === undefined ? terrainHeight(x,z) : footprintGroundHeight(x,z);
  object.position.y = ground + (object.userData.groundOffset ?? yOffset);
  if (object.material === naturalGrassMaterial) {
    object.userData.grassGrows = hash2(x, z) >= iceCoverageAt(x, z);
    object.visible = object.userData.grassGrows;
  }
}

function recycleGroundObjectAroundPlayer(object, yOffset, range, origin = ship.position) {
  const x = wrapSceneryCoordinate(object.position.x, origin.x, range);
  const z = wrapSceneryCoordinate(object.position.z, origin.z, range);
  if (x !== object.position.x || z !== object.position.z) moveGroundObject(object, yOffset, x, z);
}

const rockCollisionBounds = new THREE.Box3();
function resolveRockCollisions(position = ship.position, flightHeight = state.flightHeight, previous = position) {
  const playerRadius = 0.38;
  // Repeat once so neighboring rocks cannot push the player into each other.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const rock of [...rocks, ...partnerRocks]) {
      if (!rock.visible) continue;
      const reach = (rock.userData.hitRadius || 1) + playerRadius + 1;
      if (Math.abs(position.x - rock.position.x) > reach
          || Math.abs(position.z - rock.position.z) > reach) continue;
      rock.updateWorldMatrix(true, true);
      rockCollisionBounds.setFromObject(rock);
      const feetY = caves.groundForExplorer(position.x, position.z, previous) + flightHeight;
      if (feetY > rockCollisionBounds.max.y + 0.05 || feetY + 2.2 < rockCollisionBounds.min.y) continue;
      const closestX = THREE.MathUtils.clamp(position.x, rockCollisionBounds.min.x, rockCollisionBounds.max.x);
      const closestZ = THREE.MathUtils.clamp(position.z, rockCollisionBounds.min.z, rockCollisionBounds.max.z);
      const dx = position.x - closestX;
      const dz = position.z - closestZ;
      const distance = Math.hypot(dx, dz);
      if (distance >= playerRadius) continue;
      if (distance > 0.0001) {
        position.x += dx / distance * (playerRadius - distance);
        position.z += dz / distance * (playerRadius - distance);
      } else {
        // Resolve an overlap after spawning or landing using the nearest edge.
        const edges = [
          { distance: position.x - rockCollisionBounds.min.x, x: rockCollisionBounds.min.x - playerRadius },
          { distance: rockCollisionBounds.max.x - position.x, x: rockCollisionBounds.max.x + playerRadius },
          { distance: position.z - rockCollisionBounds.min.z, z: rockCollisionBounds.min.z - playerRadius },
          { distance: rockCollisionBounds.max.z - position.z, z: rockCollisionBounds.max.z + playerRadius },
        ];
        const edge = edges.reduce((nearest, candidate) => candidate.distance < nearest.distance ? candidate : nearest);
        if (edge.x !== undefined) position.x = edge.x;
        else position.z = edge.z;
      }
    }
  }
}

function resolveMountainCollisions() {
  const playerRadius = 0.85;
  const localShipPosition = new THREE.Vector3();
  const localResolvedPosition = new THREE.Vector3();

  for (const mountain of mountains) {
    localShipPosition.copy(ship.position);
    mountain.worldToLocal(localShipPosition);
    localResolvedPosition.copy(localShipPosition);

    for (const collider of mountain.userData.colliders) {
      const radius = collider.radius + playerRadius / mountain.scale.x;
      const dx = localResolvedPosition.x - collider.x;
      const dz = localResolvedPosition.z - collider.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= radius) continue;

      const pushX = distance > 0.001 ? dx / distance : Math.sin(state.faceYaw + Math.PI);
      const pushZ = distance > 0.001 ? dz / distance : Math.cos(state.faceYaw + Math.PI);
      localResolvedPosition.x = collider.x + pushX * radius;
      localResolvedPosition.z = collider.z + pushZ * radius;
    }

    if (!localResolvedPosition.equals(localShipPosition)) {
      mountain.localToWorld(localResolvedPosition);
      ship.position.x = localResolvedPosition.x;
      ship.position.z = localResolvedPosition.z;
    }
  }
}

function placeDustParticleAroundPlayer(index, range = 158) {
  const x = ship.position.x + THREE.MathUtils.randFloatSpread(range * 2);
  const z = ship.position.z + THREE.MathUtils.randFloatSpread(range * 2);
  const offset = index * 3;
  dustPositions[offset] = x;
  dustPositions[offset + 1] = terrainHeight(x, z) + THREE.MathUtils.randFloat(0.45, 3.2);
  dustPositions[offset + 2] = z;
}

function resetDustAroundPlayer() {
  dust.position.set(0, 0, 0);
  for (let i = 0; i < dustCount; i += 1) {
    placeDustParticleAroundPlayer(i, 158);
  }
  dust.geometry.attributes.position.needsUpdate = true;
}

function updateDust(delta) {
  dust.material.color.copy(desertDustColor).lerp(iceDustColor, iceCoverageAt(ship.position.x, ship.position.z));
  for (let i = 0; i < dustCount; i += 1) {
    const offset = i * 3;
    dustPositions[offset] += dustDrift[i * 2] * delta * 60;
    dustPositions[offset + 1] += Math.sin(clock.elapsedTime * 0.8 + i * 0.37) * 0.002;
    dustPositions[offset + 2] += dustDrift[i * 2 + 1] * delta * 60;

    if (Math.abs(dustPositions[offset] - ship.position.x) > 132 || Math.abs(dustPositions[offset + 2] - ship.position.z) > 132) {
      placeDustParticleAroundPlayer(i, 164);
    }
  }
  dust.geometry.attributes.position.needsUpdate = true;
}

function resetSceneryAroundPlayer() {
  resetDustAroundPlayer();
  sandworm.reset(ship.position, state.faceYaw, state.crystals >= 5 || (isSplitScreenActive() && partnerVitals.crystals >= 5));

  for (const tuft of grassTufts) {
    placeGroundObjectAroundPlayer(tuft, grassPlacement.height, grassPlacement.spawnRange, grassPlacement.minimumDistance);
  }
  for (const hill of hills) {
    placeGroundObjectAroundPlayer(hill, 0.025, 158, 32);
  }
  for (const mountain of mountains) {
    placeGroundObjectAroundPlayer(mountain, 0.02, 940, 520);
  }
  for (const rock of rocks) {
    if (!rock.userData.isBlueCrystal) {
      placeGroundObjectAroundPlayer(rock, stonePlacement.height, stonePlacement.spawnRange, stonePlacement.minimumDistance);
    }
  }
  resetBlueCrystalGroups(ship.position);
  copperMines.update(ship.position, partnerWorldPosition());
  iceCrystals.update(ship.position, partnerWorldPosition());
}

function poseAstronautLeg(rig, hip, ankle, foot, bootAngles, actorPelvis = pelvis) {
  const { base, side } = rig;
  const knee = solveLimbJoint(hip, ankle, astronautAnatomy.thigh,
    astronautAnatomy.shin, new THREE.Vector3(side * 0.035, 0, 1));
  rig.hip.position.copy(hip).y += 0.035;
  rig.thighRing.position.copy(hip).y -= 0.065;
  rig.thighRing.quaternion.copy(actorPelvis.quaternion)
    .multiply(new THREE.Quaternion().setFromEuler(base.thighRingRotation));
  alignLimb(rig.upperLeg, hip, knee);
  alignLimb(rig.leg, knee, ankle);
  rig.knee.position.copy(knee);
  rig.knee.quaternion.copy(rig.leg.quaternion);
  const kneeFront = new THREE.Vector3(0, 0, 0.105).applyQuaternion(rig.leg.quaternion);
  rig.kneePad.position.copy(knee).add(kneeFront);
  rig.kneePad.quaternion.copy(rig.leg.quaternion);
  rig.ankleRing.position.copy(ankle);
  rig.ankleRing.rotation.copy(base.ankleRingRotation);
  rig.ankleRing.rotation.x += bootAngles.x * 0.7;
  for (const [mesh, rest] of [[rig.boot, base.bootPosition], [rig.bootSole, base.bootSolePosition]]) {
    mesh.position.copy(rest).sub(base.bootPosition).applyEuler(bootAngles).add(foot);
    mesh.rotation.copy(bootAngles);
  }
}

function updateRunAnimation(delta, movementAmount, movementDirection, sprintAmount, impactVelocity = 0) {
  updateAstronautPose(delta, movementAmount, movementDirection, sprintAmount, impactVelocity, {
    state, ship, motion: astronautMotion, limbRig, chestRig, headRig, pelvis, waistSeal, upperBody,
    watchtowerGrounded, sampleTerrain: !seatedBench && !truckRide && !isInsideBaseBuilding()
      && !abandonedBuilding.inside(ship.position),
    laserHand: shouldStowLaser() ? null : handLaser?.parent,
    aimingLaser: state.laserActive || handLaser?.aimHeld,
  });
}

function updateAstronautPose(delta, movementAmount, movementDirection, sprintAmount, impactVelocity, actor) {
  const { state, ship, motion, limbRig, chestRig, headRig, pelvis, waistSeal, upperBody,
    watchtowerGrounded, sampleTerrain, laserHand, aimingLaser } = actor;
  motion.motionTime += delta;
  const airbornePose = watchtowerGrounded ? 0 : THREE.MathUtils.smoothstep(state.flightHeight, 0.015, 0.16);
  const flightTarget = Math.max(airbornePose, THREE.MathUtils.clamp(state.jetpackBurn, 0, 1));
  motion.flightBlend = THREE.MathUtils.damp(motion.flightBlend, flightTarget, 8, delta);
  const flightAmount = motion.flightBlend;
  const flightPoseTarget = sampleAstronautFlight(state.flightHeight, state.flightVelocity, state.jetpackBurn);
  for (const key of Object.keys(motion.flightPose)) {
    motion.flightPose[key] = THREE.MathUtils.damp(motion.flightPose[key], flightPoseTarget[key], 7, delta);
  }
  const flightPose = motion.flightPose;
  const groundedAmount = 1 - flightAmount;
  // A landing bends the knees before the torso settles back over the feet.
  const airborne = watchtowerGrounded ? 0 : state.flightHeight;
  if (motion.previousFlight > 0.025 && airborne <= 0.025) {
    const speed = Math.max(0, -impactVelocity);
    motion.landingVelocity = Math.min(2.5, 0.45 + speed * 0.22);
  }
  motion.previousFlight = airborne;
  // The suit compresses after impact and returns without bouncing through its rest pose.
  const landingDecay = Math.exp(-11 * delta);
  const landingMomentum = motion.landingVelocity + 11 * motion.landingCompression;
  motion.landingCompression = (motion.landingCompression + landingMomentum * delta) * landingDecay;
  motion.landingVelocity = (motion.landingVelocity - 11 * landingMomentum * delta) * landingDecay;
  const acceleration = delta > 0 ? (state.depthVelocity - motion.previousForward) / delta : 0;
  motion.previousForward = state.depthVelocity;
  motion.accelerationLean = THREE.MathUtils.damp(motion.accelerationLean,
    THREE.MathUtils.clamp(acceleration * 0.025, -0.07, 0.09), 7, delta);
  const flightControlLength = Math.max(1, Math.hypot(state.depthVelocity, state.steerVelocity));
  motion.flightDirection.x = THREE.MathUtils.damp(motion.flightDirection.x,
    state.depthVelocity / flightControlLength, 6, delta);
  motion.flightDirection.y = THREE.MathUtils.damp(motion.flightDirection.y,
    -state.steerVelocity / flightControlLength, 6, delta);
  const flightForward = motion.flightDirection.x * flightAmount;
  const flightSideways = motion.flightDirection.y * flightAmount;
  state.gaitBlend = THREE.MathUtils.damp(state.gaitBlend, movementAmount, 7, delta);
  state.sprintBlend = THREE.MathUtils.damp(state.sprintBlend, sprintAmount, 5, delta);
  sprintAmount = state.sprintBlend;
  const runAmount = state.gaitBlend * groundedAmount;
  const jogAmount = THREE.MathUtils.smoothstep(runAmount, 0.15, 0.7) * (1 - sprintAmount);
  state.runCycle += delta * (4.6 + runAmount * 3.4 + jogAmount * 2.6) * runAmount * (1 + sprintAmount * 0.55);

  const phase = state.runCycle;
  const sway = Math.sin(phase) * runAmount;
  const idle = (1 - runAmount) * groundedAmount;
  const breath = Math.sin(motion.motionTime * 1.65);
  const weightShift = Math.sin(motion.motionTime * 0.75) * idle;
  const bob = Math.cos(phase * 2 - 0.4) * runAmount * (0.009 + jogAmount * 0.003);
  const lean = (sprintAmount + jogAmount * 0.12) * runAmount;
  const lateralMotion = THREE.MathUtils.lerp(1, 0.2, sprintAmount) * (1 - jogAmount * 0.3);
  const steering = THREE.MathUtils.clamp(state.steerVelocity, -1, 1);
  const pelvisSway = sway * 0.024 * lateralMotion + weightShift * 0.009;

  chestRig.position.copy(chestRestPosition);
  chestRig.position.x += sway * 0.012 * lateralMotion + weightShift * 0.006;
  chestRig.position.y += bob + breath * 0.006 * idle;
  chestRig.position.z += lean * 0.08 + flightForward * 0.045;
  chestRig.rotation.set(lean * 0.125 + motion.accelerationLean * groundedAmount + flightAmount * 0.015 + flightForward * 0.12 + breath * idle * 0.006,
    -Math.sin(phase + 0.2) * runAmount * 0.11 + flightSideways * 0.055,
    (steering * 0.045 * groundedAmount - sway * 0.06) * lateralMotion
      + weightShift * 0.012 - flightSideways * 0.07);
  chestRig.scale.set(1 + breath * idle * 0.0025, 1, 1 + breath * idle * 0.004);
  // Turn the complete helmet around its neck pivot. Looking, gait and a little
  // delayed follow-through give the head motion of its own, with no camera bob.
  const yawChange = Math.atan2(Math.sin(state.faceYaw - motion.previousYaw),
    Math.cos(state.faceYaw - motion.previousYaw));
  const turnRate = delta > 0 ? THREE.MathUtils.clamp(yawChange / delta, -2.5, 2.5) : 0;
  motion.previousYaw = state.faceYaw;
  const lookYaw = state.cameraOrbitYaw - state.faceYaw;
  const headPitch = -state.cameraPitch * 0.52 - chestRig.rotation.x * 0.55
    + Math.sin(phase * 2 - 0.5) * runAmount * 0.018
    + Math.sin(motion.motionTime * 1.1) * idle * 0.025;
  const headYaw = Math.sin(lookYaw) * 0.65 + turnRate * 0.08 + steering * 0.1 * groundedAmount + flightSideways * 0.15
    - chestRig.rotation.y * 0.4 + Math.sin(phase - 0.35) * runAmount * 0.045
    + (Math.sin(motion.motionTime * 0.55) * 0.075
      + Math.sin(motion.motionTime * 0.91) * 0.025) * idle;
  const headRoll = -chestRig.rotation.z * 0.45
    + Math.sin(phase - 0.6) * runAmount * (0.069 - jogAmount * 0.015) * lateralMotion
    + Math.sin(motion.motionTime * 0.8) * idle * 0.018;
  headRig.rotation.x = THREE.MathUtils.damp(headRig.rotation.x, THREE.MathUtils.clamp(headPitch, -0.46, 0.4), 8, delta);
  headRig.rotation.y = THREE.MathUtils.damp(headRig.rotation.y, THREE.MathUtils.clamp(headYaw, -0.78, 0.78), 6, delta);
  headRig.rotation.z = THREE.MathUtils.damp(headRig.rotation.z, THREE.MathUtils.clamp(headRoll, -0.13, 0.13), 8, delta);
  pelvis.rotation.set(flightForward * 0.045, sway * 0.065 - flightSideways * 0.055,
    sway * 0.025 * lateralMotion - flightSideways * 0.04);
  pelvis.position.x = pelvisSway;
  waistSeal.position.copy(bodyRig.waistSeal.position);
  waistSeal.position.x += pelvisSway;
  waistSeal.rotation.copy(bodyRig.waistSeal.rotation);
  waistSeal.rotation.z += sway * 0.02 * lateralMotion - flightSideways * 0.04;

  const inputLength = Math.hypot(state.depthVelocity, state.steerVelocity);
  // Retain the last direction at rest, so braking does not snap both feet forward.
  if (inputLength > 0.01) {
    motion.groundDirection.x = THREE.MathUtils.damp(motion.groundDirection.x,
      state.depthVelocity / inputLength, 12, delta);
    motion.groundDirection.y = THREE.MathUtils.damp(motion.groundDirection.y,
      -state.steerVelocity / inputLength, 12, delta);
  }
  const forward = motion.groundDirection.x;
  const sideways = motion.groundDirection.y;
  // Absorb weight through the supporting knee rather than rocking the torso.
  const supportCompression = Math.max(...limbRig.map(({ side }) => {
    const step = sampleAstronautStep(phase + (side < 0 ? 0 : Math.PI), runAmount, sprintAmount);
    const cycle = (((phase + (side < 0 ? 0 : Math.PI)) / (Math.PI * 2)) % 1 + 1) % 1;
    return step.swinging ? 0 : Math.sin(cycle / step.stance * Math.PI) ** 2;
  }));
  let pelvisDrop = -motion.landingCompression * groundedAmount
    - supportCompression * jogAmount * runAmount * 0.018;
  const sampleGround = groundedAmount > 0.4 && !watchtowerGrounded && sampleTerrain;
  const groundScale = ship.scale.y;
  const directionX = Math.sin(state.faceYaw), directionZ = Math.cos(state.faceYaw);
  const groundHeight = sampleGround ? caves.groundForExplorer(ship.position.x, ship.position.z, ship.position) : 0;
  const poses = limbRig.map(rig => {
    const { base, side } = rig;
    const legPhase = phase + (side < 0 ? 0 : Math.PI);
    const step = sampleAstronautStep(legPhase, runAmount, sprintAmount);
    const foot = new THREE.Vector3(base.bootPosition.x + sideways * step.travel
      + side * Math.sin(step.swing * Math.PI) ** 2 * runAmount * 0.018,
      base.bootPosition.y + step.lift,
      base.bootPosition.z + forward * step.travel);
    const flyingFoot = base.bootPosition.clone().add(new THREE.Vector3(
      side * (0.025 + Math.abs(motion.flightDirection.y) * 0.035) - motion.flightDirection.y * 0.065,
      flightPose.tuck + Math.max(0, motion.flightDirection.x) * 0.07,
      -flightPose.trail - motion.flightDirection.x * 0.22 + side * motion.flightDirection.y * 0.06));
    let groundPitch = 0;
    if (sampleGround) {
      const x = ship.position.x + (foot.x * directionZ + foot.z * directionX) * groundScale;
      const z = ship.position.z + (foot.z * directionZ - foot.x * directionX) * groundScale;
      const toe = caves.groundForExplorer(x + directionX * 0.15, z + directionZ * 0.15, ship.position);
      const heel = caves.groundForExplorer(x - directionX * 0.15, z - directionZ * 0.15, ship.position);
      foot.y += THREE.MathUtils.clamp(((toe + heel) * 0.5 - groundHeight) / groundScale, -0.16, 0.18);
      groundPitch = THREE.MathUtils.clamp(Math.atan2(heel - toe, 0.3), -0.30, 0.30);
    }
    foot.lerp(flyingFoot, flightAmount);
    const footRoll = (step.roll * forward + groundPitch * (1 - step.lift)) * groundedAmount
      - flightAmount * (0.10 + flightPose.thrust * 0.10) + flightForward * 0.25;
    const bootAngles = new THREE.Euler(footRoll,
      side * 0.08 * groundedAmount,
      sideways * step.roll * groundedAmount - flightSideways * 0.14
        + side * Math.abs(flightSideways) * 0.05);
    const hip = base.hipPosition.clone();
    hip.y -= 0.035;
    hip.x += pelvisSway - flightSideways * 0.025;
    hip.z += side * sway * 0.023 - flightForward * 0.06;
    const ankle = new THREE.Vector3(0, 0.055, -0.045).applyEuler(bootAngles).add(foot);
    // Reserve a little knee flex even when the leg reaches its longest stride.
    const reachLimit = astronautAnatomy.thigh + astronautAnatomy.shin - 0.02;
    const horizontal = (ankle.x - hip.x) ** 2 + (ankle.z - hip.z) ** 2;
    const allowance = ankle.y + Math.sqrt(Math.max(0, reachLimit ** 2 - horizontal)) - hip.y;
    pelvisDrop = smoothMinimum(pelvisDrop, smoothMinimum(0, allowance));
    return { rig, legPhase, step, hip, ankle, foot, bootAngles };
  });
  upperBody.position.set(0, pelvisDrop, 0);

  for (const { rig, legPhase, step, hip, ankle, foot, bootAngles } of poses) {
    const { base, side } = rig;
    hip.y += pelvisDrop;
    poseAstronautLeg(rig, hip, ankle, foot, bootAngles, pelvis);

    const holdingLaser=laserHand === rig.glove;
    rig.handGrip = THREE.MathUtils.damp(rig.handGrip, holdingLaser?0.85:Math.max(sprintAmount,jogAmount*0.25)*runAmount, 10, delta);
    poseAstronautHand(rig, rig.handGrip);
    const aiming = aimingLaser && holdingLaser;
    const swingAmount = runAmount * (aiming ? 0.25 : 1);
    // Arms lag behind the foot's sharper push-off and return, keeping a
    // smaller counter-swing even at sprint cadence.
    const walkingArm = -step.travel * (0.65 + sprintAmount * 0.10);
    const joggingArm = -Math.cos(legPhase - 0.2) * 0.17 * runAmount;
    const armTarget = THREE.MathUtils.lerp(walkingArm, joggingArm, jogAmount)
      * forward * (aiming ? 0.25 : 1);
    rig.armSwing = THREE.MathUtils.damp(rig.armSwing ?? 0, armTarget, 9, delta);
    rig.armSideSwing = THREE.MathUtils.damp(rig.armSideSwing ?? 0, -step.travel * sideways * 0.20, 9, delta);
    const armSwing = rig.armSwing;
    const shoulder = base.shoulderPosition.clone();
    shoulder.y += Math.sin(legPhase + 0.4) * runAmount * 0.007 * lateralMotion + side * flightSideways * 0.025;
    const hand = base.glovePosition.clone();
    hand.x += side * (0.01 + Math.cos(legPhase + 0.4) * swingAmount * 0.008
      + flightAmount * flightPose.armSpread - Math.max(0, flightForward) * 0.045 + Math.abs(flightSideways) * 0.06)
      - flightSideways * 0.04 + rig.armSideSwing;
    hand.y += 0.045 + Math.max(0, armSwing) * 0.16 + lean * 0.22 + jogAmount * runAmount * 0.18
      + flightAmount * 0.09 + Math.max(0, flightForward) * 0.08 + side * flightSideways * 0.1;
    hand.z += 0.025 + lean * 0.10 + jogAmount * runAmount * 0.06 + armSwing - flightAmount * 0.06 - flightForward * 0.16 + side * flightSideways * 0.1;
    // Transform both arm targets with the chest, then solve their joints once.
    for (const [target, rest] of [[rig.shoulder.position, shoulder], [rig.glove.position, hand]]) {
      target.copy(rest).sub(chestRestPosition).applyQuaternion(chestRig.quaternion)
        .add(chestRig.position).add(upperBody.position);
    }
    rig.shoulderRing.position.copy(rig.shoulder.position)
      .add(base.shoulderRingPosition.clone().sub(base.shoulderPosition));
    rig.shoulderRing.rotation.copy(base.shoulderRingRotation);
    rig.shoulderRing.rotation.x += armSwing * 0.2;
    poseAstronautArms(rig, { swing: armSwing, amount: swingAmount, flight: flightAmount,
      flightForward, flightSideways });
    rig.isFootPlanted = flightAmount < 0.08 && runAmount > 0.18 && !step.swinging;
  }
}

function applyAstronautLean(weightSettle, gaitSway, actorState = state, avatar = ship, motion = astronautMotion) {
  // Keep the sprint lean forward and bank only gently into steering.
  const sprint = actorState.sprintBlend;
  const rollLimit = THREE.MathUtils.lerp(0.16, 0.04, sprint);
  const groundRoll = THREE.MathUtils.clamp(
    -actorState.steerVelocity * THREE.MathUtils.lerp(0.09, 0.025, sprint)
      - gaitSway * 0.4 * (1 - sprint), -rollLimit, rollLimit);
  const groundPitch = motion.accelerationLean * 0.45
    + THREE.MathUtils.clamp(actorState.depthVelocity * (0.075 + sprint * 0.035), -0.09, 0.16)
      - weightSettle * 0.8 * (1 - sprint * 0.5);
  avatar.rotation.z = THREE.MathUtils.lerp(groundRoll, -motion.flightDirection.y * 0.28, motion.flightBlend);
  avatar.rotation.x = THREE.MathUtils.lerp(groundPitch, (motion.flightDirection.x * 0.24 - motion.flightPose.thrust * 0.045
    + motion.flightPose.landing * 0.08), motion.flightBlend);
}

function dampAngle(current, target, lambda, delta) {
  const angleDelta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + angleDelta * (1 - Math.exp(-lambda * delta));
}

function updateWorldSandworm(delta, sheltered) {
  const partner = isSplitScreenActive() ? splitScreenPartner.avatar : null;
  const followPartner = isInIceBiome(ship.position) && partner && !isInIceBiome(partner.position);
  const explorer = followPartner ? partner : ship;
  const yaw = followPartner ? partner.rotation.y : state.faceYaw;
  const position = explorer.position;
  const dayElapsed = ((pausedAt ?? performance.now()) - dayStartedAt) / 1000;
  if (!state.curseLifted) sandworm.updateDawn(dayElapsed, dayDuration, position, yaw);
  const shelteredTarget = followPartner
    ? Boolean(partnerVehicles?.mode || partnerOnLift || watchtower.inside(position) || garage.inside(position)
      || partnerVehicles?.garage.inside(position)
      || (planetaryBase.inside(position) && position.y < baseLocation.ground + baseLayout.height)
      || (abandonedBuilding.inside(position) && position.y < abandonedLocation.ground + 6.9))
    : sheltered;
  const contact = sandworm.update(delta, position, yaw, shelteredTarget, alienWildlife.getPreyTargets(), !followPartner);
  feedSandworm();
  return contact;
}

function updateGame(delta) {
  if (!state.running) {
    ship.rotation.z = Math.sin(clock.elapsedTime * 1.4) * 0.035;
    updateJetpack(delta);
    updateRockFragments(delta);
    return;
  }

  if (playerDeaths[0]) {
    updateNearbyScenery(delta);
    updateRockFragments(delta);
    return;
  }

  updateHealthRecovery(state, delta);
  garage.updateTruckDoor(delta);
  if (truckRide) {
    primaryTools.jetpack.release();
    updateTruckRide(delta);
    updateWorldSandworm(delta, true);
    updateNearbyScenery(delta);
    updateHud();
    return;
  }
  if(primaryRidingLift()) {
    primaryTools.jetpack.release();
    watchtower.lift.carry(ship.position);
    state.flightHeight=ship.position.y-playerGroundOffset-terrainHeight(ship.position.x,ship.position.z);
    state.flightVelocity=state.fallDistance=state.depthVelocity=state.steerVelocity=0;
    state.jetpackActive=state.laserActive=false;
    watchtowerGrounded=true;
    updateRunAnimation(delta,0,1,0);ship.rotation.set(0,state.faceYaw,0);updateHud();
    updateNearbyScenery(delta);
    return;
  }

  if (state.mouseMoveUntil > 0 && performance.now() > state.mouseMoveUntil) {
    state.mouseSteer = 0;
    state.mouseDepth = 0;
    state.mouseMoveUntil = 0;
    updateMovementInputs();
  }

  const depthVelocityStep = state.depthInput === 0 ? playerMovement.deceleration : playerMovement.acceleration;
  const steerVelocityStep = state.steer === 0 ? playerMovement.deceleration : playerMovement.acceleration;
  state.depthVelocity = THREE.MathUtils.damp(state.depthVelocity, state.depthInput, depthVelocityStep, delta);
  state.steerVelocity = THREE.MathUtils.damp(state.steerVelocity, state.steer, steerVelocityStep, delta);
  if (Math.abs(state.depthVelocity) < 0.01 && state.depthInput === 0) {
    state.depthVelocity = 0;
  }
  if (Math.abs(state.steerVelocity) < 0.01 && state.steer === 0) {
    state.steerVelocity = 0;
  }

  const movementVectorLength = Math.hypot(state.depthVelocity, state.steerVelocity);
  const movementScale = movementVectorLength > 1 ? 1 / movementVectorLength : 1;
  const movementAmount = Math.min(1, movementVectorLength);
  const movementDirection = state.depthVelocity < -0.01 ? -1 : 1;
  const sprintAmount = state.sprinting && state.depthVelocity > 0.12 ? 1 : 0;
  const isMoving = movementAmount > 0.001;
  if (isMoving) {
    state.cameraOrbitYaw = state.faceYaw;
  }
  const previousFlightHeight = state.flightHeight;
  watchtowerGrounded = !state.jetpackActive && watchtower.supports(ship.position);
  previousSpacecraftPosition.copy(ship.position);
  const shelteredFromStorm = aboardSpacecraft || primaryRidingLift() || caves.inside(ship.position) || isInsideBaseBuilding() || watchtower.inside(ship.position) || garage.inside(ship.position)
    || (abandonedBuilding.inside(ship.position) && ship.position.y < abandonedLocation.ground + 6.9);
  const tornadoActive = tornadoFlight.update(delta, state, ship.position, sandstorm.getTornadoes(),
    shelteredFromStorm || isInIceBiome(ship.position));
  if (tornadoActive && seatedBench) seatedBench = null;
  let impactVelocity = 0;
  if (!aboardSpacecraft) {
    impactVelocity = updateJetpack(delta, tornadoActive);
    updateRunAnimation(delta, movementAmount, movementDirection, sprintAmount, impactVelocity);
  } else primaryTools.jetpack.release();
  if (seatedBench) applySeatedPose();

  state.elapsed += isMoving ? delta : 0;
  state.speed = Math.min(25.5, 13.5 + state.elapsed * 0.26 + sprintAmount * 4.8);
  if (isMoving) {
    state.score += delta * (10 + state.speed * 0.65) * (1 + sprintAmount * 0.22);
  }

  const forwardX = Math.sin(state.faceYaw);
  const forwardZ = Math.cos(state.faceYaw);
  const rightX = Math.sin(state.faceYaw - Math.PI / 2);
  const rightZ = Math.cos(state.faceYaw - Math.PI / 2);
  // Use the same smooth sprint transition for controller movement and posture.
  const movementSprint = controllerUsing ? state.sprintBlend : sprintAmount;
  const forwardSpeed = playerMovement.depthSpeed * (1 + movementSprint * (playerMovement.sprintMultiplier - 1));
  const moveX = forwardX * state.depthVelocity * forwardSpeed + rightX * state.steerVelocity * playerMovement.lateralSpeed;
  const moveZ = forwardZ * state.depthVelocity * forwardSpeed + rightZ * state.steerVelocity * playerMovement.lateralSpeed;

  ship.position.x += moveX * movementScale * delta;
  ship.position.z += moveZ * movementScale * delta;
  // Resolve contact after flight movement, using the explorer's current height.
  if (!aboardSpacecraft) {
    const height = caves.constrain(ship.position, previousSpacecraftPosition, state.flightHeight);
    if (height < state.flightHeight) state.flightVelocity = Math.min(0, state.flightVelocity);
    state.flightHeight = height;
  }
  ship.position.y = caves.groundForExplorer(ship.position.x, ship.position.z, previousSpacecraftPosition) + playerGroundOffset + state.flightHeight;
  state.hurtCooldown = Math.max(0, state.hurtCooldown - delta);
  const shelteredFromWorm = aboardSpacecraft || primaryRidingLift() || caves.inside(ship.position) || isInsideBaseBuilding() || watchtower.inside(ship.position) || garage.inside(ship.position)
    || (abandonedBuilding.inside(ship.position) && ship.position.y < abandonedLocation.ground + 6.9);
  const wormContact = updateWorldSandworm(delta, shelteredFromWorm);
  if (applyWormContact(wormContact)) return;
  clearBaseApproach();
  resolveMountainCollisions();
  resolveRockCollisions();
  spaceTreasure.resolve(ship.position,state);
  if (aboardSpacecraft) ship.position.copy(spacecraft.exit);
  const unresolvedFlightHeight = state.flightHeight;
  let limitedFlight = seatedBench ? 0 : planetaryBase.resolve(ship.position, state.flightHeight, previousFlightHeight);
  limitedFlight = abandonedBuilding.resolve(ship.position, limitedFlight, previousFlightHeight, state.abandonedUnlocked >= 1);
  if (!aboardSpacecraft) limitedFlight = garage.resolve(ship.position, limitedFlight, previousSpacecraftPosition);
  limitedFlight = watchtower.resolve(ship.position,limitedFlight,previousFlightHeight,previousSpacecraftPosition);
  if (!aboardSpacecraft) limitedFlight = spacecraft.resolve(ship.position, limitedFlight, previousSpacecraftPosition);
  if (!aboardSpacecraft && isSplitScreenActive() && partnerVehicles) {
    limitedFlight = partnerVehicles.garage.resolve(ship.position, limitedFlight, previousSpacecraftPosition);
    limitedFlight = partnerVehicles.spacecraft.resolve(ship.position, limitedFlight, previousSpacecraftPosition);
  }
  if (limitedFlight < state.flightHeight) state.flightVelocity = Math.min(0, state.flightVelocity);
  else if (limitedFlight > state.flightHeight) state.flightVelocity = Math.max(0, state.flightVelocity);
  state.flightHeight = limitedFlight;
  const tornadoImpact = tornadoFlight.isSlamming() && (state.flightHeight <= 0 || state.flightVelocity >= 0);
  if (tornadoImpact) {
    tornadoFlight.land(state, () => {
      state.healthRecoveryDelay = HEALTH_RECOVERY_DELAY;
      audio.play('hurt'); audio.play('groundImpact');
      state.hurtFlash = 0.85;
      document.querySelector('#app').style.setProperty('--hurt-opacity', state.hurtFlash);
      updateHud();
    });
    if (state.health === 0) {
      gameOver('Der Sandtornado hat dich zu Boden geschleudert.');
      return;
    }
  }
  const landed = impactVelocity < 0 && (state.flightHeight <= 0 || limitedFlight > unresolvedFlightHeight);
  if (aboardSpacecraft || seatedBench) state.fallDistance = 0;
  else if (applyFallDamage(state, previousFlightHeight, state.flightHeight, impactVelocity, landed, tornadoImpact)) {
    audio.play('hurt'); audio.play('groundImpact');
    state.hurtFlash = 0.55;
    document.querySelector('#app').style.setProperty('--hurt-opacity', state.hurtFlash);
    updateHud();
    if (state.health === 0) {
      gameOver('Du wurdest beim Sturz tödlich verletzt.');
      return;
    }
  }
  const groundedMovement = state.flightHeight <= 0.02 || watchtowerGrounded ? movementAmount : 0;
  const leftStep = sampleAstronautStep(state.runCycle, groundedMovement, state.sprintBlend);
  const rightStep = sampleAstronautStep(state.runCycle + Math.PI, groundedMovement, state.sprintBlend);
  const runningFloat = Math.min(leftStep.lift, rightStep.lift) * THREE.MathUtils.lerp(0.18, 0.35, state.sprintBlend);
  const jogBlend = THREE.MathUtils.smoothstep(groundedMovement, 0.15, 0.7) * (1 - state.sprintBlend);
  const contactWave = Math.cos(state.runCycle * 2 - leftStep.stance * Math.PI * 2);
  // Lowest at mid-stance, highest during the short airborne interval.
  const stepBob = THREE.MathUtils.lerp((1 - Math.cos(state.runCycle * 2)) * 0.012,
    (1 - contactWave) * 0.018, jogBlend) * groundedMovement + runningFloat;
  const weightSettle = THREE.MathUtils.lerp(Math.max(0, -Math.cos(state.runCycle * 2)) * 0.026,
    Math.max(0, contactWave) * 0.022, jogBlend) * groundedMovement;
  const gaitSway = Math.sin(state.runCycle) * groundedMovement * 0.04;
  ship.position.y = caves.groundForExplorer(ship.position.x, ship.position.z, previousSpacecraftPosition) + playerGroundOffset + state.flightHeight + stepBob - weightSettle;
  ship.rotation.y = state.faceYaw;
  applyAstronautLean(weightSettle, gaitSway);
  if (seatedBench) {
    ship.position.copy(seatedBench.seat);
    ship.rotation.set(0, seatedBench.yaw, 0);
  }
  if (aboardSpacecraft) {
    ship.position.copy(spacecraft.exit);
    ship.position.y += spacecraft.flight.altitude;
    ship.rotation.set(0, 0, 0);
  }
  if ((state.flightHeight <= 0.08 || watchtowerGrounded) && state.flightVelocity <= 0.4 && !seatedBench && !aboardSpacecraft) {
    emitStepEffects(movementAmount);
  }

  updateNearbyScenery(delta);
  updateHud();
}

function updateNearbyScenery(delta) {
  updateTerrainAroundPlayer(1);
  copperMines.update(ship.position, partnerWorldPosition());
  iceCrystals.update(ship.position, partnerWorldPosition());

  updateDust(delta);
  updateFootEffects(delta);
  updateRockFragments(delta);

  for (const tuft of grassTufts) {
    recycleGroundObjectAroundPlayer(tuft, grassPlacement.height, grassPlacement.streamRange);
  }

  for (const hill of hills) {
    recycleGroundObjectAroundPlayer(hill, 0.025, 164);
  }

  for (const mountain of mountains) {
    recycleGroundObjectAroundPlayer(mountain, 0.02, 1040);
  }

  for (const rock of rocks) {
    if (!rock.userData.isBlueCrystal) recycleGroundObjectAroundPlayer(rock, stonePlacement.height, stonePlacement.streamRange);
  }
  updateBlueCrystalGroups(blueCrystalGroups, ship.position);
}

function updateBlueCrystalGroups(groups, position) {
  for (const cluster of groups) {
    const distance = Math.max(Math.abs(cluster.x - position.x), Math.abs(cluster.z - position.z));
    if (!cluster.placed || distance > 152 || cluster.members.every(crystal => crystal.userData.depleted)) {
      const entering = cluster.placed && distance < 304;
      placeBlueCrystalGroup(cluster, position, entering ? 152 : 146, 32, entering);
    }
  }
}

function updateCameraDrawDistance() {
  updateBuildingVisibility(camera.position, isSplitScreenActive() ? splitScreenPartner.camera.position : undefined);
  alienWildlife.updateDetail(camera.position);
  const far=cameraDrawDistance(camera.position.y-terrainHeight(camera.position.x,camera.position.z));
  if (camera.far!==far) { camera.far=far; camera.updateProjectionMatrix(); }
}

function isSplitScreenActive() {
  return splitScreenEnabled && state.running;
}

function partnerWorldPosition() {
  return isSplitScreenActive() ? splitScreenPartner.avatar.position : undefined;
}

function placePartnerRock(rock, position) {
  if (rock.userData.isCrystal) {
    const offset = scatterOffset(56, true);
    moveGroundObject(rock, stonePlacement.height, position.x + offset.x, position.z + offset.z);
  } else {
    placeGroundObjectAroundPlayer(rock, stonePlacement.height, stonePlacement.spawnRange, stonePlacement.minimumDistance, position);
  }
}

function createPartnerRocks(position) {
  for (const original of rocks) {
    if (original.userData.isBlueCrystal) continue;
    const rock = original.clone();
    rock.userData.partnerScenery = true;
    placePartnerRock(rock, position);
    world.add(rock);
    partnerRocks.push(rock);
  }
  for (const cluster of blueCrystalGroups) {
    const members = cluster.members.map(original => {
      const crystal = original.clone();
      crystal.visible = false;
      crystal.userData.depleted = false;
      world.add(crystal);
      partnerRocks.push(crystal);
      return crystal;
    });
    partnerBlueCrystalGroups.push({ x: 0, z: 0, placed: false, members });
  }
}

function updatePartnerRocks() {
  const position = partnerWorldPosition();
  if (!position || Math.hypot(position.x - ship.position.x, position.z - ship.position.z) <= 150) {
    for (const rock of partnerRocks) rock.visible = false;
    return;
  }
  if (!partnerRocks.length) createPartnerRocks(position);
  for (const rock of partnerRocks) {
    if (rock.userData.isBlueCrystal) continue;
    rock.visible = true;
    if (rock.userData.isCrystal) {
      if (Math.max(Math.abs(rock.position.x - position.x), Math.abs(rock.position.z - position.z)) > stonePlacement.streamRange) placePartnerRock(rock, position);
    } else recycleGroundObjectAroundPlayer(rock, stonePlacement.height, stonePlacement.streamRange, position);
  }
  updateBlueCrystalGroups(partnerBlueCrystalGroups, position);
  for (const cluster of partnerBlueCrystalGroups) {
    for (const crystal of cluster.members) crystal.visible = cluster.placed && !crystal.userData.depleted;
  }
}

function updatePartnerGrass() {
  const position = partnerWorldPosition();
  const { height, spawnRange, minimumDistance, streamRange, fadeStart } = grassPlacement;
  partnerGrass.visible = Boolean(position && Math.max(Math.abs(position.x - ship.position.x), Math.abs(position.z - ship.position.z)) > spawnRange - fadeStart);
  if (!partnerGrass.visible) return;

  if (!partnerGrass.children.length) {
    for (const original of grassTufts) {
      const tuft = original.clone();
      tuft.customDepthMaterial = original.customDepthMaterial;
      placeGroundObjectAroundPlayer(tuft, height, spawnRange, minimumDistance, position);
      partnerGrass.add(tuft);
    }
  }
  for (const tuft of partnerGrass.children) {
    recycleGroundObjectAroundPlayer(tuft, height, streamRange, position);
    const primaryDistance = Math.max(Math.abs(tuft.position.x - ship.position.x), Math.abs(tuft.position.z - ship.position.z));
    tuft.visible = tuft.userData.grassGrows && primaryDistance > streamRange;
  }
}

function primaryViewWidth() {
  return isSplitScreenActive() ? Math.floor(innerWidth / 2) : innerWidth;
}

function updateViewAspects() {
  camera.aspect = primaryViewWidth() / innerHeight;
  camera.updateProjectionMatrix();
  const partnerCamera = splitScreenPartner.camera;
  partnerCamera.aspect = (innerWidth - Math.floor(innerWidth / 2)) / innerHeight;
  partnerCamera.updateProjectionMatrix();
}

function syncSplitScreenLayout() {
  const active = isSplitScreenActive();
  singleControllerSetting.hidden = !active;
  updatePartnerVehiclePresence(active);
  document.querySelector('#app').classList.toggle('is-split-screen', active);
  splitScreenOverlay.hidden = !active;
  splitScreenPartner.avatar.visible = active && !partnerVehicles?.mode;
  rayTracingToggle.disabled = active || !sceneRayTracing.supported;
  if (!active) {
    for (const { dialog, partner } of inventoryWindows) {
      if (partner || dialog.dataset.side) dialog.close();
    }
    for (const { buy, sell } of tradingWindows) {
      if (sell.dataset.side) sell.close();
      if (buy.dataset.side) buy.close();
    }
    if (partnerOnLift && watchtower.lift.isRiding()) {
      watchtower.lift.restore({ ...watchtower.lift.snapshot(), riding: false });
    }
    partnerOnLift = false;
    partnerSeatedBench = null;
    splitScreenPartner.stop();
    partnerAudio?.silence();
    partnerRockProgress.rock = null;
    partnerRockProgress.element.hidden = true;
    partnerCrosshair.hidden = true;
    partnerVehicleHint.hidden = true;
  }
  updateViewAspects();
  updateTerrainAroundPlayer();
  updatePartnerRocks();
  updatePartnerGrass();
}

function setSplitScreen(enabled, saved, savedY) {
  splitScreenEnabled = splitScreenToggle.checked = enabled;
  for (const code of partnerKeys) activeKeys.delete(code.toLowerCase());
  if (!enabled && partnerVehicles?.mode) {
    const position = snapshotPartnerPosition();
    const parked = partnerVehicles.snapshot();
    partnerVehicles.restore(parked);
    splitScreenPartner.reset(ship.position, state.faceYaw, position);
  }
  if (enabled) {
    partnerLight ??= createExplorerLight();
    partnerAudio ??= createGameAudio({ explorerOnly: true });
    partnerAudio.setMuted(!soundToggle.checked);
    partnerAudio.unlock();
    splitScreenPartner.reset(ship.position, state.faceYaw, saved, savedY);
    partnerPose.motion = createAstronautMotion();
  }
  syncSplitScreenLayout();
  updateMovementInputs();
}

function updatePartnerVehiclePresence(active) {
  if (active && !partnerVehicles) {
    partnerVehicles = createPartnerVehicles(scene, terrainHeight, footprintGroundHeight);
    partnerTruckLaser = createTruckMiningLaser(scene, partnerVehicles.garage.truck);
    syncPartnerVehicleProgress();
  }
  if (!partnerVehicles) return;
  partnerVehicles.setActive(active);
  if (!active) partnerTruckLaser.stop(true);
  for (const object of [partnerVehicles.garage.group, partnerVehicles.garage.truck]) {
    const index = buildingAndTruck.indexOf(object);
    if (active && index === -1) buildingAndTruck.push(object);
    if (!active && index !== -1) buildingAndTruck.splice(index, 1);
  }
}

function syncPartnerVehicleProgress() {
  if (!partnerVehicles) return;
  partnerVehicles.garage.setLocked(!state.archiveRead);
  partnerVehicles.garage.showTruckRepair(true, state.truckRepaired === 1);
  if (partnerVehicles.spacecraft.isDamaged() === Boolean(partnerVitals.spacecraftRepaired)) {
    partnerVehicles.spacecraft.setDamaged(!partnerVitals.spacecraftRepaired);
  }
}

function snapshotPartnerPosition() {
  if (playerDeaths[1]) {
    const position = respawnPosition(1);
    return [position.x, position.z, Math.PI, 0];
  }
  if (partnerSeatedBench) return [partnerSeatedBench.stand.x, partnerSeatedBench.stand.z, partnerSeatedBench.yaw, 0];
  if (!partnerVehicles?.mode) return splitScreenPartner.snapshot();
  const truck = partnerVehicles.mode === 'truck';
  const exit = truck ? partnerVehicles.garage.entryPath[0] : partnerVehicles.spacecraft.exit;
  return [exit.x, exit.z, truck ? partnerVehicles.drive.state.yaw : partnerVehicles.spacecraft.flight.yaw, 0];
}

function leavePartnerVehicle(position, heading) {
  splitScreenPartner.reset(ship.position, state.faceYaw, [position.x, position.z, heading, 0]);
  splitScreenPartner.avatar.visible = true;
  partnerTruckLaser?.stop(true);
  partnerAudio?.setCockpit(false);
}

function updateTruckMiningLaser(laser, view, firing, delta, effectsAudio, progress, items) {
  const findHit = (origin, direction, distance, ignore) => findWeaponSurfaceHit(origin, direction, distance, ignore, items);
  laser.update(delta, view, firing, findHit, (hit, amount, impact) => {
    if (applyPlayerLaserHit(hit, true)) return;
    if (hit.worm) sandworm.hitLaser(hit.object, 'beam');
    else if (impact) emitRockImpact(hit, effectsAudio);
    if (hit.rock) damageRock(hit.rock, amount, effectsAudio, progress, items);
  });
}

function updatePartnerVehicle(delta) {
  const vehicles = partnerVehicles;
  if (!vehicles) return false;
  const occupied = vehicles.mode;
  const exit = vehicles.update(delta, splitScreenPartner.keys, partnerPad,
    pose => truckDriveBlocked(pose, vehicles.garage.truck),
    pose => {
      for (const rock of truckRockContacts(pose)) {
        if (rock.userData.isCrystal) continue;
        const { min, max } = truckRockBounds.setFromObject(rock);
        if (max.y >= pose.y - 0.45 && min.y < pose.y + 6.1) shatterRock(rock, rock.position, partnerAudio);
      }
    });
  if (exit) leavePartnerVehicle(exit, vehicles.spacecraft.flight.yaw);
  if (!occupied || !vehicles.mode) return false;
  const { avatar, camera: view } = splitScreenPartner;
  const truck = vehicles.mode === 'truck';
  if (truck) {
    const keys = splitScreenPartner.keys;
    const keyboardLookX = Number(keys.has('KeyM')) - Number(keys.has('KeyN'));
    const keyboardLookY = Number(keys.has('KeyK')) - Number(keys.has('KeyI'));
    const looking = partnerPad?.buttons[4];
    const x = partnerPad?.lookX ?? 0;
    const y = partnerPad?.lookY ?? 0;
    moveTruckLook(vehicles.truckView,
      (keyboardLookX + (looking ? x : 0)) * delta * controllerLookPixelsPerSecond.x,
      (keyboardLookY + (looking ? y : 0)) * delta * controllerLookPixelsPerSecond.y);
    if (!looking) partnerTruckLaser.moveAim(x, y, delta);
  }
  vehicles.follow(avatar, view, () => preventCameraWallClipping([...buildings, vehicles.garage.group], view, avatar.position));
  avatar.visible = truck && vehicles.truckView.thirdPerson;
  partnerAudio?.setCockpit(truck ? !vehicles.truckView.thirdPerson && vehicles.garage.isTruckDoorClosed()
    : !vehicles.spacecraftThirdPerson && vehicles.spacecraft.isCanopyClosed());
  if (truck) {
    const firing = vehicles.garage.isTruckDoorClosed() && (partnerPad?.buttons[7] || splitScreenPartner.keys.has('Enter'));
    updateTruckMiningLaser(partnerTruckLaser, view, firing, delta, partnerAudio, partnerRockProgress, partnerVitals);
  } else {
    partnerTruckLaser.stop();
    if (!vehicles.exitRequested && (partnerPad?.buttons[7] || splitScreenPartner.keys.has('Enter')) && partnerSpacecraftShotCooldown <= 0) {
      emitSpacecraftShots(vehicles.spacecraft, partnerAudio, true);
      partnerSpacecraftShotCooldown = spacecraftShotInterval;
    }
  }
  const far = cameraDrawDistance(view.position.y - terrainHeight(view.position.x, view.position.z));
  if (view.far !== far) {
    view.far = far;
    view.updateProjectionMatrix();
  }
  partnerAudio?.update({
    playing: true, indoors: truck, jetpack: 0, beam: truck && partnerTruckLaser.isFiring(), moving: false, shake: 0, wormDistance: 0,
    wormPresent: false, truckSpeed: truck ? vehicles.drive.state.speed : null,
    listenerPosition: view.position, listenerRight: { x: view.matrixWorld.elements[0], z: view.matrixWorld.elements[2] },
  });
  return true;
}

function resolvePartnerMovement(position, previous, flightHeight, previousFlightHeight) {
  resolveRockCollisions(position, flightHeight, previous);
  let height = planetaryBase.resolve(position, flightHeight, previousFlightHeight);
  height = abandonedBuilding.resolve(position, height, previousFlightHeight, state.abandonedUnlocked >= 1);
  height = garage.resolve(position, height, previous);
  height = watchtower.resolve(position, height, previousFlightHeight, previous);
  height = spacecraft.resolve(position, height, previous);
  if (isSplitScreenActive() && partnerVehicles) {
    height = partnerVehicles.garage.resolve(position, height, previous);
    height = partnerVehicles.spacecraft.resolve(position, height, previous);
  }
  return caves.constrain(position, previous, height);
}

function applyWormContact(contact) {
  if (contact === 'mouth') {
    state.health = 0;
    gameOver('Der Sandwurm hat dich mit seinem Maul erwischt.');
    return true;
  }
  if (contact !== 'body' || state.hurtCooldown > 0) return false;
  audio.play('hurt');
  damageHealth(state, 50);
  state.hurtCooldown = 1.2;
  state.hurtFlash = 0.65;
  if (state.health > 0) return false;
  gameOver('Du wurdest vom Sandwurm tödlich verletzt.');
  return true;
}

function primaryRidingLift() {
  return watchtower.lift.isRiding() && !partnerOnLift;
}

function togglePartnerView() {
  if (partnerVehicles?.mode === 'truck') partnerVehicles.truckView.thirdPerson = !partnerVehicles.truckView.thirdPerson;
  else if (partnerVehicles?.mode === 'spacecraft') partnerVehicles.toggleSpacecraftView();
  else splitScreenPartner.setFirstPerson(!splitScreenPartner.firstPerson);
}

function togglePartnerWeapon() {
  partnerTools.laser.release();
  partnerWeaponMode = partnerWeaponMode === 'beam' ? 'shots' : 'beam';
  partnerAudio?.play('ui');
}

function updateSplitScreenPartner(delta) {
  if (!isSplitScreenActive()) return;
  updatePartnerRocks();
  updatePartnerGrass();
  if (playerDeaths[1]) {
    partnerTradeHint.hidden = partnerVehicleHint.hidden = true;
    splitScreenPartner.stop();
    return;
  }
  const vehicle = partnerVehicles?.mode;
  partnerVehicleHint.hidden = !vehicle || Boolean(playerPanel(true) || globalDialog());
  if (!partnerVehicleHint.hidden && partnerVehicleHint.dataset.mode !== vehicle) {
    partnerVehicleHint.dataset.mode = vehicle;
    partnerVehicleHint.textContent = vehicle === 'truck'
      ? '↑/↓ oder linker Stick · Gas und Rückwärts · ←/→ oder linker Stick · Lenken · Rechter Stick · Zielen · LB/L1 halten · Umsehen · J/R3 · Ansicht · Enter oder RT/R2 · Laser · A/✕ · Bremse'
      : '↑/↓ oder linker Stick · Abheben und landen · ←/→ und I/K oder rechter Stick · Lenken · J/R3 · Ansicht · Enter oder RT/R2 · Laser · Rechte Umschalttaste oder A/✕ · Bremse';
  }
  if (playerPanel(true) || globalDialog()) {
    partnerTools.jetpack.release();
    partnerTools.laser.release();
    partnerTradeHint.hidden = true;
    partnerTruckLaser?.stop();
    splitScreenPartner.stop();
    partnerAudio?.silence();
    return;
  }
  if (partnerPad?.pressed[3]) {
    openInventory(true);
    return;
  }
  const interaction = getPartnerInteraction();
  partnerTradeHint.hidden = !interaction;
  if (interaction && partnerTradeHint.dataset.label !== interaction.label) {
    partnerTradeHint.dataset.label = interaction.label;
    partnerTradeHint.textContent = interaction.activate ? `L / X/□ · ${interaction.label}` : interaction.label;
    partnerTradeHint.disabled = !interaction.activate;
  }
  if (interaction?.activate && partnerPad?.pressed[2]) {
    interaction.activate();
    return;
  }
  if (partnerPad?.pressed[8] || partnerPad?.pressed[11]) togglePartnerView();
  if (partnerPad?.pressed[4] && vehicle !== 'truck') scanSurroundings(true);
  if (partnerPad?.pressed[5] && !vehicle) togglePartnerWeapon();
  partnerSpacecraftShotCooldown = Math.max(0, partnerSpacecraftShotCooldown - delta);
  if (updatePartnerVehicle(delta)) {
    partnerTools.jetpack.release();
    partnerTools.laser.release();
    return;
  }
  updateHealthRecovery(partnerVitals, delta);
  partnerVitals.hurtCooldown = Math.max(0, partnerVitals.hurtCooldown - delta);
  if (partnerOnLift && !watchtower.lift.isRiding()) {
    splitScreenPartner.followLift(watchtower.lift.carry);
    partnerOnLift = false;
  }
  let movement;
  const { camera: view, avatar } = splitScreenPartner;
  const { position } = avatar;
  const indoors = isInsideBaseBuilding(position) || watchtower.inside(position) || garage.inside(position)
    || partnerVehicles?.garage.inside(position);
  const sheltered = partnerOnLift || indoors || caves.inside(position)
    || (abandonedBuilding.inside(position) && position.y < abandonedLocation.ground + 6.9);
  if (partnerOnLift || partnerSeatedBench) {
    partnerTools.jetpack.release();
    if (partnerOnLift) splitScreenPartner.followLift(watchtower.lift.carry);
    else splitScreenPartner.followLift(position => position.copy(partnerSeatedBench.seat));
    movement = { amount: 0, direction: 1, sprinting: false, firing: false, impactVelocity: 0,
      landed: false, priorHeight: splitScreenPartner.motionState.flightHeight };
  } else {
    movement = splitScreenPartner.update(delta, playerMovement, partnerVitals.jetpackLevel, partnerPad,
      actor => partnerTornadoFlight.update(delta, actor, position, sandstorm.getTornadoes(), sheltered || isInIceBiome(position)),
      requested => partnerTools.jetpack.hold(requested && !playerGraves.holdsEquipment(1)));
  }
  const wormContact = sandworm.contactWithExplorer(position, sheltered);
  if (wormContact === 'mouth' || (wormContact === 'body' && partnerVitals.hurtCooldown === 0)) {
    damageHealth(partnerVitals, wormContact === 'mouth' ? 100 : 50);
    partnerVitals.hurtCooldown = 1.2;
    partnerAudio?.play('hurt');
  }
  const tornadoImpact = partnerTornadoFlight.isSlamming() && movement.landed;
  if (tornadoImpact) partnerTornadoFlight.land(partnerVitals, () => {
    partnerVitals.healthRecoveryDelay = HEALTH_RECOVERY_DELAY;
    partnerAudio?.play('hurt');
    partnerAudio?.play('groundImpact');
  });
  if (applyFallDamage(partnerVitals, movement.priorHeight, splitScreenPartner.motionState.flightHeight,
    movement.impactVelocity, movement.landed, tornadoImpact)) {
    partnerAudio?.play('hurt');
    partnerAudio?.play('groundImpact');
  }
  if (partnerVitals.health <= 0) {
    beginPlayerDeath(1);
    return;
  }
  updatePartnerHud();
  const { state: partnerState, motion } = partnerPose;
  const canFire = movement.firing && !movement.sprinting && !indoors && !playerGraves.holdsEquipment(1);
  const beamActive = partnerTools.laser.hold(canFire && partnerWeaponMode === 'beam');
  const firing = beamActive || (canFire && partnerWeaponMode === 'shots');
  partnerPose.watchtowerGrounded = watchtower.supports(position);
  partnerPose.sampleTerrain = !sheltered;
  partnerPose.aimingLaser = firing;
  updateAstronautPose(delta, movement.amount, movement.direction, Number(movement.sprinting), movement.impactVelocity, partnerPose);
  if (partnerSeatedBench) applySeatedPose(partnerPose.upperBody, partnerPose.limbRig);
  applyAstronautLean(0, 0, partnerState, avatar, motion);
  animateJetpackExhaust(delta, partnerState, partnerFlames, partnerNozzles);
  const nearbyBuildings = buildingAndTruck.filter(building => building.position.distanceToSquared(position) < 48 ** 2);
  preventCameraWallClipping(nearbyBuildings, view, position);
  view.updateMatrixWorld(true);
  const far = cameraDrawDistance(view.position.y - terrainHeight(view.position.x, view.position.z));
  if (view.far !== far) {
    view.far = far;
    view.updateProjectionMatrix();
  }
  partnerAudio?.update({
    playing: true, indoors: sheltered, jetpack: partnerState.jetpackBurn, beam: beamActive,
    moving: movement.amount > 0.16 && (partnerState.flightHeight <= 0.03 || partnerPose.watchtowerGrounded),
    sprinting: movement.sprinting, shake: 0, wormDistance: 0, wormPresent: false,
    listenerPosition: view.position, listenerRight: { x: view.matrixWorld.elements[0], z: view.matrixWorld.elements[2] },
  });
  if (movement.landed && movement.impactVelocity < -1) {
    partnerAudio?.play(sheltered ? 'metalStep' : 'step', 1.5);
  }
  partnerImpactCooldown -= delta;
  const findHit = (origin, direction, distance) => findWeaponSurfaceHit(origin, direction, distance, null, partnerVitals);
  splitScreenPartner.fire(delta, firing, findHit, (hit, amount) => {
    if (applyPlayerLaserHit(hit, true)) return;
    if (hit.worm) sandworm.hitLaser(hit.object, 'beam');
    else if (partnerImpactCooldown <= 0) {
      emitRockImpact(hit, partnerAudio);
      partnerImpactCooldown = 0.065;
    }
    if (hit.rock) damageRock(hit.rock, amount, partnerAudio, partnerRockProgress, partnerVitals);
  }, partnerWeaponMode === 'shots' ? emitPartnerLaserShot : null);
}

function resize() {
  const { innerWidth, innerHeight } = window;
  renderer.setSize(innerWidth, innerHeight, false);
  updateViewAspects();
  setDefaultCameraPerspective();
}

function updateFirstPersonCrosshair() {
  const modal = globalDialog();
  firstPersonCrosshair.hidden = !state.running || Boolean(playerPanel() || modal);
  partnerCrosshair.hidden = !isSplitScreenActive() || Boolean(playerPanel(true) || modal);
  if (playerDeaths[0] || playerGraves.holdsEquipment(0) && !truckRide && !aboardSpacecraft) firstPersonCrosshair.hidden = true;
  if (playerDeaths[1] || playerGraves.holdsEquipment(1) && !partnerVehicles?.mode) partnerCrosshair.hidden = true;
  const width = primaryViewWidth();
  const primaryAim = truckRide?.phase === 'seated' ? primaryTruckLaser.aim : null;
  const partnerAim = partnerVehicles?.mode === 'truck' ? partnerTruckLaser.aim : null;
  firstPersonCrosshair.style.left = `${(1 + (primaryAim?.x ?? 0)) * width / 2}px`;
  firstPersonCrosshair.style.top = `${(1 - (primaryAim?.y ?? 0)) * innerHeight / 2}px`;
  partnerCrosshair.style.left = `${width + (1 + (partnerAim?.x ?? 0)) * (innerWidth - width) / 2}px`;
  partnerCrosshair.style.top = `${(1 - (partnerAim?.y ?? 0)) * innerHeight / 2}px`;
}

const compass = document.querySelector('#compass');
const partnerCompass = compass.cloneNode(true);
partnerCompass.id = 'partner-compass';
for (const element of partnerCompass.querySelectorAll('[id]')) element.id = `partner-${element.id}`;
compass.after(partnerCompass);

function createCompassView(root, prefix = '') {
  const select = id => root.querySelector(`#${prefix}${id}`);
  const tape = select('compass-tape');
  return {
    root, heading: select('compass-heading'), base: select('base-compass-marker'),
    ruin: select('abandoned-compass-marker'), tower: select('watchtower-compass-marker'),
    treasure: select('treasure-compass-marker'),
    ticks: Array.from({ length: 13 }, () => tape.appendChild(document.createElement('span'))),
  };
}

const primaryCompassView = createCompassView(compass);
const partnerCompassView = createCompassView(partnerCompass, 'partner-');

function updateCompass() {
  compass.hidden = !state.running;
  partnerCompass.hidden = !isSplitScreenActive();
  if (!state.running) return;
  const yaw = truckRide ? truckDrive.state.yaw + (truckRide.thirdPerson ? 0 : truckRide.lookYaw)
    : aboardSpacecraft ? spacecraft.flight.yaw + (spacecraft.isLanded() ? state.cameraOrbitYaw : 0)
    : !seatedBench && (state.firstPerson || !isPlayerStandingStill()) ? state.faceYaw : state.cameraOrbitYaw;
  renderCompass(primaryCompassView, ship.position, yaw, state);
  if (!partnerCompass.hidden) {
    const { position, rotation } = splitScreenPartner.avatar;
    const vehicle = partnerVehicles?.mode;
    const truckView = partnerVehicles?.truckView;
    const lookYaw = vehicle === 'truck' && !truckView.thirdPerson ? truckView.lookYaw
      : vehicle === 'spacecraft' ? partnerVehicles.cockpitYaw : 0;
    renderCompass(partnerCompassView, position, rotation.y + lookYaw, partnerVitals);
  }
}

function renderCompass(view, position, yaw, items) {
  const heading = ((180 - THREE.MathUtils.radToDeg(yaw)) % 360 + 360) % 360;
  const directions = document.documentElement.lang === 'en'
    ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    : ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const label = `${directions[Math.round(heading / 45) % 8]} · ${Math.round(heading) % 360}°`;
  if (view.heading.textContent !== label) view.heading.textContent = label;
  const dx = baseLocation.x - position.x;
  const dz = baseLocation.z - position.z;
  const bearing = (THREE.MathUtils.radToDeg(Math.atan2(dx, -dz)) + 360) % 360;
  const offset = ((bearing - heading + 540) % 360) - 180;
  const marker = view.base;
  marker.style.left = `${50 + THREE.MathUtils.clamp(offset * 0.65, -34, 34)}%`;
  const markerText = `${offset < -53 ? '‹ ' : ''}⌂ ${Math.round(Math.hypot(dx, dz))} m${offset > 53 ? ' ›' : ''}`;
  if (marker.textContent !== markerText) marker.textContent = markerText;
  const ruinX = abandonedLocation.x - position.x;
  const ruinZ = abandonedLocation.z - position.z;
  const ruinBearing = (THREE.MathUtils.radToDeg(Math.atan2(ruinX, -ruinZ)) + 360) % 360;
  const ruinOffset = ((ruinBearing - heading + 540) % 360) - 180;
  const ruinMarker = view.ruin;
  ruinMarker.style.left = `${50 + THREE.MathUtils.clamp(ruinOffset * 0.65, -34, 34)}%`;
  const ruinText = `${ruinOffset < -53 ? '‹ ' : ''}☠ ${Math.round(Math.hypot(ruinX, ruinZ))} m${ruinOffset > 53 ? ' ›' : ''}`;
  if (ruinMarker.textContent !== ruinText) ruinMarker.textContent = ruinText;
  const towerX=watchtowerLocation.x-position.x,towerZ=watchtowerLocation.z-position.z;
  const towerBearing=(THREE.MathUtils.radToDeg(Math.atan2(towerX,-towerZ))+360)%360;
  const towerOffset=((towerBearing-heading+540)%360)-180;
  const towerMarker=view.tower;
  towerMarker.style.left=`${50+THREE.MathUtils.clamp(towerOffset*0.65,-34,34)}%`;
  const towerText=`${towerOffset < -53 ? '‹ ' : ''}♜ ${Math.round(Math.hypot(towerX,towerZ))} m${towerOffset > 53 ? ' ›' : ''}`;
  if(towerMarker.textContent!==towerText)towerMarker.textContent=towerText;
  const treasureMarker=view.treasure;
  treasureMarker.hidden = !canRecoverLandingStrut(state, items);
  if(!treasureMarker.hidden) {
    const tx=treasureLocation.x-position.x,tz=treasureLocation.z-position.z;
    const bearing=(THREE.MathUtils.radToDeg(Math.atan2(tx,-tz))+360)%360;
    const offset=((bearing-heading+540)%360)-180;
    treasureMarker.style.left=`${50+THREE.MathUtils.clamp(offset*0.65,-24,24)}%`;
    treasureMarker.textContent=`${offset < -53 ? '‹ ' : ''}◇ ${document.documentElement.lang==='en'?'Treasure':'Schatz'} · ${Math.round(Math.hypot(tx,tz))} m${offset > 53 ? ' ›' : ''}`;
  }
  const base = Math.floor(heading / 15) * 15;
  view.ticks.forEach((tick, index) => {
    const angle = base + (index - 6) * 15;
    const normalized = (angle % 360 + 360) % 360;
    const text = normalized % 45 === 0 ? directions[normalized / 45] : '│';
    if (tick.textContent !== text) tick.textContent = text;
    tick.style.transform = `translateX(${(angle - heading) * 2.4}px) translateX(-50%)`;
    tick.classList.toggle('cardinal', normalized % 90 === 0);
  });
}

const nameProjection = new THREE.Vector3();
const primaryNameTag = document.querySelector('#primary-name-tag');
const partnerNameTag = document.querySelector('#partner-name-tag');

function updatePlayerNameTags() {
  const width = primaryViewWidth();
  const available = isSplitScreenActive() && !globalDialog();
  const views = [
    [primaryNameTag, ship, splitScreenPartner.camera, width, innerWidth - width, !truckRide && !aboardSpacecraft],
    [partnerNameTag, splitScreenPartner.avatar, camera, 0, width, true],
  ];
  for (const [tag, player, view, offset, viewWidth, visible] of views) {
    tag.hidden = !available || !visible || Boolean(playerPanel(view === splitScreenPartner.camera));
    if (tag.hidden) continue;
    nameProjection.copy(player.position).y += 1.65;
    view.updateMatrixWorld(true);
    nameProjection.project(view);
    tag.hidden = Math.abs(nameProjection.x) > 0.96 || Math.abs(nameProjection.y) > 0.95 || Math.abs(nameProjection.z) > 1;
    if (tag.hidden) continue;
    tag.style.left = `${offset + (nameProjection.x + 1) * viewWidth / 2}px`;
    tag.style.top = `${(1 - nameProjection.y) * innerHeight / 2}px`;
  }
}

function updateGraveLabels() {
  const width = primaryViewWidth();
  playerGraves.updateLabels([
    state.running && { camera, position: ship.position, offset: 0, width },
    isSplitScreenActive() && { camera: splitScreenPartner.camera, position: splitScreenPartner.avatar.position,
      offset: width, width: innerWidth - width },
  ], playerNames, innerHeight);
}

const benchMarkers = planetaryBase.benches.map(() => {
  const marker = document.createElement('div');
  marker.className = 'bench-interaction'; marker.textContent = 'F'; marker.hidden = true;
  marker.setAttribute('aria-hidden', 'true'); document.querySelector('#app').append(marker);
  return marker;
});
const benchProjection = new THREE.Vector3();
const scanner = createScanner(scene, document.querySelector('#app'), terrainHeight);
const partnerScanner = createScanner(scene, document.querySelector('#app'), terrainHeight, 'partner-scan-status');

function scanSurroundings(partner = false) {
  if (playerDeaths[Number(partner)] || playerGraves.holdsEquipment(Number(partner))) return;
  const position = partner ? splitScreenPartner.avatar.position : ship.position;
  const equipment = partner ? partnerVitals : state;
  const playerScanner = partner ? partnerScanner : scanner;
  const candidates = miningTargets().map(object => ({ object,
    kind: object.userData.iceId ? 'ice-crystal' : object.userData.isBlueCrystal ? 'blue-crystal' : object.userData.isCrystal ? 'crystal' : 'stone',
    title: object.userData.iceId ? 'Eiskristall' : object.userData.goldId ? 'Goldader' : object.userData.copperId ? 'Kupfermine'
      : object.userData.isBlueCrystal ? 'Blauer Kristall' : object.userData.isCrystal ? 'Kristall' : 'Stein' }));
  candidates.push({ object: abandonedBuilding.group, kind: 'base', title: 'Verlassenes Gebäude' });
  candidates.push({ object: garage.group, kind: 'base', title: 'Garage' });
  candidates.push({ object: garage.truck, kind: 'base', title: 'Space-Truck' });
  candidates.push({ object: planetaryBase.group, kind: 'base', title: 'Planetarische Basis' });
  candidates.push({ object: watchtower.group, kind: 'base', title: 'Weltraum-Wachturm' });
  candidates.push({ object: spacecraft.group, kind: 'base', title: 'Raumschiff · Kestrel 09' });
  if (isSplitScreenActive() && partnerVehicles) {
    candidates.push({ object: partnerVehicles.garage.group, kind: 'base', title: 'Garage' });
    candidates.push({ object: partnerVehicles.garage.truck, kind: 'base', title: 'Space-Truck' });
    candidates.push({ object: partnerVehicles.spacecraft.group, kind: 'base', title: 'Raumschiff · Kestrel 10' });
  }
  if (!isInIceBiome(position) && sandworm.isPresent()) candidates.push({ object: sandworm.object, kind: 'worm', title: 'Sandwurm' });
  if (playerScanner.start(position, candidates, 100 + equipment.scannerLevel * 50)) (partner ? partnerAudio : audio)?.play('scan');
}

function clearControllerInput() {
  const moving = controllerInput.x || controllerInput.y || controllerInput.jetpack;
  controllerInput = { x: 0, y: 0, jetpack: false };
  if (controllerFire) {
    state.laserActive = false;
    truckLaserFiring = false;
  }
  controllerFire = false;
  if (moving) updateMovementInputs();
}

function controllerShortcut(code, key) {
  handleGameKeyDown({ code, key, repeat: false, preventDefault() {} });
}

function updateControllerMenu(root, dialog, pad, delta, player = 0) {
  const navigation = controllerMenus[player];
  const view = inventoryWindows[player];
  const inventoryOpen = dialog === view.dialog;
  const items = [...root.querySelectorAll('button, select, input, [tabindex="0"]')]
    .filter(item => !item.disabled && item.getClientRects().length && getComputedStyle(item).visibility !== 'hidden');
  const hover = navigation.cursor.target();
  const focused = items.includes(hover) ? hover : items.includes(document.activeElement) ? document.activeElement : null;
  const focusItem = !isSplitScreenActive() || dialog?.matches(':modal');
  const direction = pad.buttons[12] ? -1 : pad.buttons[13] ? 1 : 0;
  let selected = null;
  navigation.repeat -= delta;
  if (direction && (direction !== navigation.direction || navigation.repeat <= 0)) {
    const index = items.indexOf(focused);
    selected = items[(index < 0 ? (direction > 0 ? 0 : items.length - 1) : (index + direction + items.length) % items.length)];
    if (focusItem) selected?.focus();
    else selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    navigation.repeat = direction !== navigation.direction ? 0.35 : 0.15;
  }
  navigation.direction = direction;
  const cursorTarget = navigation.cursor.update(root, pad, delta, items, selected, focusItem);
  if (focused?.tagName === 'SELECT' && (pad.pressed[14] || pad.pressed[15])) {
    const options = [...focused.options].filter(option => !option.disabled);
    const index = options.indexOf(focused.selectedOptions[0]);
    const option = options[(index + (pad.pressed[15] ? 1 : -1) + options.length) % options.length];
    if (option) { focused.value = option.value; focused.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  if (inventoryOpen && focused === view.elements['resource-transfer-amount'] && (pad.pressed[14] || pad.pressed[15])) {
    const amount = focused.valueAsNumber || 1;
    focused.value = String(THREE.MathUtils.clamp(amount + (pad.pressed[15] ? 1 : -1), 1, Number(focused.max)));
    updateResourceTransfer(view);
  }
  if (pad.pressed[1] || pad.pressed[9] || (inventoryOpen && pad.pressed[3])) {
    if (dialog) dialog.close();
  } else if (pad.pressed[7] || (dialog === vehicleCallMenu && pad.pressed[0])) {
    // Require release before this menu click can become a gameplay shot.
    navigation.confirmHeld = true;
    const item = cursorTarget ?? (dialog === vehicleCallMenu && items.includes(focused) ? focused : null);
    if (inventoryOpen && item === view.elements['worm-horn']) activateWormHorn(view);
    else if (inventoryOpen && item === view.elements['sleeping-bag']) sleepUntilMorning(view);
    else item?.click();
  }
}

function updateController(delta, inputDelta = delta) {
  const pads = Array.from(navigator.getGamepads?.() ?? []);
  const multiplayer = isSplitScreenActive();
  const [primary, second] = readPlayerGamepads(pads, multiplayer, Number(singleControllerPlayer.value));
  partnerPad = document.hasFocus() && !document.hidden ? second : null;
  partnerControllerControls.hidden = !second?.standard;
  if (multiplayer) {
    for (const [index, controller] of [primary, second].entries()) {
      const connection = controller?.standard;
      if (previousControllerConnections[index] === connection && controllerConnections[index].textContent) continue;
      previousControllerConnections[index] = connection;
      controllerConnections[index].textContent = controller
        ? (connection ? 'Controller verbunden' : 'Nur linker Stick erkannt') : 'Kein Controller erkannt';
    }
    partnerControllerConnectHint.hidden = Boolean(second);
  }
  let modal = globalDialog();
  const primaryPanel = playerPanel();
  const partnerPanel = playerPanel(true);
  const mayCall = state.running && !isSleeping && !screenshotMode && !modal;
  const primaryCall = primaryCallButton(document.hasFocus() && !document.hidden ? primary : null, inputDelta,
    mayCall && !primaryPanel && Boolean(state.truckRepaired || state.spacecraftRepaired)
    && !playerDeaths[0] && !truckRide && !aboardSpacecraft && !seatedBench && !primaryRidingLift() && state.flightHeight <= 0.03);
  const partnerCall = partnerCallButton(partnerPad, inputDelta, mayCall && !partnerPanel && multiplayer
    && Boolean(state.truckRepaired || partnerVitals.spacecraftRepaired)
    && !playerDeaths[1] && !partnerVehicles?.mode && !partnerOnLift && !partnerSeatedBench && splitScreenPartner.motionState.flightHeight <= 0.03);
  if (primaryCall.tap || partnerCall.tap) {
    openVehicleCallMenu(!primaryCall.tap);
    modal = globalDialog();
  }
  if (partnerPad && partnerPad.buttons[0] !== partnerCall.held) {
    const buttons = [...partnerPad.buttons];
    buttons[0] = partnerCall.held;
    partnerPad = { ...partnerPad, buttons };
  }
  if (!primary?.buttons[7]) controllerMenus[0].confirmHeld = false;
  if (!second?.buttons[7]) controllerMenus[1].confirmHeld = false;
  if (!modal && partnerPanel && partnerPad) {
    updateControllerMenu(partnerPanel, partnerPanel, partnerPad, delta, 1);
    partnerPad = null;
  } else if (!modal && partnerPad?.buttons[7] && controllerMenus[1].confirmHeld) {
    const buttons = [...partnerPad.buttons];
    buttons[7] = false;
    partnerPad = { ...partnerPad, buttons };
  }
  const partnerModal = (vehicleCallMenu.open && vehicleCallPartner)
    || (archiveMenu.open && archiveMenu.dataset.partner === 'true')
    || (towerMenu.open && towerMenu.dataset.partner === 'true')
    || (pauseMenu.open && pauseMenu.dataset.partner === 'true')
    || (truckRepairMenu.open && truckRepairMenu.dataset.partner === 'true');
  const pad = partnerModal ? (second ?? primary) : (primary ?? (modal ? second : null));
  const menuPlayer = pad && pad === second ? 1 : 0;
  const dialog = modal ?? primaryPanel;
  if (menuPlayer !== 1 && (modal || !partnerPanel || !second || !document.hasFocus() || document.hidden)) controllerMenus[1].cursor.hide();
  if (menuPlayer === 1) controllerMenus[0].cursor.hide();
  const hint = document.querySelector('#controller-status');
  if (hint.hidden === Boolean(pad)) hint.hidden = !pad;
  if (!dialog && !isSleeping && !screenshotMode && !anyInventoryOpen() && (partnerPad?.pressed[9] || partnerPad?.pressed[1])) {
    clearControllerInput();
    openPauseMenu(true);
    return;
  }
  if (!pad || !document.hasFocus() || document.hidden) {
    controllerMenus[menuPlayer].cursor.hide();
    clearControllerInput();
    const connected = Boolean(primary || second);
    if (!connected && controllerConnected && controllerUsing && state.running && !playerPanel() && !playerPanel(true)) openPauseMenu();
    controllerConnected = connected;
    return;
  }
  controllerConnected = true;
  if (pad.active) {
    controllerUsing = true;
    audio.unlock();
  }
  if (dialog || !state.running) {
    clearControllerInput();
    const root = dialog ?? overlay;
    updateControllerMenu(root, dialog, pad, delta, menuPlayer);
    return;
  }
  controllerMenus[0].cursor.hide();
  controllerMenus[0].direction = 0;
  if (isSleeping || screenshotMode) { clearControllerInput(); return; }
  if (pad.pressed[9] || pad.pressed[1]) { clearControllerInput(); openPauseMenu(); return; }
  if (playerDeaths[0]) { clearControllerInput(); return; }
  if (pad.pressed[3]) { clearControllerInput(); controllerShortcut('KeyE', 'e'); return; }
  if (pad.pressed[2]) controllerShortcut('KeyF', 'f');
  if (playerPanel() || globalDialog()) { clearControllerInput(); return; }
  if (pad.pressed[4] && !truckRide) controllerShortcut('KeyC', 'c');
  if (pad.pressed[5]) controllerShortcut('KeyG', 'g');
  if (pad.pressed[8] || pad.pressed[11]) controllerShortcut('KeyP', 'p');
  if (pad.pressed[6]) sprintEnabled = !sprintEnabled;
  controllerInput = { x: truckRide ? pad.x : 0, y: pad.y, jetpack: primaryCall.held || pad.buttons[10] };
  if (controllerUsing) updateMovementInputs();
  const firing = pad.buttons[7] && !controllerMenus[0].confirmHeld;
  if (firing || controllerFire) {
    controllerFire = firing;
    setLaserActive({ button: 0, target: canvas, preventDefault() {} }, controllerFire);
  }
  if (truckRide?.phase === 'seated') {
    if (pad.buttons[4]) {
      moveTruckLook(truckRide, pad.lookX * delta * controllerLookPixelsPerSecond.x, pad.lookY * delta * controllerLookPixelsPerSecond.y);
    } else primaryTruckLaser.moveAim(pad.lookX, pad.lookY, delta);
  }
  else if (pad.lookX || pad.lookY) moveWithMouse({ movementX: pad.lookX * delta * controllerLookPixelsPerSecond.x, movementY: pad.lookY * delta * controllerLookPixelsPerSecond.y });
}

for (const event of ['keydown', 'pointerdown']) window.addEventListener(event, () => {
  controllerUsing = false;
  for (const navigation of controllerMenus) navigation.cursor.hide();
}, { capture: true });

function animate() {
  if (screenshotMode && !state.running) setScreenshotMode(false);
  const frameDelta = clock.getDelta();
  const delta = Math.min(frameDelta, 0.04);
  updateController(delta, frameDelta);
  if (isSleeping) { requestAnimationFrame(animate); return; }
  if (screenshotMode) {
    renderGameScene();
    requestAnimationFrame(animate);
    return;
  }
  grassWindTime.value = clock.elapsedTime;
  const simulationPaused = pauseMenu.open || tradeMenu.matches(':modal') || towerMenu.open || truckRepairMenu.open || vehicleCallMenu.open;
  if (state.running && !simulationPaused) {
    updatePlayerBeamCooldowns(frameDelta);
    updateToolCooldowns(frameDelta);
  }
  // The terminal scan takes real seconds even when rendering is slow.
  const treasureDelta=state.running&&!pauseMenu.open&&!playerPanel()&&!archiveMenu.open&&!truckRepairMenu.open&&!vehicleCallMenu.open?frameDelta:0;
  if (spaceTreasure.update(treasureDelta, state, isSplitScreenActive() ? partnerVitals : undefined)) {
    audio.play('scan');
    curseMessage.show('Scan abgeschlossen · Space-Schatztruhe markiert.');
    updateInventoryResources();
  }
  if (!simulationPaused) {
    abandonedBuilding.update(state.running ? delta : 0);
    spacecraft.update(state.running ? delta : 0, {
      occupied: aboardSpacecraft, exitPending: spacecraftExitRequested,
      up: activeKeys.has('w') || activeKeys.has('arrowup') || controllerInput.y < -0.2,
      down: activeKeys.has('s') || activeKeys.has('arrowdown') || controllerInput.y > 0.2,
      brake: activeKeys.has('space') || controllerInput.jetpack,
    });
    if (state.running && spacecraftExitRequested && spacecraft.isCanopyOpen()) completeSpacecraftExit();
    watchtower.update(state.running && !playerPanel() ? delta : 0);
    updateGame(delta);
  }
  updateSplitScreenPartner(simulationPaused ? 0 : delta);
  const insideTruckCab = truckRide?.phase === 'seated' && garage.isTruckDoorClosed();
  const truckListenerInside = insideTruckCab && !truckRide.thirdPerson;
  audio.setCockpit(truckListenerInside
    || (aboardSpacecraft && !spacecraftThirdPerson && spacecraft.isCanopyClosed()));
  const shelteredFromWeather = caves.inside(ship.position) || isInsideBaseBuilding() || watchtower.inside(ship.position) || garage.inside(ship.position)
    || (abandonedBuilding.inside(ship.position) && ship.position.y < abandonedLocation.ground + 6.9);
  const worldDelta = state.running && !simulationPaused ? delta : 0;
  if (state.running) iceLobsters.update(worldDelta, ship.position, partnerWorldPosition());
  sandstorm.update(worldDelta,
    ship.position, aboardSpacecraft || insideTruckCab || shelteredFromWeather, isInIceBiome(ship.position));
  const wildlifeWeather = sandstorm.snapshot();
  alienWildlife.update(worldDelta,
    { position: ship.position, jetpack: state.jetpackBurn, storm: sandstorm.getIntensity(),
      stormWarning: wildlifeWeather.warned || wildlifeWeather.duration > 0, wind: sandstorm.getWindDirection(),
      predator: sandworm.isPresent() && sandworm.getSoundPhase() !== 'buried' ? sandworm.object.position : null });
  audio.update({
    playing: state.running && !simulationPaused,
    indoors: shelteredFromWeather || truckListenerInside || (sandstorm.isBlizzard() && aboardSpacecraft && spacecraft.isCanopyClosed()),
    truckSpeed: insideTruckCab ? truckDrive.state.speed : null,
    jetpack: state.jetpackBurn, storm: sandstorm.getIntensity(), stormGust: sandstorm.getGust(),
    blizzard: sandstorm.isBlizzard(),
    moving: !seatedBench && (state.flightHeight <= 0.03 || watchtowerGrounded) && Math.hypot(state.depthVelocity, state.steerVelocity) > 0.16,
    sprinting: state.sprinting && state.depthVelocity > 0.12,
    beam: (insideTruckCab && truckLaserFiring && !playerPanel())
      || (state.laserActive && primaryTools.laser.active),
    shake: sandworm.getGroundShake(ship.position),
    wormDistance: sandworm.object.position.distanceTo(ship.position), wormPresent: !isInIceBiome(ship.position) && sandworm.isPresent(),
    wormPhase: isInIceBiome(ship.position) ? 'buried' : sandworm.getSoundPhase(),
    listenerPosition: camera.position, listenerRight: { x: camera.matrixWorld.elements[0], z: camera.matrixWorld.elements[2] },
    wormPosition: sandworm.object.position,
  });
  setDefaultCameraPerspective();
  if (state.running && !simulationPaused && !aboardSpacecraft && !truckRide) {
    const grounded = 1 - THREE.MathUtils.smoothstep(state.flightHeight, 0.3, 5);
    const shake = sandworm.getGroundShake(ship.position) * grounded;
    const quakeTime = clock.elapsedTime;
    camera.position.x += (Math.sin(quakeTime * 43) + Math.sin(quakeTime * 71) * 0.4) * shake * 0.16;
    camera.position.y += Math.sin(quakeTime * 57) * shake * 0.24;
    camera.position.z += Math.cos(quakeTime * 47) * shake * 0.12;
    camera.rotateZ(Math.sin(quakeTime * 39) * shake * 0.008);
    const windForce = isInsideBaseBuilding() || watchtower.inside(ship.position) ? 0 : sandstorm.getIntensity() * sandstorm.getGust();
    camera.position.x += Math.sin(quakeTime * 5.3) * windForce * 0.025;
    camera.position.y += Math.sin(quakeTime * 7.1) * windForce * 0.018;
    camera.rotateZ(Math.sin(quakeTime * 3.7) * windForce * 0.0025);
  }
  updateCameraDrawDistance();
  // Aim and fire using the final rendered camera, including quake movement.
  if (!simulationPaused) {
    camera.updateMatrixWorld(true);
    updateLaser(delta);
    updateLaserShots(delta);
    if (insideTruckCab && !playerPanel()) {
      updateTruckMiningLaser(primaryTruckLaser, camera, truckLaserFiring, delta, audio, primaryRockProgress, state);
    } else primaryTruckLaser.stop();
  } else primaryTruckLaser.stop();
  if (state.running) updatePlayerDeaths(simulationPaused ? 0 : delta);
  updateGraveLabels();
  const primaryMenuOpen = Boolean(playerPanel() || globalDialog());
  graveHint.hidden = !state.running || primaryMenuOpen || !nearbyPlayerGrave(0);
  updateFirstPersonCrosshair();
  updateCompass();
  updatePlayerNameTags();
  updateBenchMarkers();
  updatePlayerDamageFeedback(worldDelta);
  spacecraftHint.hidden = !state.running || primaryMenuOpen || (!aboardSpacecraft && !spacecraft.nearEntrance(ship.position));
  const spacecraftHintText = !state.spacecraftRepaired
    ? (!spacecraftRepairBlocker(state)
      ? (document.documentElement.lang === 'en' ? 'F · Repair spacecraft · Fuel tank + landing strut + 20 copper + 100 salt + 30 crystals + 20 blue crystals' : 'F · Raumschiff reparieren · Treibstofftank + Landestütze + 20 Kupfer + 100 Salz + 30 Kristalle + 20 blaue Kristalle')
      : getSpacecraftObjective())
    : spacecraftExitRequested ? 'Cockpithaube öffnet sich …'
    : aboardSpacecraft && !spacecraft.isCanopyClosed() ? 'Cockpithaube schließt sich …'
    : aboardSpacecraft && spacecraft.flight.phase === 'lifting' ? 'Hebt ab … · S · Landen'
    : aboardSpacecraft && spacecraft.flight.phase === 'landing' ? 'Landet …'
    : aboardSpacecraft && !spacecraft.isLanded() ? 'Maus · Lenken · Linksklick · Schießen · W · Schub · Leertaste · Bremsen · S · Landen · P · Ansicht wechseln'
    : aboardSpacecraft ? 'W · Abheben und schweben · Linksklick · Schießen · P · Ansicht wechseln · F · Aussteigen' : 'F · In Raumschiff einsteigen';
  spacecraftHint.disabled = spacecraftExitRequested;
  const spacecraftHintMode = spacecraftHintText;
  if (spacecraftHint.dataset.mode !== spacecraftHintMode) {
    spacecraftHint.textContent = spacecraftHintText;
    spacecraftHint.dataset.mode = spacecraftHintMode;
  }
  document.querySelector('#watchtower-hint').hidden = !state.running || primaryMenuOpen || !watchtower.nearTerminal(ship.position);
  const liftHint=document.querySelector('#watchtower-lift-hint');
  liftHint.hidden=!state.running||primaryMenuOpen||(!watchtower.lift.near(ship.position)&&!primaryRidingLift());
  liftHint.disabled=watchtower.lift.isMoving();
  const liftText=watchtower.lift.hint(ship.position);if(liftHint.textContent!==liftText)liftHint.textContent=liftText;
  updateTreasureUI();
  document.querySelector('#archive-hint').hidden = !state.running || primaryMenuOpen || !abandonedBuilding.nearTerminal(ship.position);
  const archiveHint = document.querySelector('#archive-hint');
  if (archiveHint.dataset.activated !== String(state.archiveActivated)) {
    archiveHint.dataset.activated = String(state.archiveActivated);
    archiveHint.textContent = state.archiveActivated ? 'F · Notfallarchiv lesen' : 'F · Archivterminal aktivieren · 50 Cors';
  }
  abandonedBuilding.setUnlocked(state.abandonedUnlocked >= 1);
  const abandonedHint = document.querySelector('#abandoned-hint');
  abandonedHint.hidden = !state.running || primaryMenuOpen || !abandonedBuilding.nearDoor(ship.position);
  const accessText = state.abandonedUnlocked >= 1 ? 'Pass-Key erkannt · Zugang freigegeben' : state.passKey >= 1 ? 'F · Tür mit Pass-Key aufschließen' : 'Verschlossen · Pass-Key am Handelsterminal kaufen';
  if (!abandonedHint.hidden && abandonedHint.dataset.access !== `${state.passKey}:${state.abandonedUnlocked}`) {
    abandonedHint.textContent = accessText; abandonedHint.dataset.access = `${state.passKey}:${state.abandonedUnlocked}`;
  }
  terminalHint.hidden = !state.running || primaryMenuOpen || !planetaryBase.canTrade(ship.position);
  updateSpaceTruckHint();
  updateTruckPartHint();
  const viewWidth = primaryViewWidth();
  const rate = truckRide?.phase === 'seated' ? 1 : aboardSpacecraft ? 2 * spacecraftShotDamage / spacecraftShotInterval
    : state.weaponMode === 'shots' ? laserShotDamage / toolCooldownDuration : 1;
  updateRockProgress(primaryRockProgress, camera, 0, viewWidth, rate, state.running);
  const partnerRate = partnerVehicles?.mode === 'truck' ? 1 : partnerVehicles?.mode === 'spacecraft'
    ? 2 * spacecraftShotDamage / spacecraftShotInterval : partnerWeaponMode === 'shots' ? laserShotDamage / toolCooldownDuration : 1;
  updateRockProgress(partnerRockProgress, splitScreenPartner.camera, viewWidth, innerWidth - viewWidth, partnerRate, isSplitScreenActive(), partnerVitals.laserLevel);
  scanner.update(simulationPaused ? 0 : delta, camera, ship.position, state.running, primaryViewWidth() / innerWidth);
  partnerScanner.update(simulationPaused ? 0 : delta, splitScreenPartner.camera, splitScreenPartner.avatar.position,
    isSplitScreenActive(), (innerWidth - viewWidth) / innerWidth, viewWidth / innerWidth);
  skyDome.position.copy(camera.position);
  updateSunAndKeyLight();
  sandstorm.applyAtmosphere();
  updateChestFlashlight();
  sandworm.setDustLighting(hemi, keyLight);
  renderGameScene();
  requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
function captureGameMouse() {
  if (controllerUsing) return;
  if (isSleeping) return;
  if (playerPanel() || playerPanel(true) || globalDialog()) return;
  if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
  const request = canvas.requestPointerLock();
  request?.catch(() => {});
}

window.addEventListener('pointermove', (event) => {
  if (document.pointerLockElement !== canvas) moveWithMouse(event);
});
window.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement === canvas) moveWithMouse(event);
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) {
    if (playerTradeWindow(true) && !playerPanel()) return;
    state.laserActive = false;
    if (state.running && !playerPanel() && !playerPanel(true) && !globalDialog()) openPauseMenu();
  }
});
window.addEventListener('pointerdown', (event) => setLaserActive(event, true));
window.addEventListener('pointerup', (event) => setLaserActive(event, false));
window.addEventListener('pointercancel', (event) => setLaserActive(event, false));
window.addEventListener('blur', () => {
  truckLaserFiring = false;
  primaryTruckLaser.stop();
  partnerTruckLaser?.stop();
  clearControllerInput();
  splitScreenPartner.stop();
  truckTouchInput.clear();
  state.laserActive = false;
  state.jetpackActive = false;
  activeKeys.clear();
});
function handleGameKeyDown(event) {
  if (event.target?.closest?.('#trailer-button, #trailer-menu')) return;
  if (event.target?.matches?.('[data-player-name]')) return;
  if (event.code === 'Enter' && event.target?.closest?.('.trading-window[open]')) return;
  const targetInventory = event.target?.closest?.('.inventory-window[open]');
  const focusedInventory = targetInventory && inventoryWindows.find(({ dialog }) => dialog === targetInventory);
  if (focusedInventory) {
    const { elements, partner } = focusedInventory;
    if (event.code === 'Enter' && elements['resource-transfer'].contains(event.target)) return;
    if (elements['astronaut-customize'] === event.target || elements['astronaut-customizer'].contains(event.target)) {
      if (event.code === 'Space' && !partner) return;
      if ((!isSplitScreenActive() || partner) && event.code === 'Enter') return;
    }
  }
  if (isSleeping) { event.preventDefault(); return; }
  if (deleteDialog.open || tradeMenu.matches(':modal') || archiveMenu.open || towerMenu.open || truckRepairMenu.open || vehicleCallMenu.open) return;
  if (isSplitScreenActive() && !screenshotMode && event.code === 'KeyL') {
    event.preventDefault();
    if (!event.repeat && !globalDialog()) {
      const trade = playerTradeWindow(true);
      if (trade) trade.close();
      else interactAsPartner();
    }
    return;
  }
  if (isSplitScreenActive() && ['KeyJ', 'KeyH', 'KeyB'].includes(event.code)
    && !playerPanel(true) && !pauseMenu.open && !screenshotMode) {
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'KeyJ') togglePartnerView();
    else if (event.code === 'KeyH') scanSurroundings(true);
    else if (!partnerVehicles?.mode) togglePartnerWeapon();
    return;
  }
  if (isSplitScreenActive() && !pauseMenu.open && !screenshotMode && partnerKeys.has(event.code)) {
    if (playerPanel(true)) return;
    event.preventDefault();
    splitScreenPartner.keys.add(event.code);
    return;
  }
  const key = event.code === 'Space' ? 'space' : event.key.toLowerCase();
  if (event.key === 'Escape') {
    if (globalDialog()) return;
    const panel = event.target?.closest?.('.trading-window[open], .inventory-window[open]') ?? playerPanel() ?? playerPanel(true);
    if (panel) { event.preventDefault(); panel.close(); return; }
    event.preventDefault();
    if (!event.repeat) openPauseMenu();
    return;
  }
  if (pauseMenu.open) return;
  if (playerDeaths[0] && event.code !== 'KeyU') return;
  if (playerTradeWindow() && event.code !== 'KeyU') {
    if (event.code === 'KeyF' && !event.repeat) playerTradeWindow().close();
    return;
  }
  if (event.code === 'KeyO' && state.running && !anyInventoryOpen()) {
    event.preventDefault();
    if (!event.repeat) setScreenshotMode(!screenshotMode);
    return;
  }
  if (screenshotMode) { event.preventDefault(); return; }
  if (event.code === 'KeyC' && state.running && !anyInventoryOpen() && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) scanSurroundings();
    return;
  }
  if (event.code === 'KeyF' && !event.repeat && state.running) {
    event.preventDefault();
    const view = focusedInventory ?? (inventory.open ? inventoryWindows[0] : null);
    if (view) {
      const horn = view.elements['worm-horn'];
      if (!horn.hidden && (horn.matches(':hover') || horn === document.activeElement)) {
        activateWormHorn(view);
        return;
      }
      const bag = view.elements['sleeping-bag'];
      if (bag.matches(':hover') || bag === document.activeElement) sleepUntilMorning(view);
      return;
    }
    if (truckRide) { interactWithSpaceTruck(); return; }
    if (recoverPlayerGrave(0)) return;
    if (aboardSpacecraft || spacecraft.nearEntrance(ship.position)) { toggleSpacecraft(); return; }
    if (watchtower.nearTerminal(ship.position)) { openWatchtowerTerminal(); return; }
    if (watchtower.lift.near(ship.position)||primaryRidingLift()) { activateTowerLift(); return; }
    if (spaceTreasure.near(ship.position,state)) { interactWithTreasure(); return; }
    if (collectTruckPart()) return;
    if (abandonedBuilding.nearTerminal(ship.position)) { openArchiveTerminal(); return; }
    if (garage.nearTruckDoor(ship.position) || garage.nearTruck(ship.position)) { interactWithSpaceTruck(); return; }
    if (abandonedBuilding.nearDoor(ship.position)) {
      unlockAbandonedBuilding();
      return;
    }
    if (seatedBench || planetaryBase.nearestBench(ship.position)) toggleBenchSeat();
    else openTradingTerminal();
    return;
  }
  if (event.code === 'KeyE' || (event.code === 'KeyU' && isSplitScreenActive())) {
    event.preventDefault();
    if (!event.repeat) {
      const partner = event.code === 'KeyU';
      const { dialog } = inventoryWindows[Number(partner)];
      if (dialog.open) dialog.close();
      else openInventory(partner);
    }
    return;
  }
  if (playerPanel() || globalDialog()) return;
  if (key === 'p' && !event.repeat) {
    if (truckRide) {
      if (truckRide.phase === 'seated') truckRide.thirdPerson = !truckRide.thirdPerson;
      setDefaultCameraPerspective();
      return;
    }
    if (aboardSpacecraft) {
      event.preventDefault();
      spacecraftThirdPerson = !spacecraftThirdPerson;
      if (state.running) captureGameMouse();
      setDefaultCameraPerspective();
      return;
    }
    if (!seatedBench && !state.firstPerson && isPlayerStandingStill()) {
      state.faceYaw = state.cameraOrbitYaw;
    }
    state.firstPerson = !state.firstPerson;
    if (state.running) captureGameMouse();
    document.querySelector('#app').classList.toggle('is-first-person', state.firstPerson);
    state.cameraOrbitYaw = state.faceYaw + (seatedBench && !state.firstPerson ? Math.PI / 3 : 0);
    setDefaultCameraPerspective();
  }
  if (key === 'space') {
    event.preventDefault();
  }
  if ((key === 'space' || event.key === 'Enter') && !state.running) {
    event.preventDefault();
    startOrRestartRun();
    return;
  }
  if (key === 'shift' && state.running && !event.repeat) sprintEnabled = !sprintEnabled;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright', 'shift', 'space'].includes(key)) {
    activeKeys.add(key);
    updateMovementInputs();
  }
  if (key === 'g' && !event.repeat) {
    primaryTools.laser.release();
    state.weaponMode = state.weaponMode === 'beam' ? 'shots' : 'beam';
  }
}
window.addEventListener('keydown', handleGameKeyDown);
window.addEventListener('keyup', (event) => {
  if (inventory.open && event.code === 'Space'
    && event.target?.closest?.('#astronaut-customizer, #astronaut-customize')) return;
  if (splitScreenPartner.keys.delete(event.code)) {
    if (event.code === 'Enter' && !partnerPad?.buttons[7]) partnerTools.laser.release();
    if (event.code === 'ShiftRight' && !partnerPad?.buttons[0] && !partnerPad?.buttons[10]) partnerTools.jetpack.release();
  }
  const key = event.code === 'Space' ? 'space' : event.key.toLowerCase();
  if (key === 'space') {
    event.preventDefault();
  }
  if (activeKeys.delete(key)) {
    updateMovementInputs();
  }
});

leftControl.addEventListener('pointerdown', () => setTouchSteer(-1));
rightControl.addEventListener('pointerdown', () => setTouchSteer(1));
for (const control of [leftControl, rightControl]) {
  control.addEventListener('pointerup', () => setTouchSteer(0));
  control.addEventListener('pointerleave', () => setTouchSteer(0));
  control.addEventListener('pointercancel', () => setTouchSteer(0));
}
function openInventory(partner = false) {
  const owner = Number(partner);
  const view = inventoryWindows[owner];
  const { dialog, elements } = view;
  if (!state.running || dialog.open || playerTradeWindow(partner) || screenshotMode || globalDialog() || isSleeping) return;
  if (playerDeaths[owner] || (partner && !isSplitScreenActive())) return;
  const tools = playerTools[owner];
  tools.jetpack.release();
  tools.laser.release();
  astronautCustomizer.collapse(owner);
  elements['resource-transfer-amount'].value = '1';
  elements['resource-transfer-status'].textContent = '';
  if (partner) {
    splitScreenPartner.stop();
  } else {
    state.laserActive = false;
    state.jetpackActive = false;
    state.mouseMoveUntil = 0;
    state.depthVelocity = state.steerVelocity = 0;
    activeKeys.clear();
    clearControllerInput();
    updateMovementInputs();
  }
  updateInventoryWindow(view);
  elements['sleep-status'].textContent = '';
  (partner ? partnerAudio : audio)?.play('ui');
  if (isSplitScreenActive()) {
    dialog.dataset.side = partner ? 'right' : 'left';
    dialog.show();
  } else {
    delete dialog.dataset.side;
    dialog.showModal();
  }
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

for (const { dialog, elements } of inventoryWindows) {
  elements['inventory-close'].addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    delete dialog.dataset.side;
    if (state.running) captureGameMouse();
  });
}
pauseMenu.addEventListener('close', () => {
  if (pausedAt !== null) dayStartedAt += performance.now() - pausedAt;
  pausedAt = null;
  if (state.running) captureGameMouse();
});
document.querySelector('#resume-button').addEventListener('click', () => pauseMenu.close());
splitScreenToggle.addEventListener('change', () => setSplitScreen(splitScreenToggle.checked));
document.querySelector('#quit-button').addEventListener('click', () => {
  if (!saveGame()) return;
  if (truckRide) finishTruckExit(true);
  state.running = false;
  syncSplitScreenLayout();
  state.best = Math.max(state.best, Math.floor(state.score));
  localStorage.setItem('orbital-drift-best', String(state.best));
  pauseMenu.close();
  document.querySelector('#app').classList.remove('is-playing', 'is-first-person');
  overlayTitle.textContent = 'Rust Mesa';
  overlayCopy.textContent = 'Spiel gespeichert und beendet. Du kannst deinen Spielstand später laden.';
  startButton.textContent = 'Neues Spiel';
  overlay.classList.add('visible');
  updateHud();
});
loadSlot.addEventListener('change', () => {
  if (state.running) return;
  updateLoadButton();
});
saveSlot.addEventListener('change', () => {
  saveSlot.value = String(activeSaveSlot);
});
loadButton.addEventListener('click', () => {
  if (state.running || !overlay.classList.contains('visible')) return;
  captureGameMouse();
  loadGame();
});
refreshLoadButton();
function restoreDeathPosition(respawn) {
  if (!respawn) return;
  ship.position.set(respawn.x, terrainHeight(respawn.x, respawn.z) + playerGroundOffset, respawn.z);
  state.flightHeight = state.flightVelocity = state.fallDistance = 0;
  state.jetpackBurn = 0;
  state.faceYaw = state.cameraOrbitYaw = respawn.yaw;
  astronautMotion.previousYaw = respawn.yaw;
  ship.rotation.set(0, respawn.yaw, 0);
  state.hurtCooldown = 2;
  updateTerrainAroundPlayer();
  updateNearbyScenery(0);
  resetFootEffects();
  updateSunAndKeyLight();
  sandstorm.applyAtmosphere();
  updateHud();
}

function setPlayerNames(names) {
  playerNames = nameInputs.map((input, index) => {
    const value = typeof names?.[index] === 'string' ? names[index].trim().slice(0, input.maxLength) : '';
    input.value = value;
    return value || input.placeholder;
  });
  for (const label of playerNameLabels) label.textContent = playerNames[Number(label.dataset.playerNameLabel)];
}

function startOrRestartRun(coop = false) {
  const names = nameInputs.map(input => input.value);
  setPlayerNames(names);
  captureGameMouse();
  setSplitScreen(coop);
  resetGame();
}
startButton.addEventListener('click', () => startOrRestartRun());
document.querySelector('#split-screen-start').addEventListener('click', () => startOrRestartRun(true));
const trailerMenu = document.querySelector('#trailer-menu');
const trailerVideo = document.querySelector('#gameplay-trailer');
const trailerError = document.querySelector('#trailer-error');
const trailerButton = document.querySelector('#trailer-button');
trailerButton.addEventListener('click', () => {
  trailerError.hidden = true;
  if (!trailerVideo.getAttribute('src') || trailerVideo.error) {
    trailerVideo.src = `${import.meta.env.BASE_URL}gameplay-trailer.mp4`;
  }
  trailerMenu.showModal();
  trailerVideo.play().catch(() => {});
});
document.querySelector('#trailer-close').addEventListener('click', () => trailerMenu.close());
trailerVideo.addEventListener('error', () => { trailerError.hidden = false; });
trailerMenu.addEventListener('close', () => {
  trailerVideo.pause();
  trailerVideo.currentTime = 0;
  trailerButton.focus();
});

resize();
sandworm.reset(ship.position, state.faceYaw, state.crystals >= 5);
overlay.classList.add('visible');
detailSceneSurfaces(scene);
for (const [palette, start, end] of [
  [[naturalGrassMaterial], grassPlacement.fadeStart, grassPlacement.fadeEnd],
  [[materials.hill], 124, 154],
  [[materials.mountain, materials.mountainDark, materials.scree], 760, 925],
  [[...naturalRockMaterials, crystalMaterial], 104, 174],
  [[blueCrystalMaterial], 100, 145],
]) {
  for (const material of palette) fadeSceneryMaterial(material, renderer, sceneryOrigin, start, end);
}
const buildingMaterials = new Set();
for (const building of buildings) {
  building.traverse(object => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      buildingMaterials.add(material);
    }
  });
}
for (const material of buildingMaterials) {
  fadeSceneryMaterial(material, renderer, sceneryCameraOrigin, 665, 845, { spatial: true });
}
const { blendStart, blendEnd, fadeStart, fadeEnd } = wildlifeRenderDistance;
for (const material of alienWildlife.detailMaterials) {
  fadeSceneryMaterial(material, renderer, sceneryCameraOrigin, blendStart, blendEnd, { spatial: true });
}
for (const material of alienWildlife.distanceMaterials) {
  fadeSceneryMaterial(material, renderer, sceneryCameraOrigin, fadeStart, fadeEnd, {
    spatial: true, fadeIn: [blendStart, blendEnd],
  });
}
sceneRayTracing.prepareMaterials(scene);
animate();

// Capture C before gameplay shortcuts, while leaving save-name typing untouched.
window.addEventListener('keydown', (event) => {
  if (deleteDialog.open) {
    event.stopImmediatePropagation();
    return;
  }
  if (event.key.toLowerCase() !== 'c' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest?.('input, textarea, [contenteditable="true"]')) return;
  const inMainMenu = !state.running && overlay.classList.contains('visible')
    && !pauseMenu.open && !anyInventoryOpen();
  const selector = inMainMenu && !loadSlot.hidden ? loadSlot : null;
  if (!selector) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  try {
    const slot = Number(selector.value);
    const saved = readSaves(localStorage)[slot];
    if (!saved) return;
    pendingDeleteSlot = slot;
    document.querySelector('#delete-save-name').textContent = `${slot + 1} · ${saved.name}`;
    document.querySelector('#delete-save-error').hidden = true;
    deleteDialog.showModal();
  } catch { /* No deletion is possible when storage cannot be read. */ }
}, true);
document.querySelector('#delete-save-cancel').addEventListener('click', () => deleteDialog.close());
deleteDialog.addEventListener('close', () => { pendingDeleteSlot = null; });
document.querySelector('#delete-save-confirm').addEventListener('click', () => {
  if (pendingDeleteSlot === null || state.running || !overlay.classList.contains('visible')) return;
  try {
    deleteSave(localStorage, pendingDeleteSlot);
    refreshLoadButton();
    deleteDialog.close();
  } catch {
    document.querySelector('#delete-save-error').hidden = false;
  }
});

function clearBaseApproach() {
  const garages = isSplitScreenActive() ? [garageLocation, partnerGarageLocation] : [garageLocation];
  const distantGrass = partnerGrass.visible ? partnerGrass.children : [];
  for (const object of [...rocks, ...partnerRocks.filter(rock => rock.visible), ...grassTufts, ...distantGrass, ...hills]) {
    if (object.userData.isBlueCrystal) continue;
    const position = object.position;
    const isGrass = object.material === naturalGrassMaterial;
    const isRock = !isGrass && (rocks.includes(object) || object.userData.partnerScenery);
    const height = isGrass ? grassPlacement.height : isRock ? stonePlacement.height : 0.02;
    if (Math.hypot(position.x - watchtowerLocation.x, position.z - watchtowerLocation.z) < 9) {
      positionGroundObject(object, height, watchtowerLocation.x + (position.x < watchtowerLocation.x ? -12 : 12), position.z);
    }
    if (Math.hypot(position.x - treasureLocation.x, position.z - treasureLocation.z) < 4) {
      positionGroundObject(object, height, treasureLocation.x + (position.x < treasureLocation.x ? -6 : 6), position.z);
    }
    if (Math.abs(position.x - abandonedLocation.x) < 11 && Math.abs(position.z - abandonedLocation.z) < 14) {
      positionGroundObject(object, height, abandonedLocation.x + (position.x < abandonedLocation.x ? -16 : 16), position.z);
    }
    for (const location of garages) {
      if (garageGroundEdge(position.x, position.z, location) >= 1.15) continue;
      const side = position.z < location.z ? -1 : 1;
      moveGroundObject(object, height, position.x, location.z + 2 + side * 22);
    }
    const clearance = hills.includes(object) ? 60 : 12 * baseLayout.scale;
    if (Math.abs(position.x) < clearance && Math.abs(position.z - baseLocation.z) < clearance) {
      positionGroundObject(object, height, position.x + (position.x < 0 ? -clearance - 4 : clearance + 4), position.z);
    }
  }
}

const truckClimbCameraOffset = new THREE.Vector3(3.55, 2.18, 3.72);
const truckClimbLookTarget = new THREE.Vector3();

function openVehicleCallMenu(partner) {
  const items = partner ? partnerVitals : state;
  if (!state.truckRepaired && !items.spacecraftRepaired) return;
  vehicleCallPartner = partner;
  vehicleCallPlayer.hidden = !isSplitScreenActive();
  vehicleCallPlayer.textContent = playerNames[partner ? 1 : 0];
  vehicleCallStatus.textContent = '';
  for (const button of vehicleCallButtons) {
    button.disabled = button.dataset.callVehicle === 'truck' ? !state.truckRepaired : !items.spacecraftRepaired;
  }
  state.laserActive = state.jetpackActive = false;
  state.mouseMoveUntil = 0;
  state.depthVelocity = state.steerVelocity = 0;
  activeKeys.clear();
  clearControllerInput();
  updateMovementInputs();
  splitScreenPartner.stop();
  pausedAt = performance.now();
  vehicleCallMenu.showModal();
  vehicleCallButtons.find(button => !button.disabled)?.focus();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function findVehicleCallSpot(position, yaw, vehicle, truck) {
  const halfWidth = truck ? 4.3 : 8.2;
  const halfLength = truck ? 7.4 : 9.2;
  const radius = Math.hypot(halfWidth, halfLength);
  const otherPlayer = isSplitScreenActive() ? (vehicleCallPartner ? ship.position : splitScreenPartner.avatar.position) : null;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (const distance of truck ? [13, 18, 24] : [19, 25, 32]) {
    for (const angle of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, 3 * Math.PI / 4, -3 * Math.PI / 4, Math.PI]) {
      const x = position.x + Math.sin(yaw + angle) * distance;
      const z = position.z + Math.cos(yaw + angle) * distance;
      if (otherPlayer && Math.hypot(x - otherPlayer.x, z - otherPlayer.z) < radius + 2) continue;
      const y = terrainHeight(x, z);
      const pose = { x, y: y - 0.3, z, yaw };
      if (vehicleOverlapsCaveMouth(pose, halfWidth, halfLength) || truckTouchesStructure(pose, halfWidth, halfLength, 8, vehicle)) continue;
      if (truckRockContacts(pose, halfWidth, halfLength, 0.45).next().value) continue;
      let low = y, high = y;
      for (const dx of [-halfWidth, halfWidth]) for (const dz of [-halfLength, halfLength]) {
        const ground = terrainHeight(x + dx * cos + dz * sin, z - dx * sin + dz * cos);
        low = Math.min(low, ground);
        high = Math.max(high, ground);
      }
      if (high - low <= (truck ? 1.5 : 1.2)) return { x, z, yaw };
    }
  }
  return null;
}

function callVehicle(kind) {
  const truck = kind === 'truck';
  const partner = vehicleCallPartner;
  const items = partner ? partnerVitals : state;
  if (!vehicleCallMenu.open || !(truck ? state.truckRepaired : items.spacecraftRepaired)) return;
  const ownGarage = partner ? partnerVehicles.garage : garage;
  const ownSpacecraft = partner ? partnerVehicles.spacecraft : spacecraft;
  const avatar = partner ? splitScreenPartner.avatar : ship;
  const yaw = partner ? avatar.rotation.y : state.faceYaw;
  const spot = findVehicleCallSpot(avatar.position, yaw, truck ? ownGarage.truck : ownSpacecraft.group, truck);
  if (!spot) {
    vehicleCallStatus.textContent = 'Hier ist kein freier Stellplatz in der Nähe.';
    return;
  }
  if (truck) {
    const parked = [spot.x, spot.z, spot.yaw];
    if (partner) {
      partnerVehicles.drive.restore(parked);
      ownGarage.applyTruckPose(partnerVehicles.drive.state);
    } else setTruckLocation(parked);
    ownGarage.resetTruckDoor();
  } else {
    const origin = partner ? partnerSpacecraftLocation : spacecraftLocation;
    ownSpacecraft.setBoarded(false, true);
    ownSpacecraft.resetFlight([spot.x - origin.x, spot.z - origin.z, spot.yaw]);
  }
  curseMessage.show(truck ? 'Space-Truck angekommen.' : 'Raumschiff angekommen.', { keepHistory: false });
  (partner ? partnerAudio : audio)?.play('door');
  vehicleCallMenu.close();
}

for (const button of vehicleCallButtons) {
  button.addEventListener('click', () => callVehicle(button.dataset.callVehicle));
}
document.querySelector('#vehicle-call-close').addEventListener('click', () => vehicleCallMenu.close());
vehicleCallMenu.addEventListener('close', () => {
  if (pausedAt !== null) dayStartedAt += performance.now() - pausedAt;
  pausedAt = null;
  if (state.running) captureGameMouse();
});

function setTruckLocation(saved) {
  truckDrive.restore(saved);
  garage.applyTruckPose(truckDrive.state);
}

function truckTouchesStructure(pose, halfWidth, halfLength, height = 6.1, ownTruck = garage.truck) {
  const overlaps = box => pose.y < box.top && pose.y + height > box.bottom
    && truckOverlapsBox(pose, box, halfWidth, halfLength);
  if (garage.garageObstacles.some(overlaps) || truckBuildingObstacles.some(overlaps)) return true;
  const secondary = isSplitScreenActive() ? partnerVehicles : null;
  if (secondary?.garage.garageObstacles.some(overlaps)) return true;
  const vehicles = secondary ? [spacecraft.group, secondary.spacecraft.group, garage.truck, secondary.garage.truck] : [spacecraft.group, garage.truck];
  for (const vehicle of vehicles) {
    if (vehicle === ownTruck || Math.hypot(vehicle.position.x - pose.x, vehicle.position.z - pose.z) >= 23) continue;
    const { min, max } = truckSpacecraftBounds.setFromObject(vehicle);
    if (overlaps({ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, bottom: min.y, top: max.y,
      halfWidth: (max.x - min.x) / 2, halfLength: (max.z - min.z) / 2 })) return true;
  }
  return false;
}

function* truckRockContacts(pose, halfWidth, halfLength, minimumRadius = 0) {
  for (const rock of [...rocks, ...partnerRocks]) {
    const radius = rock.userData.hitRadius ?? 0;
    if (!rock.visible || radius <= 0 || radius < minimumRadius || Math.abs(rock.position.x - pose.x) > radius + 8
      || Math.abs(rock.position.z - pose.z) > radius + 8) continue;
    if (truckOverlapsBox(pose, { x: rock.position.x, z: rock.position.z, halfWidth: radius * 0.78, halfLength: radius * 0.78 },
      halfWidth, halfLength)) yield rock;
  }
}

function vehicleOverlapsCaveMouth(pose, halfWidth = TRUCK_HALF_WIDTH, halfLength = TRUCK_HALF_LENGTH) {
  const range = Math.hypot(halfWidth, halfLength);
  return caves.openings(pose.x - range, pose.z - range, pose.x + range, pose.z + range).some(hole =>
    truckOverlapsBox(pose, { x: (hole.minX + hole.maxX) / 2, z: (hole.minZ + hole.maxZ) / 2,
      halfWidth: (hole.maxX - hole.minX) / 2, halfLength: (hole.maxZ - hole.minZ) / 2 }, halfWidth, halfLength));
}

function truckDriveBlocked(pose, ownTruck = garage.truck) {
  if (vehicleOverlapsCaveMouth(pose) || truckTouchesStructure(pose, undefined, undefined, 6.1, ownTruck)) return true;
  for (const rock of truckRockContacts(pose, undefined, undefined, 0.76)) {
    if (rock.userData.isCrystal) return true;
  }
  return false;
}

function truckExitBlocked(point, ownTruck = garage.truck) {
  const pose = { x: point.x, y: point.y - 1, z: point.z, yaw: 0 };
  return vehicleOverlapsCaveMouth(pose, 0.43, 0.43) || truckTouchesStructure(pose, 0.43, 0.43, 2.05, ownTruck)
    || !truckRockContacts(pose, 0.43, 0.43, 0.76).next().done;
}

function findTruckExit(vehicleGarage, drive) {
  const besideDoor = vehicleGarage.entryPath[0];
  if (!truckExitBlocked(besideDoor, vehicleGarage.truck)) return besideDoor;
  const yaw = drive.state.yaw;
  for (const [x, z] of [[-4, 1.32], [0, -7.3], [0, 7.3], [5.5, 0]]) {
    const spot = new THREE.Vector3(x, 0, z).applyAxisAngle(camera.up, yaw).add(vehicleGarage.truck.position);
    spot.y = terrainHeight(spot.x, spot.z) + 1;
    if (!truckExitBlocked(spot, vehicleGarage.truck)) return spot;
  }
  return null;
}

function safeTruckExit() {
  return findTruckExit(garage, truckDrive) ?? garage.entryPath[0];
}

function driveSpaceTruck(delta) {
  const touch = new Set(truckTouchInput.values());
  const forward = activeKeys.has('w') || activeKeys.has('arrowup') || touch.has('forward');
  const backward = activeKeys.has('s') || activeKeys.has('arrowdown') || touch.has('reverse');
  const left = activeKeys.has('a') || activeKeys.has('arrowleft') || touch.has('left');
  const right = activeKeys.has('d') || activeKeys.has('arrowright') || touch.has('right');
  const locked = playerPanel() || !garage.isTruckDoorClosed();
  const throttle = locked ? 0 : THREE.MathUtils.clamp(Number(forward) - Number(backward) - controllerInput.y, -1, 1);
  const steer = locked ? 0 : THREE.MathUtils.clamp(Number(left) - Number(right) - controllerInput.x, -1, 1);
  clearBaseApproach();
  const pose = truckDrive.state;
  const { x, z } = pose;
  truckDrive.update(delta, throttle, steer, locked || activeKeys.has('space') || controllerInput.jetpack || touch.has('brake'), truckDriveBlocked);
  if (pose.x !== x || pose.z !== z) {
    for (const rock of truckRockContacts(pose)) {
      if (rock.userData.isCrystal) continue;
      const { min, max } = truckRockBounds.setFromObject(rock);
      if (max.y >= pose.y - 0.45 && min.y < pose.y + 6.1) shatterRock(rock, rock.position);
    }
  }
  garage.applyTruckPose(pose);
}

function syncTruckRepairProps() {
  syncPartnerVehicleProgress();
  abandonedBuilding.setTruckCanisterCollected(state.truckCanister);
  garage.showTruckRepair(state.truckBumper === 1, state.truckRepaired === 1);
}

function availableTruckPart(position = ship.position) {
  if (!state.running || state.truckRepaired || truckRide || aboardSpacecraft || isSleeping || playerPanel(position !== ship.position) || globalDialog()) return null;
  if (!state.truckCanister) {
    const canister = abandonedBuilding.nearTruckCanister(position);
    if (canister) return { canister };
  }
  if (!state.truckBumper && garage.nearTruckBumper(position)) return { bumper: true };
  return null;
}

function updateTruckPartHint() {
  const part = availableTruckPart();
  truckPartHint.hidden = !part;
  if (!part) return;
  const text = part.canister ? 'F · Gelben Kanister nehmen' : 'F · Stoßstange nehmen';
  if (truckPartHint.dataset.label !== text) {
    truckPartHint.textContent = text;
    truckPartHint.dataset.label = text;
  }
}

function collectTruckPart(position = ship.position) {
  const part = availableTruckPart(position);
  if (!part) return false;
  if (part.canister) state.truckCanister = part.canister;
  else state.truckBumper = 1;
  syncTruckRepairProps();
  updateInventoryResources();
  updateTruckPartHint();
  audio.play('buy');
  curseMessage.show(part.canister ? 'Gelber Kanister geborgen' : 'Stoßstange geborgen', { keepHistory: false });
  return true;
}

function openTruckRepairMenu(partner = false) {
  const supplies = partner ? partnerVitals : state;
  const requirements = [
    ['canister', state.truckCanister > 0],
    ['copper', supplies.copper >= TRUCK_COPPER_COST, `${Math.min(supplies.copper, TRUCK_COPPER_COST)} / ${TRUCK_COPPER_COST}`],
    ['bumper', state.truckBumper === 1],
  ];
  for (const [part, ready, count] of requirements) {
    const status = document.querySelector(`#truck-repair-${part}`);
    status.textContent = count ?? (ready ? 'Vorhanden' : 'Fehlt');
    status.classList.toggle('is-ready', ready);
  }
  truckRepairConfirm.disabled = !canRepairTruck(state, supplies);
  state.laserActive = state.jetpackActive = false;
  state.depthVelocity = state.steerVelocity = state.mouseMoveUntil = 0;
  activeKeys.clear();
  clearControllerInput();
  updateMovementInputs();
  pausedAt = performance.now();
  truckRepairMenu.dataset.partner = String(partner);
  truckRepairMenu.showModal();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function updateSpaceTruckHint() {
  truckDrivingHint.hidden = truckRide?.phase !== 'seated' || Boolean(playerPanel() || globalDialog()) || !state.running;
  truckTouchControls.hidden = truckDrivingHint.hidden;
  const controls = controllerUsing ? 'Linker Stick · Fahren und lenken, rechter Stick · Zielen, LB/L1 halten · Umsehen, RT/R2 · Laser, A/✕ · Bremsen, R3 · Ansicht'
    : 'W · Gas, S · Rückwärts, A/D · Lenken, Leertaste · Bremsen, P · Ansicht';
  if (truckDrivingHint.dataset.label !== controls) {
    truckDrivingHint.dataset.label = controls;
    truckDrivingHint.textContent = controls;
  }
  const atDoor = garage.nearTruckDoor(ship.position);
  const canShowHint = state.running && !aboardSpacecraft && !playerPanel() && !globalDialog();
  garageLockHint.hidden = !canShowHint || truckRide !== null || !garage.nearLockedGate(ship.position);
  spaceTruckHint.hidden = !canShowHint || (!truckRide && !atDoor && !garage.nearTruck(ship.position));
  if (spaceTruckHint.hidden) return;
  const moving = Math.abs(truckDrive.state.speed) > 0.05;
  const text = truckRide ? ({
    boarding: 'Steigt ein …', seated: moving ? 'Zum Aussteigen anhalten' : 'F · Aus dem Space-Truck aussteigen',
    'opening-exit': 'Seitentür öffnet sich …', exiting: 'Steigt aus …',
  })[truckRide.phase] : atDoor
    ? garage.isTruckDoorOpen() ? 'F · In den Space-Truck einsteigen'
      : garage.isTruckDoorOpening() ? 'Seitentür öffnet sich …' : 'F · Seitentür öffnen'
    : 'F · Space-Truck prüfen';
  spaceTruckHint.disabled = truckRide ? truckRide.phase !== 'seated' || moving : atDoor && garage.isTruckDoorOpening();
  if (spaceTruckHint.dataset.label !== text) {
    spaceTruckHint.dataset.label = text;
    spaceTruckHint.textContent = text;
  }
}

function interactWithSpaceTruck() {
  updateSpaceTruckHint();
  if (spaceTruckHint.hidden || spaceTruckHint.disabled) return;
  if (truckRide) {
    if (truckExitBlocked(garage.entryPath[0])) {
      curseMessage.show('Neben der Fahrertür ist kein Platz zum Aussteigen.', { keepHistory: false });
      return;
    }
    truckRide.phase = 'opening-exit';
    garage.setTruckDoor(true);
    audio.play('door', 0.65, garage.entryPath[0]);
  } else if (garage.nearTruckDoor(ship.position)) {
    if (garage.isTruckDoorOpen()) {
      if (!state.truckRepaired) {
        openTruckRepairMenu();
        updateSpaceTruckHint();
        return;
      }
      curseMessage.hide();
      const climb = createTruckClimb(garage.climbSteps, garage.climbRails, garage.entryPath.at(-1), truckDrive.state.yaw);
      truckRide = {
        phase: 'boarding', elapsed: 0, ...createTruckView(),
        climb,
        approachStart: ship.position.clone(),
        approachDuration: THREE.MathUtils.clamp(ship.position.distanceTo(climb.start) / 2, 0.22, 1.15),
        rung: 0,
        previousView: { faceYaw: state.faceYaw, cameraOrbitYaw: state.cameraOrbitYaw,
          cameraPitch: state.cameraPitch, firstPerson: state.firstPerson },
      };
      activeKeys.clear();
      state.depthInput = state.steer = state.depthVelocity = state.steerVelocity = 0;
      state.flightHeight = state.flightVelocity = state.fallDistance = state.jetpackBurn = 0;
      state.laserActive = state.jetpackActive = state.sprinting = false;
      for (const flame of jetpackFlames.children) flame.visible = false;
      captureGameMouse();
    } else {
      garage.setTruckDoor(true);
      audio.play('door', 0.65, garage.entryPath[0]);
    }
  } else {
    audio.play('ui');
    curseMessage.show(state.truckRepaired ? 'Space-Truck repariert · Einstieg möglich'
      : 'Space-Truck beschädigt · Reparatur erforderlich', { keepHistory: false });
  }
  updateSpaceTruckHint();
}

function updateTruckRide(delta) {
  if (truckRide.phase === 'seated') driveSpaceTruck(delta);
  if (truckRide.phase === 'opening-exit' && garage.isTruckDoorOpen()) {
    truckRide.phase = 'exiting';
    truckRide.elapsed = 0;
    truckRide.approachStart = garage.entryPath[0];
    truckRide.approachDuration = 0.27;
    truckRide.climb = createTruckClimb(garage.climbSteps, garage.climbRails, garage.entryPath.at(-1), truckDrive.state.yaw);
    truckRide.rung = null;
  }
  const boarding = truckRide.phase === 'boarding';
  const climbing = boarding || truckRide.phase === 'exiting';
  if (!climbing) {
    ship.position.copy(garage.entryPath.at(-1));
    state.faceYaw = truckDrive.state.yaw;
    ship.rotation.copy(garage.truck.rotation);
    updateRunAnimation(delta, 0, 1, 0);
    applySeatedPose();
    return;
  }
  const truckClimb = truckRide.climb;
  const duration = truckRide.approachDuration + truckClimb.duration;
  truckRide.elapsed = Math.min(duration, truckRide.elapsed + delta);
  const time = boarding ? truckRide.elapsed : duration - truckRide.elapsed;
  if (time < truckRide.approachDuration) {
    const progress = THREE.MathUtils.smoothstep(time, 0, truckRide.approachDuration);
    ship.position.copy(truckRide.approachStart).lerp(truckClimb.start, progress);
    if (boarding) {
      const previous = truckRide.previousView.faceYaw;
      const angle = truckDrive.state.yaw - Math.PI / 2 - previous;
      const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
      state.faceYaw = previous + turn * progress;
    } else state.faceYaw = truckDrive.state.yaw - Math.PI / 2;
    ship.rotation.set(0, state.faceYaw, 0);
    updateRunAnimation(delta, Math.sin(progress * Math.PI) * 0.36, boarding ? 1 : -1, 0);
  } else {
    const frame = truckClimb.sample(time - truckRide.approachDuration);
    poseTruckClimb(frame, delta);
    if (truckRide.rung !== frame.rung) {
      if (truckRide.rung !== null && frame.rung > 0) audio.play('metalStep', 0.62, ship.position);
      truckRide.rung = frame.rung;
    }
  }
  if (truckRide.elapsed < duration) return;
  if (boarding) {
    truckRide.phase = 'seated';
    garage.setTruckDoor(false);
    audio.play('door', 0.45, garage.entryPath[0]);
    applySeatedPose();
  } else {
    finishTruckExit();
  }
}

function poseTruckClimb(frame, delta) {
  ship.position.copy(frame.body);
  state.faceYaw = frame.yaw;
  ship.rotation.set(0, frame.yaw, 0);
  ship.updateWorldMatrix(true, false);
  updateRunAnimation(delta, 0, 1, 0);
  upperBody.position.y = -frame.crouch;
  chestRig.rotation.x = frame.lean;
  headRig.rotation.set(-frame.lean * 0.4 + frame.crouch * 0.48, 0, 0);
  for (const [index, rig] of limbRig.entries()) {
    const { base } = rig;
    const sole = ship.worldToLocal(frame.feet[index]);
    const foot = sole.add(base.bootPosition.clone().sub(base.bootSolePosition));
    const ankle = foot.clone().add(new THREE.Vector3(0, 0.055, -0.045));
    const hip = base.hipPosition.clone();
    hip.y -= 0.035 + frame.crouch * 0.62;
    const reach = hip.clone().sub(ankle);
    const limit = astronautAnatomy.thigh + astronautAnatomy.shin - 0.012;
    if (reach.length() > limit) hip.copy(ankle).add(reach.setLength(limit));
    poseAstronautLeg(rig, hip, ankle, foot, new THREE.Euler());
    rig.shoulder.position.copy(base.shoulderPosition).sub(chestRestPosition)
      .applyQuaternion(chestRig.quaternion).add(chestRig.position).add(upperBody.position);
    rig.shoulderRing.position.copy(rig.shoulder.position)
      .add(base.shoulderRingPosition.clone().sub(base.shoulderPosition));
    const hand = base.glovePosition.clone().add(upperBody.position);
    const gripTarget = ship.worldToLocal(frame.hands[index]);
    rig.glove.position.copy(hand).lerp(gripTarget, frame.grip);
    poseAstronautArms(rig, { wristRotation: rig.glove.quaternion });
    poseAstronautHand(rig, frame.grip);
    rig.isFootPlanted = false;
  }
}

function finishTruckExit(immediate = false) {
  truckLaserFiring = false;
  primaryTruckLaser.stop(true);
  ship.position.copy(immediate ? safeTruckExit() : garage.entryPath[0]);
  truckDrive.state.speed = 0;
  garage.applyTruckPose(truckDrive.state);
  Object.assign(state, truckRide.previousView);
  ship.rotation.set(0, state.faceYaw, 0);
  truckRide = null;
  truckTouchInput.clear();
  if (immediate) garage.resetTruckDoor();
  else {
    garage.setTruckDoor(false);
    audio.play('door', 0.45, garage.entryPath[0]);
  }
  activeKeys.clear();
  updateMovementInputs();
  setDefaultCameraPerspective();
}

spaceTruckHint.addEventListener('click', interactWithSpaceTruck);
for (const button of truckTouchControls.querySelectorAll('[data-truck-control]')) {
  button.addEventListener('pointerdown', event => {
    if (truckTouchControls.hidden) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    truckTouchInput.set(event.pointerId, button.dataset.truckControl);
  });
  button.addEventListener('lostpointercapture', event => truckTouchInput.delete(event.pointerId));
}
truckPartHint.addEventListener('click', () => collectTruckPart());
document.querySelector('#truck-repair-close').addEventListener('click', () => truckRepairMenu.close());
truckRepairConfirm.addEventListener('click', () => {
  const supplies = truckRepairMenu.dataset.partner === 'true' ? partnerVitals : state;
  if (!state.running || !truckRepairMenu.open || !repairTruck(state, supplies)) return;
  syncTruckRepairProps();
  updateInventoryResources();
  audio.play('buy');
  truckRepairMenu.close();
  curseMessage.show('Space-Truck repariert · Einstieg möglich', { keepHistory: false });
});
truckRepairMenu.addEventListener('close', () => {
  if (pausedAt !== null) dayStartedAt += performance.now() - pausedAt;
  pausedAt = null;
  updateSpaceTruckHint();
  if (state.running) captureGameMouse();
});

function refreshTradingTerminal(partner = false) {
  const { buy, sell, prefix } = tradingWindows[Number(partner)];
  const english = document.documentElement.lang === 'en';
  const wallet = partner ? partnerVitals : state;
  buy.querySelector(`#${prefix}trade-balance`).textContent = `${wallet.cors} Cors`;
  sell.querySelector(`#${prefix}sell-balance`).textContent = `${wallet.cors} Cors`;
  const list = buy.querySelector('.trade-products');
  for (const item of catalog) {
    let button = list.querySelector(`[data-product="${item.id}"]`);
    if (!button) {
      const card = document.createElement('article');
      const price = document.createElement('p');
      price.textContent = `${item.cors} Cors`;
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.product = item.id;
      button.addEventListener('click', () => {
        const result = item.id === 'passkey' ? purchase(state, item.id, wallet) : purchase(wallet, item.id);
        (partner ? partnerAudio : audio).play(result === 'success' ? 'buy' : 'ui');
        buy.querySelector('.trade-status').textContent = result === 'success' ? 'Kauf erfolgreich.' : 'Kauf nicht möglich.';
        updateHud();
        updateInventoryResources();
      });
      card.append(document.createElement('h3'), price, button);
      list.append(card);
    }
    button.parentElement.firstChild.textContent = (english ? item.english : item.name) + (item.id === 'laser' ? ` (${wallet.laserLevel}/3)` : item.id === 'jetpack' ? ` (${wallet.jetpackLevel}/2)` : item.id === 'scanner' ? ` (${wallet.scannerLevel}/3)` : '');
    const maximum = item.id === 'medical' ? wallet.health >= 100 : item.id === 'laser' ? wallet.laserLevel >= 3 : item.id === 'jetpack' ? wallet.jetpackLevel >= 2 : item.id === 'scanner' ? wallet.scannerLevel >= 3 : item.id === 'passkey' ? state.passKey >= 1 : false;
    button.textContent = maximum ? (english ? 'Maximum reached' : 'Maximum erreicht') : (english ? 'Buy' : 'Kaufen');
    button.disabled = maximum || wallet.cors < item.cors;
  }
  const sales = sell.querySelector('.trade-sales');
  for (const item of resourceMarket) {
    const count = resourceAmount(wallet, item.id);
    let card = sales.querySelector(`[data-resource="${item.id}"]`);
    if (!card) {
      card = document.createElement('article');
      card.dataset.resource = item.id;
      card.append(document.createElement('h3'));
      for (const all of [false, true]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset[all ? 'sellAll' : 'sell'] = item.id;
        button.addEventListener('click', () => {
          const amount = all ? resourceAmount(wallet, item.id) : 1;
          const result = sellResource(wallet, item.id, amount);
          (partner ? partnerAudio : audio).play(result === 'success' ? 'buy' : 'ui');
          sell.querySelector(`#${prefix}sell-status`).textContent = result === 'success' ? 'Rohstoffe verkauft.' : 'Verkauf nicht möglich.';
          updateHud();
          updateInventoryResources();
        });
        card.append(button);
      }
      sales.append(card);
    }
    card.firstChild.textContent = `${english ? item.english : item.name} · ${count} ${english ? 'items' : 'Stück'}`;
    [...card.querySelectorAll('button')].forEach((button, index) => {
      const all = index === 1;
      const amount = all ? count : 1;
      button.textContent = `${all ? (english ? 'Sell all' : 'Alle verkaufen') : (english ? 'Sell 1' : '1 verkaufen')} · +${amount * item.cors} Cors`;
      button.disabled = count < 1;
    });
  }
}

function refreshOpenTradingWindows() {
  if (playerTradeWindow()) refreshTradingTerminal();
  if (playerTradeWindow(true)) refreshTradingTerminal(true);
}

function interactAsPartner() {
  if (!isSplitScreenActive() || screenshotMode || isSleeping || playerPanel(true) || globalDialog()) return;
  getPartnerInteraction()?.activate?.();
}
partnerTradeHint.addEventListener('click', interactAsPartner);

function enterPartnerVehicle(mode) {
  if (mode === 'spacecraft' && !partnerVitals.spacecraftRepaired) return;
  splitScreenPartner.stop();
  partnerVehicles.enter(mode);
  partnerVehicles.follow(splitScreenPartner.avatar, splitScreenPartner.camera);
  splitScreenPartner.avatar.visible = false;
  partnerAudio?.play(mode === 'truck' ? 'door' : 'canopy');
}

function getPartnerInteraction() {
  const position = splitScreenPartner.avatar.position;
  if (partnerOnLift || playerDeaths[1]) return null;
  if (nearbyPlayerGrave(1)) return { label: 'Sachen aus dem Grab holen', activate: () => recoverPlayerGrave(1) };
  if (partnerSeatedBench) return { label: 'Aufstehen', activate: togglePartnerBenchSeat };
  if (partnerVehicles?.mode === 'truck') {
    return {
      label: Math.abs(partnerVehicles.drive.state.speed) > 0.05 ? 'Zum Aussteigen anhalten' : 'Aus dem Space-Truck aussteigen',
      activate: () => {
        const exit = partnerVehicles.leave(() => findTruckExit(partnerVehicles.garage, partnerVehicles.drive));
        if (exit) {
          partnerAudio?.play('door');
          leavePartnerVehicle(exit, partnerVehicles.drive.state.yaw);
        }
      },
    };
  }
  if (partnerVehicles?.mode === 'spacecraft') {
    return partnerVehicles.spacecraft.isLanded()
      ? { label: 'Raumschiff verlassen', activate: () => { partnerVehicles.leave(); partnerAudio?.play('canopy'); } }
      : { label: 'Zum Aussteigen landen' };
  }
  if (partnerVehicles?.garage.nearLockedGate(position)) {
    return { label: 'Garage verschlossen · Lies den letzten Eintrag im verlassenen Gebäude.' };
  }
  if (partnerVehicles?.garage.nearTruckDoor(position)) {
    if (!state.truckRepaired) return { label: 'Space-Truck reparieren', activate: () => openTruckRepairMenu(true) };
    return { label: 'In den Space-Truck einsteigen', activate: () => enterPartnerVehicle('truck') };
  }
  if (partnerVehicles?.spacecraft.nearEntrance(position)) {
    if (!partnerVitals.spacecraftRepaired) {
      return { label: 'Raumschiff reparieren', activate: () => repairSpacecraftForPlayer(true) };
    }
    return { label: 'In Raumschiff einsteigen', activate: () => enterPartnerVehicle('spacecraft') };
  }
  if (watchtower.nearTerminal(position)) {
    return { label: 'Wachturm-Terminal öffnen', activate: () => openWatchtowerTerminal(true) };
  }
  if (watchtower.lift.near(position)) {
    return { label: watchtower.lift.hint(position).replace(/^F · /, ''), activate: () => activateTowerLift(true) };
  }
  if (spaceTreasure.near(position, state, partnerVitals)) {
    return {
      label: !state.treasureExcavated ? 'Space-Schatztruhe ausgraben'
        : state.treasureOpened ? 'Landestütze bergen' : 'Space-Schatztruhe öffnen',
      activate: () => interactWithTreasure(true),
    };
  }
  const part = availableTruckPart(position);
  if (part) return {
    label: part.canister ? 'Gelben Kanister nehmen' : 'Stoßstange nehmen',
    activate: () => collectTruckPart(position),
  };
  if (abandonedBuilding.nearTerminal(position)) {
    return {
      label: state.archiveActivated ? 'Notfallarchiv lesen' : 'Archivterminal aktivieren · 50 Cors',
      activate: () => openArchiveTerminal(true),
    };
  }
  if (abandonedBuilding.nearDoor(position) && !state.abandonedUnlocked) {
    if (!state.passKey) return { label: 'Pass-Key am Handelsterminal kaufen' };
    return { label: 'Tür mit Pass-Key aufschließen', activate: unlockAbandonedBuilding };
  }
  if (!truckRide && garage.nearTruck(position)) {
    if (!state.truckRepaired) return { label: 'Space-Truck reparieren', activate: () => openTruckRepairMenu(true) };
    if (garage.nearTruckDoor(position) && garage.isTruckDoorClosed()) {
      return {
        label: 'Seitentür öffnen',
        activate: () => {
          garage.setTruckDoor(true);
          partnerAudio?.play('door', 0.65, garage.entryPath[0]);
        },
      };
    }
  }
  const bench = planetaryBase.nearestBench(position);
  if (bench && bench !== seatedBench && splitScreenPartner.motionState.flightHeight <= 0.2) {
    return { label: 'Hinsetzen', activate: togglePartnerBenchSeat };
  }
  if (planetaryBase.canTrade(position)) return { label: 'Handelsterminal öffnen', activate: () => openTradingTerminal(true) };
  return null;
}

function unlockAbandonedBuilding() {
  if (!state.passKey || state.abandonedUnlocked) return;
  state.abandonedUnlocked = 1;
  abandonedBuilding.setUnlocked(true);
  audio.play('door', 1, { x: abandonedLocation.x, y: abandonedLocation.ground + 2, z: abandonedLocation.z + 8 });
}

function openTradingTerminal(partner = false) {
  const position = partner ? splitScreenPartner.avatar.position : ship.position;
  if (!state.running || playerDeaths[Number(partner)] || playerPanel(partner) || globalDialog() || isSleeping || screenshotMode
    || !planetaryBase.canTrade(position)) return;
  const { buy, sell } = tradingWindows[Number(partner)];
  const split = isSplitScreenActive();
  const tools = playerTools[Number(partner)];
  tools.jetpack.release();
  tools.laser.release();
  if (partner) {
    splitScreenPartner.stop();
    partnerAudio.silence();
    partnerAudio.play('ui');
  } else {
    state.laserActive = state.jetpackActive = truckLaserFiring = false;
    state.mouseMoveUntil = 0;
    activeKeys.clear();
    clearControllerInput();
    updateMovementInputs();
    state.depthVelocity = state.steerVelocity = 0;
    audio.silence();
    audio.play('ui');
  }
  for (const dialog of [buy, sell]) {
    const label = dialog.querySelector('[data-trader-name]');
    label.hidden = !split;
    label.textContent = playerNames[Number(partner)];
  }
  buy.querySelector('.trade-status').textContent = '';
  refreshTradingTerminal(partner);
  if (split) {
    buy.dataset.side = sell.dataset.side = partner ? 'right' : 'left';
    buy.show();
  } else {
    pausedAt = performance.now();
    buy.showModal();
  }
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
function openWatchtowerTerminal(partner = false) {
  const position = partner ? splitScreenPartner.avatar.position : ship.position;
  if(!state.running || playerPanel(partner) || globalDialog() || !watchtower.nearTerminal(position))return;
  pausedAt=performance.now();
  state.laserActive=state.jetpackActive=false;
  activeKeys.clear();state.mouseMoveUntil=0;state.mouseSteer=state.mouseDepth=0;
  updateMovementInputs();state.depthVelocity=state.steerVelocity=0;
  towerMenu.dataset.partner = String(partner);
  towerMenu.showModal();
  updateTreasureUI();
  audio.play('ui');
  if(document.pointerLockElement===canvas)document.exitPointerLock();
}
document.querySelector('#watchtower-hint').addEventListener('click', () => openWatchtowerTerminal());
function activateTowerLift(partner = false) {
  const position = partner ? splitScreenPartner.avatar.position : ship.position;
  if(!state.running || playerPanel(partner) || globalDialog()) return;
  const result=watchtower.lift.activate(position);
  if (result === 'riding') partnerOnLift = partner;
  if (result && partner) {
    splitScreenPartner.stop();
    partnerVitals.fallDistance = 0;
    if (partnerOnLift) splitScreenPartner.followLift(watchtower.lift.carry);
    partnerAudio?.play('door');
    return;
  }
  if(!result)return;
  state.laserActive=state.jetpackActive=false;state.fallDistance=0;
  activeKeys.clear();state.mouseMoveUntil=0;state.mouseSteer=state.mouseDepth=0;
  updateMovementInputs();state.depthVelocity=state.steerVelocity=0;
  if(result==='riding')state.flightHeight=ship.position.y-1-terrainHeight(ship.position.x,ship.position.z);
  audio.play('door');captureGameMouse();
}
document.querySelector('#watchtower-lift-hint').addEventListener('click', () => activateTowerLift());
document.querySelector('#treasure-scan').addEventListener('click',()=>{
  if(!towerMenu.open)return;
  if(spaceTreasure.startScan(state)==='started')audio.play('scan');
  updateTreasureUI();
});
document.querySelector('#watchtower-close').addEventListener('click',()=>{
  if(towerMenu.dataset.partner !== 'true' && canRecoverLandingStrut(state)) {
    state.faceYaw=state.cameraOrbitYaw=Math.atan2(treasureLocation.x-ship.position.x,treasureLocation.z-ship.position.z);
    state.cameraPitch=0;
  }
  towerMenu.close();
});
towerMenu.addEventListener('close',()=>{
  if(pausedAt!==null)dayStartedAt+=performance.now()-pausedAt;
  pausedAt=null;
  if(state.running)captureGameMouse();
});

function updateTreasureUI() {
  const english=document.documentElement.lang==='en';
  const visitor = towerMenu.open && towerMenu.dataset.partner === 'true' ? partnerVitals : state;
  const strutAvailable = canRecoverLandingStrut(state, visitor);
  const scanning=spaceTreasure.scanning(),progress=Math.floor(spaceTreasure.progress()*100);
  const scan=document.querySelector('#treasure-scan');
  scan.disabled=scanning;
  scan.setAttribute('aria-busy',String(scanning));
  scan.setAttribute('aria-pressed',String(scanning||!!state.treasureScanned));
  const bar=document.querySelector('#treasure-scan-progress');bar.hidden=!scanning;
  bar.setAttribute('aria-valuenow',String(progress));bar.firstElementChild.style.width=`${progress}%`;
  const status=scanning ? (english?`Scanning underground … ${progress} %`:`Untergrund wird gescannt … ${progress} %`)
    : state.treasureOpened && !strutAvailable ? (english?'Chest recovered · Landing strut secured.':'Schatztruhe geborgen · Landestütze gesichert.')
    : state.treasureScanned ? (english?'Scan complete · Space treasure chest marked.':'Scan abgeschlossen · Space-Schatztruhe markiert.') : '';
  const statusElement=document.querySelector('#watchtower-status');
  if(statusElement.textContent!==status)statusElement.textContent=status;
  const close=document.querySelector('#watchtower-close');
  const closeText=strutAvailable ? (english?'Show dig site':'Fundstelle anzeigen') : (english?'Close':'Schließen');
  if(close.textContent!==closeText)close.textContent=closeText;
  const available=state.running&&!playerPanel()&&!globalDialog()&&!aboardSpacecraft;
  const hint=document.querySelector('#treasure-hint');hint.hidden=!available||!spaceTreasure.near(ship.position,state);
  const hintText=!state.treasureExcavated ? 'F · Space-Schatztruhe ausgraben'
    : spaceTreasure.excavating() ? 'Space-Schatztruhe wird ausgegraben …'
    : state.treasureOpened ? 'F · Landestütze bergen' : 'F · Space-Schatztruhe öffnen · Landestütze bergen';
  const englishHint=!state.treasureExcavated ? 'F · Excavate space treasure chest'
    : spaceTreasure.excavating() ? 'Excavating space treasure chest …'
    : state.treasureOpened ? 'F · Recover landing strut' : 'F · Open space treasure chest · Recover landing strut';
  const text=english?englishHint:hintText;if(hint.textContent!==text)hint.textContent=text;
  hint.disabled=!!state.treasureExcavated&&spaceTreasure.excavating();
  const marker=document.querySelector('#treasure-marker');
  marker.hidden = !available || !canRecoverLandingStrut(state);
  if(!marker.hidden) {
    const placement=positionWaypoint(spaceTreasure.markerPosition,camera,primaryViewWidth(),innerHeight);
    marker.classList.toggle('is-offscreen',placement.offscreen);
    marker.style.left=`${placement.x}px`;marker.style.top=`${placement.y}px`;
    marker.querySelector('.treasure-waypoint-arrow').style.transform=`rotate(${placement.angle}deg)`;
    document.querySelector('#treasure-distance').textContent=`${Math.round(Math.hypot(treasureLocation.x-ship.position.x,treasureLocation.z-ship.position.z))} m`;
  }
}
function interactWithTreasure(partner = false) {
  if(!state.running || playerPanel(partner) || globalDialog()) return;
  const position = partner ? splitScreenPartner.avatar.position : ship.position;
  const items = partner ? partnerVitals : state;
  const effectsAudio = partner ? partnerAudio : audio;
  const result = spaceTreasure.interact(state, position, items);
  if(result==='excavated') {
    effectsAudio.play('groundImpact');curseMessage.show('Space-Schatztruhe wird ausgegraben …');
  } else if(result==='opened') {
    effectsAudio.play('buy');curseMessage.show('Landestütze geborgen · Für die Reparatur des Raumschiffs.');
    updateInventoryResources();
  }
  updateTreasureUI();
}
document.querySelector('#treasure-hint').addEventListener('click', () => interactWithTreasure());

function openArchiveTerminal(partner = false) {
  const position = partner ? splitScreenPartner.avatar.position : ship.position;
  if (!state.running || playerPanel(partner) || globalDialog() || !abandonedBuilding.nearTerminal(position)) return;
  const items = partner ? partnerVitals : state;
  const activation = activateArchive(state, items);
  if (activation === 'funds') {
    audio.play('ui');
    curseMessage.show('Zur Aktivierung des Archivterminals brauchst du 50 Cors.');
    return;
  }
  if (activation === 'success') {
    audio.play('buy'); updateHud(); updateInventoryResources();
  }
  state.laserActive = state.jetpackActive = false;
  state.mouseMoveUntil = 0; state.mouseSteer = state.mouseDepth = 0;
  activeKeys.clear(); updateMovementInputs();
  state.depthVelocity = state.steerVelocity = 0;
  audio.play('ui');
  document.querySelector('#archive-close').textContent = items.spacecraftRepaired || items.fuelTank
    ? 'Schließen' : 'Eintrag gelesen · Treibstofftank bergen';
  archiveMenu.dataset.partner = String(partner);
  archiveMenu.showModal();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
document.querySelector('#archive-close').addEventListener('click', () => {
  if (state.running && archiveMenu.open) {
    const partner = archiveMenu.dataset.partner === 'true';
    const items = partner ? partnerVitals : state;
    const hadTank = items.fuelTank;
    if (recoverFuelTank(state, items)) {
      garage.setLocked(false);
      syncPartnerVehicleProgress();
      updateInventoryResources();
      if (!hadTank && items.fuelTank) {
        (partner ? partnerAudio : audio).play('buy');
        curseMessage.show('Treibstofftank geborgen · Zusätzlich brauchst du die Landestütze aus der Schatztruhe, 20 Kupfer, 100 Salz und 30 Kristalle plus 20 blaue Kristalle.');
      }
    }
  }
  archiveMenu.close();
});
archiveMenu.addEventListener('close', () => {
  if (state.running) captureGameMouse();
});
terminalHint.addEventListener('click', () => openTradingTerminal());
tradingWindows.forEach(({ buy, sell, prefix }, index) => {
  buy.querySelector('.trade-sell-open').addEventListener('click', () => {
    if (!buy.open || sell.open) return;
    sell.querySelector(`#${prefix}sell-status`).textContent = '';
    refreshTradingTerminal(index === 1);
    if (buy.dataset.side) {
      buy.inert = true;
      sell.show();
    } else sell.showModal();
  });
  sell.querySelector(`#${prefix}sell-close`).addEventListener('click', () => sell.close());
  buy.querySelector(`#${prefix}trade-close`).addEventListener('click', () => buy.close());
  sell.addEventListener('close', () => {
    if (sell.open) return;
    buy.inert = false;
    if (buy.open && !buy.dataset.side) buy.querySelector('.trade-sell-open').focus({ preventScroll: true });
  });
  buy.addEventListener('close', () => {
    if (buy.open) return;
    sell.close();
    if (buy.dataset.side) {
      delete buy.dataset.side;
      delete sell.dataset.side;
    } else if (pausedAt !== null) {
      dayStartedAt += performance.now() - pausedAt;
      pausedAt = null;
    }
    if (state.running) captureGameMouse();
  });
});


function updateBenchMarkers() {
  const available = state.running && !playerPanel() && !globalDialog();
  const nearest = available && !seatedBench ? planetaryBase.nearestBench(ship.position) : null;
  planetaryBase.benches.forEach((bench, index) => {
    const marker = benchMarkers[index];
    marker.hidden = bench !== nearest || bench === partnerSeatedBench;
    if (marker.hidden) return;
    benchProjection.copy(bench.marker).project(camera);
    marker.hidden = benchProjection.z < -1 || benchProjection.z > 1 || Math.abs(benchProjection.x) > 1 || Math.abs(benchProjection.y) > 1;
    marker.style.left = `${(benchProjection.x + 1) * primaryViewWidth() / 2}px`;
    marker.style.top = `${(1 - benchProjection.y) * innerHeight / 2}px`;
  });
  document.querySelector('#stand-hint').hidden = !available || !seatedBench;
}
function toggleBenchSeat() {
  if (!state.running || playerPanel() || globalDialog()) return;
  if (seatedBench) {
    ship.position.copy(seatedBench.stand);
    seatedBench = null;
    updateRunAnimation(0, 0, 1, 0);
  } else {
    const bench = planetaryBase.nearestBench(ship.position);
    if (!bench || bench === partnerSeatedBench || state.flightHeight > 0.2) return;
    seatedBench = bench;
    ship.position.copy(bench.seat);
    state.faceYaw = bench.yaw;
    state.cameraOrbitYaw = bench.yaw + (state.firstPerson ? 0 : Math.PI / 3);
  }
  audio.play('seat');
  activeKeys.clear();
  state.depthInput = state.steer = state.depthVelocity = state.steerVelocity = 0;
  state.flightHeight = state.flightVelocity = state.jetpackBurn = 0;
  state.jetpackActive = state.laserActive = state.sprinting = false;
  ship.rotation.set(0, state.faceYaw, 0);
  updateMovementInputs();
}
function togglePartnerBenchSeat() {
  const bench = partnerSeatedBench ?? planetaryBase.nearestBench(splitScreenPartner.avatar.position);
  if (!bench || bench === seatedBench) return;
  const position = partnerSeatedBench ? bench.stand : bench.seat;
  partnerSeatedBench = partnerSeatedBench ? null : bench;
  splitScreenPartner.reset(ship.position, state.faceYaw, [position.x, position.z, bench.yaw, 0]);
  if (partnerSeatedBench) splitScreenPartner.followLift(point => point.copy(bench.seat));
  partnerAudio?.play('seat');
}

function applySeatedPose(body = upperBody, limbs = limbRig) {
  body.position.y = -0.3;
  for (const rig of limbs) {
    const x = rig.side * 0.18;
    rig.hip.position.set(x, -0.29, 0.02);
    rig.thighRing.position.set(x, -0.29, 0.16);
    rig.thighRing.rotation.set(Math.PI / 2, 0, 0);
    rig.upperLeg.position.set(x, -0.3, 0.27);
    rig.upperLeg.rotation.set(Math.PI / 2, 0, 0);
    rig.leg.position.set(x, -0.565, 0.54);
    rig.leg.rotation.set(0, 0, 0);
    rig.kneePad.position.set(x, -0.3, 0.64);
    rig.knee.position.set(x, -0.3, 0.54);
    rig.ankleRing.position.set(x, -0.82, 0.54);
    rig.boot.position.set(x, -0.91, 0.67);
    rig.boot.rotation.set(0, 0, 0);
    rig.bootSole.position.set(x, -1.0, 0.69);
    rig.bootSole.rotation.set(0, 0, 0);
    rig.shoulder.position.y -= 0.3;
    rig.shoulderRing.position.y -= 0.3;
    rig.glove.position.set(rig.side * 0.4, -0.08, 0.3);
    poseAstronautArms(rig);
    rig.isFootPlanted = false;
  }
}

function sleepUntilMorning({ dialog, elements, partner }) {
  if (!state.running || !dialog.open || isSleeping) return;
  if (playerGraves.holdsEquipment(Number(partner))) return;
  const status = elements['sleep-status'];
  const airborne = partner
    ? splitScreenPartner.motionState.flightHeight > 0.2 || (partnerVehicles?.mode === 'spacecraft' && !partnerVehicles.spacecraft.isLanded())
    : state.flightHeight > 0.2 || (aboardSpacecraft && !spacecraft.isLanded());
  if (airborne) {
    status.textContent = 'Lande zuerst, um den Schlafsack zu benutzen.';
    return;
  }
  const elapsed = ((pausedAt ?? performance.now()) - dayStartedAt) / 1000;
  const cycle = (initialSunAngle / Math.PI * daylightDuration + elapsed) % dayDuration;
  if (cycle < daylightDuration) {
    status.textContent = 'Du kannst den Schlafsack nur nachts benutzen.';
    return;
  }
  const morningElapsed = elapsed + dayDuration - cycle;
  if (!state.curseLifted) sandworm.updateDawn(elapsed, dayDuration, ship.position, state.faceYaw);
  state.laserActive = state.jetpackActive = false;
  state.depthVelocity = state.steerVelocity = 0;
  activeKeys.clear(); updateMovementInputs();
  splitScreenPartner.stop();
  curseMessage.hide();
  audio.silence();
  partnerAudio?.silence();
  (partner ? partnerAudio : audio)?.play('sleep');
  isSleeping = true;
  sleepOverlay.hidden = false;
  sleepFade = sleepOverlay.animate([
    { opacity: 0, offset: 0 },
    { opacity: 1, offset: 1 / 7 },
    { opacity: 1, offset: 6 / 7 },
    { opacity: 0, offset: 1 },
  ], { duration: 7000, fill: 'forwards', easing: 'linear' });
  for (const { dialog } of inventoryWindows) dialog.close();
  sleepTimer = setTimeout(() => {
    sleepTimer = null;
    // Prepare dawn while still black, before gently revealing the morning.
    dayStartedAt = performance.now() - morningElapsed * 1000;
    if (!state.curseLifted) sandworm.updateDawn(morningElapsed, dayDuration, ship.position, state.faceYaw);
    updateSunAndKeyLight();
    updateChestFlashlight();
    renderGameScene();
    sleepTimer = setTimeout(() => {
      sleepTimer = null;
      isSleeping = false;
      sleepOverlay.hidden = true;
      sleepFade?.cancel();
      sleepFade = null;
      captureGameMouse();
    }, 1000);
  }, 6000);
}

function activateWormHorn({ dialog, elements, partner }) {
  const items = partner ? partnerVitals : state;
  if (!state.running || !dialog.open || items.wormHorns < 1 || state.curseLifted) return;
  if (!sandworm.isPresent()) {
    elements['sleep-status'].textContent = 'Das Wurmhorn funktioniert nur, wenn der Sandwurm da ist.';
    return;
  }
  audio.play('horn');
  items.wormHorns -= 1;
  state.curseLifted = true;
  sandworm.repel(true);
  curseMessage.show(freedomMessageText);
  curseMessage.remember();
  updateInventoryResources();
  dialog.close();
}

document.querySelector('#language-select').addEventListener('change', updateInventoryResources);
