import { currentTheme } from './theme.js';
import { currentLook } from './look.js';
import { forLook, toneCss, ACCENT } from './screenLook.js';
import { DARK, LIGHT } from './palette.js';

/**
 * The iPhone's screen in the sketch theme: drawn like an anime still rather than lit
 * like a photo. One palette per device theme (`theme.js`), the wallpaper — folded blue
 * ribbons in flat cel tones and ink, in night or day colours — the app icons, drawn in
 * the same tones and ink, and the handwritten face its words are set in.
 *
 * Everything here is canvas work; `iphone15Pro.js` and `phonePlayer.js` hang it on the
 * screen and repaint it when the theme changes.
 */

/** The ink every line on the screen is drawn in, as the room's outlines are. */
const LINE = '#111316';

/** A palette number as CSS: `#rrggbb`, or with an alpha `rgba()`. */
const hexCss = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const rgbaCss = (hex, alpha) => `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`;

/**
 * Per theme: `ink` for text and glyphs, `dim` for secondary text, `card` for the dock's
 * and the player's panes (a flat, slightly see-through card where iOS has Liquid Glass),
 * `line` for the cards' outlines, and `glyph` / `glyphDim` as numbers for the status
 * bar's meshes.
 *
 * In the Paralives look the page's own chrome colours (`palette.js`): the cards its
 * cream (by evening its navy), the text its ink, no `line` at all, and the accent
 * (`ACCENT`) — `accent`, `accentTint` and `lit` — for the player's buttons and bars.
 */
const PALETTES = forLook({
  light: {
    ink: '#16181c',
    dim: 'rgba(22, 24, 28, 0.62)',
    card: 'rgba(255, 255, 255, 0.8)',
    line: LINE,
    glyph: 0x16181c,
    glyphDim: 0x6c7280,
  },
  dark: {
    ink: '#f3eee2',
    dim: 'rgba(243, 238, 226, 0.62)',
    card: 'rgba(38, 48, 78, 0.82)',
    line: LINE,
    glyph: 0xf3eee2,
    glyphDim: 0x5d6680,
  },
}, {
  light: {
    ink: hexCss(LIGHT.ink),
    dim: rgbaCss(LIGHT.ink, 0.62),
    card: rgbaCss(LIGHT.card, 0.86),
    line: false,
    glyph: LIGHT.ink,
    glyphDim: LIGHT.inkFaint,
    ...ACCENT.light,
  },
  dark: {
    ink: hexCss(DARK.ink),
    dim: rgbaCss(DARK.ink, 0.62),
    card: rgbaCss(DARK.card, 0.86),
    line: false,
    glyph: DARK.ink,
    glyphDim: DARK.inkFaint,
    ...ACCENT.dark,
  },
});

/** The palette for `theme`, the device's own by default. */
export function screenPalette(theme = currentTheme()) {
  return PALETTES[theme] ?? PALETTES.light;
}

/* ------------------------------------------------------------------ wallpaper */

/**
 * The wallpaper: folded ribbons of blue, after the MacBook Pro artwork — a tall ribbon
 * falling down the left in layers, a long thin fold running from low on the left up to
 * the top-right corner, a big rounded panel under it, a dark band, and a panel on the
 * right with a warm rim down its edge. Drawn as flat shapes in a few cel tones each,
 * every edge inked, the bright rims kept as thin light strokes beside the ink. Two tones
 * to a shape where it can — a base and a shade, the way a cel is painted — and three
 * only on the lit ribbon and the right panel, which carry the light.
 *
 * Laid out as shares of the square artwork (x across, y down from the phone's top end),
 * and cropped to the screen the way a photo is: square, as tall as the screen, its
 * sides cut away — never stretched. `CROP_CENTRE` is where across the artwork the
 * screen's middle falls: left of centre, on the fold and the rounded corners either
 * side of it, which are the picture.
 *
 * Two palettes of the one design: night blues on a dark device, pale paper blues on a
 * light one. Each shape's tones run from its first to its last along its own direction.
 */
