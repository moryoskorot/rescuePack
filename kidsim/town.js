import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { firetruckNozzleWorld } from '../src/firetruck-nozzle.js';
import {
  ARRIVAL_RADIUS, DIRECTIONS, FIRE_STRENGTH, HYDRANTS, KIT, LESSON_ARROW_X, REFILL_PRESSES, REFILL_RADIUS, REFILL_SPOTS,
  ROAD_WIDTH, ROAD_X, ROAD_Z, SPRAY_RADIUS, START, STATION,
} from './simulation.js';

const GROUND = 0.11;
const BOARD_WIDTH = 109;
const BOARD_DEPTH = 56;
const CLOSE_ZOOM = 2.35;
const assets = import.meta.env.BASE_URL + 'assets/';
const colors = {
  board: 0x8ba878,
  curb: 0xf1e7d2,
  road: 0x687c87,
  line: 0xf7f0d9,
  red: 0xd94835,
  burgundy: 0x9d3429,
  cream: 0xffebc7,
  blue: 0x2d5268,
  glass: 0x86bdd0,
  yellow: 0xffce57,
};
const materials = Object.fromEntries(Object.entries(colors).map(([name, color]) =>
  [name, new THREE.MeshStandardMaterial({ color, roughness: 0.89 })]));
const lawns = [0xaccc82, 0xb6d18c, 0xa6c781, 0xb4cc81].map(color =>
  new THREE.MeshStandardMaterial({ color, roughness: 1 }));

function box(parent, material, x, y, z, width, height, depth, round = 0) {
  const geometry = round ? new RoundedBoxGeometry(width, height, depth, 2, round)
    : new THREE.BoxGeometry(width, height, depth);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.castShadow = y >= 0.38;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, material, x, y, z, top, bottom, height) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 12), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addGround(scene) {
  box(scene, materials.board, 0, -0.76, 0, BOARD_WIDTH, 1.58, BOARD_DEPTH, 0.75);
  box(scene, materials.curb, 0, -0.31, 0, 105, 0.72, 52.5, 0.32);
  box(scene, materials.road, 0, GROUND - 0.16, 0, 103, 0.32, 51, 0.15);
  for (const [row, z] of [-11, 11].entries()) {
    for (const [column, x] of [-36, -12, 12, 36].entries()) {
      box(scene, materials.curb, x, 0.12, z, 24 - ROAD_WIDTH, 0.28, 22 - ROAD_WIDTH, 0.12);
      box(scene, lawns[(row + column) % lawns.length], x, 0.27, z, 15.1, 0.19, 13.1, 0.09);
    }
  }

  for (const z of ROAD_Z) {
    for (let lane = 0; lane < ROAD_X.length - 1; lane++) {
      for (const offset of [6.4, 12, 17.6]) {
        box(scene, materials.line, ROAD_X[lane] + offset, GROUND + 0.011, z, 2.3, 0.018, 0.13);
      }
    }
  }
  for (const x of ROAD_X) {
    for (const z of [-15, -11, -7, 7, 11, 15]) {
      box(scene, materials.line, x, GROUND + 0.011, z, 0.13, 0.018, 1.8);
    }
    for (const z of [-4.05, 4.05]) {
      for (const offset of [-2.3, -1.15, 0, 1.15, 2.3]) {
        box(scene, materials.line, x + offset, GROUND + 0.011, z, 0.44, 0.018, 0.95);
      }
    }
  }
}

function addStation(scene) {
  const hall = new THREE.Group();
  hall.position.set(STATION.x, 0.36, STATION.z);
  scene.add(hall);
  box(hall, materials.curb, 0, -0.07, 6, 11.8, 0.2, 3.6);
  box(hall, materials.cream, 0, 2.1, 0, STATION.width, 4.2, STATION.depth, 0.19);
  box(hall, materials.red, 0, 4.5, 0, 14.6, 0.83, 9.45, 0.23);
  box(hall, materials.burgundy, 4.9, 5.17, -2.2, 3.1, 1.35, 3.1, 0.16);
  box(hall, materials.red, 4.9, 5.92, -2.2, 3.55, 0.28, 3.55, 0.12);
  for (const x of [-3.7, 0.35]) {
    box(hall, materials.burgundy, x, 1.65, 4.54, 3.5, 3.25, 0.17, 0.08);
    box(hall, materials.blue, x, 1.55, 4.64, 3.15, 2.95, 0.14, 0.05);
    for (const height of [1.43, 2.22]) {
      box(hall, materials.glass, x, height, 4.74, 2.82, 0.36, 0.075, 0.03);
    }
  }
  box(hall, materials.cream, 4.6, 2.57, 4.56, 2.58, 2.25, 0.2, 0.1);
  box(hall, materials.red, 4.6, 2.57, 4.7, 0.45, 1.54, 0.1, 0.04);
  box(hall, materials.red, 4.6, 2.57, 4.71, 1.54, 0.45, 0.11, 0.04);
  box(hall, materials.yellow, 0, 4.46, 4.72, 10.9, 0.17, 0.19, 0.07);
}

