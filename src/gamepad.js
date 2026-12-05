// Standard browser mapping covers Xbox pads and mapped PlayStation controllers.
export const controllerLookPixelsPerSecond = { x: 650, y: 600 };

export function createTapHoldButton(holdSeconds = 0.22) {
  let index = null;
  let elapsed = 0;
  return (pad, delta, enabled) => {
    if (!pad || !enabled || (index !== null && index !== pad.index)) {
      index = null;
      elapsed = 0;
      return { tap: false, held: Boolean(pad?.buttons[0]) };
    }
    if (pad.buttons[0]) {
      if (pad.pressed[0]) {
        index = pad.index;
        elapsed = 0;
      }
      if (index === null) return { tap: false, held: true };
      elapsed += delta;
      return { tap: false, held: elapsed >= holdSeconds };
    }
    const tap = index !== null && elapsed < holdSeconds;
    index = null;
    elapsed = 0;
    return { tap, held: false };
  };
}

export function stick(x = 0, y = 0, deadzone = 0.18) {
  const length = Math.hypot(x, y);
  if (length <= deadzone) return [0, 0];
  // Fine control near the center, while preserving full travel at the edge.
  const amount = Math.min(1, (length - deadzone) / (1 - deadzone));
  const scale = Math.pow(amount, 1.5) / length;
  return [x * scale, y * scale];
}

function isPlayablePad(pad) {
  return pad?.connected && (pad.mapping === 'standard'
    || (pad.mapping === '' && pad.axes.length >= 2 && pad.buttons.length >= 8));
}

export function createGamepadReader() {
  let index = null;
  let previous = [];
  return function read(pads = []) {
    const available = Array.from(pads).filter(isPlayablePad);
    const pad = available.find(pad => pad.index === index) ?? available[0];
    if (!pad) { index = null; previous = []; return null; }
    if (index !== pad.index) previous = [];
    index = pad.index;
    const standard = pad.mapping === 'standard';
    // Unmapped pads can supply a left stick without reliable button or right-stick assignments.
    const buttons = Array.from({ length: 17 }, (_, i) => standard && Boolean(pad.buttons[i]?.pressed || pad.buttons[i]?.value > 0.5));
    const pressed = buttons.map((down, i) => down && !previous[i]);
    previous = buttons;
    const [x, y] = stick(pad.axes[0], pad.axes[1]);
    const [lookX, lookY] = standard ? stick(pad.axes[2], pad.axes[3]) : [0, 0];
    return { index, standard, x, y, lookX, lookY, buttons, pressed,
      active: buttons.some(Boolean) || Boolean(x || y || lookX || lookY) };
  };
}

export function createPlayerGamepadReader() {
  const readPrimary = createGamepadReader();
  const readPartner = createGamepadReader();
  let primaryIndex = null;
  let partnerIndex = null;
  let previousSingleOwner = 0;
  return (pads, multiplayer, singleOwner = 0) => {
    const available = pads.filter(isPlayablePad);
    const ownerChanged = singleOwner !== previousSingleOwner;
    previousSingleOwner = singleOwner;
    if (!multiplayer) {
      primaryIndex = partnerIndex = null;
      readPartner([]);
      return [readPrimary(available), null];
    }

    let primary = available.find(pad => pad.index === primaryIndex);
    let partner = available.find(pad => pad.index === partnerIndex);
    if (available.length === 1 && (ownerChanged || (!primary && !partner))) {
      if (singleOwner === 1 ? primary : partner) [primaryIndex, partnerIndex] = [partnerIndex, primaryIndex];
      primary = singleOwner === 0 ? available[0] : undefined;
      partner = singleOwner === 1 ? available[0] : undefined;
    } else {
      const unassigned = available.filter(pad => pad !== primary && pad !== partner);
      primary ??= unassigned.shift();
      partner ??= unassigned.shift();
    }
    if (primary) primaryIndex = primary.index;
    if (partner) partnerIndex = partner.index;
    return [readPrimary([primary]), readPartner([partner])];
  };
}
