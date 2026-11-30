import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRE_STRENGTH, KIT, HYDRANTS, REFILL_PRESSES, REFILL_RADIUS, REFILL_SPOTS,
  ROAD_WIDTH, ROAD_X, ROAD_Z, SPRAY_RADIUS, START, STATION, TRUCK_RADIUS, TRUCK_SPEED, WATER_POWER,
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

function putOutFire(game) {
  Object.assign(game.state.player, game.state.fireHouse.approach);
  game.step(FIRE_STRENGTH / WATER_POWER, { spray: true });
  assert.equal(game.state.phase, 'celebrate');
  assert.deepEqual(game.state.roadArrows, []);
}

function reachFirstRefill(game) {
  finishPickup(game);
  for (let fire = 0; fire < 3; fire++) {
    putOutFire(game);
    game.step(2);
  }
  assert.equal(game.state.phase, 'refill');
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

test('every fire has an arrow route along the roads to its spray ring', () => {
  for (let i = 0; i < 7; i++) {
    const game = setup(() => i / 7);
    finishPickup(game);
    const { roadArrows, fireHouse } = game.state;
    assert.equal(fireHouse, game.houses[i]);
    assert.ok(roadArrows.some(arrow => arrow.dz * fireHouse.approach.z > 0.9));
    for (const { x, z } of roadArrows) {
      assert.ok(ROAD_X.some(road => Math.abs(x - road) < ROAD_WIDTH / 2)
        || ROAD_Z.some(road => Math.abs(z - road) < ROAD_WIDTH / 2));
    }
    const last = roadArrows.at(-1);
    assert.ok(Math.hypot(last.x - fireHouse.approach.x, last.z - fireHouse.approach.z) <= SPRAY_RADIUS + 1.3);
  }
});

test('fire arrows fade on passage and recalculate if the truck misses a turn', () => {
  const game = setup();
  finishPickup(game);
  const first = game.state.roadArrows[0];
  for (let step = 0; step < 14; step++) game.step(0.05, { direction: 'right' });
  assert.ok(!game.state.roadArrows.includes(first));
  for (let step = 0; step < 25; step++) game.step(0.05, { direction: 'right' });
  assert.ok(game.state.roadArrows.some(arrow => !arrow.fading && arrow.z < -6 && Math.abs(arrow.x) < 1));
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
  assert.deepEqual(game.state.roadArrows, []);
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
    putOutFire(game);
    roll = fire % 2 ? 0 : 0.99;
    game.step(2);
    if ((fire + 1) % 3 === 0) {
      assert.equal(game.state.phase, 'refill');
      assert.equal(game.state.fireStrength, 0);
      const { x, z } = REFILL_SPOTS[0];
      Object.assign(game.state.player, { x, z });
      game.step(0, { actionPresses: REFILL_PRESSES });
      assert.equal(game.state.phase, 'celebrate');
      game.step(2);
    }
    assert.equal(game.state.phase, 'fire');
    assert.ok(game.houses.includes(game.state.fireHouse));
    assert.notEqual(game.state.fireHouse, previous);
    assert.equal(game.state.fireStrength, FIRE_STRENGTH);
    assert.ok(game.state.roadArrows.length);
  }
});

test('refill arrows lead to the nearest water ring and update if the truck changes course', () => {
  const game = setup();
  reachFirstRefill(game);
  function routeEndsNear(spot) {
    const last = game.state.roadArrows.filter(arrow => !arrow.fading).at(-1);
    assert.ok(last);
    assert.ok(Math.hypot(last.x - spot.x, last.z - spot.z) < REFILL_RADIUS + 2);
  }
  routeEndsNear(REFILL_SPOTS[1]);
  Object.assign(game.state.player, START);
  game.step(0.05);
  routeEndsNear(REFILL_SPOTS[0]);
});

test('any hydrant can fill the tank and holding the spray button gives no refill credit', () => {
  for (const spot of REFILL_SPOTS) {
    const game = setup();
    reachFirstRefill(game);
    game.step(2, { actionPresses: 6 });
    assert.equal(game.state.refillProgress, 0);
    game.state.player.x = spot.x;
    game.state.player.z = spot.z;
    game.step(0, { spray: true, actionPresses: 1 });
    assert.equal(game.state.refillSpot, spot);
    assert.deepEqual(game.state.roadArrows, []);
    game.step(2, { spray: true });
    assert.equal(game.state.refillProgress, 0);
    for (let tap = 0; tap < 12; tap++) game.step(0.5, { actionPresses: 1 });
    assert.equal(game.state.phase, 'refill', 'two taps per second only keep up with the decay');
    assert.equal(game.state.refillProgress, 1);
    for (let tap = 0; tap < 7; tap++) game.step(0.1, { actionPresses: 1 });
    assert.equal(game.state.phase, 'celebrate');
    assert.equal(game.state.refillProgress, REFILL_PRESSES);
    assert.equal(game.state.firesSinceRefill, 0);
    game.step(2);
    assert.equal(game.state.phase, 'fire');
    assert.equal(game.state.refillProgress, 0);
  }
});

test('refill drains smoothly by elapsed time, and leaving the ring resets the meter', () => {
  const game = setup();
  reachFirstRefill(game);
  game.state.player.x = REFILL_SPOTS[0].x;
  game.state.player.z = REFILL_SPOTS[0].z;
  game.step(0.05, { actionPresses: 5 });
  game.step(0.05, {}, 0.25);
  assert.equal(game.state.refillProgress, 4.5);
  game.step(0.05, {}, 0.5);
  assert.equal(game.state.refillProgress, 3.5);
  game.step(0.05, {}, 0.25);
  assert.equal(game.state.refillProgress, 3);
  game.step(0.05, {}, 1);
  assert.equal(game.state.refillProgress, 1);
  game.step(8 / TRUCK_SPEED, { direction: 'right' });
  assert.equal(game.state.refillSpot, null);
  assert.equal(game.state.refillProgress, 0);
});
