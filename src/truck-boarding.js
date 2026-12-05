import * as THREE from 'three';

const footSpacing = 0.155;

// Each ladder beat moves one boot and the opposite hand. The other pair
// stays on the same world-space contacts until the weight shifts.
export function createTruckClimb(steps, rails, seat, yaw = 0) {
  const ladderYaw = yaw - Math.PI / 2;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const offset = (x, y, z) => new THREE.Vector3(x * cos + z * sin, y, z * cos - x * sin);
  const start = steps[0].clone().add(offset(0.03, 0.93, 0));
  const feet = [-1, 1].map(side => steps[0].clone().add(offset(0, 0.012, side * footSpacing)));
  const hands = [1.72, 1.58].map((height, index) => pointOnRail(rails[index], height + steps[0].y));
  const frames = [{ time: 0, body: start, feet: [...feet], hands: [...hands], yaw: ladderYaw, lean: 0, crouch: 0, grip: 0 }];
  function add(time, body, yaw, lean, crouch, grip) {
    frames.push({ time, body, feet: [...feet], hands: [...hands], yaw, lean, crouch, grip });
  }
  add(0.26, start.clone().add(offset(-0.07, -0.07, 0)), ladderYaw, 0.18, 0.06, 1);
  for (let index = 1; index < steps.length; index++) {
    const step = steps[index];
    const foot = (index - 1) % 2;
    const hand = 1 - foot;
    const atSill = index === steps.length - 1;
    feet[foot] = step.clone().add(offset(0, 0.012, foot === 0 ? -footSpacing : footSpacing));
    const body = step.clone().add(offset(atSill ? 0.38 : 0.32, atSill ? 0.44 : 0.46, foot === 0 ? -0.045 : 0.045));
    hands[hand] = pointOnRail(rails[hand], body.y + (atSill ? 0.5 : 1.01));
    add(0.26 + index * 0.36, body, ladderYaw, 0.23, atSill ? 0.39 : 0.11, 1);
  }
  const sill = steps.at(-1);
  const lastFoot = (steps.length - 2) % 2;
  const floorFoot = 1 - lastFoot;
  const topTime = frames.at(-1).time;
  feet[floorFoot] = sill.clone().add(offset(-0.39, 0.012, floorFoot === 0 ? -footSpacing : footSpacing));
  add(topTime + 0.44, sill.clone().add(offset(-0.11, 0.67, 0.08)), yaw - 1.18, 0.15, 0.42, 0.68);
  feet[lastFoot] = seat.clone().add(offset(lastFoot === 0 ? -0.16 : 0.16, sill.y + 0.012 - seat.y, 0.48));
  add(topTime + 0.81, seat.clone().add(offset(0.42, 0.02, 0.17)), yaw - 0.54, 0.09, 0.36, 0);
  feet[floorFoot] = seat.clone().add(offset(floorFoot === 0 ? -0.16 : 0.16, sill.y + 0.012 - seat.y, 0.61));
  add(topTime + 1.17, seat.clone().add(offset(0.045, 0.09, 0.16)), yaw, 0.12, 0.26, 0);
  add(topTime + 1.43, seat, yaw, 0, 0.29, 0);

  function sample(time) {
    let index = frames.findIndex((frame, frameIndex) => frameIndex > 0 && frame.time >= time);
    if (index < 0) index = frames.length - 1;
    const from = frames[index - 1];
    const to = frames[index];
    const progress = THREE.MathUtils.smoothstep(time, from.time, to.time);
    const arc = Math.sin(progress * Math.PI);
    return {
      body: from.body.clone().lerp(to.body, progress),
      feet: from.feet.map((foot, side) => {
        const target = foot.clone().lerp(to.feet[side], progress);
        if (foot !== to.feet[side]) target.y += arc * 0.17;
        return target;
      }),
      hands: from.hands.map((hand, side) => {
        const target = hand.clone().lerp(to.hands[side], progress);
        if (hand !== to.hands[side]) target.add(offset(arc * 0.105, 0, 0));
        return target;
      }),
      yaw: THREE.MathUtils.lerp(from.yaw, to.yaw, progress),
      lean: THREE.MathUtils.lerp(from.lean, to.lean, progress),
      crouch: THREE.MathUtils.lerp(from.crouch, to.crouch, progress),
      grip: THREE.MathUtils.lerp(from.grip, to.grip, progress),
      rung: index - Number(progress < 1),
    };
  }
  return { start, duration: frames.at(-1).time, sample };
}

function pointOnRail([lower, upper], y) {
  const fraction = THREE.MathUtils.clamp((y - lower.y) / (upper.y - lower.y), 0, 1);
  return lower.clone().lerp(upper, fraction);
}
