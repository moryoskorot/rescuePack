import test from 'node:test';
import assert from 'node:assert/strict';
import { readDigital, readGamepad } from '../controls.js';

function pad(axes, buttons = []) {
  return {
    axes, connected: true, mapping: 'standard',
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i) })),
  };
}

test('stick uses only the strongest cardinal direction and has a center dead zone', () => {
  assert.deepEqual(readGamepad(pad([-0.26, -0.21])), { direction: undefined, spray: false });
  assert.deepEqual(readGamepad(pad([0.66, -0.74], [0])), { direction: 'up', spray: true });
  assert.deepEqual(readGamepad(pad([-0.8, -0.8])), { direction: 'left', spray: false });
});

test('D-pad overrides the stick, and the south face button sprays', () => {
  assert.deepEqual(readGamepad(pad([-1, 0.5], [15, 0])), { direction: 'right', spray: true });
  assert.deepEqual(readGamepad(pad([0, 0], [13])), { direction: 'down', spray: false });
  assert.deepEqual(readGamepad(null), {});
});

test('the most recent held digital direction wins independently of spray', () => {
  const held = new Map([['ArrowUp', 'up'], [3, 'left'], [4, 'spray']]);
  assert.deepEqual(readDigital(held), { direction: 'left', spray: true });
  held.delete(3);
  assert.deepEqual(readDigital(held), { direction: 'up', spray: true });
  held.clear();
  assert.deepEqual(readDigital(held), { direction: undefined, spray: false });
});
