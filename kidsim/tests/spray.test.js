import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createSpray } from '../spray.js';

test('the last drops keep falling and arrive after the spray stops', () => {
  const scene = new Scene();
  const update = createSpray(scene);
  const nozzle = new Vector3(0, 2, 0);
  const roof = new Vector3(10, 5, 0);
  const visible = () => scene.children.filter(drop => drop.visible);

  update(0, nozzle, roof);
  update(0.1, nozzle, roof);
  const inFlight = visible();
  assert.ok(inFlight.length > 1);

  update(0.27);
  assert.deepEqual(visible(), inFlight);
  const height = inFlight[0].position.y;
  update(0.35);
  assert.ok(inFlight[0].position.y < height);
  assert.ok(inFlight[0].position.distanceTo(roof) < 0.4);

  update(0.4);
  assert.ok(visible().length > 0 && visible().length < inFlight.length);
  assert.ok(visible().every(drop => inFlight.includes(drop)));
  update(0.5);
  assert.deepEqual(visible(), []);
});

test('moving the truck or changing targets leaves already launched drops in world space', () => {
  const scene = new Scene();
  const update = createSpray(scene);
  const nozzle = new Vector3(0, 2, 0);
  const roof = new Vector3(10, 5, 0);
  update(1, nozzle, roof);

  nozzle.x = -20;
  roof.x = -10;
  update(1.1, nozzle, roof);
  const [first, second] = scene.children;
  assert.ok(first.visible && first.position.x > 0);
  assert.ok(second.visible && second.position.x < -10);

  update(1.15);
  update(1.2, nozzle, roof);
  assert.ok(first.visible && first.position.x > 0, 'restarting the spray preserves the earlier flight');
});
