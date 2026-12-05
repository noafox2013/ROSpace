export function createToolCooldown(duration) {
  let remaining = 0;
  let active = false;

  function release() {
    if (active) remaining = duration;
    active = false;
  }

  return {
    get active() { return active; },
    release,
    advance(delta) {
      const next = remaining - delta;
      remaining = next > 1e-9 ? next : 0;
    },
    hold(requested) {
      if (!requested) release();
      else if (remaining === 0) active = true;
      return active;
    },
    trigger() {
      release();
      if (remaining > 0) return false;
      remaining = duration;
      return true;
    },
    reset() { active = false; remaining = 0; },
  };
}
