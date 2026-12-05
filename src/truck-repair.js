export const TRUCK_COPPER_COST = 10;
export const TRUCK_CANISTER_COUNT = 3;

export function canRepairTruck(state, supplies = state) {
  return state.truckRepaired !== 1 && state.truckCanister > 0
    && state.truckBumper === 1 && supplies.copper >= TRUCK_COPPER_COST;
}

export function repairTruck(state, supplies = state) {
  if (!canRepairTruck(state, supplies)) return false;
  supplies.copper -= TRUCK_COPPER_COST;
  state.truckRepaired = 1;
  // Keep the pickup flags so the collected props stay gone after the parts are installed.
  return true;
}