const RIBBONS = {
  dark: {
    ground: '#04060c',
    sheet: ['#0b1532', '#1d3566'],
    ribbon: ['#3a64ad', '#6e9be0', '#a9c6f2'],
    layers: ['#2a4c92', '#6f9be0'],
    panel: ['#0b1e60', '#13244a'],
    band: '#030409',
    cap: '#05070c',
    right: ['#4a74ba', '#23427c', '#0c1838'],
    rim: '#f6d6b6',
    fold: '#9ec0f2',
  },
  light: {
    ground: '#e8eef8',
    sheet: ['#dbe6f7', '#bcd0f0'],
    ribbon: ['#9dbbea', '#bcd2f2', '#e6effb'],
    layers: ['#9ab8e8', '#cddcf5'],
    panel: ['#a9c1ea', '#cfdcf3'],
    band: '#7f9bd0',
    cap: '#dbe5f5',
    right: ['#86a8e2', '#a9c2ec', '#d0def5'],
    rim: '#f2b88a',
    fold: '#ffffff',
  },
};

/**
 * The same artwork in the Paralives look (`look.js`), in its cool palette: a dusty rose
 * ribbon over misty blue-grey sheets, a blue panel and band, a dusty blue right panel —
 * by day; by evening the same in navies, the ribbon a muted mauve. Drawn without the
 * ink (`ink()` below): the tones meet edge to edge.
 */
const RIBBONS_PARALIVES = {
  dark: {
    ground: '#141826',
    sheet: ['#1d2231', '#293043'],
    ribbon: ['#6f5560', '#8e6f78', '#b0939a'],
    layers: ['#5e4952', '#8e6f78'],
    panel: ['#2f3d58', '#3e4f6e'],
    band: '#0e111b',
    cap: '#141826',
    right: ['#4a5a7a', '#36425c', '#1d2231'],
    rim: '#e8d9bd',
    fold: '#b0939a',
  },
  light: {
    ground: '#eceef1',
    sheet: ['#dfe4ec', '#c9d2df'],
    ribbon: ['#b98079', '#cc9ea4', '#e6cfd1'],
    layers: ['#a9746e', '#d8b4b6'],
    panel: ['#7f9cc6', '#b8c8e2'],
    band: '#5b79a8',
    cap: '#dfe4ec',
    right: ['#7b93b3', '#a3b4cb', '#cdd6e3'],
    rim: '#e2dfcf',
    fold: '#f7f8fa',
  },
};

/** The ribbons in the look in force, and whether their edges are inked. */
const PARALIVES = currentLook() !== 'sketch';
const ARTWORK = PARALIVES ? RIBBONS_PARALIVES : RIBBONS;

const CROP_CENTRE = 0.42;

/**
 * The wallpaper for a Mac's screen (the MacBook's lid, the main display), painted once
 * per theme and size and kept, so a window redrawn per interaction does not repaint it.
 */
const wallpapers = new Map();
export function wallpaperFor(theme, W, H) {
  const key = `${theme}:${W}x${H}`;
  if (!wallpapers.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    drawWallpaper(canvas, theme);
    wallpapers.set(key, canvas);
  }
  return wallpapers.get(key);
}

