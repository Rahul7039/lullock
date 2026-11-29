// Keyboard and pointer input. The dial is turned the way a real one is: take hold of it
// and drag around its centre, or hold an arrow key and let it turn slowly. A press of
// Space or a tap anywhere else begins (or begins again); nothing here is a one-shot that
// can be lost between frames, so presses queue as flags and are taken once by the loop.

import { DIAL, TURN } from './config.js';

export const ACTION_CONFIRM = 1;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);

export function createInput(canvas, toField) {
  let left = false;
  let right = false;
  let actions = 0;
  /** Radians the pointer drag asked for since the last take, signed. */
  let dragTurn = 0;
  let dragging = false;
  let lastAngle = 0;

  /** The pointer's angle around the dial's centre, in field coordinates. */
  function pointerAngle(event) {
    const point = toField(event.clientX, event.clientY);
    return Math.atan2(point.y - DIAL.centreY, point.x - DIAL.centreX);
  }

  function pointerNearDial(event) {
    const point = toField(event.clientX, event.clientY);
    const dx = point.x - DIAL.centreX;
    const dy = point.y - DIAL.centreY;
    return Math.hypot(dx, dy) <= DIAL.grabRadius;
  }

  /** The smallest signed step from one angle to the next, so crossing the seam is smooth. */
  function angleDelta(from, to) {
    let delta = to - from;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    return delta;
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    dragging = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (pointerNearDial(event)) {
      dragging = true;
      lastAngle = pointerAngle(event);
      canvas.setPointerCapture(event.pointerId);
    } else {
      actions |= ACTION_CONFIRM;
    }
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const angle = pointerAngle(event);
    // Dragging clockwise over the top of the dial raises the pointer's angle, and the
    // moon's angle rises with it: the hand and the moon turn together.
    dragTurn += angleDelta(lastAngle, angle);
    lastAngle = angle;
  });
  function endDrag() {
    dragging = false;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  return {
    /** True while the hand is on the dial, or a key is held: the dial is being turned. */
    get turning() {
      return dragging || left || right;
    },

    /**
     * Radians to turn this step: the drag's request plus the keys' slow turn, the keys
     * turning the moon forward (right) or back (left) at the gentle key speed.
     */
    takeTurn(dt) {
      let turn = dragTurn;
      dragTurn = 0;
      const key = (right ? 1 : 0) - (left ? 1 : 0);
      turn += key * TURN.keySpeed * dt;
      return turn;
    },

    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
