export const LANDING_STRUT_COPPER_COST = 20;
export const SPACECRAFT_SALT_COST = 100;

export function activateArchive(state, wallet = state) {
  if (state.archiveActivated === 1) return 'active';
  if ((wallet.cors || 0) < 50) return 'funds';
  wallet.cors -= 50;
  state.archiveActivated = 1;
  return 'success';
}

export function recoverFuelTank(state, player = state) {
  if (state.archiveActivated !== 1) return false;
  const firstRead = !state.archiveRead;
  const canCollect = !player.spacecraftRepaired && !player.fuelTank;
  state.archiveRead = 1;
  if (canCollect) player.fuelTank = 1;
  return firstRead || canCollect;
}

export function spacecraftRepairBlocker(player) {
  if (player.spacecraftRepaired === 1) return 'repaired';
  if (player.fuelTank !== 1) return 'tank';
  if (player.landingStrut !== 1) return 'landing-strut';
  if ((player.blueCrystals || 0) < 20) return 'blue-crystals';
  if (player.crystals < 50) return 'crystals';
  if ((player.copper || 0) < LANDING_STRUT_COPPER_COST) return 'copper';
  if ((player.salt || 0) < SPACECRAFT_SALT_COST) return 'salt';
  return null;
}

export function repairSpacecraft(player) {
  const blocker = spacecraftRepairBlocker(player);
  if (blocker) return blocker;
  player.crystals -= 50;
  player.copper -= LANDING_STRUT_COPPER_COST;
  player.salt -= SPACECRAFT_SALT_COST;
  // Reserve the 20 blue crystals, then spend the other 30 purple-first.
  player.blueCrystals = Math.min(player.blueCrystals - 20, player.crystals);
  player.fuelTank = 0;
  player.landingStrut = 0;
  player.spacecraftRepaired = 1;
  return 'success';
}
