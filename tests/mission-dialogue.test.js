import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import library from '../docs/rescue-pack-missions.json' with { type: 'json' };
import { dialogueBeats } from '../src/mission-dialogue.js';
import { CITYWIDE_FIRE_MISSION, FIRE_MISSIONS, GANTON_DELIVERY_MISSION, MULTI_FIRE_MISSIONS, NAMED_FIRE_FOLLOWUPS, materializeFireMission } from '../src/missions.js';

const authoredCalls = [...library.missions, ...NAMED_FIRE_FOLLOWUPS, GANTON_DELIVERY_MISSION, CITYWIDE_FIRE_MISSION];

test('every mission dialogue sprite points to an existing image', () => {
  for (const mission of authoredCalls) {
    for (const phase of ['start', 'success', 'failure']) {
      for (const line of mission.dialogue[phase]) {
        const sprites = [line.sprite, ...Object.values(line.sprite_by_playable_character_id ?? {})];
        for (const sprite of sprites.filter(Boolean)) {
          assert.ok(existsSync(new URL(`../${sprite}`, import.meta.url)), `${mission.id} ${phase}: missing ${sprite}`);
        }
      }
    }
  }
});

test('every mission has portrait dialogue with a Bunny reply in each phase', () => {
  for (const mission of authoredCalls) {
    for (const phase of ['start', 'success', 'failure']) {
      const beats = dialogueBeats(mission, phase);
      assert.ok(beats.length > 0, `${mission.id} ${phase} is empty`);
      for (const beat of beats) {
        assert.notEqual(beat.speaker, 'Dispatcher', `${mission.id} ${phase} shows dispatcher`);
        assert.ok(beat.sprite?.startsWith('visuals/processed/'), `${mission.id} ${phase} has no portrait`);
        assert.ok(beat.text && beat.reply, `${mission.id} ${phase} needs a message and reply`);
      }
    }
  }
});

test('start calls end with Bunny accepting the job, before any thank-you', () => {
  for (const mission of authoredCalls) {
    assert.equal(mission.dialogue.start.length, 1, `${mission.id} has extra start lines`);
    const beats = dialogueBeats(mission, 'start');
    assert.equal(beats.length, 1, `${mission.id} has extra start beats`);
    assert.doesNotMatch(beats[0].text, /thank|no problem/i, `${mission.id} thanks before completion`);
  }
  const mission = library.missions.find(item => item.id === 'hawk_01');
  const beats = dialogueBeats(mission, 'start');
  assert.equal(beats[0].speaker, 'Hawk');
  assert.equal(beats[0].reply, 'I’m on my way, Hawk.');
});

test('playable calls leave route directions to the map and vary the thank-you exchange', () => {
  const calls = [
    ...library.missions.filter(mission => mission.character_id !== 'bunny' && ['fire', 'collect', 'fix'].includes(mission.type)),
    ...NAMED_FIRE_FOLLOWUPS, GANTON_DELIVERY_MISSION,
    ...[...FIRE_MISSIONS, ...MULTI_FIRE_MISSIONS, CITYWIDE_FIRE_MISSION].map(mission => materializeFireMission(mission, () => .5)),
  ];
  const responses = new Set();
  for (const call of calls) {
    const [offer] = dialogueBeats(call, 'start');
    const [completion] = dialogueBeats(call, 'success');
    assert.doesNotMatch([offer.text, offer.reply, completion.text, completion.reply].join(' '),
      /\b(approach|driveway|entrance|bridge|service lane|square|marker|closest one)\b/i, call.id);
    assert.match(completion.text, /thank/i, call.id);
    responses.add(completion.reply);
  }
  assert.ok(responses.size >= 15);
  const [crow] = dialogueBeats(calls.find(call => call.id === 'crow_01'), 'success');
  assert.match(crow.text, /everyone’s safe/i);
  assert.equal(crow.reply, 'All in a day’s work.');
});
