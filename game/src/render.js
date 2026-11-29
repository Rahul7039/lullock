// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop.
// Everything is drawn from the palette's dusk and night ends, lerped by the dimming, and
// a dark veil is laid over the scene as the night deepens; the moon, the stars and the
// cradle's glow are drawn after the veil, so the night stays readable and the moon stays
// the brightest thing in it.

import { BREATH, DIAL, FIELD, FONT, JOURNEY, LINES, PALETTE } from './config.js';
import { PHASE_BREATHING, PHASE_REST, PHASE_TITLE } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = PHASE_TITLE;
export const SCREEN_PLAY = 'play';
export const SCREEN_BREATHING = PHASE_BREATHING;
export const SCREEN_REST = PHASE_REST;

/** The stars: fixed places in the sky, each with its own size and slow twinkle. */
const STAR_COUNT = 110;

function hexToRgb(hex) {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** A colour between the dusk and night ends of the palette, at dimming `dim` (0..1). */
function lerpColour(duskHex, nightHex, dim) {
  const a = hexToRgb(duskHex);
  const b = hexToRgb(nightHex);
  const mix = (i) => Math.round(a[i] + (b[i] - a[i]) * dim);
  return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`;
}

function rgba(colour, alpha) {
  // Accepts a hex colour or an `rgb(r, g, b)` string (as lerpColour returns).
  const rgb = colour.startsWith('#') ? hexToRgb(colour) : colour.match(/\d+/g).map(Number);
  const [r, g, b] = rgb;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  /** Seconds the renderer has been alive, for the stars' slow twinkle. */
  let time = 0;

  const random = createRandom(20261128);
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i += 1) {
    stars.push({
      x: 30 + random() * (FIELD.width - 60),
      y: 20 + random() * 460,
      radius: 0.7 + random() * 1.5,
      phase: random() * Math.PI * 2,
      speed: 0.12 + random() * 0.25,
    });
  }

  /** The moon is painted on its own small canvas so its crescent bite stays clean. */
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 260;
  moonCanvas.height = 260;
  const moonContext = moonCanvas.getContext('2d');

  /** The last of the sun, low on the left horizon: it fades out as the night comes on. */
  function drawSunsetGlow(dim) {
    const strength = Math.max(0, 1 - dim / 0.4);
    if (strength <= 0.01) return;
    const gradient = context.createRadialGradient(150, 540, 10, 150, 540, 260);
    gradient.addColorStop(0, `rgba(255, 179, 122, ${0.5 * strength})`);
    gradient.addColorStop(1, 'rgba(255, 179, 122, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 240, 420, 480);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, spacing) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    try {
      context.letterSpacing = spacing ? `${spacing}px` : '0px';
    } catch {
      // letterSpacing is a newer canvas property; a browser without it still draws.
    }
    context.fillText(value, x, y);
    try {
      context.letterSpacing = '0px';
    } catch {
      // Ignore.
    }
  }

  function drawSky(dim) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, lerpColour(PALETTE.dusk.skyTop, PALETTE.night.skyTop, dim));
    gradient.addColorStop(0.55, lerpColour(PALETTE.dusk.skyMid, PALETTE.night.skyMid, dim));
    gradient.addColorStop(1, lerpColour(PALETTE.dusk.skyLow, PALETTE.night.skyLow, dim));
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawHills(dim) {
    context.fillStyle = lerpColour(PALETTE.dusk.hills, PALETTE.night.hills, dim);
    context.beginPath();
    context.moveTo(0, 640);
    context.quadraticCurveTo(320, 560, 640, 622);
    context.quadraticCurveTo(960, 678, FIELD.width, 606);
    context.lineTo(FIELD.width, FIELD.height);
    context.lineTo(0, FIELD.height);
    context.closePath();
    context.fill();
  }

  function drawStars(dim) {
    if (dim <= 0.02) return;
    for (const star of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * star.speed + star.phase);
      const alpha = dim * twinkle;
      context.fillStyle = rgba(PALETTE.night.star, alpha);
      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** The faint arc the moon travels, from its horizon to its cradle. */
  function drawOrbitPath(dim) {
    context.strokeStyle = rgba(PALETTE.dusk.text, 0.16 * (1 - dim * 0.5));
    context.lineWidth = 2;
    context.setLineDash([2, 10]);
    context.beginPath();
    context.arc(DIAL.centreX, DIAL.centreY, DIAL.orbitRadius, JOURNEY.startAngle, JOURNEY.endAngle);
    context.stroke();
    context.setLineDash([]);
  }

  function drawDial(state, dim) {
    const { centreX, centreY, rimRadius } = DIAL;
    const turned = state.progress * Math.PI;
    const wood = lerpColour(PALETTE.dusk.dialWood, PALETTE.night.dialWood, dim);
    const woodDark = lerpColour(PALETTE.dusk.dialWoodDark, PALETTE.night.dialWoodDark, dim);
    const brass = lerpColour(PALETTE.dusk.brass, PALETTE.night.brass, dim);
    const brassDark = lerpColour(PALETTE.dusk.brassDark, PALETTE.night.brassDark, dim);

    // The wooden face, shaded gently toward its rim, and the rim itself.
    const faceGradient = context.createRadialGradient(centreX, centreY, 40, centreX, centreY, rimRadius);
    faceGradient.addColorStop(0, wood);
    faceGradient.addColorStop(1, woodDark);
    context.fillStyle = faceGradient;
    context.beginPath();
    context.arc(centreX, centreY, rimRadius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = woodDark;
    context.lineWidth = 10;
    context.beginPath();
    context.arc(centreX, centreY, rimRadius - 5, 0, Math.PI * 2);
    context.stroke();

    // Tick marks around the rim; they turn with the dial, so the turning is visible.
    context.save();
    context.translate(centreX, centreY);
    context.rotate(turned);
    for (let tick = 0; tick < 60; tick += 1) {
      const angle = (tick / 60) * Math.PI * 2;
      const long = tick % 5 === 0;
      const inner = rimRadius - (long ? 30 : 20);
      context.strokeStyle = rgba(brassDark, long ? 0.9 : 0.55);
      context.lineWidth = long ? 3 : 2;
      context.beginPath();
      context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      context.lineTo(Math.cos(angle) * (rimRadius - 12), Math.sin(angle) * (rimRadius - 12));
      context.stroke();
    }
    context.restore();

    // The brass inner ring and the winding key at the centre, which turns too.
    context.strokeStyle = brass;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(centreX, centreY, 92, 0, Math.PI * 2);
    context.stroke();
    context.save();
    context.translate(centreX, centreY);
    context.rotate(turned);
    context.fillStyle = brass;
    context.beginPath();
    context.arc(0, 0, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = brassDark;
    context.beginPath();
    context.arc(0, 0, 12, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = brass;
    context.lineWidth = 10;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-34, 0);
    context.lineTo(-58, 0);
    context.moveTo(34, 0);
    context.lineTo(58, 0);
    context.stroke();
    context.restore();
  }

  /** The little star gates along the arc; lit ones glow warm. */
  function drawGates(state, dim) {
    for (let gate = 0; gate < JOURNEY.gates.length; gate += 1) {
      const angle = JOURNEY.startAngle + JOURNEY.gates[gate] * (JOURNEY.endAngle - JOURNEY.startAngle);
      const x = DIAL.centreX + DIAL.orbitRadius * Math.cos(angle);
      const y = DIAL.centreY + DIAL.orbitRadius * Math.sin(angle);
      const lit = state.gatesLit[gate];
      const size = lit ? 11 : 7;
      if (lit) {
        context.save();
        context.shadowColor = PALETTE.dusk.moonGlow;
        context.shadowBlur = 18;
        context.fillStyle = lerpColour(PALETTE.dusk.moon, PALETTE.night.moon, dim);
        drawStarShape(x, y, size);
        context.restore();
      } else {
        context.strokeStyle = rgba(PALETTE.dusk.text, 0.5);
        context.lineWidth = 1.5;
        drawStarShape(x, y, size, true);
      }
    }
  }

  /** A four-point star, filled or just outlined. */
  function drawStarShape(x, y, size, outline) {
    context.beginPath();
    for (let point = 0; point < 8; point += 1) {
      const angle = (point / 8) * Math.PI * 2 - Math.PI / 2;
      const radius = point % 2 === 0 ? size : size * 0.32;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (point === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    if (outline) context.stroke();
    else context.fill();
  }

  /** The cradle at the right horizon: a little nest that glows as the moon comes home. */
  function drawCradle(state, dim) {
    const x = DIAL.centreX + DIAL.orbitRadius;
    const y = DIAL.centreY;
    const moon = { x: DIAL.centreX + DIAL.orbitRadius * Math.cos(state.angle), y: DIAL.centreY + DIAL.orbitRadius * Math.sin(state.angle) };
    const nearness = Math.max(0, 1 - Math.hypot(moon.x - x, moon.y - y) / 260);
    const glow = 0.15 + 0.75 * nearness + (state.phase === 'settling' || state.phase === 'breathing' || state.phase === 'rest' ? 0.25 : 0);
    const cradleColour = lerpColour(PALETTE.dusk.cradle, PALETTE.night.cradle, dim);
    context.save();
    context.shadowColor = PALETTE.dusk.moonGlow;
    context.shadowBlur = 22 * glow;
    context.strokeStyle = rgba(cradleColour, 0.55 + 0.45 * glow);
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(x, y, 64, -Math.PI * 0.62, Math.PI * 0.62);
    context.stroke();
    context.beginPath();
    context.arc(x, y, 50, -Math.PI * 0.45, Math.PI * 0.45);
    context.stroke();
    context.restore();
  }

  /** The crescent moon, painted on its own canvas so the bite stays clean. */
  function drawMoon(state, dim, scale, centreX, centreY, radius) {
    const glow = 1 - 0.25 * dim;
    const moonColour = lerpColour(PALETTE.dusk.moon, PALETTE.night.moon, dim);
    const ctx = moonContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, moonCanvas.width, moonCanvas.height);
    const cx = moonCanvas.width / 2;
    const cy = moonCanvas.height / 2;
    const r = 100;
    ctx.save();
    ctx.shadowColor = PALETTE.dusk.moonGlow;
    ctx.shadowBlur = 42 * glow;
    ctx.fillStyle = moonColour;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Bite the crescent out of the upper-left, so the lit side faces the cradle.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx - 34, cy - 26, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    const size = radius * 2 * scale * (260 / (r * 2));
    // Earthshine: the moon's dark side is faintly lit, so the bite never shows the
    // dial through it and the crescent always reads as a moon.
    context.save();
    context.fillStyle = rgba(moonColour, 0.16 * glow);
    context.beginPath();
    context.arc(centreX, centreY, radius * scale, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.save();
    context.globalAlpha = 0.55 + 0.45 * glow;
    context.drawImage(moonCanvas, centreX - size / 2, centreY - size / 2, size, size);
    context.restore();
  }

  function drawQuietLine(state, dim) {
    let line = LINES[0].text;
    for (const entry of LINES) {
      if (state.progress >= entry.at) line = entry.text;
    }
    const colour = lerpColour(PALETTE.dusk.muted, PALETTE.night.muted, dim);
    text(line, FIELD.width / 2, FIELD.height - 34, 21, colour, 'center', 1);
  }

  function drawTitle(state, dim) {
    const titleColour = lerpColour(PALETTE.dusk.text, PALETTE.night.text, dim);
    const mutedColour = lerpColour(PALETTE.dusk.muted, PALETTE.night.muted, dim);
    text('Lullock', FIELD.width / 2, 96, 64, titleColour, 'center', 10);
    text('the bedtime puzzle that dims you to sleep', FIELD.width / 2, 134, 22, mutedColour, 'center', 2);
    text('Turn the moon to its cradle. Slowly.', FIELD.width / 2, 678, 21, mutedColour, 'center', 1);
    text('Drag the dial, or hold the arrow keys.  Press Space to begin.', FIELD.width / 2, 706, 21, titleColour, 'center', 1);
  }

  function drawBreathing(state, breathing, dim) {
    const fullness = breathing.fullness();
    const radius = 108 + 34 * fullness;
    const centreX = FIELD.width / 2;
    const centreY = 330;
    const textColour = lerpColour(PALETTE.dusk.text, PALETTE.night.text, dim);
    const mutedColour = lerpColour(PALETTE.dusk.muted, PALETTE.night.muted, dim);
    drawMoon(state, dim, radius / DIAL.moonRadius, centreX, centreY, DIAL.moonRadius);
    text(breathing.word(), centreX, 540, 34, textColour, 'center', 4);
    text('four slow breaths, then rest', centreX, 580, 19, mutedColour, 'center', 1);
    for (let dot = 0; dot < BREATH.breaths; dot += 1) {
      const done = dot < breathing.state.breath || (dot === breathing.state.breath && breathing.state.part === 'out' && breathing.state.time === 0);
      const x = centreX + (dot - (BREATH.breaths - 1) / 2) * 34;
      context.fillStyle = done ? lerpColour(PALETTE.dusk.moon, PALETTE.night.moon, dim) : rgba(mutedColour, 0.45);
      context.beginPath();
      context.arc(x, 616, done ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRest(state, dim) {
    const textColour = lerpColour(PALETTE.dusk.text, PALETTE.night.text, dim);
    const mutedColour = lerpColour(PALETTE.dusk.muted, PALETTE.night.muted, dim);
    text('goodnight.', FIELD.width / 2, 330, 56, textColour, 'center', 6);
    text('The moon is asleep. So can you be.', FIELD.width / 2, 384, 22, mutedColour, 'center', 1);
    text('Press Space to turn it once more.', FIELD.width / 2, 640, 19, mutedColour, 'center', 1);
  }

  /** Paint one frame: the night, the dial and the moon, then the screen over it. */
  function draw(state, screen, breathing) {
    time += 1 / 60;
    const dim = state.dim;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = lerpColour(PALETTE.dusk.skyLow, PALETTE.night.skyTop, dim);
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawSky(dim);
    drawSunsetGlow(dim);
    drawHills(dim);
    drawDial(state, dim);
    drawOrbitPath(dim);

    // The veil: the scene itself darkens as the night deepens.
    context.fillStyle = `rgba(4, 6, 18, ${(PALETTE.veil * dim).toFixed(3)})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    drawStars(dim);
    drawGates(state, dim);
    drawCradle(state, dim);

    if (screen === SCREEN_BREATHING) {
      drawBreathing(state, breathing, dim);
    } else if (screen === SCREEN_REST) {
      drawRest(state, dim);
    } else {
      const moon = {
        x: DIAL.centreX + DIAL.orbitRadius * Math.cos(state.angle),
        y: DIAL.centreY + DIAL.orbitRadius * Math.sin(state.angle),
      };
      drawMoon(state, dim, 1, moon.x, moon.y, DIAL.moonRadius);
      if (screen === SCREEN_TITLE) drawTitle(state, dim);
      else drawQuietLine(state, dim);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
