// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The session moves between four phases: title, play, breathing and rest.
//
// ?shot=start|play|end|rest (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.

import { STEP } from './config.js';
import { createWorld, EVENT_BREATH_DONE, EVENT_GATE, EVENT_SETTLED, PHASE_BREATHING, PHASE_PLAY, PHASE_REST, PHASE_SETTLING, PHASE_TITLE } from './world.js';
import { ACTION_CONFIRM, createInput } from './input.js';
import { createRenderer, SCREEN_BREATHING, SCREEN_PLAY, SCREEN_REST, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);
const audio = createAudio();

/** A small handle for testing and debugging: the live world, nothing more. */
window.__lullock = { world };

/** The canvas's client point, in playfield coordinates, for pointer input. */
function toField(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = 1280 / rect.width;
  const scaleY = 720 / rect.height;
  return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.breathing);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toField);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers hear the screen changes and the quiet lines as the moon travels.
  function announce(message) {
    status.textContent = message;
  }

  function beginSession() {
    audio.begin();
    audio.reset();
    world.begin();
    screen = SCREEN_PLAY;
    announce('Lullock. Turn the dial slowly; the moon is on its way home.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_REST) beginSession();
    }
  }

  function step() {
    const turn = input.takeTurn(STEP);
    const events = world.step(turn, !input.turning);
    if (events & EVENT_GATE) audio.gateChime();
    if (events & EVENT_SETTLED) {
      audio.settleChord();
      screen = SCREEN_BREATHING;
      announce('The moon is home. Breathe in… breathe out…');
    }
    if (events & EVENT_BREATH_DONE) {
      screen = SCREEN_REST;
      audio.fadeOut();
      announce('Goodnight. The moon is asleep.');
    }
    if (world.state.phase === PHASE_PLAY) {
      audio.followProgress(world.state.progress);
    } else if (world.state.phase === PHASE_BREATHING) {
      const overall = 1 - world.breathing.state.breath / 4;
      audio.followBreath(world.breathing.fullness(), overall);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_BREATHING) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_BREATHING)) {
        if (screen !== SCREEN_TITLE) step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const drawScreen =
      world.state.phase === PHASE_BREATHING ? SCREEN_BREATHING :
      world.state.phase === PHASE_REST ? SCREEN_REST :
      world.state.phase === PHASE_SETTLING ? SCREEN_PLAY :
      screen;
    renderer.draw(world.state, drawScreen, world.breathing);
  }

  // Leaving the tab rests the session rather than letting the moon drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state.phase === PHASE_PLAY) {
      world.state.phase = PHASE_TITLE;
      screen = SCREEN_TITLE;
      announce('Lullock. Press Space to begin again.');
    }
  });

  announce('Lullock. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
