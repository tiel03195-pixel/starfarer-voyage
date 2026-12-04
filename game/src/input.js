// Keyboard and mouse input: one small job, turning raw events into the
// game's own actions (thrust, turn, scan, land, map, pause, confirm).
export const ACTION_CONFIRM = 1;
export const ACTION_SCAN = 2;
export const ACTION_LAND = 4;
export const ACTION_MAP = 8;
export const ACTION_PAUSE = 16;
export const ACTION_MUTE = 32;

export function createInput(canvas) {
  const keys = new Set();
  const queue = [];
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let clicked = false;
  let clickX = 0;
  let clickY = 0;

  function push(action) {
    queue.push(action);
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const k = event.key.toLowerCase();
    keys.add(k);
    if (k === ' ' || k === 'enter') {
      push(ACTION_CONFIRM);
      event.preventDefault();
    } else if (k === 'e') push(ACTION_SCAN);
    else if (k === 'f') push(ACTION_LAND);
    else if (k === 'm' || k === 'tab') {
      push(ACTION_MAP);
      event.preventDefault();
    } else if (k === 'p' || k === 'escape') push(ACTION_PAUSE);
    else if (k === 'n') push(ACTION_MUTE);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }

  function onMouseMove(event) {
    updateMouse(event);
  }

  function onMouseDown(event) {
    updateMouse(event);
    mouseDown = true;
  }

  function onMouseUp(event) {
    updateMouse(event);
    mouseDown = false;
    clicked = true;
    clickX = mouseX;
    clickY = mouseY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** -1 / 0 / 1 turning: left / none / right. */
    turn() {
      const left = keys.has('a') || keys.has('arrowleft') ? 1 : 0;
      const right = keys.has('d') || keys.has('arrowright') ? 1 : 0;
      return right - left;
    },
    /** True while the thrust key (or mouse button) is held. */
    thrusting() {
      return keys.has('w') || keys.has('arrowup') || mouseDown;
    },
    /** True while the brake key is held. */
    braking() {
      return keys.has('s') || keys.has('arrowdown');
    },
    /** Drain the one-shot action queue; each action fires once. */
    takeActions() {
      let bits = 0;
      while (queue.length > 0) bits |= queue.shift();
      return bits;
    },
    /** The latest click this frame, or null. Consumed on read. */
    takeClick() {
      if (!clicked) return null;
      clicked = false;
      return { x: clickX, y: clickY };
    },
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
  };
}
