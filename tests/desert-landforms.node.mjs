import assert from 'node:assert/strict';
import { test } from 'node:test';
import { desertLandformHeight } from '../src/desert-landforms.js';

test('desert relief contains elevated plateaus and sunken washes', () => {
  const plateau = desertLandformHeight(4, -352);
  assert(plateau > 10);
  assert.equal(plateau, desertLandformHeight(6, -352));
  assert(desertLandformHeight(0, 0) < -3);
});

test('landforms blend to the plain at cell edges and regenerate identically', () => {
  const initial = desertLandformHeight(0, -352);
  for (let cell = -140; cell <= 140; cell++) {
    const edge = cell * 176 + 88;
    for (const side of [-0.01, 0.01]) {
      assert.equal(desertLandformHeight(edge + side, 0), 0);
      assert.equal(desertLandformHeight(0, edge + side), 0);
    }
  }
  assert.equal(desertLandformHeight(0, -352), initial);
});
