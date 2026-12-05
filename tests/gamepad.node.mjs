import test from 'node:test';
import assert from 'node:assert/strict';
import { stick, createGamepadReader, createPlayerGamepadReader, createTapHoldButton } from '../src/gamepad.js';

const pad = (index = 0) => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
test('sticks filter drift, preserve analog speed and cap diagonal movement', () => {
  assert.deepEqual(stick(0.1, -0.1), [0, 0]);
  const slow = stick(0.5, 0)[0];
  const linear = (0.5 - 0.18) / (1 - 0.18);
  assert.ok(slow > 0 && slow < linear);
  assert.ok(stick(0.75, 0)[0] > slow);
  assert.equal(stick(1, 0)[0], 1);
  assert.ok(Math.abs(Math.hypot(...stick(1, 1)) - 1) < 1e-10);
});
test('buttons trigger once per press and recover after disconnect', () => {
  const read = createGamepadReader(), controller = pad();
  controller.buttons[3].pressed = true;
  assert.equal(read([null, controller]).pressed[3], true);
  assert.equal(read([controller]).pressed[3], false);
  controller.buttons[3].pressed = false;
  read([controller]);
  controller.buttons[3].pressed = true;
  assert.equal(read([controller]).pressed[3], true);
  assert.equal(read([]), null);
  assert.equal(read([controller]).pressed[3], true);
});
test('keeps the selected controller and ignores devices without a playable stick', () => {
  const read = createGamepadReader(), first = pad(0), second = pad(1);
  first.axes[0] = 1;
  read([first]);
  assert.equal(read([second, first]).x, 1);
  first.connected = false;
  assert.equal(read([first, second]).x, 0);
  second.mapping = '';
  second.axes = [];
  assert.equal(read([second]), null);
});

test('an unmapped second controller still supplies its left stick', () => {
  const read = createPlayerGamepadReader(), first = pad(0), second = pad(3);
  second.mapping = '';
  second.axes = [0, -1, 1, 1];
  second.buttons[9].pressed = true;
  const [primary, partner] = read([first, null, null, second], true);
  assert.equal(primary.index, 0);
  assert.equal(partner.index, 3);
  assert.equal(partner.y, -1);
  assert.equal(partner.lookX, 0);
  assert.equal(partner.pressed[9], false);
});

test('a single split-screen controller defaults to player one and can be assigned to player two', () => {
  const read = createPlayerGamepadReader(), first = pad(0), second = pad(1);
  assert.deepEqual(read([first], true).map(controller => controller?.index), [0, undefined]);
  assert.deepEqual(read([first], true, 1).map(controller => controller?.index), [undefined, 0]);
  assert.deepEqual(read([first, second], true, 1).map(controller => controller?.index), [1, 0]);
  assert.deepEqual(read([first], true, 1).map(controller => controller?.index), [undefined, 0]);
  assert.deepEqual(read([first], false).map(controller => controller?.index), [0, undefined]);
});

test('players keep their controllers if the other controller disconnects', () => {
  const read = createPlayerGamepadReader(), first = pad(0), second = pad(1);
  const indices = pads => read(pads, true).map(controller => controller?.index);
  assert.deepEqual(indices([first, second]), [0, 1]);
  assert.deepEqual(indices([second]), [undefined, 1]);
  assert.deepEqual(indices([first]), [0, undefined]);
  assert.deepEqual(indices([first, second]), [0, 1]);
  assert.deepEqual(read([second], false).map(controller => controller?.index), [1, undefined]);
});

test('a short A press calls a vehicle while a held press activates thrust', () => {
  const read = createGamepadReader();
  const interpret = createTapHoldButton();
  const controller = pad();
  const poll = (pressed, time, enabled = true) => {
    controller.buttons[0].pressed = pressed;
    return interpret(read([controller]), time, enabled);
  };
  assert.deepEqual(poll(true, 0.04), { held: false, tap: false });
  assert.deepEqual(poll(false, 0.04), { held: false, tap: true });
  assert.deepEqual(poll(true, 0.04), { held: false, tap: false });
  assert.deepEqual(poll(true, 0.20), { held: true, tap: false });
  assert.deepEqual(poll(false, 0.04), { held: false, tap: false });
  assert.deepEqual(poll(true, 0.04, false), { held: true, tap: false });
});
