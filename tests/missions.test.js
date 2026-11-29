import test from 'node:test';
import assert from 'node:assert/strict';
import { CITYWIDE_FIRE_MISSION, FIRE_MISSIONS, GANTON_DELIVERY_MISSION, MULTI_FIRE_MISSIONS, NAMED_FIRE_FOLLOWUPS, PLAYABLE_MISSIONS, RETIRED_DOUBLE_FIRE_MISSIONS, RETIRED_FIRE_MISSIONS, createMissionProgress, materializeFireMission, validateMissionPoints } from '../src/missions.js';
import { NEW_DISTRICTS, districtAt } from '../src/districts.js';
import { BUILDING_SITES, CROWDIE_HOUSE_GROUPS, CROWDIECITY_TOWERS, GANTON_HOMES, GANTON_TURN_HOMES, GANTON_WEST_EDGE_HOMES, NEIGHBORHOOD_PARKS, ORCHARD_GROVE_HOMES, SKYLINE_H_TOWERS } from '../src/city-plan.js';
import { isRoad } from '../src/world-layout.js';

test('Chief Panda has four random single-fire calls and retains the retired IDs for saves', () => {
  assert.deepEqual(FIRE_MISSIONS.map(mission => mission.district).sort(), ['Downtown', 'Ganton', 'Parks District', 'Suburbs']);
  assert.equal(RETIRED_FIRE_MISSIONS.length, 49);
  assert.equal(new Set([...FIRE_MISSIONS, ...RETIRED_FIRE_MISSIONS].map(mission => mission.id)).size, 53);
  for (const mission of FIRE_MISSIONS) {
    assert.equal(mission.character_id, 'panda');
    assert.equal(mission.fireCount, 1);
    assert.equal(mission.minimumFireRank, 4);
    assert.equal(validateMissionPoints(mission), true, mission.id);
    assert.ok(mission.fireCandidates.every(site => districtAt(site) === mission.district));
  }
});

test('the district pool retains all triples and retires the planned twelve doubles', () => {
  const replacedDistricts = ['Cedar Park', 'Brickworks', 'Crowdiecity', 'Skyline Court'];
  const retiredIds = NEW_DISTRICTS.flatMap(({ name }) => {
    const prefix = `chief-multiple-fires-${name.toLowerCase().replaceAll(' ', '-')}`;
    return replacedDistricts.includes(name) ? [`${prefix}-1`, `${prefix}-3`] : [`${prefix}-3`];
  });
  assert.deepEqual(RETIRED_DOUBLE_FIRE_MISSIONS.map(call => call.id).sort(), retiredIds.sort());
  assert.equal(MULTI_FIRE_MISSIONS.filter(call => call.fireCount === 2).length, 11);
  assert.equal(MULTI_FIRE_MISSIONS.filter(call => call.fireCount === 3).length, 16);
  for (const call of [...MULTI_FIRE_MISSIONS, ...RETIRED_DOUBLE_FIRE_MISSIONS]) {
    assert.equal(call.character_id, 'panda');
    assert.equal(call.minimumFireRank, call.fireCount === 2 ? 4 : 8);
    assert.equal(validateMissionPoints(call), true, call.id);
  }
});

test('every named fire caller gets one follow-up with two fixed world landmarks', () => {
  const originals = PLAYABLE_MISSIONS.filter(mission => mission.type === 'fire' && mission.character_id !== 'bunny');
  assert.deepEqual(NAMED_FIRE_FOLLOWUPS.map(call => call.character_id).sort(), originals.map(call => call.character_id).sort());
  assert.deepEqual(NAMED_FIRE_FOLLOWUPS.filter(call => call.featured).map(call => [call.character_id, call.minimumFireRank]), [
    ['beaver', 5], ['crow', 6], ['panda', 7],
  ]);
  for (const call of NAMED_FIRE_FOLLOWUPS) {
    assert.equal(call.fireSites.length, 2);
    assert.equal(validateMissionPoints(call), true, call.id);
    assert.equal(materializeFireMission(call), call);
    for (const site of call.fireSites) assert.ok(originals.some(original => original.fireSite === site));
  }
});

