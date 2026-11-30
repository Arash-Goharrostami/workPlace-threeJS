import * as THREE from 'three';
import { SCREEN_FONT, SCREEN_FACE, TEXT_SCALE } from './phoneScreen.js';
import { loadFace } from './fonts.js';
import { currentLook } from './look.js';
import { createParalivesMaterial } from './paralivesMaterial.js';

/**
 * The covers of the four real books in `books.js`, drawn the way the room is: each in
 * its own flat colours, its title in the phone's screen face (Caveat; Nunito in the Paralives look) in the
 * cover's own lettering colour over an ink outline, and one simple shape that says
 * which book it is — the IELTS book's purple corner, Legendary's spade, Daisy Darker's
 * sea and rocks, the Python book's laptop. They replace the photographs the model used
 * to carry, which were 170 KB of the file.
 *
 * Each cover is one 1024×512 sheet laid out the way the source's UVs expect it,
 * `[ back | spine | front ]` along u (back 0–0.458, spine 0.458–0.542, front 0.542–1),
 * upright: the source stored its photographs flipped top to bottom with `flipY` off,
 * which is the same thing as an upright canvas with `flipY` on.
 */

const W = 1024;
const H = 512;
const SPINE = [Math.round(W * 0.458), Math.round(W * 0.542)];
const INK = '#141414';

/** Each book, by the material that wears it: colours, title lines and its shape. */
const COVERS = {
  // Cambridge IELTS Academic 19: charcoal, white IELTS, purple 19 and corner.
  BookCover4: {
    ground: '#34353c',
    spine: '#27282f',
    draw(ctx, f) {
      corner(ctx, f, '#6f5fa8');
      words(ctx, f, 'CAMBRIDGE', 0.5, 0.1, 30, '#e9e4d6');
      words(ctx, f, 'IELTS', 0.5, 0.33, 150, '#ffffff');
      words(ctx, f, 'Academic 19', 0.5, 0.5, 64, '#a99be0');
      words(ctx, f, 'with answers', 0.42, 0.62, 36, '#e9e4d6');
    },
    spineTitle: ['IELTS 19', '#ffffff'],
  },
  // Python Programming, Beginners Guide: blue, white title, yellow subtitle, a laptop.
  BookCover2: {
    ground: '#2a5f8c',
    spine: '#1c4466',
    draw(ctx, f) {
      words(ctx, f, 'PYTHON', 0.5, 0.15, 104, '#ffffff');
      words(ctx, f, 'Programming', 0.5, 0.29, 62, '#ffffff');
      words(ctx, f, 'Beginners Guide', 0.5, 0.41, 44, '#f2c94c');
      laptop(ctx, f);
    },
    spineTitle: ['Python', '#ffffff'],
  },
  // Legendary (Stephanie Garber): near-black, a red spade, the title in gold.
  BookCover10: {
    ground: '#1d1915',
    spine: '#120e0b',
    draw(ctx, f) {
      spade(ctx, f, '#b8332e');
      words(ctx, f, 'Stephanie Garber', 0.5, 0.18, 46, '#d9b25a');
      words(ctx, f, 'Legendary', 0.5, 0.52, 112, '#e8c56a');
      words(ctx, f, 'a Caraval novel', 0.5, 0.8, 38, '#d9b25a');
    },
    spineTitle: ['Legendary', '#d9b25a'],
  },
  // Daisy Darker (Alice Feeney): a teal sea, dark rocks, white author, yellow title.
  BookCover12: {
    ground: '#557a76',
    spine: '#243f3f',
    draw(ctx, f) {
      shore(ctx, f);
      words(ctx, f, 'ALICE FEENEY', 0.5, 0.3, 74, '#ffffff');
      words(ctx, f, 'Daisy Darker', 0.48, 0.66, 92, '#f2d64b');
      words(ctx, f, 'a novel', 0.5, 0.82, 36, '#ffffff');
    },
    spineTitle: ['Daisy Darker', '#f2d64b'],
  },
};

const covers = new Map();

/**
 * The drawn cover material for a source material name, or null for a book that has no
 * cover here. One per name, shared by every copy of that book. It is drawn at once and
 * again when the handwriting face has loaded.
 */
export function coverMaterial(name) {
  const spec = COVERS[name];
  if (!spec) return null;
  // One per look: the lab draws the same book in both side by side.
  const look = currentLook();
  const key = `${look}:${name}`;
  if (covers.has(key)) return covers.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const paint = () => {
    drawCover(canvas.getContext('2d'), spec);
    texture.needsUpdate = true;
  };
  paint();
  loadFace(SCREEN_FACE).then(paint);

  // Lit by nothing but itself, at its own colours, like the sketch theme's paint; in the
  // Paralives look, printed paper lit with the room.
  const material = look === 'sketch'
    ? new THREE.MeshBasicMaterial({ name, map: texture, toneMapped: false })
    : createParalivesMaterial('paper', { name, map: texture, color: 0xffffff });
  material.userData.keepColor = true;
  material.userData.sketch = look === 'sketch';
  covers.set(key, material);
  return material;
}

