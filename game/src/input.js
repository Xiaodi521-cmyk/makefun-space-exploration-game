// STARFALL input: held keys for thrust/brake/interact, plus edge-triggered keys.
// Mouse clicks are delivered to main.js, which converts them to world coordinates.

export function createInput() {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered, consumed by main.js each frame

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'boost', ShiftRight: 'boost',
    Space: 'brake',
    KeyE: 'interact',
  };

  function onKeyDown(e) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => keys.clear());

  function held(name) {
    for (const code of keys) if (KEYMAP[code] === name) return true;
    return false;
  }

  /** Thrust vector from held keys, -1..1 per axis. */
  function thrust() {
    let ax = 0;
    let ay = 0;
    if (held('left')) ax -= 1;
    if (held('right')) ax += 1;
    if (held('up')) ay -= 1;
    if (held('down')) ay += 1;
    if (ax !== 0 && ay !== 0) { ax *= Math.SQRT1_2; ay *= Math.SQRT1_2; }
    return { ax, ay };
  }

  /** Was `code` pressed since the last consume? */
  function wasPressed(code) {
    return pressed.has(code);
  }
  function consume() {
    pressed.clear();
  }

  return {
    thrust,
    held,
    wasPressed,
    consume,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
