// The closing breathing cue: four slow breaths, in for four seconds and out for six,
// with the moon itself swelling and ebbing so the eye can follow the breath. Nothing
// counts, nothing is timed against the player; the cue simply runs its course and the
// session rests.

import { BREATH } from './config.js';

/** Smooth in-out easing: slow at the ends, steady in the middle. */
function easeInOut(k) {
  return k * k * (3 - 2 * k);
}

export function createBreathing() {
  const state = {
    /** Which breath this is, 0-based. */
    breath: 0,
    /** 'in' or 'out'. */
    part: 'in',
    /** Seconds into the current part. */
    time: 0,
    done: false,
  };

  function reset() {
    state.breath = 0;
    state.part = 'in';
    state.time = 0;
    state.done = false;
  }

  /** One fixed step. Returns true the moment the last breath ends. */
  function step(dt) {
    if (state.done) return true;
    state.time += dt;
    const length = state.part === 'in' ? BREATH.inSeconds : BREATH.outSeconds;
    if (state.time < length) return false;
    state.time = 0;
    if (state.part === 'in') {
      state.part = 'out';
      return false;
    }
    state.part = 'in';
    state.breath += 1;
    if (state.breath >= BREATH.breaths) {
      state.done = true;
      return true;
    }
    return false;
  }

  /** How full the breath is, 0..1: 0 at the start of an in-breath, 1 at its top. */
  function fullness() {
    const length = state.part === 'in' ? BREATH.inSeconds : BREATH.outSeconds;
    const k = Math.min(1, state.time / length);
    const eased = easeInOut(k);
    return state.part === 'in' ? eased : 1 - eased;
  }

  /** The word the screen shows for this moment of the breath. */
  function word() {
    return state.part === 'in' ? 'breathe in…' : 'breathe out…';
  }

  return { state, reset, step, fullness, word };
}