/** Paints the wallpaper onto `canvas`, top of the canvas at the phone's top end. */
export function drawWallpaper(canvas, theme = currentTheme()) {
  const p = ARTWORK[theme] ?? ARTWORK.light;
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  // The ink's width follows the short side: the phone's width, the laptop lid's height.
  const lw = Math.min(w, h) * 0.006;
  ctx.lineJoin = ctx.lineCap = 'round';
  // The artwork is `side` square, as big as the screen's long side so it covers it as a
  // photo would: on the phone as tall as the screen, its left edge set so CROP_CENTRE
  // lands mid-screen; on a wide screen (the MacBook's lid) as wide, kept within the
  // picture and cropped from the top down.
  const side = Math.max(w, h);
  const left = Math.min(0, Math.max(w - side, w / 2 - CROP_CENTRE * side));
  const X = (x) => left + x * side;
  const Y = (y) => y * side;
  /** A path through shares of the screen: `M` points, `C` cubic segments as triples. */
  const path = (start, ...segments) => () => {
    ctx.beginPath();
    ctx.moveTo(X(start[0]), Y(start[1]));
    for (const s of segments) {
      if (s.length === 2) ctx.lineTo(X(s[0]), Y(s[1]));
      else ctx.bezierCurveTo(X(s[0]), Y(s[1]), X(s[2]), Y(s[3]), X(s[4]), Y(s[5]));
    }
    ctx.closePath();
  };
  /**
   * Fills `shape` in flat bands of `tones`, laid from `from` towards `to` — or, in the
   * Paralives look, in one smooth gradient through them, each tone at the middle of the
   * band it would have had: painted, not cel-shaded.
   */
  const cel = (shape, tones, from, to) => {
    ctx.save();
    shape();
    ctx.clip();
    const n = tones.length;
    if (PARALIVES) {
      const gradient = ctx.createLinearGradient(X(from[0]), Y(from[1]), X(to[0]), Y(to[1]));
      tones.forEach((tone, i) => gradient.addColorStop(n === 1 ? 0 : (i + 0.5) / n, tone));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return;
    }
    const [x0, y0] = [X(from[0]), Y(from[1])];
    const [dx, dy] = [X(to[0]) - x0, Y(to[1]) - y0];
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    ctx.translate(x0, y0);
    ctx.rotate(angle);
    const big = (w + h) * 2;
    tones.forEach((tone, i) => {
      ctx.fillStyle = tone;
      const a = i === 0 ? -big : (length * i) / n;
      const b = i === n - 1 ? big : (length * (i + 1)) / n;
      ctx.fillRect(a, -big, b - a, big * 2);
    });
    ctx.restore();
  };
  const ink = (shape, width = lw) => {
    // The Paralives look draws no outlines.
    if (PARALIVES) return;
    shape();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  ctx.fillStyle = p.ground;
  ctx.fillRect(0, 0, w, h);

  // The fold: from the bottom, up round the panel's corner, and away to the top right.
  const fold = [[0.2, 1], [0.17, 0.86, 0.165, 0.76, 0.18, 0.7], [0.2, 0.64, 0.24, 0.59, 0.3, 0.54],
    [0.5, 0.36, 0.75, 0.19, 1.02, -0.01]];

  // The sheet above the fold, lit towards the ribbon.
  const sheet = path([0.12, -0.01], [1.02, -0.01], [0.75, 0.19, 0.5, 0.36, 0.3, 0.54],
    [0.3, 0.42], [0.22, 0.2, 0.15, 0.08, 0.12, -0.01]);
  cel(sheet, [...p.sheet].reverse(), [0.75, 0.05], [0.3, 0.4]);
  ink(sheet);

  // The ribbon falling down the left, its right edge the brightest.
  const ribbon = path([0.0, -0.01], [0.13, -0.01], [0.17, 0.12, 0.27, 0.3, 0.3, 0.42],
    [0.31, 0.48], [0.28, 0.52, 0.22, 0.56, 0.19, 0.58], [0.12, 0.4, 0.06, 0.22, 0.0, 0.14]);
  cel(ribbon, p.ribbon, [0.02, 0.2], [0.3, 0.3]);
  ink(ribbon);

  // The layers under it, stepping down the left edge to the panel's corner.
  const layers = path([0.0, 0.2], [0.07, 0.3, 0.14, 0.48, 0.19, 0.6], [0.17, 0.66, 0.16, 0.72, 0.17, 0.78],
    [0.1, 0.62, 0.05, 0.5, 0.0, 0.42]);
  cel(layers, p.layers, [0.0, 0.3], [0.18, 0.5]);
  ink(layers);
  ink(path([0.0, 0.3], [0.08, 0.42, 0.13, 0.55, 0.17, 0.7], [0.17, 0.7]), lw * 0.8);

  // The big rounded panel under the fold, down to the dark band.
  const panel = path([0.2, 1.01], [0.17, 0.86, 0.165, 0.76, 0.18, 0.7], [0.2, 0.64, 0.24, 0.59, 0.3, 0.54],
    [0.46, 0.42], [0.74, 1.01]);
  cel(panel, p.panel, [0.22, 0.95], [0.45, 0.5]);
  ink(panel);

  // The cap: the dark rounded shape above the right panel, under the fold.
  const cap = path([0.46, 0.42], [0.62, 0.31, 0.8, 0.2, 1.02, 0.06], [1.02, 0.31],
    [0.86, 0.42, 0.72, 0.53, 0.62, 0.53], [0.57, 0.53, 0.53, 0.5, 0.5, 0.47]);
  ctx.fillStyle = p.cap;
  cap();
  ctx.fill();
  ink(cap);

  // The dark band between the panel and the right panel.
  const band = path([0.46, 0.42], [0.5, 0.47], [0.55, 0.52, 0.58, 0.53, 0.6, 0.53], [0.89, 1.01], [0.74, 1.01]);
  ctx.fillStyle = p.band;
  band();
  ctx.fill();
  ink(band);

  // The right panel, lit at its top, and its warm rim.
  const right = path([0.6, 0.53], [0.72, 0.53, 0.86, 0.42, 1.02, 0.31], [1.02, 1.01], [0.89, 1.01]);
  cel(right, p.right, [0.8, 0.45], [0.95, 0.95]);
  ink(right);
  // The bright edges, the rim and the fold: thin hard strokes in the sketch look; in the
  // Paralives one wider, half see-through and glowing, a light catching an edge rather
  // than a line drawn along it.
  const glow = (colour, width) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = PARALIVES ? width * 1.6 : width;
    if (PARALIVES) {
      ctx.globalAlpha = 0.7;
      ctx.shadowColor = colour;
      ctx.shadowBlur = lw * 4;
    }
  };
  ctx.save();
  glow(p.rim, lw * 1.1);
  ctx.beginPath();
  ctx.moveTo(X(0.605) + lw, Y(0.535));
  ctx.lineTo(X(0.893) + lw, Y(1.01));
  ctx.stroke();
  ctx.restore();

  // The fold itself: a light edge with the ink along it.
  ctx.save();
  glow(p.fold, lw * 1.2);
  ctx.beginPath();
  ctx.moveTo(X(fold[0][0]) + lw * 1.4, Y(fold[0][1]));
  for (const s of fold.slice(1)) {
    ctx.bezierCurveTo(X(s[0]) + lw * 1.4, Y(s[1]), X(s[2]) + lw * 1.4, Y(s[3]), X(s[4]) + lw * 1.4, Y(s[5]) + lw);
  }
  ctx.stroke();
  ctx.restore();
  // The Paralives look draws no outlines, the fold's included.
  if (PARALIVES) return;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = lw * 1.3;
  ctx.beginPath();
  ctx.moveTo(X(fold[0][0]), Y(fold[0][1]));
  for (const s of fold.slice(1)) ctx.bezierCurveTo(X(s[0]), Y(s[1]), X(s[2]), Y(s[3]), X(s[4]), Y(s[5]));
  ctx.stroke();
}