function addHydrant(scene, { x, z }) {
  cylinder(scene, materials.burgundy, x, 0.45, z, 0.67, 0.72, 0.22);
  cylinder(scene, materials.red, x, 1.05, z, 0.49, 0.54, 1.17);
  cylinder(scene, materials.red, x, 1.73, z, 0.35, 0.62, 0.3);
  cylinder(scene, materials.yellow, x, 1.91, z, 0.26, 0.32, 0.16);
  const cap = cylinder(scene, materials.yellow, x, 1.12, z + 0.46, 0.2, 0.26, 0.35);
  cap.rotation.x = Math.PI / 2;
}

function fitModel(model, x, z, baseY, width, height, depth) {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = Math.min(width / size.x, height / size.y, depth / size.z);
  model.scale.setScalar(scale);
  model.position.set(x - center.x * scale, baseY - bounds.min.y * scale, z - center.z * scale);
  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return { x, z, width: size.x * scale, depth: size.z * scale, height: size.y * scale };
}

function ring(radius, fill, outline) {
  const marker = new THREE.Group();
  const inside = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.5, 48),
    new THREE.MeshBasicMaterial({ color: fill, opacity: 0.34, transparent: true, depthWrite: false }));
  const edge = new THREE.Mesh(new THREE.RingGeometry(radius - 0.53, radius, 48),
    new THREE.MeshBasicMaterial({ color: outline }));
  inside.position.z = -0.015;
  marker.add(inside, edge);
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.38;
  return marker;
}

function createRouteChevrons(scene) {
  const route = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-1.05, -0.95);
  shape.lineTo(-0.28, -0.95);
  shape.lineTo(0.72, 0);
  shape.lineTo(-0.28, 0.95);
  shape.lineTo(-1.05, 0.95);
  shape.lineTo(-0.05, 0);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape).translate(0.165, 0, 0);
  const lessonColor = new THREE.Color(0xffdc65);
  const blue = new THREE.Color(0x7cdeff);
  const peakColor = new THREE.Color(0xffffff);
  const lessonRoutes = {
    pickup: LESSON_ARROW_X.map(x => ({ x, z: -1.55, dx: 1, dz: 0, metre: x - START.x })),
    return: LESSON_ARROW_X.map(x => ({ x, z: -1.55, dx: -1, dz: 0, metre: KIT.x - x })),
  };
  scene.add(route);

  function addArrow() {
    const arrow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false,
    }));
    arrow.rotation.order = 'YXZ';
    arrow.rotation.x = -Math.PI / 2;
    route.add(arrow);
    return arrow;
  }

  return function update(state, pulseTime) {
    const lesson = lessonRoutes[state.phase];
    const markers = lesson ?? state.roadArrows;
    const baseColor = lesson ? lessonColor : blue;
    for (const [i, { x, z, dx, dz, metre, opacity }] of markers.entries()) {
      const arrow = route.children[i] ?? addArrow();
      const fade = lesson ? state.arrowOpacity[i] : opacity;
      // Delay the crest by distance along the route so it travels toward the goal.
      const pulse = pulseTime === undefined ? 0.35 : (0.5 + 0.5 * Math.cos((pulseTime * 21 - metre) * Math.PI * 2 / 38)) ** 3;
      arrow.visible = fade > 0;
      arrow.position.set(x, GROUND + 0.045, z);
      arrow.rotation.y = Math.atan2(-dz, dx);
      arrow.scale.setScalar(1.45 + pulse * 0.45);
      arrow.material.color.copy(baseColor).lerp(peakColor, pulse * 0.65);
      arrow.material.opacity = fade * (0.82 + pulse * 0.18);
    }
    for (let i = markers.length; i < route.children.length; i++) route.children[i].visible = false;
  };
}

function makeKit(scene) {
  const group = new THREE.Group();
  group.position.set(KIT.x, 0.88, KIT.z);
  box(group, materials.yellow, 0, 0, 0, 2.5, 1.35, 1.65, 0.2);
  for (const x of [-0.76, 0.76]) {
    box(group, materials.red, x, 0, 0, 0.25, 1.38, 1.69, 0.1);
  }
  box(group, materials.blue, 0, 0.84, 0, 0.73, 0.3, 0.29, 0.1);
  scene.add(group);
  return group;
}

