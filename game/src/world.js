// The puzzle's state and its rules. One moon, one dial, one half-turn, and a long slow
// dimming that follows the moon. There is no way to lose: the moon can be turned back as
// easily as forward, and left alone it drifts onward at a whisper.
//
// The world moves between four phases: title (the dial waits), play (the moon travels),
// settling (the cradle catches the moon) and breathing (the closing cue), then rest.

import { BREATH, DIAL, JOURNEY, STEP, TURN } from './config.js';
import { createBreathing } from './breathing.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_SETTLING = 'settling';
export const PHASE_BREATHING = 'breathing';
export const PHASE_REST = 'rest';

export const EVENT_GATE = 1;
export const EVENT_SETTLED = 2;
export const EVENT_BREATH_DONE = 4;

/** Progress (0..1) from the moon's angle, and back again. */
export function progressFromAngle(angle) {
  return (angle - JOURNEY.startAngle) / (JOURNEY.endAngle - JOURNEY.startAngle);
}
function angleFromProgress(progress) {
  return JOURNEY.startAngle + progress * (JOURNEY.endAngle - JOURNEY.startAngle);
}

export function createWorld() {
  const breathing = createBreathing();
  const state = {
    phase: PHASE_TITLE,
    angle: JOURNEY.startAngle,
    targetAngle: JOURNEY.startAngle,
    progress: 0,
    /** The dimming, eased toward the progress so the light never jumps. */
    dim: 0,
    gatesLit: [false, false, false],
    settleTime: 0,
    /** The moon's angle when the cradle caught it; the settle eases from here. */
    settleFrom: JOURNEY.endAngle,
    /** Seconds since the session began (play only); never shown, only felt. */
    elapsed: 0,
  };

  function reset() {
    state.phase = PHASE_TITLE;
    state.angle = JOURNEY.startAngle;
    state.targetAngle = JOURNEY.startAngle;
    state.progress = 0;
    state.dim = 0;
    state.gatesLit = [false, false, false];
    state.settleTime = 0;
    state.settleFrom = JOURNEY.endAngle;
    state.elapsed = 0;
    breathing.reset();
  }

  /**
   * Set the moon to an exact progress, with the dimming already where it belongs: used
   * by the screenshot scenes, so a staged frame is the real game at that moment.
   */
  function setProgress(progress) {
    state.progress = Math.min(1, Math.max(0, progress));
    state.angle = angleFromProgress(state.progress);
    state.targetAngle = state.angle;
    state.dim = state.progress;
    state.gatesLit = JOURNEY.gates.map((gate) => state.progress >= gate);
    state.phase = state.progress >= 1 ? PHASE_SETTLING : PHASE_PLAY;
    state.settleTime = 0;
  }

  /**
   * One fixed step. `turn` is the radians the hand asked for this step (drag or keys);
   * `idle` is whether nothing is touching the dial. Returns event flags for the loop
   * to answer with sound.
   */
  function step(turn, idle) {
    let events = 0;
    if (state.phase === PHASE_TITLE) return events;

    if (state.phase === PHASE_PLAY) {
      state.elapsed += STEP;
      // The hand's request moves the target, clamped to the journey; the dial itself
      // eases toward it and is never allowed to hurry.
      state.targetAngle = Math.min(
        JOURNEY.endAngle,
        Math.max(JOURNEY.startAngle, state.targetAngle + turn),
      );
      if (idle && state.targetAngle < JOURNEY.endAngle) {
        state.targetAngle = Math.min(JOURNEY.endAngle, state.targetAngle + TURN.idleDrift * STEP);
      }
      const diff = state.targetAngle - state.angle;
      const maxStep = TURN.maxSpeed * STEP;
      const eased = diff * Math.min(1, TURN.ease * STEP);
      state.angle += Math.max(-maxStep, Math.min(maxStep, eased));
      state.progress = progressFromAngle(state.angle);

      // The dimming follows the moon, eased so the light only ever glides.
      state.dim += (state.progress - state.dim) * Math.min(1, 1.6 * STEP);

      for (let gate = 0; gate < JOURNEY.gates.length; gate += 1) {
        if (!state.gatesLit[gate] && state.progress >= JOURNEY.gates[gate]) {
          state.gatesLit[gate] = true;
          events |= EVENT_GATE;
        }
      }

      if (JOURNEY.endAngle - state.angle <= TURN.settleWindow) {
        state.phase = PHASE_SETTLING;
        state.settleTime = 0;
        state.settleFrom = state.angle;
      }
      return events;
    }

    if (state.phase === PHASE_SETTLING) {
      state.settleTime += STEP;
      const k = Math.min(1, state.settleTime / TURN.settleSeconds);
      // The cradle draws the moon in on a slowing curve, like a breath out.
      const ease = 1 - (1 - k) * (1 - k) * (1 - k);
      state.angle = state.settleFrom + (JOURNEY.endAngle - state.settleFrom) * ease;
      state.progress = progressFromAngle(state.angle);
      state.dim += (1 - state.dim) * Math.min(1, 1.6 * STEP);
      if (k >= 1) {
        state.angle = JOURNEY.endAngle;
        state.progress = 1;
        state.dim = 1;
        state.phase = PHASE_BREATHING;
        breathing.reset();
        events |= EVENT_SETTLED;
      }
      return events;
    }

    if (state.phase === PHASE_BREATHING) {
      if (breathing.step(STEP)) {
        state.phase = PHASE_REST;
        events |= EVENT_BREATH_DONE;
      }
      return events;
    }

    return events;
  }

  function begin() {
    if (state.phase === PHASE_TITLE || state.phase === PHASE_REST) {
      reset();
      state.phase = PHASE_PLAY;
    }
  }

  /** Where the moon sits on the dial, in field coordinates. */
  function moonPosition() {
    const angle = state.angle;
    return {
      x: DIAL.centreX + DIAL.orbitRadius * Math.cos(angle),
      y: DIAL.centreY + DIAL.orbitRadius * Math.sin(angle),
    };
  }

  return {
    state,
    breathing,
    reset,
    setProgress,
    step,
    begin,
    moonPosition,
  };
}
