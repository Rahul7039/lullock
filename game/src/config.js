// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
//
// Lullock is one slow turn: a crescent moon rides the rim of a wooden music-box dial from
// the left horizon, over the top of the night, to its cradle on the right. The whole session
// is that single half-turn. Nothing here is a score, a timer or a fail state.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The dial: centre, the rim the moon rides, and the moon itself. */
export const DIAL = {
  centreX: 640,
  centreY: 396,
  rimRadius: 252,
  orbitRadius: 196,
  moonRadius: 46,
  /** How close the pointer must be to the dial to catch it. */
  grabRadius: 330,
};

/**
 * The moon's journey, in radians around the dial's centre (y down, so the top of the arc
 * is at 3PI/2). It starts at the left horizon (PI) and travels clockwise over the top to
 * its cradle at the right horizon (2PI, the same direction as 0). One half-turn, no more.
 */
export const JOURNEY = {
  startAngle: Math.PI,
  endAngle: Math.PI * 2,
  /** Progress at which each little star gate along the arc lights up. */
  gates: [0.25, 0.5, 0.75],
};

/** How fast the dial is ever allowed to turn: a slow hand, never a spin. */
export const TURN = {
  /** Fastest the moon may travel, radians per second (~22 degrees). */
  maxSpeed: 0.385,
  /** Speed while a key is held, radians per second (~14 degrees). */
  keySpeed: 0.245,
  /** How fast the dial eases toward where the hand asked it to go. */
  ease: 3.2,
  /** The whisper of drift when the player is not touching it at all. */
  idleDrift: 0.0105,
  /** Within this many radians of the cradle, the moon settles itself in. */
  settleWindow: 0.035,
  /** Seconds the settling-in takes once the cradle catches the moon. */
  settleSeconds: 1.4,
};

/** The closing breathing cue: slow breaths, in through the nose and out, four of them. */
export const BREATH = {
  inSeconds: 4,
  outSeconds: 6,
  breaths: 4,
};

/** Dusk at the start of the session, deep night at the end; every colour lerps between them. */
export const PALETTE = {
  dusk: {
    skyTop: '#7d6ea8',
    skyMid: '#b98a9e',
    skyLow: '#f0b48e',
    hills: '#5d4f73',
    dialWood: '#8a6a4e',
    dialWoodDark: '#6b4f39',
    brass: '#c9a86a',
    brassDark: '#9a7d4e',
    moon: '#ffe9b8',
    moonGlow: '#ffdf9e',
    star: '#fff6dd',
    text: '#f4e8d8',
    muted: '#d9c4b2',
    cradle: '#c9a86a',
  },
  night: {
    skyTop: '#070a1c',
    skyMid: '#0d1330',
    skyLow: '#1a2342',
    hills: '#0a0e22',
    dialWood: '#4a382a',
    dialWoodDark: '#38291f',
    brass: '#7d6a45',
    brassDark: '#5d4e33',
    moon: '#f7e8c4',
    moonGlow: '#ffe9b0',
    star: '#e8ecff',
    text: '#cfd4e8',
    muted: '#8d93ad',
    cradle: '#c9a86a',
  },
  /** The dark veil laid over the whole scene as night deepens (alpha at full night). */
  veil: 0.5,
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The quiet lines the session murmurs as the moon travels; no numbers, no hurry. */
export const LINES = [
  { at: 0.0, text: 'evening. turn the dial, slowly.' },
  { at: 0.22, text: 'the stars are coming out.' },
  { at: 0.48, text: 'halfway across the night.' },
  { at: 0.72, text: 'almost there. no rush.' },
  { at: 0.97, text: 'settle the moon into its cradle.' },
];