function addLighting(scene, renderer) {
  scene.add(new THREE.HemisphereLight(0xfffbee, 0x879b8b, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.position.set(-27, 60, 29);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 51, bottom: -51, near: 1, far: 135 });
  sun.shadow.normalBias = 0.12;
  scene.add(sun);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

export async function createTown(host, houses, fireImage) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const angle = THREE.MathUtils.degToRad(65);
  const groundProjection = Math.sin(angle);
  const cameraDistanceZ = Math.cos(angle) * 112;
  camera.position.set(0, groundProjection * 112, cameraDistanceZ);
  camera.lookAt(0, 0, 0);
  addLighting(scene, renderer);
  addGround(scene);
  addStation(scene);
  HYDRANTS.forEach(hydrant => addHydrant(scene, hydrant));

  const loader = new GLTFLoader();
  const load = path => loader.loadAsync(assets + path).then(gltf => gltf.scene);
  const [truckModel, treeModel, flameMap, ...models] = await Promise.all([
    load('cars/firetruck.glb'),
    load('suburban/tree-small.glb'),
    new THREE.TextureLoader().loadAsync(fireImage),
    ...houses.map(house => load(`suburban/building-type-${house.type}.glb`)),
  ]);
  flameMap.colorSpace = THREE.SRGBColorSpace;

  const houseBounds = new Map();
  for (const [i, house] of houses.entries()) {
    const model = models[i];
    const bounds = fitModel(model, house.x, house.z, 0.365, 11.9, 5.8, 8.8);
    houseBounds.set(house.id, bounds);
    scene.add(model);
  }
  for (const [i, [x, z]] of [
    [-42, -16], [-18, -16], [-5.6, -6], [18.3, -16], [30, -6], [43, -16],
    [-42, 16], [-29.8, 6.4], [-18.3, 6.4], [-5.6, 16], [6, 16], [29.7, 16], [42.5, 6.4],
  ].entries()) {
    const model = treeModel.clone();
    model.rotation.y = i * 1.8;
    fitModel(model, x, z, 0.36, 2.65, 3.8 + (i % 3) * 0.42, 2.65);
    scene.add(model);
  }

  const truck = new THREE.Group();
  fitModel(truckModel, 0, 0, GROUND, 2.9, 2.85, 4.7);
  truck.add(truckModel);
  scene.add(truck);

  const kit = makeKit(scene);
  const lessonRing = ring(ARRIVAL_RADIUS, 0xffc24c, 0xffde6c);
  const sprayRing = ring(SPRAY_RADIUS, 0x45d1f6, 0x7be7ff);
  const updateRoute = createRouteChevrons(scene);
  scene.add(lessonRing, sprayRing);
  const refillRings = REFILL_SPOTS.map(spot => {
    const marker = ring(REFILL_RADIUS, 0x2dc5ed, 0x83e9ff);
    marker.position.x = spot.x;
    marker.position.z = spot.z;
    scene.add(marker);
    return marker;
  });

  const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x79828c, transparent: true, depthWrite: false });
  const smokeGeometry = new THREE.IcosahedronGeometry(1, 0);
  const smoke = Array.from({ length: 5 }, () => {
    const puff = new THREE.Mesh(smokeGeometry, smokeMaterial.clone());
    scene.add(puff);
    return puff;
  });
  const flames = Array.from({ length: 3 }, () => {
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameMap, depthWrite: false, toneMapped: false }));
    flame.center.set(0.5, 0.2);
    scene.add(flame);
    return flame;
  });
  const fireParts = [...flames, ...smoke];

  const dropGeometry = new THREE.SphereGeometry(1, 7, 5);
  const dropMaterials = [0x19bcec, 0x69dcff, 0xc7f6ff].map(color => new THREE.MeshBasicMaterial({ color }));
  const drops = Array.from({ length: 34 }, (_, i) => {
    const drop = new THREE.Mesh(dropGeometry, dropMaterials[i % dropMaterials.length]);
    scene.add(drop);
    return drop;
  });
  const nozzle = new THREE.Vector3();
  const impact = new THREE.Vector3();
  const projectPoint = new THREE.Vector3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;

  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(31.5, 61 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.near = 0.5;
    camera.far = 200;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  host.prepend(renderer.domElement);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();

  function updateCamera(player, zoomed) {
    const zoom = zoomed ? Math.max(CLOSE_ZOOM, 2 * camera.right / BOARD_WIDTH) : 1;
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    const panX = zoomed ? Math.max(0, BOARD_WIDTH / 2 - camera.right / zoom) : 0;
    const panZ = zoomed ? Math.max(0, BOARD_DEPTH / 2 + 3 - camera.top / (zoom * groundProjection)) : 0;
    camera.position.x = THREE.MathUtils.clamp(player.x, -panX, panX);
    camera.position.z = cameraDistanceZ + THREE.MathUtils.clamp(player.z, -panZ, panZ);
  }

  function project(element, x, y, z) {
    projectPoint.set(x, y, z).project(camera);
    const edge = Math.max(Math.abs(projectPoint.x), Math.abs(projectPoint.y)) <= 1 ? ''
      : Math.abs(projectPoint.x) >= Math.abs(projectPoint.y) ? (projectPoint.x < 0 ? 'left' : 'right')
      : (projectPoint.y > 0 ? 'top' : 'bottom');
    if (edge) element.dataset.edge = edge;
    else if (element.dataset.edge) delete element.dataset.edge;
    const inset = edge ? 8 : 2;
    const halfLabel = element.offsetWidth / 2 + inset;
    const screenX = THREE.MathUtils.clamp((projectPoint.x + 1) * width / 2, halfLabel, width - halfLabel);
    const screenY = THREE.MathUtils.clamp((1 - projectPoint.y) * height / 2, element.offsetHeight + inset, height - inset);
    element.style.transform = `translate(${screenX}px,${screenY}px) translate(-50%, -100%)`;
  }

  function render(state, time, close, zoomed) {
    if (!width || !height) return;
    const { player, phase, fireHouse, fireStrength, spraying } = state;
    const fire = phase === 'fire';
    const pickup = phase === 'pickup';
    const returning = phase === 'return';
    const motionTime = reducedMotion.matches ? 0 : time;
    updateCamera(player, zoomed);
    truck.position.set(player.x, 0, player.z);
    truck.rotation.y = DIRECTIONS[player.direction].heading;
    kit.visible = pickup;
    kit.position.y = 0.91 + Math.sin(motionTime * 3) * 0.13;
    updateRoute(state, reducedMotion.matches ? undefined : time);
    lessonRing.visible = pickup || returning;
    const goal = pickup ? KIT : START;
    lessonRing.position.x = goal.x;
    lessonRing.position.z = goal.z;
    sprayRing.visible = fire;
    sprayRing.children[0].material.opacity = close ? 0.66 : 0.28 + Math.sin(motionTime * 4) * 0.08;
    for (const [i, marker] of refillRings.entries()) {
      marker.visible = phase === 'refill';
      if (marker.visible) {
        const active = state.refillSpot === REFILL_SPOTS[i];
        marker.children[0].material.opacity = active ? 0.42 + 0.32 * state.refillProgress / REFILL_PRESSES : 0.34;
      }
    }

    for (const part of fireParts) part.visible = fire;
    for (const drop of drops) drop.visible = spraying;
    if (fire) {
      const bounds = houseBounds.get(fireHouse.id);
      const strength = fireStrength / FIRE_STRENGTH;
      sprayRing.position.x = fireHouse.approach.x;
      sprayRing.position.z = fireHouse.approach.z;
      const roofY = bounds.height + 0.25;
      const roofZ = fireHouse.z + Math.sign(fireHouse.z) * bounds.depth * 0.18;
      flames.forEach((flame, i) => {
        const size = (2.8 + (i === 1 ? 0.8 : 0)) * (0.38 + strength * 0.62);
        const flicker = 1 + Math.sin(motionTime * (7 + i) + i) * 0.12;
        flame.position.set(fireHouse.x + (i - 1) * 1.45, roofY, roofZ + (i - 1) * 0.47);
        flame.scale.set(size, size * flicker, 1);
        flame.material.rotation = Math.sin(motionTime * 3 + i) * 0.17;
      });
      smoke.forEach((puff, i) => {
        const rise = (motionTime * 0.63 + i / smoke.length) % 1;
        puff.position.set(fireHouse.x + rise * 2.9 - 0.6, roofY + 0.4 + rise * 5, roofZ - rise);
        puff.scale.setScalar(0.65 + rise * 1.03);
        puff.material.opacity = (1 - rise) * (0.19 + strength * 0.26);
      });
      if (spraying) {
        firetruckNozzleWorld(truckModel, nozzle);
        impact.set(fireHouse.x, roofY, roofZ);
        drops.forEach((drop, i) => {
          const t = (time * 2.8 + i / drops.length) % 1;
          const arch = Math.sin(t * Math.PI);
          drop.position.lerpVectors(nozzle, impact, t);
          drop.position.y += arch * 3.15;
          drop.position.x += Math.sin(i * 1.8) * arch * 0.32;
          drop.position.z += Math.cos(i * 1.3) * arch * 0.35;
          drop.scale.setScalar(0.27 + (i % 4) * 0.052);
        });
      }
    }
    renderer.render(scene, camera);
  }

  return { obstacles: [STATION, ...houseBounds.values()], render, project };
}
