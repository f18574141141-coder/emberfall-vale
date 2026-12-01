// Emberfall Vale — keyboard and mouse. One clear job: turn browser events
// into one small object the game reads each step, with edge-triggered presses
// (pressed once, then cleared) separate from keys held down.

/**
 * Attach listeners to `canvas` and return the input state. The game loop
 * reads `keys` (held), `justPressed` (pressed since the last step) and
 * `mouse`, then calls `endStep()` once per step to clear the edges.
 */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    justPressed: new Set(),
    mouse: { x: 0, y: 0, wx: 0, wy: 0, down: false, clicked: false, moved: false },
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    input.justPressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.moved = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.down = true;
    input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button !== 0) return;
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Clear the edge-triggered presses after the game has read them. */
  input.endStep = () => {
    input.justPressed.clear();
    input.mouse.clicked = false;
  };
  /** Forget a press the game consumed mid-step, so it cannot fire twice. */
  input.consume = (code) => {
    input.justPressed.delete(code);
  };
  return input;
}

/** A fake input object with the same shape, for scripted scenes and tests. */
export function fakeInput() {
  const input = {
    keys: new Set(),
    justPressed: new Set(),
    mouse: { x: 0, y: 0, wx: 0, wy: 0, down: false, clicked: false, moved: false },
    endStep() {
      input.justPressed.clear();
      input.mouse.clicked = false;
    },
    consume(code) {
      input.justPressed.delete(code);
    },
  };
  return input;
}
