import * as THREE from 'three';
import { loadFace } from './fonts.js';
import { TIER } from './quality.js';
import { maxAnisotropy } from './textures.js';
import { currentTheme, onThemeChange } from './theme.js';
import { fade, FADE_MS } from './fade.js';

/**
 * The story of the site, written on the *outer* face of the back wall — the side the
 * camera sees when it swings round behind the room. The room is a set (`filmSet.js`),
 * so that face is the flat's bare plywood, and the text is written on it the way a crew
 * writes on the back of a flat: a canvas-drawn plane with an unlit material, so it
 * reads at any light the day gives it and from any angle the wall does. The framing is
 * cut round it, so no stud crosses the words. In dark mode it is not there: it fades out
 * with the theme and is hidden, so it can't be picked either.
 *
 * It is written in marker: Caveat, the handwriting face the notes pad already ships,
 * in one firm pass of white paint marker, nudged a hair so the strokes are not
 * machine-even.
 *
 * The words are the constants below; the layout wraps them to the plane on its own.
 */

const TITLE = 'About this place';

const STORY = [
  'This site is a portfolio of my skills — and of the things I enjoy. I had been ' +
    'thinking about it for over a year. The first versions used simple models; then I ' +
    'decided the room should show my interests alongside my work, hoping it helps me ' +
    'reach the goals I’m after.',
  'It took about a year in total. I was working full-time, so it was built in the ' +
    'gaps — collecting references, coding several versions, and starting over from ' +
    'scratch when I wasn’t happy. The version you’re standing in took three to four ' +
    'months. All the code and model work is my own; whenever I saw a piece I liked, I ' +
    'rebuilt it to make it lighter and better.',
  'I hope you’ve enjoyed it.',
];

const SIGNATURE = 'Arash Goharrostami — Full-Stack Developer';
/**
 * The version and the day it went up, written in by Vite at build time (`vite.config.js`)
 * from `package.json` — `npm run deploy` raises the patch number before it builds, so the
 * wall always says which release it is and when it shipped.
 */
const DATE = `v${__APP_VERSION__} · ${__BUILD_DATE__}`;

/** The wall it hangs on. Its outer face is the one pointing -z. */
const WALL = 'wall1';

/**
 * How wide the mural is, in this scene's centimetres, and where its top sits. On a
 * phone it is written narrower — the same words in a taller column — so that when the
 * camera fits it to a portrait viewport by width the writing is still large enough to
 * read; the type is set larger there too (see `drawStory`), so the column runs on down
 * the wall's face. Decided at load, like the room's other narrow layouts; a phone is
 * not resized.
 */
const NARROW = window.matchMedia('(max-width: 760px)');
const WIDTH = NARROW.matches ? 135 : 230;
const TOP_HEIGHT = 235;

/** How far off the plywood the plane floats, so it never z-fights the wall. */
const STANDOFF = 0.3;

/**
 * Paint marker: the room's `cream` for every stroke, edged with a soft `cocoa` halo. The
 * plywood's outer face is in shade, dark by day and darker at night, so a dark ink sank
 * into it; the halo keeps the cream readable if the face is ever lit pale.
 */
const INK = '#e8ebef';
const HALO = 'rgba(50, 56, 72, 0.6)';

/** The handwriting, with the system stack behind it in case the file never arrives. */
const FACE = 'Caveat';
const FONT = `"${FACE}", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif`;

/**
 * The pen. `PASSES` strokes per glyph, each nudged up to `JITTER` canvas pixels and at
 * `PRESSURE` alpha: two near-opaque passes a hair apart, a marker's slightly uneven
 * body. `SPECKLE` (the holes chalk skips on, the share of the canvas in dots of up to
 * `SPECKLE_SIZE` pixels) is off: marker doesn't skip. `WOBBLE` tilts each line by up
 * to that many degrees and lets its baseline drift, so nothing sits ruler-straight.
 */
const PASSES = 2;
const JITTER = 0.5;
const PRESSURE = 0.85;
const SPECKLE = 0;
const SPECKLE_SIZE = 3.2;
const WOBBLE = 0.6;

/** Canvas pixels across the mural's width; the height follows the text. */
const CANVAS_WIDTH = { low: 2048, mid: 3072, high: 4096 }[TIER];

/** Draws the mural and hangs it on the back wall's outer face. */
export async function addWallStory(model) {
  const wall = model.getObjectByName(WALL);
  if (!wall) return null;

  await loadFace(FACE);
  const { canvas, aspect } = drawStory();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy();

  const material = new THREE.MeshBasicMaterial({
    name: 'wall_story',
    map: texture,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  material.userData.keepColor = true;

  const height = WIDTH / aspect;
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, height), material);
  mural.name = 'Wall_story';
  // A plane faces +z; the outer face points -z, so turn it to read from outside.
  mural.rotation.y = Math.PI;

  const wallBox = new THREE.Box3().setFromObject(wall);
  const floorY = new THREE.Box3().setFromObject(model.getObjectByName('floor') ?? wall).max.y;
  const world = new THREE.Vector3(
    (wallBox.min.x + wallBox.max.x) / 2,
    floorY + TOP_HEIGHT - height / 2,
    wallBox.min.z - STANDOFF
  );

  model.add(mural);
  mural.position.copy(model.worldToLocal(world));
  mural.quaternion.premultiply(model.getWorldQuaternion(new THREE.Quaternion()).invert());
  mural.updateMatrixWorld(true);

  // Unlit, it would glow full-bright on the night set; hidden too, so picking skips it.
  const shown = (theme) => (theme === 'dark' ? 0 : 1);
  material.opacity = shown(currentTheme());
  mural.visible = material.opacity > 0;
  let stop = null;
  onThemeChange((theme) => {
    stop?.();
    const from = material.opacity;
    const to = shown(theme);
    mural.visible = true;
    stop = fade(FADE_MS, (t) => {
      material.opacity = from + (to - from) * t;
      if (t === 1) mural.visible = to > 0;
    });
  });

  return mural;
}

