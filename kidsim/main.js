import './style.css';
import fireIcon from './assets/fire.png';
import kitIcon from './assets/hose-kit.png';
import waterIcon from './assets/water.png';
import { connectControls } from './controls.js';
import { FIRE_STRENGTH, KIT, REFILL_PRESSES, REFILL_SPOTS, STATION, canSpray, createNeighborhood, createTutorial } from './simulation.js';
import { createTown } from './town.js';

const game = document.querySelector('.game');
const host = document.querySelector('.town');
const celebration = document.querySelector('.celebration');
const instruction = document.querySelector('#instruction');
const lessonIcon = document.querySelector('#lesson-icon');
const fireProgress = document.querySelector('#fire-progress');
const refillProgress = document.querySelector('#refill-progress');
const driveKeys = document.querySelector('#drive-keys');
const sprayKeys = document.querySelector('#spray-keys');
const sprayBinding = document.querySelector('#spray-binding');
const sprayBindingLabel = document.querySelector('#spray-binding-label');
const dpad = document.querySelector('#dpad');
const sprayButton = document.querySelector('#spray-button');
const sprayButtonLabel = document.querySelector('#spray-button-label');
const sprayIcon = sprayButton.querySelector('img');
const refillRipple = sprayButton.querySelector('.refill-ripple');
const stationLabel = document.querySelector('#station-label');
const marker = document.querySelector('#destination');
const markerIcon = document.querySelector('#destination-icon');
const markerLabel = document.querySelector('#destination-label');
const zoomButton = document.querySelector('#zoom-button');
const fullscreenButton = document.querySelector('#fullscreen-button');
const viewStatus = document.querySelector('.view-status');
const refillMarkers = REFILL_SPOTS.map(() => {
  const label = document.createElement('div');
  label.className = 'marker refill-marker';
  label.setAttribute('aria-hidden', 'true');
  label.hidden = true;
  label.textContent = 'Water';
  host.append(label);
  return label;
});

game.addEventListener('contextmenu', event => event.preventDefault());

let zoomed = zoomButton.getAttribute('aria-pressed') === 'true';
zoomButton.addEventListener('click', event => {
  zoomed = !zoomed;
  zoomButton.setAttribute('aria-pressed', String(zoomed));
  zoomButton.title = zoomed ? 'Zoom out' : 'Zoom in';
  if (event.detail) zoomButton.blur();
});

function updateFullscreenButton() {
  const fullscreen = Boolean(document.fullscreenElement);
  fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
  fullscreenButton.title = fullscreen ? 'Exit fullscreen' : 'Enter fullscreen';
  viewStatus.textContent = '';
}

let fullscreenNotice;
document.addEventListener('fullscreenchange', updateFullscreenButton);
fullscreenButton.addEventListener('click', async event => {
  if (event.detail) fullscreenButton.blur();
  clearTimeout(fullscreenNotice);
  viewStatus.textContent = '';
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    viewStatus.textContent = 'Fullscreen is unavailable in this browser view.';
    fullscreenNotice = setTimeout(() => { viewStatus.textContent = ''; }, 5000);
  }
});

const coarsePointer = matchMedia('(any-pointer: coarse)');
const portrait = matchMedia('(orientation: portrait)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let touchUsed = false;
function updateTouchLayout() {
  game.dataset.touch = String(touchUsed || coarsePointer.matches);
}
coarsePointer.addEventListener('change', updateTouchLayout);
updateTouchLayout();
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || touchUsed) return;
  touchUsed = true;
  updateTouchLayout();
}, { passive: true });

function showKeycaps(element, labels) {
  element.replaceChildren(...labels.map(label => {
    const cap = document.createElement('kbd');
    cap.textContent = label;
    return cap;
  }));
}

