// NEON PASAR input: WASD/arrows to move, mouse to aim, hold click to fire.
// Shift / K / right-click dashes (i-frames + graze), E / L drops a bomb,
// Q / mouse-wheel cycles the 3 weapons. Discrete actions (confirm, pause,
// digit picks, restart, mute, help) queue for the main loop.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_DIGIT = 16;
export const ACTION_HELP = 32;

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 640, y: 300, down: false };
  let actions = 0;
  let digit = 0;
  let dashQueued = false;
  let bombQueued = false;
  let cycleQueued = false;
  const clicks = [];

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code);
    if (code === 'Enter' || code === 'Space') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyR') actions |= ACTION_RESTART;
    if (code === 'KeyM') actions |= ACTION_MUTE;
    if (code === 'KeyH') actions |= ACTION_HELP;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') dashQueued = true;
    if (code === 'KeyE' || code === 'KeyL') bombQueued = true;
    if (code === 'KeyQ') cycleQueued = true;
    if (code === 'Digit1' || code === 'Numpad1') { actions |= ACTION_DIGIT; digit = 1; }
    if (code === 'Digit2' || code === 'Numpad2') { actions |= ACTION_DIGIT; digit = 2; }
    if (code === 'Digit3' || code === 'Numpad3') { actions |= ACTION_DIGIT; digit = 3; }
    if (code === 'Digit4' || code === 'Numpad4') { actions |= ACTION_DIGIT; digit = 4; }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const pos = toCanvas(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const pos = toCanvas(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
    if (event.button === 2) {
      dashQueued = true;
      return;
    }
    mouse.down = true;
    clicks.push(pos);
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    cycleQueued = true;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** The continuous twin-stick input for one engine step. */
    read() {
      let mx = 0;
      let my = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
      const fire = mouse.down || keys.has('Space') || keys.has('KeyJ');
      const input = {
        mx, my, aimX: mouse.x, aimY: mouse.y, fire,
        dash: dashQueued, bomb: bombQueued, cycleWeapon: cycleQueued,
      };
      dashQueued = false;
      bombQueued = false;
      cycleQueued = false;
      return input;
    },
    /** Drain queued discrete actions; digit holds the last 1-4 pressed. */
    takeActions() {
      const taken = actions;
      const takenDigit = digit;
      actions = 0;
      digit = 0;
      return { flags: taken, digit: takenDigit };
    },
    /** Drain queued mouse clicks in canvas coordinates. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    mouse,
  };
}
