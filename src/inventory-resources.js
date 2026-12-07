const resourceFields = {
  stone: 'stones',
  copper: 'copper',
  gold: 'gold',
  salt: 'salt',
  crystal: 'crystals',
  'blue-crystal': 'crystals',
};

export function resourceAmount(items, kind) {
  if (!Object.hasOwn(resourceFields, kind)) return 0;
  if (kind === 'blue-crystal') return items.blueCrystals ?? 0;
  const count = items[resourceFields[kind]] ?? 0;
  return kind === 'crystal' ? count - (items.blueCrystals ?? 0) : count;
}

export function adjustResource(items, kind, change) {
  const field = resourceFields[kind];
  items[field] = (items[field] ?? 0) + change;
  if (kind === 'blue-crystal') items.blueCrystals = (items.blueCrystals ?? 0) + change;
}

export function transferResource(source, recipient, kind, amount) {
  if (source === recipient || !Object.hasOwn(resourceFields, kind) || !Number.isSafeInteger(amount) || amount <= 0) return false;
  if (!Number.isSafeInteger(resourceAmount(source, kind)) || resourceAmount(source, kind) < amount) return false;
  const field = resourceFields[kind];
  if (!Number.isSafeInteger((recipient[field] ?? 0) + amount)) return false;
  adjustResource(source, kind, -amount);
  adjustResource(recipient, kind, amount);
  return true;
}