/* ---------------------------------------------------------------------- icons */

/**
 * The face the screen's words are set in, as `loadFace()` (`fonts.js`) names it: Caveat,
 * the handwritten one the résumé's notes use, in the sketch look; Nunito, the page's own
 * rounded sans, in the Paralives one. `SCREEN_FONT` is the CSS stack, with the system's
 * own face behind it until it has loaded.
 */
export const SCREEN_FACE = PARALIVES ? 'Nunito' : 'Caveat';
export const SCREEN_FONT = `"${SCREEN_FACE}", "Avenir Next", "Helvetica Neue", Helvetica, sans-serif`;
/**
 * What a text size set for Caveat is multiplied by: the sizes on the screen were chosen
 * for Caveat, which runs small, and Nunito at the same size runs a fifth larger and wider.
 */
export const TEXT_SCALE = PARALIVES ? 0.8 : 1;

/**
 * A colour drawn inside a mark, as the look has it: as written in the sketch look, toned
 * into the room's palette in the Paralives one (`toneCss()`) — a brand's colour only warmed.
 */
const tone = (colour) => (PARALIVES ? toneCss(colour) : colour);

/** The apps, each a flat tile in its own colour and a mark drawn on it (toned, see `tone()`). */
const APPS = forLook({
  Phone: { tile: '#3fcd63', mark: handset },
  Message: { tile: '#3fcd63', mark: bubble },
  Telegram: { tile: '#2ba7e0', mark: plane },
  Instagram: { tile: ['#c4337f', '#f2863a'], mark: camera },
  Github: { tile: '#24292f', mark: octocat },
  Gmail: { tile: '#ffffff', mark: envelope },
  Linkedin: { tile: '#0a66c2', mark: initials },
  Whatsapp: { tile: '#25d366', mark: chat },
});

/**
 * An app's icon, drawn the way the room is: a flat tile in the app's colour, its mark
 * in white with an ink outline, the tile itself edged in ink. Simple marks rather than
 * the brands' artwork — the shape a hand would give each, at a glance. Returns a
 * `size`-square canvas, transparent outside the tile's rounded corners.
 *
 * In the Paralives look there is no ink: the tile is rounder, softly lit from above (a
 * light wash at its top, a faint shade at its foot) with a thin bright rim just inside
 * its edge, and the marks are drawn without outlines.
 */
