import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRE_STRENGTH, KIT, HYDRANTS, ROAD_X, ROAD_Z, START, STATION, TRUCK_RADIUS, TRUCK_SPEED, WATER_POWER,
  canSpray, createNeighborhood, createTutorial,
} from '../simulation.js';

function setup(random = () => 0) {
  const houses = createNeighborhood(random);
  const obstacles = [STATION, ...houses.map(house => ({ ...house, width: 11.9, depth: 8.8 }))];
  return { houses, ...createTutorial(houses, obstacles, random) };
}

function finishPickup(game) {
  game.step((KIT.x - START.x) / TRUCK_SPEED, { direction: 'right' });
  assert.equal(game.state.phase, 'return');
  game.step((KIT.x - START.x) / TRUCK_SPEED, { direction: 'left' });
  assert.equal(game.state.phase, 'fire');
}

test('seven distinct low-rise homes fill the other lots with a roadside approach for each', () => {
  const houses = createNeighborhood(() => 0.5);
  assert.equal(houses.length, 7);
  assert.equal(new Set(houses.map(house => house.type)).size, 7);
  for (const house of houses) {
    assert.ok(house.x !== STATION.x || house.z !== STATION.z);
    assert.equal(house.approach.x, house.x);
    assert.equal(house.approach.z, house.z < 0 ? ROAD_Z[0] : ROAD_Z.at(-1));
  }
  assert.notDeepEqual(houses, createNeighborhood(() => 0));
});

test('truck moves in screen directions, stops on release, and can turn on the spot', () => {
  const game = setup();
  for (const [direction, x, z] of [
    ['right', START.x + 3, 0],
    ['down', START.x + 3, 3],
    ['left', START.x, 3],
    ['up', START.x, 0],
  ]) {
    game.step(3 / TRUCK_SPEED, { direction });
    assert.deepEqual(game.state.player, { x, z, direction });
  }
  game.step(5);
  assert.deepEqual(game.state.player, { ...START, direction: 'up' });
});

test('station walls stop the truck gently while the hydrants and grass remain passable', () => {
  const game = setup();
  game.step(5, { direction: 'up' });
  assert.equal(game.state.player.z, STATION.z + STATION.depth / 2 + TRUCK_RADIUS);
  game.step((START.x - ROAD_X[0]) / TRUCK_SPEED, { direction: 'left' });
  game.step((HYDRANTS[0].z - game.state.player.z) / TRUCK_SPEED, { direction: 'down' });
  const beyondHydrant = HYDRANTS[0].x + 2;
  game.step((beyondHydrant - ROAD_X[0]) / TRUCK_SPEED, { direction: 'right' });
  assert.deepEqual(game.state.player, { x: beyondHydrant, z: HYDRANTS[0].z, direction: 'right' });
});

test('pickup and return advance only on arrival, without a button', () => {
  const game = setup();
  game.step(4, { direction: 'right', spray: true });
  assert.equal(game.state.phase, 'pickup');
  assert.equal(game.state.fireHouse, null);
  game.step(1, { direction: 'right' });
  assert.equal(game.state.phase, 'return');
  game.step(2);
  assert.equal(game.state.phase, 'return');
  game.step(5, { direction: 'left' });
  assert.equal(game.state.phase, 'fire');
  assert.equal(game.state.fireStrength, FIRE_STRENGTH);
  assert.equal(game.state.player.z, START.z);
});

test('lesson arrows fade as the truck passes and reset for the return trip', () => {
  const game = setup();
  const { arrowOpacity } = game.state;
  game.step(7 / TRUCK_SPEED, { direction: 'right' });
  assert.ok(arrowOpacity.every(opacity => opacity === 1), 'the first arrow is still under the truck');
  game.step(0.1, { direction: 'right' });
  assert.equal(arrowOpacity[0], 0.75);
  assert.equal(arrowOpacity[1], 1);
  game.step(0.4, { direction: 'left' });
  assert.equal(arrowOpacity[0], 0, 'reversing does not restore passed arrows');

  game.step(5, { direction: 'right' });
  assert.equal(game.state.phase, 'return');
  assert.ok(arrowOpacity.every(opacity => opacity === 1));
  game.step(0.9, { direction: 'left' });
  assert.equal(arrowOpacity.at(-1), 0);
  assert.equal(arrowOpacity.at(-2), 1);
});

test('driving past the lesson arrows on a parallel road leaves them visible', () => {
  const game = setup();
  game.step((START.x - ROAD_X[0]) / TRUCK_SPEED, { direction: 'left' });
  game.step(22 / TRUCK_SPEED, { direction: 'down' });
  assert.equal(game.state.player.z, 22);
  game.step(2, { direction: 'right' });
  assert.ok(game.state.arrowOpacity.every(opacity => opacity === 1));
});

test('the hose requires holding spray in range and clears the fire at three times the default rate', () => {
  const game = setup();
  finishPickup(game);
  game.step(2, { spray: true });
  assert.equal(game.state.fireStrength, FIRE_STRENGTH);
  assert.equal(canSpray(game.state), false);
  game.step(24 / TRUCK_SPEED, { direction: 'right' });
  game.step(22 / TRUCK_SPEED, { direction: 'up' });
  assert.equal(canSpray(game.state), false, 'the house wall keeps the truck on this side');
  game.step(12 / TRUCK_SPEED, { direction: 'right' });
  game.step(22 / TRUCK_SPEED, { direction: 'up' });
  game.step(12 / TRUCK_SPEED, { direction: 'left' });
  assert.equal(canSpray(game.state), true);
  game.step(4);
  assert.equal(game.state.fireStrength, FIRE_STRENGTH);
  game.step(1, { spray: true });
  assert.equal(WATER_POWER, 24);
  assert.equal(game.state.fireStrength, FIRE_STRENGTH - WATER_POWER);
  assert.equal(game.state.spraying, true);
  game.step(1.5, { spray: true });
  assert.equal(game.state.phase, 'celebrate');
  assert.equal(game.state.fireStrength, 0);
  game.step(0.25);
  assert.equal(game.state.phase, 'celebrate');
  game.step(2);
  assert.equal(game.state.phase, 'fire');
  assert.notEqual(game.state.fireHouse.id, game.houses[0].id);
  assert.equal(game.state.fireStrength, FIRE_STRENGTH);
});

test('fires keep cycling, exclude the last home, and start with a full fire each time', () => {
  let roll = 0;
  const game = setup(() => roll);
  finishPickup(game);
  for (let fire = 0; fire < 12; fire++) {
    const previous = game.state.fireHouse;
    Object.assign(game.state.player, previous.approach);
    game.step(FIRE_STRENGTH / WATER_POWER, { spray: true });
    assert.equal(game.state.phase, 'celebrate');
    roll = fire % 2 ? 0 : 0.99;
    game.step(2);
    assert.equal(game.state.phase, 'fire');
    assert.ok(game.houses.includes(game.state.fireHouse));
    assert.notEqual(game.state.fireHouse, previous);
    assert.equal(game.state.fireStrength, FIRE_STRENGTH);
  }
});