let activeDevice = 'keyboard';
const controls = connectControls(dpad, sprayButton, device => {
  activeDevice = device;
  const controller = device === 'gamepad';
  showKeycaps(driveKeys, controller ? ['D-pad', 'Stick'] : ['↑', '←', '↓', '→']);
  showKeycaps(sprayKeys, controller ? ['A / ✕'] : ['Space']);
});
portrait.addEventListener('change', () => controls.clear());
fireProgress.max = FIRE_STRENGTH;
refillProgress.max = REFILL_PRESSES;
document.querySelector('[data-retry]').addEventListener('click', () => location.reload());

const prompts = {
  pickup: { text: 'Drive right to get the hose kit', image: kitIcon, marker: 'Hose kit' },
  return: { text: 'Bring the hose kit back', image: kitIcon, marker: 'Fire station' },
  fire: { text: 'Drive to the blue ring', image: fireIcon, marker: 'Fire!' },
  refill: { text: 'Drive to any water ring', image: waterIcon },
  celebrate: { text: 'Good job!', image: waterIcon },
};
const sprayPrompts = {
  keyboard: { text: 'Hold Space to spray', image: waterIcon },
  gamepad: { text: 'Hold A / ✕ to spray', image: waterIcon },
  touch: { text: 'Hold the spray button', image: waterIcon },
};
const refillPrompts = {
  keyboard: { text: 'Tap Space quickly to fill up', image: waterIcon },
  gamepad: { text: 'Tap A / ✕ quickly to fill up', image: waterIcon },
  touch: { text: 'Tap Refill quickly', image: waterIcon },
};
const tankFullPrompt = { text: 'Tank full!', image: waterIcon };

let shownPrompt;
let shownPhase;
let shownDirection;
let shownSpray;
const touchArrows = Object.fromEntries([...dpad.querySelectorAll('button')].map(button => [button.dataset.direction, button]));
const confettiColors = ['#ffd34f', '#ff826c', '#eb69a8', '#8061df', '#1cb4d4', '#51b96d'];