export function drawAppIcon(name, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const app = APPS[name] ?? { tile: '#8a8f99', mark: () => {} };
  const lw = size * 0.045;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.save();
  ctx.scale(size, size);
  const tile = () => {
    const i = PARALIVES ? 0 : lw / 2 / size;
    const r = PARALIVES ? 0.27 : 0.23;
    ctx.beginPath();
    ctx.moveTo(i + r, i);
    ctx.arcTo(1 - i, i, 1 - i, 1 - i, r);
    ctx.arcTo(1 - i, 1 - i, i, 1 - i, r);
    ctx.arcTo(i, 1 - i, i, i, r);
    ctx.arcTo(i, i, 1 - i, i, r);
    ctx.closePath();
  };
  tile();
  if (Array.isArray(app.tile)) {
    // Two flat tones split on the diagonal, where the brand has a gradient.
    ctx.fillStyle = app.tile[0];
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(1, 0.15);
    ctx.lineTo(1, 1);
    ctx.lineTo(0.15, 1);
    ctx.closePath();
    ctx.fillStyle = app.tile[1];
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = app.tile;
    ctx.fill();
  }
  if (PARALIVES) {
    // The light from above: a wash over the tile's top, a shade at its foot.
    const light = ctx.createLinearGradient(0, 0, 0, 1);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    light.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    light.addColorStop(1, 'rgba(30, 40, 60, 0.12)');
    tile();
    ctx.fillStyle = light;
    ctx.fill();
  }
  const pen = { g: 0.032, ctx };
  app.mark(pen);
  if (PARALIVES) {
    // The rim: a thin bright line just inside the edge, brightest along the top.
    const rim = ctx.createLinearGradient(0, 0, 0, 1);
    rim.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    rim.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
    ctx.save();
    tile();
    ctx.clip();
    tile();
    ctx.lineWidth = 0.035;
    ctx.strokeStyle = rim;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    return canvas;
  }
  tile();
  ctx.lineWidth = lw / size;
  ctx.strokeStyle = LINE;
  ctx.stroke();
  ctx.restore();
  return canvas;
}

/**
 * A shape filled `fill`, outlined in ink: the outline drawn first, twice its width, so the
 * fill covers its inner half. No outline in the Paralives look, here or in the two below.
 */
function solid({ ctx, g }, fill, path) {
  if (!PARALIVES) {
    path();
    ctx.lineWidth = g * 2;
    ctx.strokeStyle = LINE;
    ctx.stroke();
  }
  path();
  ctx.fillStyle = tone(fill);
  ctx.fill();
}

/** A stroke `width` wide in `colour`, outlined in ink the same way. */
function stroke({ ctx, g }, colour, width, path) {
  if (!PARALIVES) {
    path();
    ctx.lineWidth = width + g * 2;
    ctx.strokeStyle = LINE;
    ctx.stroke();
  }
  path();
  ctx.lineWidth = width;
  ctx.strokeStyle = tone(colour);
  ctx.stroke();
}

/**
 * Marks drawn from a path on a 24-unit box, for the two a hand-made shape did not
 * catch: the phone handset (Material's "call", Apache 2.0) and the GitHub mark (the
 * Simple Icons path, CC0).
 */
const PHONE_MARK = 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';
const GITHUB_MARK = 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12';

/** A 24-unit path mark, `size` across with its corner at `x`, `y`: filled `fill`, outlined in ink. */
function mark({ ctx, g }, d, x, y, size, fill) {
  const path = new Path2D(d);
  const k = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  if (!PARALIVES) {
    ctx.lineWidth = (g * 2) / k;
    ctx.strokeStyle = LINE;
    ctx.stroke(path);
  }
  ctx.fillStyle = tone(fill);
  ctx.fill(path);
  ctx.restore();
}

function handset(pen) {
  mark(pen, PHONE_MARK, 0.17, 0.17, 0.66, '#ffffff');
}

function bubble(pen) {
  const { ctx } = pen;
  solid(pen, '#ffffff', () => {
    ctx.beginPath();
    ctx.ellipse(0.5, 0.47, 0.31, 0.25, 0, 0, Math.PI * 2);
    ctx.moveTo(0.3, 0.62);
    ctx.lineTo(0.2, 0.8);
    ctx.lineTo(0.42, 0.7);
    ctx.closePath();
  });
}

