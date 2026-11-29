// The screenshot scenes behind ?shot=start|play|end|rest. Each one sets the real world
// to an exact moment of a real session — the moon at a real progress, the dimming where
// it belongs, the gates lit as they would be — so the frame is what the game really looks
// like at that point, and the same seed always gives the same frame.
//
// The four shots tell the whole session at a glance: dusk at the start, the dimmer
// halfway sky, the deep night with the moon home, and the closing breathing cue.

import { PHASE_BREATHING, PHASE_REST } from './world.js';
import { SCREEN_BREATHING, SCREEN_PLAY, SCREEN_REST } from './render.js';

/**
 * Set `world` to the named scene (start, play, end or rest; any other name is start) and
 * return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.setProgress(0.55);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    world.setProgress(1);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'rest') {
    world.setProgress(1);
    world.state.phase = PHASE_BREATHING;
    // Midway through the second breath's inhale, the moon half-swollen.
    world.breathing.state.breath = 1;
    world.breathing.state.part = 'in';
    world.breathing.state.time = 2;
    return { screen: SCREEN_BREATHING };
  }
  // start: dusk, the moon just lifted from its horizon.
  world.setProgress(0.06);
  return { screen: SCREEN_PLAY };
}

/** The rest screen, for the fourth shot if a maker wants it staged separately. */
export function stageRestShot(world) {
  world.setProgress(1);
  world.state.phase = PHASE_REST;
  return { screen: SCREEN_REST };
}
