// Keyboard and mouse: held movement keys, one-shot actions, mouse aim.
export const ACT_INTERACT = 1;
export const ACT_ATTACK = 2;
export const ACT_MAP = 4;
export const ACT_PAUSE = 8;
export const ACT_HELP = 16;
export const ACT_HEAL = 32;
export const ACT_DASH = 64;
export const ACT_MUTE = 128;
export const ACT_CONFIRM = 256;

const ACTION_KEYS = {
  KeyE: ACT_INTERACT, KeyF: ACT_ATTACK, KeyM: ACT_MAP, KeyP: ACT_PAUSE,
  Escape: ACT_PAUSE, KeyH: ACT_HELP, Digit1: ACT_HEAL, Space: ACT_DASH,
  KeyN: ACT_MUTE, Enter: ACT_CONFIRM,
};

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  const mouse = { x: 640, y: 300, down: false };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action && !event.repeat) actions |= action;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX; mouse.y = event.clientY;
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouse.x = event.clientX; mouse.y = event.clientY;
    mouse.down = true;
    actions |= ACT_ATTACK | ACT_CONFIRM;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  return {
    mouse,
    axis() {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
        - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
        - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, moving: x !== 0 || y !== 0 };
    },
    sprinting() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    takeActions() { const taken = actions; actions = 0; return taken; },
  };
}
