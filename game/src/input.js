// Keyboard and mouse, kept in one place so the loop and the screens read
// the same state. Keys are tracked by code (KeyW, ArrowUp, ...); the mouse
// reports its canvas position and its clicks, which the title and finish
// screens consume.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    up: false,
    down: false,
    left: false,
    right: false,
  };

  function refresh() {
    const k = input.keys;
    input.up = k.has('KeyW') || k.has('ArrowUp');
    input.down = k.has('KeyS') || k.has('ArrowDown');
    input.left = k.has('KeyA') || k.has('ArrowLeft');
    input.right = k.has('KeyD') || k.has('ArrowRight');
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) input.keys.add(event.code);
    refresh();
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    refresh();
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    refresh();
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.mouse.clicked = true;
    input.mouse.clickX = input.mouse.x;
    input.mouse.clickY = input.mouse.y;
  });

  input.pressed = (code) => input.keys.has(code);
  input.consumeClick = () => {
    const c = input.mouse.clicked;
    input.mouse.clicked = false;
    return c ? { x: input.mouse.clickX, y: input.mouse.clickY } : null;
  };
  input.consumeKey = (code) => {
    if (!input.keys.has(code)) return false;
    input.keys.delete(code);
    refresh();
    return true;
  };
  return input;
}