function plane(pen) {
  const { ctx } = pen;
  solid(pen, '#ffffff', () => {
    ctx.beginPath();
    ctx.moveTo(0.17, 0.5);
    ctx.lineTo(0.82, 0.24);
    ctx.lineTo(0.68, 0.78);
    ctx.lineTo(0.47, 0.64);
    ctx.lineTo(0.4, 0.76);
    ctx.lineTo(0.39, 0.59);
    ctx.closePath();
  });
  // The fold down the wing: inked, or in the Paralives look a soft shade on the white.
  ctx.beginPath();
  ctx.moveTo(0.82, 0.24);
  ctx.lineTo(0.39, 0.59);
  ctx.lineTo(0.47, 0.64);
  ctx.lineWidth = pen.g * 1.2;
  ctx.strokeStyle = PARALIVES ? 'rgba(40, 60, 90, 0.22)' : LINE;
  ctx.stroke();
}

function camera(pen) {
  const { ctx } = pen;
  const body = () => {
    ctx.beginPath();
    ctx.roundRect(0.24, 0.24, 0.52, 0.52, 0.15);
  };
  stroke(pen, '#ffffff', 0.065, body);
  stroke(pen, '#ffffff', 0.065, () => {
    ctx.beginPath();
    ctx.arc(0.5, 0.5, 0.115, 0, Math.PI * 2);
  });
  solid(pen, '#ffffff', () => {
    ctx.beginPath();
    ctx.arc(0.65, 0.35, 0.035, 0, Math.PI * 2);
  });
}

function octocat(pen) {
  mark(pen, GITHUB_MARK, 0.16, 0.16, 0.68, '#ffffff');
}

function envelope(pen) {
  const { ctx } = pen;
  solid(pen, '#ffffff', () => {
    ctx.beginPath();
    ctx.roundRect(0.18, 0.28, 0.64, 0.46, 0.05);
  });
  // The flap as an M: blue and green sides, the red fold between them.
  stroke(pen, '#4285f4', 0.07, () => {
    ctx.beginPath();
    ctx.moveTo(0.24, 0.7);
    ctx.lineTo(0.24, 0.34);
  });
  stroke(pen, '#34a853', 0.07, () => {
    ctx.beginPath();
    ctx.moveTo(0.76, 0.34);
    ctx.lineTo(0.76, 0.7);
  });
  stroke(pen, '#ea4335', 0.07, () => {
    ctx.beginPath();
    ctx.moveTo(0.24, 0.34);
    ctx.lineTo(0.5, 0.55);
    ctx.lineTo(0.76, 0.34);
  });
}

function initials(pen) {
  const { ctx } = pen;
  solid(pen, '#ffffff', () => {
    ctx.beginPath();
    ctx.arc(0.32, 0.3, 0.06, 0, Math.PI * 2);
  });
  stroke(pen, '#ffffff', 0.11, () => {
    ctx.beginPath();
    ctx.moveTo(0.32, 0.45);
    ctx.lineTo(0.32, 0.72);
  });
  stroke(pen, '#ffffff', 0.11, () => {
    ctx.beginPath();
    ctx.moveTo(0.5, 0.72);
    ctx.lineTo(0.5, 0.45);
    ctx.moveTo(0.5, 0.56);
    ctx.bezierCurveTo(0.53, 0.44, 0.71, 0.43, 0.71, 0.56);
    ctx.lineTo(0.71, 0.72);
  });
}

function chat(pen) {
  const { ctx } = pen;
  solid(pen, '#ffffff', () => {
    ctx.beginPath();
    ctx.arc(0.51, 0.48, 0.28, 0, Math.PI * 2);
    ctx.moveTo(0.29, 0.66);
    ctx.lineTo(0.2, 0.81);
    ctx.lineTo(0.38, 0.73);
    ctx.closePath();
  });
  mark(pen, PHONE_MARK, 0.33, 0.3, 0.36, '#25d366');
}

/* ------------------------------------------------------------- control glyphs */

/** A glyph's marker weight, as a share of its box. */
const GLYPH_WEIGHT = 0.12;

/**
 * Draws one of the player's control glyphs — `play`, `pause`, `prev`, `next`,
 * `download`, `quiet`, `loud` — centred on `x`, `y` in a box `size` across, as a marker
 * would: round caps, filled shapes with their corners softened, in `colour`.
 */
