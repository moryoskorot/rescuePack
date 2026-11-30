const KEYBOARD = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  Space: 'spray',
};

function pressed(gamepad, button) {
  return Boolean(gamepad.buttons[button]?.pressed);
}

export function readGamepad(gamepad) {
  if (!gamepad?.connected || gamepad.mapping !== 'standard') return {};
  const horizontal = Number(pressed(gamepad, 15)) - Number(pressed(gamepad, 14));
  const vertical = Number(pressed(gamepad, 13)) - Number(pressed(gamepad, 12));
  const [x = 0, y = 0] = horizontal || vertical ? [horizontal, vertical] : gamepad.axes;
  const direction = Math.max(Math.abs(x), Math.abs(y)) < 0.35 ? undefined
    : Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right')
    : (y < 0 ? 'up' : 'down');
  return { direction, spray: pressed(gamepad, 0) };
}

export function readDigital(held) {
  let direction;
  let spray = false;
  for (const action of held.values()) {
    if (action === 'spray') spray = true;
    else direction = action;
  }
  return { direction, spray };
}

export function connectControls(dpad, sprayButton, onDevice) {
  const held = new Map();
  const captured = new Map();
  let needsNeutral = false;
  let actionPresses = 0;
  let gamepadActionHeld = false;
  let device;
  function report(next) {
    if (next === device) return;
    device = next;
    onDevice(next);
  }

  function clear() {
    for (const [pointerId, surface] of captured) {
      if (surface.hasPointerCapture(pointerId)) surface.releasePointerCapture(pointerId);
    }
    captured.clear();
    held.clear();
    actionPresses = 0;
    gamepadActionHeld = false;
    needsNeutral = true;
  }

  window.addEventListener('keydown', event => {
    const action = KEYBOARD[event.code];
    if (!action || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement) {
      if (event.target.closest('[data-retry]')) return;
      if (event.code === 'Space' && event.target.closest('.view-controls button')) return;
    }
    event.preventDefault();
    if (!event.repeat && !held.has(event.code)) {
      held.set(event.code, action);
      if (action === 'spray') actionPresses++;
    }
    report('keyboard');
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', clear);
  window.addEventListener('gamepadconnected', event => {
    if (event.gamepad.mapping === 'standard') report('gamepad');
  });
  window.addEventListener('gamepaddisconnected', () => {
    if (device === 'gamepad') report('keyboard');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear();
  });

  function actionAt(x, y) {
    const cell = document.elementFromPoint(x, y)?.closest('[data-direction]');
    return dpad.contains(cell) ? cell.dataset.direction : undefined;
  }

  for (const surface of [dpad, sprayButton]) {
    surface.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const action = surface === dpad ? actionAt(event.clientX, event.clientY) : 'spray';
      if (!action) return;
      event.preventDefault();
      surface.setPointerCapture(event.pointerId);
      captured.set(event.pointerId, surface);
      held.set(event.pointerId, action);
      if (action === 'spray') actionPresses++;
      report('touch');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(type, event => {
        captured.delete(event.pointerId);
        held.delete(event.pointerId);
      });
    }
  }
  dpad.addEventListener('pointermove', event => {
    if (captured.get(event.pointerId) !== dpad) return;
    const action = actionAt(event.clientX, event.clientY);
    if (!action) held.delete(event.pointerId);
    else if (held.get(event.pointerId) !== action) {
      held.delete(event.pointerId);
      held.set(event.pointerId, action);
    }
  });

  return {
    clear,
    sample() {
      if (document.hidden) return {};
      const digital = readDigital(held);
      let presses = actionPresses;
      actionPresses = 0;
      let gamepad = {};
      for (const pad of navigator.getGamepads?.() ?? []) {
        const input = readGamepad(pad);
        if (input.direction || input.spray) {
          gamepad = input;
          break;
        }
      }
      if (!gamepad.direction && !gamepad.spray) needsNeutral = false;
      if (needsNeutral) return { ...digital, actionPresses: presses };
      if (gamepad.spray && !gamepadActionHeld) presses++;
      gamepadActionHeld = Boolean(gamepad.spray);
      if (!digital.direction && !digital.spray && (gamepad.direction || gamepad.spray)) report('gamepad');
      return { direction: digital.direction ?? gamepad.direction, spray: digital.spray || gamepad.spray, actionPresses: presses };
    },
  };
}
