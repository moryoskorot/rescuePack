import './style.css';
import fireIcon from './assets/fire.png';
import kitIcon from './assets/hose-kit.png';
import waterIcon from './assets/water.png';
import { connectControls } from './controls.js';
import { FIRE_STRENGTH, KIT, STATION, canSpray, createNeighborhood, createTutorial } from './simulation.js';
import { createTown } from './town.js';

const game = document.querySelector('.game');
const host = document.querySelector('.town');
const instruction = document.querySelector('#instruction');
const lessonIcon = document.querySelector('#lesson-icon');
const fireProgress = document.querySelector('#fire-progress');
const driveKeys = document.querySelector('#drive-keys');
const sprayKeys = document.querySelector('#spray-keys');
const sprayBinding = document.querySelector('#spray-binding');
const dpad = document.querySelector('#dpad');
const sprayButton = document.querySelector('#spray-button');
const stationLabel = document.querySelector('#station-label');
const marker = document.querySelector('#destination');
const markerIcon = document.querySelector('#destination-icon');
const markerLabel = document.querySelector('#destination-label');
const zoomButton = document.querySelector('#zoom-button');
const fullscreenButton = document.querySelector('#fullscreen-button');
const viewStatus = document.querySelector('.view-status');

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
document.querySelector('[data-retry]').addEventListener('click', () => location.reload());

const prompts = {
  pickup: { text: 'Drive right to get the hose kit', image: kitIcon, marker: 'Hose kit' },
  return: { text: 'Bring the hose kit back', image: kitIcon, marker: 'Fire station' },
  fire: { text: 'Drive to the blue ring', image: fireIcon, marker: 'Fire!' },
  celebrate: { text: 'Good job!', image: waterIcon },
};
const sprayPrompts = {
  keyboard: { text: 'Hold Space to spray', image: waterIcon },
  gamepad: { text: 'Hold A / ✕ to spray', image: waterIcon },
  touch: { text: 'Hold the spray button', image: waterIcon },
};

let shownPrompt;
let shownPhase;
let shownDirection;
let shownSpray;
const touchArrows = Object.fromEntries([...dpad.querySelectorAll('button')].map(button => [button.dataset.direction, button]));

function updateHud(state, input, close) {
  const { phase, fireStrength } = state;
  const fire = phase === 'fire';
  const prompt = close ? sprayPrompts[activeDevice] : prompts[phase];
  if (shownPrompt !== prompt) {
    instruction.textContent = prompt.text;
    lessonIcon.src = prompt.image;
    shownPrompt = prompt;
  }
  if (shownPhase !== phase) {
    marker.dataset.phase = phase;
    markerLabel.textContent = prompts[phase].marker ?? '';
    markerIcon.src = prompts[phase].image;
    stationLabel.hidden = phase === 'return';
    sprayButton.hidden = !fire;
    sprayBinding.hidden = !fire;
    fireProgress.hidden = !fire;
    shownPhase = phase;
  }
  marker.hidden = phase === 'celebrate' || close;
  if (fire) fireProgress.value = fireStrength;
  sprayButton.classList.toggle('in-range', close);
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
  let lastTime = 0;
  function frame(time) {
    const seconds = (time - lastTime) / 1000;
    lastTime = time;
    if (!document.hidden && !portrait.matches) {
      const input = controls.sample();
      tutorial.step(Math.min(seconds, 0.05), input);
      const { state } = tutorial;
      const close = canSpray(state);
      updateHud(state, input, close);
      town.render(state, time / 1000, close, zoomed);
      if (!stationLabel.hidden) town.project(stationLabel, STATION.x, 6.9, STATION.z);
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