export function drawGlyph(ctx, name, x, y, size, colour) {
  const draw = GLYPHS[name];
  if (!draw) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = ctx.strokeStyle = colour;
  ctx.lineCap = ctx.lineJoin = 'round';
  draw(ctx);
  ctx.restore();
}

/** A filled shape through `points`, its corners rounded off by a stroke round it. */
function blob(ctx, points) {
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = GLYPH_WEIGHT * 0.6;
  ctx.stroke();
}

/** A marker line through `points`. */
function line(ctx, points, weight = GLYPH_WEIGHT) {
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.lineWidth = weight;
  ctx.stroke();
}

/** A small speaker, its cone opening to the right, `dx` off the middle. */
function speaker(ctx, dx) {
  blob(ctx, [[dx - 0.2, -0.09], [dx - 0.08, -0.09], [dx + 0.08, -0.24], [dx + 0.08, 0.24], [dx - 0.08, 0.09], [dx - 0.2, 0.09]]);
}

/** A sound wave: an arc of the marker round `dx`. */
function wave(ctx, dx, radius) {
  ctx.beginPath();
  ctx.arc(dx, 0, radius, -0.85, 0.85);
  ctx.lineWidth = GLYPH_WEIGHT * 0.85;
  ctx.stroke();
}

const GLYPHS = {
  play(ctx) {
    blob(ctx, [[-0.2, -0.28], [0.3, 0], [-0.2, 0.28]]);
  },
  pause(ctx) {
    line(ctx, [[-0.13, -0.26], [-0.13, 0.26]], GLYPH_WEIGHT * 1.3);
    line(ctx, [[0.13, -0.26], [0.13, 0.26]], GLYPH_WEIGHT * 1.3);
  },
  prev(ctx) {
    blob(ctx, [[0.02, -0.24], [-0.36, 0], [0.02, 0.24]]);
    blob(ctx, [[0.38, -0.24], [0.02, 0], [0.38, 0.24]]);
  },
  next(ctx) {
    blob(ctx, [[-0.02, -0.24], [0.36, 0], [-0.02, 0.24]]);
    blob(ctx, [[-0.38, -0.24], [-0.02, 0], [-0.38, 0.24]]);
  },
  download(ctx) {
    line(ctx, [[0, -0.32], [0, 0.1]]);
    line(ctx, [[-0.16, -0.05], [0, 0.11], [0.16, -0.05]]);
    line(ctx, [[-0.3, 0.06], [-0.3, 0.3], [0.3, 0.3], [0.3, 0.06]]);
  },
  quiet(ctx) {
    speaker(ctx, -0.08);
    wave(ctx, 0.0, 0.2);
  },
  loud(ctx) {
    speaker(ctx, -0.16);
    wave(ctx, -0.08, 0.2);
    wave(ctx, -0.08, 0.34);
  },
};

/* ----------------------------------------------------------------- status bar */

/**
 * The status bar's glyphs on one strip, read left to right: four signal bars stepping
 * up, drawn as marker strokes, and a battery — a rounded outline with its nub, filled
 * to `charge`. In `colour`, on a clear canvas `canvas.width` by a quarter of that.
 */
export function drawStatus(canvas, colour, charge = 0.62) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = ctx.fillStyle = colour;
  ctx.lineCap = ctx.lineJoin = 'round';
  const weight = h * 0.13;

  // The bars: four, stepping up from a common baseline.
  const base = h * 0.78;
  for (let i = 0; i < 4; i++) {
    const x = w * (0.06 + i * 0.075);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x, base - h * (0.18 + i * 0.16));
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  // The battery: its shell, the charge inside it, and the nub on its end.
  const bx = w * 0.46;
  const bw = w * 0.42;
  const by = h * 0.24;
  const bh = h * 0.54;
  ctx.lineWidth = weight * 0.75;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, bh * 0.3);
  ctx.stroke();
  const pad = weight * 0.9;
  ctx.beginPath();
  ctx.roundRect(bx + pad, by + pad, (bw - pad * 2) * charge, bh - pad * 2, (bh - pad * 2) * 0.25);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bx + bw + weight * 0.9, by + bh * 0.33);
  ctx.lineTo(bx + bw + weight * 0.9, by + bh * 0.67);
  ctx.lineWidth = weight;
  ctx.stroke();
}
