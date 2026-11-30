import { Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';

const DROP_COUNT = 34;
const FLIGHT_SECONDS = 1 / 2.8;
const LAUNCH_INTERVAL = FLIGHT_SECONDS / DROP_COUNT;

export function createSpray(scene) {
  const geometry = new SphereGeometry(1, 7, 5);
  const materials = [0x19bcec, 0x69dcff, 0xc7f6ff].map(color => new MeshBasicMaterial({ color }));
  const drops = Array.from({ length: DROP_COUNT }, (_, i) => {
    const mesh = new Mesh(geometry, materials[i % materials.length]);
    mesh.scale.setScalar(0.27 + (i % 4) * 0.052);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, from: new Vector3(), to: new Vector3(), launchedAt: -Infinity };
  });
  let nextLaunch;
  let nextDrop = 0;

  return function update(time, nozzle, impact) {
    if (nozzle) {
      nextLaunch = Math.max(nextLaunch ?? time, time - FLIGHT_SECONDS);
      for (; nextLaunch <= time; nextLaunch += LAUNCH_INTERVAL) {
        const drop = drops[nextDrop];
        // A quick restart can find the next slot still in flight.
        if (nextLaunch + 1e-9 < drop.launchedAt + FLIGHT_SECONDS) continue;
        drop.from.copy(nozzle);
        drop.to.copy(impact);
        drop.launchedAt = nextLaunch;
        nextDrop = (nextDrop + 1) % DROP_COUNT;
      }
    } else nextLaunch = undefined;

    for (const [i, drop] of drops.entries()) {
      const t = (time - drop.launchedAt) / FLIGHT_SECONDS;
      drop.mesh.visible = t < 1;
      if (!drop.mesh.visible) continue;
      const arch = Math.sin(t * Math.PI);
      const position = drop.mesh.position.lerpVectors(drop.from, drop.to, t);
      position.y += arch * 3.15;
      position.x += Math.sin(i * 1.8) * arch * 0.32;
      position.z += Math.cos(i * 1.3) * arch * 0.35;
    }
  };
}