function drawCover(ctx, spec) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = spec.ground;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = spec.spine;
  ctx.fillRect(SPINE[0], 0, SPINE[1] - SPINE[0], H);

  // The spine's title, read bottom to top as on a shelf.
  const [title, colour] = spec.spineTitle;
  ctx.save();
  ctx.translate((SPINE[0] + SPINE[1]) / 2, H / 2);
  ctx.rotate(-Math.PI / 2);
  words(ctx, { x: -H / 2, y: -40, w: H, h: 80 }, title, 0.5, 0.5, 52, colour);
  ctx.restore();

  // The front, clipped to its own region so no shape spills onto the spine.
  const front = { x: SPINE[1], y: 0, w: W - SPINE[1], h: H };
  ctx.save();
  ctx.beginPath();
  ctx.rect(front.x, front.y, front.w, front.h);
  ctx.clip();
  spec.draw(ctx, front);
  ctx.restore();
  ctx.restore();
}

/** A line of handwriting at shares (`u`, `v`) of `f`, `size` px, outlined in ink. */
function words(ctx, f, text, u, v, size, colour) {
  ctx.font = `700 ${size * TEXT_SCALE}px ${SCREEN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const x = f.x + u * f.w;
  const y = f.y + v * f.h;
  ctx.lineWidth = Math.max(4, size * 0.09);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y, f.w * 0.92);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y, f.w * 0.92);
}

/** Fills and inks the current path. */
function inked(ctx, fill, width = 6) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** The IELTS book's purple triangle, up from the bottom right corner. */
function corner(ctx, f, colour) {
  ctx.beginPath();
  ctx.moveTo(f.x + f.w * 0.42, f.y + f.h * 1.02);
  ctx.lineTo(f.x + f.w * 1.02, f.y + f.h * 0.5);
  ctx.lineTo(f.x + f.w * 1.02, f.y + f.h * 1.02);
  ctx.closePath();
  inked(ctx, colour);
}

/** The Python book's laptop: a screen and a base in pale blue, with a ">_" on it. */
function laptop(ctx, f) {
  const X = (u) => f.x + u * f.w;
  const Y = (v) => f.y + v * f.h;
  ctx.beginPath();
  ctx.roundRect(X(0.26), Y(0.52), f.w * 0.48, f.h * 0.26, 10);
  inked(ctx, '#7fc1ec');
  ctx.beginPath();
  ctx.moveTo(X(0.18), Y(0.8));
  ctx.lineTo(X(0.82), Y(0.8));
  ctx.lineTo(X(0.76), Y(0.86));
  ctx.lineTo(X(0.24), Y(0.86));
  ctx.closePath();
  inked(ctx, '#a9d7f5');
  words(ctx, { x: X(0.26), y: Y(0.52), w: f.w * 0.48, h: f.h * 0.26 }, '>_', 0.3, 0.45, 60, '#1c4466');
}

/** Legendary's red spade, behind the title. */
function spade(ctx, f, colour) {
  const cx = f.x + f.w * 0.5;
  const top = f.y + f.h * 0.3;
  const s = f.w * 0.36;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.bezierCurveTo(cx + s * 0.2, top + s * 0.45, cx + s, top + s * 0.6, cx + s * 0.55, top + s * 1.15);
  ctx.bezierCurveTo(cx + s * 0.3, top + s * 1.4, cx + s * 0.08, top + s * 1.2, cx + s * 0.04, top + s * 1.05);
  ctx.lineTo(cx + s * 0.22, top + s * 1.55);
  ctx.lineTo(cx - s * 0.22, top + s * 1.55);
  ctx.lineTo(cx - s * 0.04, top + s * 1.05);
  ctx.bezierCurveTo(cx - s * 0.08, top + s * 1.2, cx - s * 0.3, top + s * 1.4, cx - s * 0.55, top + s * 1.15);
  ctx.bezierCurveTo(cx - s, top + s * 0.6, cx - s * 0.2, top + s * 0.45, cx, top);
  ctx.closePath();
  inked(ctx, colour);
}

/** Daisy Darker's coast: a grey sky, pale sea, and dark rocks reaching in from the sides. */
function shore(ctx, f) {
  const X = (u) => f.x + u * f.w;
  const Y = (v) => f.y + v * f.h;
  ctx.fillStyle = '#4a5d63';
  ctx.fillRect(f.x, f.y, f.w, f.h * 0.22);
  ctx.beginPath();
  ctx.moveTo(X(-0.05), Y(0.45));
  ctx.lineTo(X(0.55), Y(0.4));
  ctx.lineTo(X(1.05), Y(0.26));
  ctx.lineTo(X(1.05), Y(0.5));
  ctx.lineTo(X(0.4), Y(0.56));
  ctx.lineTo(X(-0.05), Y(0.52));
  ctx.closePath();
  inked(ctx, '#2c3a3a');
  ctx.beginPath();
  ctx.moveTo(X(-0.05), Y(0.86));
  ctx.quadraticCurveTo(X(0.25), Y(0.82), X(0.5), Y(0.92));
  ctx.lineTo(X(0.55), Y(1.05));
  ctx.lineTo(X(-0.05), Y(1.05));
  ctx.closePath();
  inked(ctx, '#2c3a3a');
  // The house on the cliff, top right.
  ctx.beginPath();
  ctx.rect(X(0.8), Y(0.24), f.w * 0.08, f.h * 0.04);
  inked(ctx, '#7d8e93', 4);
}
