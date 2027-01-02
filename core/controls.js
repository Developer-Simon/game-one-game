// Keyboard, mouse and pointer lock for one player. No three; the DOM is only touched through the canvas and the window it is given.
// The game decides what a key means through onKey, onUse and the callbacks; this module keeps the pressed keys and the lock state.
// onLook(dx, dy) gets the mouse in radians, sensitivity applied. If it returns true, the view does not turn.
export function createControls({ canvas, me, running, playing, sensitivity, soundboard, debug = false,
                                 onUse, onKey = () => false, onLook = () => false, onBoardTap = () => {}, onLockChange = () => {} }) {
  const keys = new Set();
  let locked = false;

  // Asks for the pointer lock; a refused request keeps the pause sheet open
  function lock() {
    if (debug) return;
    Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
  }

  canvas.addEventListener('click', () => { if (running() && !locked) lock(); });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    clear();
    onUse(false);
    soundboard?.cancel();
    onLockChange();
  });

  addEventListener('mousemove', (e) => {
    if (!locked || soundboard?.move(e.movementX, e.movementY)) return;
    const rate = 0.0022 * sensitivity() / 100, dx = e.movementX * rate, dy = e.movementY * rate;
    if (onLook(dx, dy)) return;
    me.yaw -= dx;
    me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - dy));
  });

  addEventListener('keydown', (e) => {
    if (!playing()) return;
    if (onKey(e.code, e)) return;
    if (/^(Key[WASDEC]|Arrow|Space)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE') onUse(true);
    if (e.code === 'KeyQ') soundboard?.hold();
  });

  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyE') onUse(false);
    if (e.code === 'KeyQ' && soundboard?.release() && playing()) onBoardTap();
  });

  addEventListener('mousedown', (e) => { if (locked && e.button === 0 && !soundboard?.open) onUse(true); });
  addEventListener('mouseup', () => onUse(false));

  addEventListener('blur', () => { clear(); onUse(false); soundboard?.cancel(); });

  function down(...codes) { return codes.some((c) => keys.has(c)); }
  function clear() { keys.clear(); }

  return { down, locked: () => locked, lock, clear };
}
