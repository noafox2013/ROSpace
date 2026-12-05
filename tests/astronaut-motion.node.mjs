import assert from 'node:assert/strict';
import { sampleAstronautStep, sampleAstronautFlight } from '../src/astronaut-rig.js';

// The foot must pass through push-off and touchdown without a position or
// velocity discontinuity, including when the cycle wraps to the next step.
const epsilon = 0.00001;
for (const sprint of [0, 0.5, 1]) {
  for (const boundary of [0, Math.PI * 2 * sampleAstronautStep(0, 1, sprint).stance, Math.PI * 2]) {
    for (const field of ['travel', 'lift', 'roll']) {
      const before = sampleAstronautStep(boundary - epsilon, 1, sprint)[field];
      const at = sampleAstronautStep(boundary, 1, sprint)[field];
      const after = sampleAstronautStep(boundary + epsilon, 1, sprint)[field];
      assert.ok(Math.abs(after - before) < 0.0001, `${field}: position jumps at ${boundary}`);
      assert.ok(Math.abs((at - before) / epsilon - (after - at) / epsilon) < 0.002,
        `${field}: velocity jumps at ${boundary}`);
    }
  }
}
for (let frame = 0; frame < 120; frame++) {
  const step = sampleAstronautStep(frame / 120 * Math.PI * 2, 0, 1);
  for (const field of ['travel', 'lift', 'roll']) assert.equal(Math.abs(step[field]), 0);
}

// Jogging has a brief airborne interval; sprinting has a longer one.
let jogAirborne = 0;
for (const sprint of [0, 1]) {
  let bothAirborne = 0, maximumLift = 0;
  for (let frame = 0; frame < 240; frame++) {
    const phase = frame / 240 * Math.PI * 2;
    const left = sampleAstronautStep(phase, 1, sprint);
    const right = sampleAstronautStep(phase + Math.PI, 1, sprint);
    if (left.swinging && right.swinging) bothAirborne++;
    maximumLift = Math.max(maximumLift, left.lift);
  }
  assert.ok(bothAirborne > 0);
  if (!sprint) jogAirborne = bothAirborne;
  else assert.ok(bothAirborne > jogAirborne);
  assert.ok(maximumLift > (sprint ? 0.35 : 0.2));
}
const powered = sampleAstronautFlight(4, 3, 1);
const falling = sampleAstronautFlight(4, -5, 0);
const landing = sampleAstronautFlight(0.1, -5, 0);
assert.ok(powered.trail > falling.trail);
assert.ok(falling.armSpread > powered.armSpread);
assert.ok(landing.tuck < falling.tuck * 0.3);
assert.ok(landing.landing > 0.9);
for (const height of [0, 0.1, 1, 10]) {
  for (const velocity of [-10, 0, 5]) {
    assert.ok(Object.values(sampleAstronautFlight(height, velocity, 0.5)).every(Number.isFinite));
  }
}
console.log('Jogging and sprint contacts stay continuous; flight poses respond to thrust, falling and landing.');

// Very light stick input still keeps at least one foot planted.
for (let frame = 0; frame < 240; frame++) {
  const phase = frame / 240 * Math.PI * 2;
  assert.ok(!sampleAstronautStep(phase, 0.2).swinging
    || !sampleAstronautStep(phase + Math.PI, 0.2).swinging);
}

// The jogging heel rises behind the body, before the leg extends for landing.
const stance = sampleAstronautStep(0, 1).stance;
const swingAt = progress => sampleAstronautStep((stance + (1 - stance) * progress) * Math.PI * 2, 1);
assert.ok(swingAt(0.35).lift > swingAt(0.65).lift);
assert.ok(swingAt(0.25).travel < 0);
assert.ok(swingAt(0.85).travel > 0);
assert.ok(swingAt(0.99).lift < 0.002);