function showConfetti() {
  const { clientWidth, clientHeight } = celebration;
  const count = 42;
  celebration.replaceChildren(...Array.from({ length: count }, (_, i) => {
    const piece = document.createElement('span');
    piece.className = 'confetti';
    piece.style.left = `${5 + (i + Math.random()) * 90 / count}%`;
    piece.style.backgroundColor = confettiColors[i % confettiColors.length];
    piece.style.setProperty('--rest-y', `${12 + Math.random() * 72}%`);
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * clientWidth * 0.22}px`);
    piece.style.setProperty('--fall', `${(0.6 + Math.random() * 0.5) * clientHeight}px`);
    piece.style.setProperty('--spin', `${(i % 2 ? 1 : -1) * (160 + Math.random() * 500)}deg`);
    piece.style.animationDuration = `${850 + Math.random() * 310}ms`;
    piece.style.animationDelay = `${Math.random() * 145}ms`;
    return piece;
  }));
}

let refillAnimations = [];
function playRefillFeedback(filled) {
  for (const animation of refillAnimations) animation.cancel();
  refillAnimations = [refillProgress.animate({ filter: ['brightness(1.6)', 'brightness(1)'] }, 230)];
  if (activeDevice === 'touch') navigator.vibrate?.(filled ? 26 : 10);

  if (filled) {
    if (!reducedMotion.matches) {
      refillAnimations.push(lessonIcon.animate({ scale: ['0.9', '1.23', '1'] }, { duration: 360, easing: 'ease-out' }));
    }
    return;
  }
  if (game.dataset.touch !== 'true') return;
  refillAnimations.push(sprayButton.animate({ backgroundColor: ['#8de7ff', '#e5f8ff'] }, 160));
  if (!reducedMotion.matches) {
    refillAnimations.push(
      sprayIcon.animate({ scale: ['0.82', '1.17', '1'] }, { duration: 210, easing: 'ease-out' }),
      refillRipple.animate({ opacity: [1, 0], scale: ['0.95', '1.22'] }, { duration: 260, easing: 'ease-out' }),
    );
  }
}

function updateHud(state, input, close) {
  const { phase, fireStrength, refillSpot } = state;
  const fire = phase === 'fire';
  const refill = phase === 'refill';
  const atHydrant = refill && Boolean(refillSpot);
  let prompt = prompts[phase];
  const tankFull = phase === 'celebrate' && state.refillProgress === REFILL_PRESSES;
  if (close) prompt = sprayPrompts[activeDevice];
  else if (atHydrant) prompt = refillPrompts[activeDevice];
  else if (tankFull) prompt = tankFullPrompt;
  if (shownPrompt !== prompt) {
    instruction.textContent = prompt.text;
    lessonIcon.src = prompt.image;
    shownPrompt = prompt;
  }
  if (shownPhase !== phase) {
    if (phase === 'celebrate') showConfetti();
    else if (shownPhase === 'celebrate') celebration.replaceChildren();
    marker.dataset.phase = phase;
    markerLabel.textContent = prompts[phase].marker ?? '';
    markerIcon.src = prompts[phase].image;
    stationLabel.hidden = phase === 'return';
    sprayButtonLabel.textContent = sprayBindingLabel.textContent = refill ? 'Refill' : 'Spray';
    fireProgress.hidden = !fire;
    for (const label of refillMarkers) label.hidden = !refill;
    shownPhase = phase;
  }
  marker.hidden = phase === 'celebrate' || refill || close;
  sprayButton.hidden = sprayBinding.hidden = !fire && !atHydrant;
  refillProgress.hidden = !atHydrant && !tankFull;
  refillProgress.classList.toggle('is-full', tankFull);
  if (atHydrant || tankFull) refillProgress.value = state.refillProgress;
  if (fire) fireProgress.value = fireStrength;
  sprayButton.classList.toggle('in-range', close || atHydrant);
  sprayButton.classList.toggle('is-refilling', atHydrant);
  if (shownDirection !== input.direction) {
    touchArrows[shownDirection]?.classList.remove('is-held');
    touchArrows[input.direction]?.classList.add('is-held');
    shownDirection = input.direction;
  }
  if (shownSpray !== input.spray) {
    sprayButton.classList.toggle('is-held', Boolean(input.spray));
    shownSpray = input.spray;
  }
}

async function run() {
  const houses = createNeighborhood();
  const town = await createTown(host, houses, fireIcon);
  const tutorial = createTutorial(houses, town.obstacles);
  const { state } = tutorial;
  let lastTime = 0;
  function frame(time) {
    const seconds = (time - lastTime) / 1000;
    lastTime = time;
    if (!document.hidden && !portrait.matches) {
      const input = controls.sample();
      const wasRefilling = state.phase === 'refill';
      tutorial.step(Math.min(seconds, 0.05), input, seconds);
      const close = canSpray(state);
      updateHud(state, input, close);
      const filled = wasRefilling && state.phase === 'celebrate';
      if (input.actionPresses && (state.refillSpot || filled)) playRefillFeedback(filled);
      town.render(state, time / 1000, close, zoomed);
      if (!stationLabel.hidden) town.project(stationLabel, STATION.x, 6.9, STATION.z);
      if (state.phase === 'refill') {
        for (const [i, spot] of REFILL_SPOTS.entries()) town.project(refillMarkers[i], spot.x, 3, spot.z);
      }
      if (!marker.hidden) {
        switch (state.phase) {
          case 'pickup':
            town.project(marker, KIT.x, 4.2, KIT.z);
            break;
          case 'return':
            town.project(marker, STATION.x, 7.5, STATION.z);
            break;
          case 'fire':
            town.project(marker, state.fireHouse.x, 9, state.fireHouse.z);
            break;
        }
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

run().catch(error => {
  console.error('Kidsim could not start', error);
  stationLabel.hidden = true;
  instruction.textContent = 'The truck needs a quick break';
  document.querySelector('#load-error').hidden = false;
});