test('Crowdie clusters, Crowdiecity towers, Ganton homes and delivery are placed in their districts', () => {
  assert.deepEqual(CROWDIE_HOUSE_GROUPS.map(group => group.length), [4,6,7]);
  for (const [x,z] of CROWDIE_HOUSE_GROUPS.flat()) assert.ok(BUILDING_SITES.some(site => site.pack === 'suburban' && site.x === x && site.z === z));
  for (const [x,z] of CROWDIECITY_TOWERS) assert.ok(BUILDING_SITES.some(site => site.x === x && site.z === z
    && site.pack === 'commercial' && site.name.startsWith('building-skyscraper-')));
  assert.equal(CROWDIECITY_TOWERS.length, 7);
  assert.deepEqual(CROWDIECITY_TOWERS.filter(([x]) => x === 86), [[86,-287]], 'the U stays open above its base');
  assert.equal(SKYLINE_H_TOWERS.length, 7);
  assert.deepEqual(SKYLINE_H_TOWERS.filter(([x]) => x === 86), [[86,-440]], 'the H has one center bridge');
  for (const [x,z] of GANTON_HOMES) assert.ok(BUILDING_SITES.some(site => site.x === x && site.z === z && site.pack === 'suburban'));
  assert.ok(GANTON_HOMES.length >= 12);
  assert.ok(isRoad(-90,-542) && isRoad(-112,-510) && isRoad(-90,-440)
    && !isRoad(-90,-510), 'Ganton follows a curved western loop');
  assert.equal(GANTON_HOMES.length, 32, 'Ganton has dense street-facing rows');
  assert.ok(GANTON_TURN_HOMES.every(([x, z, rotation]) => {
    const distance = Math.hypot(x + 102, z + 532);
    const toRoad = { x: -102 - x, z: -532 - z };
    return distance > 20 && distance < 23
      && (Math.sin(rotation) * toRoad.x + Math.cos(rotation) * toRoad.z) / distance > .99;
  }), 'turn homes sit close to and face the rounded road');
  assert.ok(GANTON_WEST_EDGE_HOMES.every(([x, , rotation]) => x < -118.25 && rotation === Math.PI / 2), 'west-edge homes face the avenue from the world edge');
  assert.ok(ORCHARD_GROVE_HOMES.filter(([x]) => x < -51).every(([, z]) => z <= -379), 'Orchard Grove homes sit close to Cedar Park road');
  assert.ok(BUILDING_SITES.filter(site => site.z > -270 && site.z < -236).length >= 7, 'the old gap has homes');
  for (const park of NEIGHBORHOOD_PARKS) assert.ok(BUILDING_SITES.every(site => Math.hypot(site.x-park.x,site.z-park.z) >= park.radius-3), park.name);
  assert.equal(districtAt(GANTON_DELIVERY_MISSION.target), 'Ganton');
  assert.equal(validateMissionPoints(GANTON_DELIVERY_MISSION), true);
  const delivery = createMissionProgress(GANTON_DELIVERY_MISSION);
  delivery.update(GANTON_DELIVERY_MISSION.target, false, 1.9);
  assert.equal(delivery.stage, 'going');
  delivery.update(GANTON_DELIVERY_MISSION.target, false, .1);
  assert.equal(delivery.stage, 'complete');
});

test('relocated mission labels and return points match their new neighborhoods', () => {
  for (const [id, district] of [
    ['hawk_03', 'Orchard Grove'], ['pigeon_03', 'Brickworks'],
    ['fox_03', 'Cedar Park'], ['bear_03', 'Skyline Court'],
    ['cheetah_03', 'Crowdie'],
  ]) {
    const mission = PLAYABLE_MISSIONS.find(entry => entry.id === id);
    assert.equal(districtAt(mission.target), district, id);
    assert.ok(mission.label.includes(district), id);
  }
});

test('fire calls select fresh unique buildings from their district rosters', () => {
  const random = () => .42;
  const multi = materializeFireMission(MULTI_FIRE_MISSIONS[0], random);
  assert.equal(multi.fireSites.length, multi.fireCount);
  assert.equal(new Set(multi.fireSites.map(site => site.worldBuildingId)).size, multi.fireCount);
  assert.equal(validateMissionPoints(multi), true);
  const citywide = materializeFireMission(CITYWIDE_FIRE_MISSION, random);
  assert.equal(citywide.title, 'Citywide Response');
  assert.equal(citywide.id, 'chief-fire-fire-fire-fire-aahhh');
  assert.equal(citywide.dialogue.start[0].text, 'We have ten active fires across the city. The map shows every site. Start with the closest one.');
  assert.equal(citywide.fireSites.length, 10);
  assert.equal(new Set(citywide.fireSites.map(site => site.worldBuildingId)).size, 10);
  assert.equal(validateMissionPoints(citywide), true);
});

