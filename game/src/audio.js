// Sound, all of it made here: a music-box lullaby the player winds by turning the dial,
// and the hush of night underneath. No audio files, no network. The Web Audio context is
// created on the first gesture (a browser will not play before one), and every volume in the
// session follows the dimming: the notes get softer as the night deepens, and by the last
// breath there is almost nothing left to hear.
//
// The lullaby is an original sixteen-note phrase. Each sixteenth of the moon's journey
// plays the next note, so turning the dial is what plays the music box: turn slowly and
// the tune unspools slowly; stop turning and the music rests with you.

import { JOURNEY } from './config.js';

/** The lullaby's sixteen notes, as names; one note per sixteenth of the journey. */
const MELODY = [
  'E5', 'G5', 'A5', 'G5',
  'E5', 'D5', 'C5', 'D5',
  'E5', 'G5', 'A5', 'C6',
  'B5', 'A5', 'G5', 'E5',
];

const FREQUENCY = {
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99,
  A5: 880.0, B5: 987.77, C6: 1046.5,
};

/** A music box speaks in plucks: a bright triangle voice with a quick, soft decay. */
const PLUCK = { attack: 0.004, decay: 1.6 };

export function createAudio() {
  let context = null;
  let master = null;
  let padGain = null;
  let hushGain = null;
  let breathGain = null;
  let lastNoteIndex = -1;
  let started = false;

  /** Build the context and the always-on beds on the first gesture that allows sound. */
  function ensure() {
    if (context !== null) return true;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
    } catch {
      return false;
    }
    master = context.createGain();
    master.gain.value = 0.9;
    master.connect(context.destination);

    // The low bed: two soft sines a fifth apart, barely there, like a room at night.
    padGain = context.createGain();
    padGain.gain.value = 0.0;
    padGain.connect(master);
    for (const [frequency, level] of [[110.0, 0.05], [164.81, 0.03]]) {
      const voice = context.createOscillator();
      voice.type = 'sine';
      voice.frequency.value = frequency;
      const voiceGain = context.createGain();
      voiceGain.gain.value = level;
      voice.connect(voiceGain);
      voiceGain.connect(padGain);
      voice.start();
    }

    // The hush: looped filtered noise, the sound of night air, kept very low.
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    hushGain = context.createGain();
    hushGain.gain.value = 0.0;
    noise.connect(filter);
    filter.connect(hushGain);
    hushGain.connect(master);
    noise.start();

    // The breathing hum: a single low sine that swells and ebbs with the breath.
    const hum = context.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 98.0;
    breathGain = context.createGain();
    breathGain.gain.value = 0.0;
    hum.connect(breathGain);
    breathGain.connect(master);
    hum.start();

    started = true;
    return true;
  }

  /** One music-box pluck: a triangle note with a soft octave shimmer above it. */
  function pluck(frequency, velocity) {
    if (!context || velocity <= 0.005) return;
    const now = context.currentTime;
    const voice = context.createOscillator();
    voice.type = 'triangle';
    voice.frequency.value = frequency;
    const shimmer = context.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.value = frequency * 2;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0, now);
    gain.gain.linearRampToValueAtTime(velocity, now + PLUCK.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + PLUCK.decay);
    const shimmerGain = context.createGain();
    shimmerGain.gain.value = 0.25;
    voice.connect(gain);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(gain);
    gain.connect(master);
    voice.start(now);
    shimmer.start(now);
    voice.stop(now + PLUCK.decay + 0.1);
    shimmer.stop(now + PLUCK.decay + 0.1);
  }

  /** A star gate's chime: a high bell that rings once and fades slowly. */
  function chime() {
    if (!context) return;
    const now = context.currentTime;
    for (const [frequency, level] of [[1318.5, 0.10], [1975.5, 0.04]]) {
      const voice = context.createOscillator();
      voice.type = 'sine';
      voice.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      voice.connect(gain);
      gain.connect(master);
      voice.start(now);
      voice.stop(now + 2.6);
    }
  }

  return {
    /** True once a context exists (after the first gesture). */
    get ready() {
      return started;
    },

    /** Call from any gesture: creates the context and lets the night beds in, gently. */
    begin() {
      if (!ensure()) return;
      if (context.state === 'suspended') void context.resume();
      const now = context.currentTime;
      padGain.gain.cancelScheduledValues(now);
      padGain.gain.setTargetAtTime(0.5, now, 1.2);
      hushGain.gain.cancelScheduledValues(now);
      hushGain.gain.setTargetAtTime(0.35, now, 2.0);
    },

    /**
     * Advance the lullaby to where the moon is: each sixteenth of the journey plays its
     * note, quieter as the night deepens, and the beds thin out with the light.
     */
    followProgress(progress) {
      if (!context) return;
      const index = Math.min(MELODY.length - 1, Math.floor(progress * MELODY.length));
      if (index !== lastNoteIndex && progress > 0) {
        lastNoteIndex = index;
        const velocity = 0.34 * (1 - 0.72 * progress);
        pluck(FREQUENCY[MELODY[index]], velocity);
      }
      const now = context.currentTime;
      const bed = 0.5 * (1 - 0.8 * progress);
      padGain.gain.setTargetAtTime(bed, now, 0.8);
      hushGain.gain.setTargetAtTime(0.35 * (1 - 0.7 * progress), now, 0.8);
    },

    /** A star gate lights: ring its chime once. */
    gateChime() {
      chime();
    },

    /** The moon is home: one warm low chord, then the beds begin to go quiet. */
    settleChord() {
      if (!context) return;
      const now = context.currentTime;
      for (const frequency of [261.63, 392.0]) {
        const voice = context.createOscillator();
        voice.type = 'sine';
        voice.frequency.value = frequency;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);
        voice.connect(gain);
        gain.connect(master);
        voice.start(now);
        voice.stop(now + 3.2);
      }
      padGain.gain.setTargetAtTime(0.12, now, 1.5);
      hushGain.gain.setTargetAtTime(0.08, now, 1.5);
    },

    /**
     * The breathing hum: `level` is 0..1 (how deep into the breath) and `overall` fades
     * across the four breaths, so the last breath is nearly silent.
     */
    followBreath(level, overall) {
      if (!context) return;
      breathGain.gain.setTargetAtTime(0.05 * (0.4 + 0.6 * level) * overall, context.currentTime, 0.4);
    },

    /** The session is over: let the last sound go. */
    fadeOut() {
      if (!context) return;
      const now = context.currentTime;
      master.gain.setTargetAtTime(0.0, now, 1.0);
    },

    /** Forget which note the lullaby is on, for a fresh session. */
    reset() {
      lastNoteIndex = -1;
    },
  };
}
