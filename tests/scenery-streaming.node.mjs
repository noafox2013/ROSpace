import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTerrainTileWindow, wrapSceneryCoordinate } from '../src/scenery-streaming.js';

test('crossing a terrain boundary updates only the incoming tiles', () => {
  const tiles = Array.from({ length: 49 }, () => ({}));
  const updated = [];
  const follow = createTerrainTileWindow(tiles, 320, 3, (tile, x, z) => {
    tile.x = x;
    tile.z = z;
    updated.push(tile);
  });
  follow(159, 0);
  assert.equal(updated.length, 49);
  const center = tiles.find(tile => tile.x === 0 && tile.z === 0);
  updated.length = 0;
  follow(161, 0);
  assert.equal(updated.length, 7);
  assert(!updated.includes(center));
  assert(updated.every(tile => tile.x === 1280));
  follow(180, 40);
  assert.equal(updated.length, 7);
  updated.length = 0;
  follow(161, 161);
  assert.equal(updated.length, 7);
  updated.length = 0;
  follow(-9600, -3200);
  assert.equal(updated.length, 49);
  assert.equal(new Set(updated).size, 49);
});

test('scenery wraps to the opposite edge and keeps its position in range', () => {
  assert.equal(wrapSceneryCoordinate(25, 0, 110), 25);
  assert.equal(wrapSceneryCoordinate(110, 0, 110), 110);
  assert.equal(wrapSceneryCoordinate(111, 0, 110), -109);
  assert.equal(wrapSceneryCoordinate(-112, 0, 110), 108);
  assert.equal(wrapSceneryCoordinate(901, 0, 110), 21);
});

test('gradual tile updates preserve the visible center even when reversing direction', () => {
  const tiles = Array.from({ length: 49 }, () => ({}));
  let updates = 0;
  const follow = createTerrainTileWindow(tiles, 320, 3, (tile, x, z) => {
    Object.assign(tile, { x, z });
    updates++;
  });
  follow(159, 0, 1);
  const center = tiles.find(tile => tile.x === 0 && tile.z === 0);
  assert.equal(updates, 49);
  follow(161, 0, 1);
  assert.equal(updates, 50);
  follow(159, 0, 1);
  assert.equal(updates, 51);
  follow(159, 0, 1);
  assert.equal(updates, 51);
  assert.deepEqual(center, { x: 0, z: 0, visible: true });
  assert.equal(new Set(tiles.map(tile => `${tile.x},${tile.z}`)).size, 49);
});

test('distant players keep independent terrain coverage and stow unused tiles when they reunite', () => {
  const tiles = Array.from({ length: 9 }, () => ({}));
  const createTile = () => {
    const tile = {};
    tiles.push(tile);
    return tile;
  };
  const follow = createTerrainTileWindow(tiles, 320, 1, (tile, x, z) => Object.assign(tile, { x, z }), createTile);
  const visible = () => tiles.filter(tile => tile.visible);
  follow(0, 0, 1, { x: 9600, z: -9600 });
  assert.equal(visible().length, 18);
  assert(visible().some(tile => tile.x === 0 && tile.z === 0));
  assert(visible().some(tile => tile.x === 9600 && tile.z === -9600));
  follow(0, 0, 1, { x: 0, z: 0 });
  assert.equal(visible().length, 9);
  follow(0, 0, 1, { x: -9600, z: 9600 });
  assert.equal(tiles.length, 18);
  assert(visible().some(tile => tile.x === -9600 && tile.z === 9600));
});