/**
 * Lays the text out on a canvas: title, the paragraphs, a rule, then the sign-off and
 * date. Measured in two passes — once to learn the height, once to draw — so the
 * canvas is exactly as tall as the words and the plane's aspect follows.
 */
function drawStory() {
  const width = CANVAS_WIDTH;
  // Caveat runs small for its em, so everything is a step larger than print would be.
  // On a phone larger still: the chalk is read from a viewport a third as wide, and
  // the bigger type wraps the same words into more, shorter lines, so the mural grows
  // taller and fills the wall's face rather than its top.
  const scale = NARROW.matches
    ? { margin: 0.05, title: 0.09, body: 0.05, small: 0.042 }
    : { margin: 0.06, title: 0.068, body: 0.034, small: 0.03 };
  const margin = width * scale.margin;
  const column = width - margin * 2;
  const titleSize = width * scale.title;
  const bodySize = width * scale.body;
  const smallSize = width * scale.small;
  const lineHeight = bodySize * 1.25;
  const paragraphGap = bodySize * 0.7;
  const random = mulberry32(7);

  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `400 ${bodySize}px ${FONT}`;
  const paragraphs = STORY.map((text) => wrap(measure, text, column));

  let height = margin + titleSize * 1.3;
  height += bodySize * 0.8;
  for (const lines of paragraphs) height += lines.length * lineHeight + paragraphGap;
  height += smallSize * 1.2; // the rule and its breathing room
  height += smallSize * 1.5 * 2; // signature and date
  height += margin;
  height = Math.round(height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = HALO;
  ctx.shadowBlur = width * 0.003;

  let y = margin + titleSize;
  ctx.font = `700 ${titleSize}px ${FONT}`;
  chalkText(ctx, TITLE, margin, y, INK, random);
  y += titleSize * 0.3 + bodySize * 0.8;

  ctx.font = `400 ${bodySize}px ${FONT}`;
  for (const lines of paragraphs) {
    for (const line of lines) {
      y += lineHeight;
      chalkText(ctx, line, margin, y, INK, random);
    }
    y += paragraphGap;
  }

  y += smallSize * 0.4;
  chalkRule(ctx, margin, y, column * 0.18, Math.max(2, width * 0.002), INK, random);
  y += smallSize * 0.8;

  ctx.font = `600 ${smallSize}px ${FONT}`;
  y += smallSize * 1.5;
  chalkText(ctx, SIGNATURE, margin, y, INK, random);
  ctx.font = `400 ${smallSize}px ${FONT}`;
  y += smallSize * 1.5;
  chalkText(ctx, DATE, margin, y, INK, random);

  speckle(ctx, width, height, random);

  return { canvas, aspect: width / height };
}

/**
 * One line of chalk: the text laid down `PASSES` times, each pass shifted a hair and
 * only part-opaque, on a baseline tilted and lifted a little at random.
 */
function chalkText(ctx, text, x, y, colour, random) {
  const tilt = THREE.MathUtils.degToRad((random() * 2 - 1) * WOBBLE);
  const drift = (random() * 2 - 1) * JITTER * 2;

  ctx.save();
  ctx.translate(x, y + drift);
  ctx.rotate(tilt);
  ctx.fillStyle = colour;
  ctx.globalAlpha = PRESSURE;
  for (let pass = 0; pass < PASSES; pass++) {
    const dx = (random() * 2 - 1) * JITTER;
    const dy = (random() * 2 - 1) * JITTER;
    ctx.fillText(text, dx, dy);
  }
  ctx.restore();
}

/** A short underline drawn by hand: a few segments that wander off the straight. */
function chalkRule(ctx, x, y, length, weight, colour, random) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.globalAlpha = PRESSURE;
  for (let pass = 0; pass < PASSES - 1; pass++) {
    ctx.lineWidth = weight * (0.7 + random() * 0.6);
    ctx.beginPath();
    ctx.moveTo(x, y + (random() * 2 - 1) * JITTER);
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      ctx.lineTo(x + (length * i) / steps, y + (random() * 2 - 1) * JITTER * 2);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Punches small holes out of whatever has been drawn, so the strokes break up the way
 * chalk skips across the grain. Clearing rather than painting: the background is
 * transparent, so only the lettering can lose anything.
 */
function speckle(ctx, width, height, random) {
  const count = Math.round(width * height * SPECKLE);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (let i = 0; i < count; i++) {
    const r = SPECKLE_SIZE * (0.3 + random() * 0.7);
    ctx.globalAlpha = 0.5 + random() * 0.5;
    ctx.beginPath();
    ctx.arc(random() * width, random() * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A small seeded PRNG, so the chalk falls the same way on every load. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Greedy word wrap against the context's current font. */
function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}
