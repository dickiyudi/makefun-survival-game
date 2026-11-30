// Keyboard and mouse, read once a frame and turned into the plain input object the
// world steps on. Keys are edge-triggered for actions (attack, gather is held) so a
// held key never double-fires a one-shot action.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CRAFT = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mousePressed = false;
  let wheel = 0;

  function keyOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(keyOf(event));
    pressed.add(keyOf(event));
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyOf(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    mouseDown = true;
    mousePressed = true;
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    if (event.button === 0) event.preventDefault();
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });
  canvas.addEventListener('wheel', (event) => {
    wheel += event.deltaY > 0 ? 1 : -1;
    event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function held(...codes) {
    return codes.some((c) => keys.has(c));
  }

  function wasPressed(...codes) {
    return codes.some((c) => pressed.has(c));
  }

  return {
    /** One-shot actions since the last call (confirm, pause, craft menu, mute). */
    takeActions() {
      let actions = 0;
      if (wasPressed('Space', 'Enter')) actions |= ACTION_CONFIRM;
      if (wasPressed('KeyP', 'Escape')) actions |= ACTION_PAUSE;
      if (wasPressed('KeyC')) actions |= ACTION_CRAFT;
      if (wasPressed('KeyM')) actions |= ACTION_MUTE;
      pressed.clear();
      mousePressed = false;
      return actions;
    },

    /** The movement + action input for this frame; `toWorld` maps screen px to world px. */
    read(toWorld, craftOpen) {
      const moveX = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
      const moveY = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
      const aim = toWorld(mouseX, mouseY);
      const ePressed = wasPressed('KeyE');
      const input = {
        moveX, moveY,
        aimX: aim.x, aimY: aim.y,
        // Space, click, or hotbar 1 all swing the axe toward the aim point.
        attack: wasPressed('Space') || mousePressed || wasPressed('Digit1'),
        // E held gathers; one E press also drinks at the pond or rests at a shelter —
        // the world picks which applies from where the player stands.
        gather: held('KeyE'),
        drink: ePressed,
        rest: ePressed,
        eat: null,
        // Hotbar 2 toggles the torch; V cooks raw meat at a campfire.
        torchToggle: wasPressed('Digit2'),
        cook: wasPressed('KeyV'),
        craft: null,
      };
      if (!craftOpen) {
        // Hotbar 3 eats a berry, hotbar 4 eats cooked meat.
        if (wasPressed('Digit3')) input.eat = 'berry';
        else if (wasPressed('Digit4')) input.eat = 'meat';
      } else {
        // While the craft menu is open, 1-4 pick a recipe instead.
        if (wasPressed('Digit1')) input.craft = 'campfire';
        else if (wasPressed('Digit2')) input.craft = 'torch';
        else if (wasPressed('Digit3')) input.craft = 'axe';
        else if (wasPressed('Digit4')) input.craft = 'shelter';
        input.attack = false;
        input.torchToggle = false;
      }
      pressed.clear();
      mousePressed = false;
      return input;
    },

    /** Mouse position in screen pixels (for UI hit-testing). */
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown, pressed: mousePressed };
    },

    takeWheel() {
      const w = wheel;
      wheel = 0;
      return w;
    },
  };
}
