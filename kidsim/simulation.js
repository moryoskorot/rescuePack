import { WATER_TUNING_DEFAULTS } from '../src/water-tuning-config.js';
import { createRoadNavigation, createRoadRouter } from '../src/road-navigation.js';

export const DIRECTIONS = Object.freeze({
  up: { x: 0, z: -1, heading: Math.PI },
  down: { x: 0, z: 1, heading: 0 },
  left: { x: -1, z: 0, heading: -Math.PI / 2 },
  right: { x: 1, z: 0, heading: Math.PI / 2 },
});

export const ROAD_X = [-48, -24, 0, 24, 48];
export const ROAD_Z = [-22, 0, 22];
export const ROAD_WIDTH = 7;
export const STATION = { x: -36, z: -11, width: 14, depth: 9 };
export const START = { x: -36, z: 0 };
export const KIT = { x: 42, z: 0 };
export const LESSON_ARROW_X = [-29, -19, -8, 8, 19, 31];
export const HYDRANTS = [{ x: -43, z: 4 }, { x: 4.6, z: 4 }, { x: 43, z: 4 }];
export const REFILL_SPOTS = HYDRANTS.map(({ x }, index) => ({ x, z: 0, id: `hydrant-${index}`, color: 'blue' }));
export const REFILL_RADIUS = 5.4;
export const REFILL_PRESSES = 6;
export const TRUCK_RADIUS = 2.4;
export const TRUCK_SPEED = 15;
export const SPRAY_RADIUS = 5.2;
export const ARRIVAL_RADIUS = 4.6;
export const FIRE_STRENGTH = 60;
export const WATER_POWER = 3 * WATER_TUNING_DEFAULTS.projectilesPerSecond * WATER_TUNING_DEFAULTS.extinguishPerProjectile;

const CELEBRATION_SECONDS = 1.45;
const FIRES_PER_REFILL = 3;
const REFILL_DECAY = 2;
const REFILL_ROUTE_REFRESH_DISTANCE = 3;
const ARROW_FADE_SECONDS = 0.4;
const ARROW_PASS_CLEARANCE = 0.5;
const HOUSE_TYPES = ['a', 'c', 'e', 'h', 'i', 'j', 'l', 'o', 'p', 'q', 'r'];
const LIMITS = { x: 52, z: 26 };
const findTownRoute = createRoadRouter(
  ROAD_X.map(x => ({ x, minZ: ROAD_Z[0], maxZ: ROAD_Z.at(-1) })),
  ROAD_Z.map(z => ({ z, minX: ROAD_X[0], maxX: ROAD_X.at(-1) })),
);

export function createNeighborhood(random = Math.random) {
  const types = [...HOUSE_TYPES];
  return [-11, 11].flatMap((z, row) => [-36, -12, 12, 36].flatMap((x, column) => {
    if (row === 0 && column === 0) return [];
    return [{
      id: row * 4 + column,
      type: types.splice(Math.floor(random() * types.length), 1)[0],
      x,
      z,
      approach: { x, z: ROAD_Z[row * 2] },
    }];
  }));
}

function within(player, target, radius) {
  return Math.hypot(player.x - target.x, player.z - target.z) <= radius;
}

export function canSpray(state) {
  return state.phase === 'fire' && within(state.player, state.fireHouse.approach, SPRAY_RADIUS);
}

function movePlayer(player, direction, seconds, obstacles) {
  const move = DIRECTIONS[direction];
  if (!move) return;
  player.direction = direction;
  const axis = move.x ? 'x' : 'z';
  const cross = move.x ? 'z' : 'x';
  const span = move.x ? 'width' : 'depth';
  const crossSpan = move.x ? 'depth' : 'width';
  const sign = move[axis];
  const start = player[axis];
  let end = Math.max(-LIMITS[axis], Math.min(LIMITS[axis], start + sign * TRUCK_SPEED * seconds));

  for (const obstacle of obstacles) {
    if (Math.abs(player[cross] - obstacle[cross]) >= obstacle[crossSpan] / 2 + TRUCK_RADIUS) continue;
    const wall = obstacle[axis] - sign * (obstacle[span] / 2 + TRUCK_RADIUS);
    if (sign * (wall - start) >= 0 && sign * (end - wall) > 0) end = wall;
  }
  player[axis] = end;
}