test('every authored mission uses its own destination or reachable interaction points', () => {
  assert.equal(PLAYABLE_MISSIONS.length, 42);
  assert.equal(new Set(PLAYABLE_MISSIONS.map(mission => mission.id)).size, 42);
  for (const mission of PLAYABLE_MISSIONS) assert.equal(validateMissionPoints(mission), true, mission.id);
});

test('three book boxes in separate districts each provide two books', () => {
  const mission = PLAYABLE_MISSIONS.find(entry => entry.id === 'sheep_03');
  assert.equal(mission.pickups.length, 3);
  assert.equal(new Set(mission.pickups.map(point => point.district)).size, 3);
  for (let i = 0; i < mission.pickups.length; i++) for (let j = i + 1; j < mission.pickups.length; j++) {
    assert.ok(Math.hypot(mission.pickups[i].x - mission.pickups[j].x, mission.pickups[i].z - mission.pickups[j].z) > 60);
  }
  const progress = createMissionProgress(mission);
  mission.pickups.forEach((point, index) => {
    progress.update(point);
    assert.equal(progress.collectedCount, (index + 1) * 2);
  });
  assert.equal(progress.stage, 'returning');
  assert.equal(progress.collectedCount, 6);
  progress.update(mission.target, false, 1.9);
  assert.equal(progress.stage, 'returning');
  assert.equal(progress.holdProgress, .95);
  progress.update({x: mission.target.x + 20, z: mission.target.z}, false, .2);
  assert.equal(progress.holdProgress, 0, 'leaving the marker resets the return timer');
  progress.update({...mission.target, speed: 3}, false, .5);
  assert.equal(progress.holdProgress, 0, 'driving through the marker does not count as standing');
  progress.update(mission.target, false, 2);
  assert.equal(progress.stage, 'complete');
});

test('the gym and library have separate entrances', () => {
  const gym = PLAYABLE_MISSIONS.find(entry => entry.id === 'horse_02').target;
  const library = PLAYABLE_MISSIONS.find(entry => entry.id === 'sheep_03').target;
  assert.ok(Math.hypot(gym.x - library.x, gym.z - library.z) >= 60);
});

test('arrival and firefighting missions have different completion triggers', () => {
  const fire = createMissionProgress(PLAYABLE_MISSIONS.find(entry => entry.id === 'pig_01'));
  fire.update(PLAYABLE_MISSIONS.find(entry => entry.id === 'pig_01').target);
  assert.equal(fire.stage, 'going');
  fire.update(PLAYABLE_MISSIONS.find(entry => entry.id === 'pig_01').target, true);
  assert.equal(fire.stage, 'complete');
  const fixMission = PLAYABLE_MISSIONS.find(entry => entry.id === 'horse_02');
  const fix = createMissionProgress(fixMission);
  fix.update(fixMission.target, false, 5.9);
  assert.equal(fix.stage, 'going');
  assert.ok(fix.holdProgress > .98);
  fix.update({x: fixMission.target.x + 20, z: fixMission.target.z}, false, .1);
  assert.equal(fix.holdProgress, 0);
  fix.update(fixMission.target, false, 6);
  assert.equal(fix.stage, 'complete');
});

test('missions do not complete at the starting position without an action', () => {
  for (const mission of PLAYABLE_MISSIONS) {
    const progress = createMissionProgress(mission);
    progress.update({...mission.target, speed: 0}, false, 0);
    assert.notEqual(progress.stage, 'complete', mission.id);
  }
  const rescueMission = PLAYABLE_MISSIONS.find(entry => entry.type === 'rescue');
  const rescue = createMissionProgress(rescueMission);
  rescue.update({...rescueMission.target, speed: 0}, false, 1.9);
  assert.notEqual(rescue.stage, 'complete');
  rescue.update({...rescueMission.target, speed: 0}, false, .1);
  assert.equal(rescue.stage, 'complete');
});

test('the optional ring run follows eight ordered road checkpoints', () => {
  const mission = PLAYABLE_MISSIONS.find(entry => entry.id === 'panda_03');
  const progress = createMissionProgress(mission);
  progress.update(mission.route[1]);
  assert.equal(progress.checkpoint, 0);
  for (const [index,point] of mission.route.entries()) {
    progress.update(point);
    assert.equal(progress.checkpoint, index + 1);
  }
  assert.equal(progress.stage, 'complete');
});
