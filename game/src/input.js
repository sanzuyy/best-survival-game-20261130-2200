// Emberfall Vale — keyboard + mouse input (no DOM state, just a frame snapshot).
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 };
  const pressed = new Set();
  let paused = false;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  }
  function onKeyUp(e) { keys.delete(e.code); }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }
  function onMouseUp() { mouse.down = false; }
  function onBlur() { keys.clear(); mouse.down = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);

  function wasPressed(code) { return pressed.has(code); }

  function read() {
    const dx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const dy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    const out = {
      dx, dy,
      confirm: wasPressed('Enter') || wasPressed('Space'),
      pause: wasPressed('KeyP') || wasPressed('Escape'),
      restart: wasPressed('KeyR'),
      mute: wasPressed('KeyM'),
      eat: wasPressed('KeyE'),
      cook: wasPressed('KeyC'),
      buildCamp: wasPressed('Digit1'),
      buildWall: wasPressed('Digit2'),
      click: mouse.clicked,
      clickX: mouse.clickX, clickY: mouse.clickY,
      mouseX: mouse.x, mouseY: mouse.y,
      mouseDown: mouse.down,
    };
    pressed.clear();
    mouse.clicked = false;
    return out;
  }

  return { read, keys };
}