export function createTutorial(houses, obstacles, random = Math.random) {
  const state = {
    phase: 'pickup',
    player: { ...START, direction: 'right' },
    arrowOpacity: LESSON_ARROW_X.map(() => 1),
    roadArrows: [],
    fireHouse: null,
    fireStrength: 0,
    spraying: false,
    firesSinceRefill: 0,
    refillSpot: null,
    refillProgress: 0,
  };
  let celebrationLeft = 0;
  let routeProgress = START.x;
  let fireObjectives;
  let refillObjectives;
  let refillRouteOrigin;
  let refillElapsed = 0;
  const navigation = createRoadNavigation({
    findRoute: findTownRoute,
    lookAhead: Infinity,
    trackingWidth: ROAD_WIDTH / 2 + 1,
  });

  function updateLessonArrows(seconds, sign) {
    if (Math.abs(state.player.z - START.z) <= ROAD_WIDTH / 2) {
      routeProgress = Math.max(routeProgress, sign * state.player.x);
    }
    for (const [i, x] of LESSON_ARROW_X.entries()) {
      if (routeProgress >= sign * x + ARROW_PASS_CLEARANCE) {
        state.arrowOpacity[i] = Math.max(0, state.arrowOpacity[i] - seconds / ARROW_FADE_SECONDS);
      }
    }
  }

  function startFire() {
    const options = houses.filter(house => house !== state.fireHouse);
    state.fireHouse = options[Math.floor(random() * options.length)];
    fireObjectives = [{ ...state.fireHouse.approach, id: state.fireHouse.id, color: 'blue' }];
    state.fireStrength = FIRE_STRENGTH;
    state.phase = 'fire';
  }

  function celebrate() {
    state.phase = 'celebrate';
    state.roadArrows = [];
    navigation.clear();
    celebrationLeft = CELEBRATION_SECONDS;
  }

  function refill(seconds, actionPresses) {
    const spot = REFILL_SPOTS.find(candidate => within(state.player, candidate, REFILL_RADIUS)) ?? null;
    if (spot !== state.refillSpot) {
      state.refillSpot = spot;
      state.refillProgress = 0;
      refillElapsed = 0;
    }
    if (!spot) return;
    refillRouteOrigin = undefined;
    if (state.refillProgress > 0) {
      refillElapsed += seconds;
      const ticks = Math.floor(refillElapsed + 1e-9);
      state.refillProgress = Math.max(0, state.refillProgress - ticks * REFILL_DECAY);
      refillElapsed = state.refillProgress > 0 ? Math.max(0, refillElapsed - ticks) : 0;
    }
    state.refillProgress += actionPresses;
    if (state.refillProgress < REFILL_PRESSES) return;
    state.firesSinceRefill = 0;
    state.refillSpot = null;
    state.refillProgress = 0;
    refillElapsed = 0;
    celebrate();
  }

  function closestRefillObjectives(position) {
    if (state.refillSpot) return [];
    if (!refillRouteOrigin || !within(position, refillRouteOrigin, REFILL_ROUTE_REFRESH_DISTANCE)) {
      refillRouteOrigin = position;
      refillObjectives = [findTownRoute(position, REFILL_SPOTS).objective];
    }
    return refillObjectives;
  }

  return {
    state,
    step(seconds, { direction, spray = false, actionPresses = 0 } = {}, elapsed = seconds) {
      movePlayer(state.player, direction, seconds, obstacles);
      state.spraying = false;

      switch (state.phase) {
        case 'pickup':
          if (within(state.player, KIT, ARRIVAL_RADIUS)) {
            state.phase = 'return';
            routeProgress = -state.player.x;
            state.arrowOpacity.fill(1);
          } else updateLessonArrows(seconds, 1);
          break;
        case 'return':
          if (within(state.player, START, ARRIVAL_RADIUS)) startFire();
          else updateLessonArrows(seconds, -1);
          break;
        case 'fire':
          if (!spray || !canSpray(state)) break;
          state.spraying = true;
          state.fireStrength = Math.max(0, state.fireStrength - WATER_POWER * seconds);
          if (state.fireStrength <= 1e-6) {
            state.fireStrength = 0;
            state.spraying = false;
            state.firesSinceRefill++;
            celebrate();
          }
          break;
        case 'celebrate':
          celebrationLeft -= seconds;
          if (celebrationLeft <= 0) {
            if (state.firesSinceRefill === FIRES_PER_REFILL) {
              state.phase = 'refill';
              refillRouteOrigin = undefined;
            } else startFire();
          }
          break;
        case 'refill':
          refill(elapsed, actionPresses);
          break;
      }
      const { x, z } = state.player;
      if (state.phase === 'fire') {
        state.roadArrows = navigation.update({ x, z }, canSpray(state) ? [] : fireObjectives, seconds);
      } else if (state.phase === 'refill') {
        const position = { x, z };
        state.roadArrows = navigation.update(position, closestRefillObjectives(position), seconds);
      }
    },
  };
}
