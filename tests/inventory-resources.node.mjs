import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resourceAmount, transferResource } from '../src/inventory-resources.js';

test('transferring either crystal color updates each separate inventory', () => {
  const source = { crystals: 8, blueCrystals: 3 };
  const recipient = { crystals: 2, blueCrystals: 1 };
  assert.equal(transferResource(source, recipient, 'blue-crystal', 2), true);
  assert.equal(transferResource(source, recipient, 'crystal', 4), true);
  assert.deepEqual(source, { crystals: 2, blueCrystals: 1 });
  assert.deepEqual(recipient, { crystals: 8, blueCrystals: 3 });
  assert.equal(resourceAmount(recipient, 'crystal'), 5);
});

test('invalid and excessive transfers leave both inventories intact', () => {
  const source = { salt: 10 };
  const recipient = { salt: 1 };
  for (const amount of [0, -1, 1.5, 11, Infinity]) {
    assert.equal(transferResource(source, recipient, 'salt', amount), false);
  }
  assert.equal(transferResource(source, recipient, 'cors', 1), false);
  assert.deepEqual(source, { salt: 10 });
  assert.deepEqual(recipient, { salt: 1 });
  assert.equal(transferResource(source, recipient, 'salt', 10), true);
  assert.deepEqual([source.salt, recipient.salt], [0, 11]);
});
