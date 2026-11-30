import * as THREE from 'three';
import { maxAnisotropy } from './textures.js';
import { screenPalette, SCREEN_FONT, SCREEN_FACE, TEXT_SCALE, drawGlyph } from './phoneScreen.js';
import { loadFace } from './fonts.js';
import { onThemeChange } from './theme.js';
import { currentLook } from './look.js';
import { forLook, toneCss } from './screenLook.js';
import { LIGHT } from './palette.js';

/**
 * The Now Playing card on the iPhone's screen — the iOS media widget, built the way the
 * rest of the phone is: rounded slabs and canvas-textured panels, no imported artwork.
 *
 * It occupies the empty upper half of the home screen, under the Dynamic Island; the app
 * row and the dock below it are untouched. This module owns only what the card *looks*
 * like and how it is redrawn — which track is playing, and what a tap does, belong to
 * `src/resume/phonePlayer.js`, which drives the API returned here.
 *
 * The control meshes' names are load-bearing in the same way the app tiles' are: they are
 * the only handle `resume/phonePlayer.js` has on which part of the card was tapped, and
 * `iphone-player-progress` / `iphone-player-volume` are also the planes a seek is measured
 * across. Every control is a plane rather than a solid — a raycast does not test alpha, so
 * a transparent tile is a touch target of exactly the size it is drawn at.
 *
 * Everything here is written in the phone body's own frame, where the screen's top is +z
 * and — because the body carries a half turn — the screen's *left* is +x. The `LEFT` and
 * `RIGHT` constants below are there so that has to be got right once rather than at every
 * position: a part on the screen's left has a positive x.
 */

/**
 * The screen's face (`phoneScreen.js`): handwritten in the sketch look, Nunito in the
 * Paralives one. The sizes below were set for Caveat, which runs small, and are scaled
 * by `TEXT_SCALE` when drawn.
 */
const TEXT_FONT = SCREEN_FONT;

/**
 * The Paralives look (`look.js`): the card and its buttons lose their ink rims, the play
 * button is a filled blue circle with a cream glyph — the page's primary pill — the other
 * buttons sit on a blue wash, and the bars fill in the accent.
 */
const PARALIVES = currentLook() !== 'sketch';
/** The glyph on a filled blue button: the page's cream. */
const ON_ACCENT = `#${LIGHT.card.toString(16).padStart(6, '0')}`;

/**
 * The covers' colours: the wash a track without art of its own gets, its mark, and the
 * blank cover's paper and mark. In the Paralives look all toned, a track's own art too
 * (`forLook()`, `toneCss()`).
 */
const COVER = forLook({
  wash: ['#f3ead8', '#a2937a'],
  mark: 'rgba(30, 27, 22, 0.8)',
  blank: '#d9d6d0',
  blankMark: 'rgba(30, 27, 22, 0.55)',
});
const coverColour = currentLook() === 'sketch' ? (colour) => colour : toneCss;

/** The card, and the margin the parts keep inside it. */
const CARD_W = 0.065;           // near the screen's full width, a small margin each side
const CARD_L = 0.046;
const CARD_Z = 0.039;           // its middle, just under the status bar
const PAD = 0.004;

const TOP = CARD_Z + CARD_L / 2;

/** Where the card ends, for the app row laid out under it. */
export const PLAYER_BOTTOM = CARD_Z - CARD_L / 2;
const LEFT = CARD_W / 2 - PAD;    // in x, and the screen's left is +x
const RIGHT = -LEFT;

/**
 * The card is drawn in the sketch theme's screen palette (`phoneScreen.js`): a flat card
 * with an ink outline where iOS has Liquid Glass, and its type and glyphs in the theme's
 * ink. Text is given as `'ink'` or `'dim'` and resolved when drawn, so a theme switch
 * can draw it again in the other theme's colours.
 */
const colour = (fill) => (fill === 'dim' ? screenPalette().dim : fill === 'ink' ? screenPalette().ink : fill);

/**
 * Builds the card into `parent` (the phone's body group) and returns the handful of
 * setters the behaviour layer needs.
 */
export function buildPhonePlayer(parent, { screenY }) {
  const group = new THREE.Group();
  group.name = 'iphone-player';
  parent.add(group);

  // Stacked in the order they are drawn, a fraction of a millimetre apart, so nothing
  // z-fights on a panel this thin.
  const Y = {
    card: screenY + 0.00010,
    art: screenY + 0.00025,
    text: screenY + 0.00035,
    knob: screenY + 0.00045,
    hit: screenY + 0.00060,
  };

  // ---- the card itself ---------------------------------------------------
  // A pane of Liquid Glass: a mostly transparent wash with a bright lens edge, drawn on
  // a canvas so the rim and the highlight can fade the way light across glass does. The
  // wallpaper reads through it; real refraction would be a render pass for a 6 cm card
  // over a plane a tenth of a millimetre behind it, and the dock fakes it the same way.
  //
  // Translucent, so it no longer writes depth — and everything laid on it is translucent
  // too, so the distance sort between them is a coin toss at a third of a millimetre
  // apart. `renderOrder` settles it below: the card first, everything on it after.
  const card = glassPanel(group, CARD_W, CARD_L, 0.08, 'iphone-player-card');
  card.mesh.position.set(0, Y.card, CARD_Z);

  // ---- artwork, top left -------------------------------------------------
  const ART = 0.0115;
  const artX = LEFT - ART / 2;
  const artZ = TOP - PAD - ART / 2;
  const art = canvasPanel(group, ART, ART, 512, 512, 'iphone-player-art');
  art.mesh.position.set(artX, Y.art, artZ);

  // ---- device line, title, artist ----------------------------------------
  // One column to the right of the artwork, ending short of the download disc.
  const textLeft = artX - ART / 2 - 0.0035;
  const textRight = RIGHT + 0.0075;
  const textW = textLeft - textRight;
  const textX = (textLeft + textRight) / 2;

  const device = textPanel(group, textW, 1024, 200, 'iphone-player-device');
  device.mesh.position.set(textX, Y.text, artZ + 0.0037);
  device.draw('iPhone', { px: 118, weight: 600, fill: 'dim' });

  const title = textPanel(group, textW, 1024, 220, 'iphone-player-title');
  title.mesh.position.set(textX, Y.text, artZ + 0.0002);

  const artist = textPanel(group, textW, 1024, 200, 'iphone-player-artist');
  artist.mesh.position.set(textX, Y.text, artZ - 0.0034);

  // ---- download, top right — where the widget keeps AirPlay -----------------
  const download = canvasPanel(group, 0.0072, 0.0072, 256, 256, 'iphone-player-download');
  // Inside the padding: the screen's right is -x, so *in* from RIGHT is +x.
  download.mesh.position.set(RIGHT + 0.0036, Y.art, artZ);
  drawDisc(download, 'download');

  // ---- the progress bar and its times ------------------------------------
  const BAR_Z = artZ - ART / 2 - 0.0045;
  const progress = bar(group, {
    name: 'iphone-player-progress', width: CARD_W - PAD * 2, z: BAR_Z, Y,
    knobColor: 0x1c1a17, knobR: 0.00075,
  });

  const elapsed = textPanel(group, 0.016, 512, 200, 'iphone-player-elapsed');
  elapsed.mesh.position.set(LEFT - 0.008, Y.text, BAR_Z - 0.0032);
  const remaining = textPanel(group, 0.016, 512, 200, 'iphone-player-remaining');
  remaining.mesh.position.set(RIGHT + 0.008, Y.text, BAR_Z - 0.0032);

  // ---- transport ---------------------------------------------------------
  const TRANSPORT_Z = BAR_Z - 0.0100;
  const prev = canvasPanel(group, 0.0105, 0.0105, 256, 256, 'iphone-player-prev');
  prev.mesh.position.set(0.0125, Y.art, TRANSPORT_Z);
  drawDisc(prev, 'prev');

  const play = canvasPanel(group, 0.0115, 0.0115, 256, 256, 'iphone-player-play');
  play.mesh.position.set(0, Y.art, TRANSPORT_Z);

  const next = canvasPanel(group, 0.0105, 0.0105, 256, 256, 'iphone-player-next');
  next.mesh.position.set(-0.0125, Y.art, TRANSPORT_Z);
  drawDisc(next, 'next');

  // ---- volume ------------------------------------------------------------
  const VOLUME_Z = TRANSPORT_Z - 0.0115;
  const quiet = canvasPanel(group, 0.0058, 0.0058, 256, 256, 'iphone-player-volume-down');
  quiet.mesh.position.set(0.0248, Y.art, VOLUME_Z);
  // The speakers sit at the ends of a slider, not in a row of buttons: no disc.
  drawIcon(quiet, 'quiet', { fit: 0.75 });

  const loud = canvasPanel(group, 0.0062, 0.0062, 256, 256, 'iphone-player-volume-up');
  loud.mesh.position.set(-0.0248, Y.art, VOLUME_Z);
  drawIcon(loud, 'loud', { fit: 0.75 });

  const volume = bar(group, {
    name: 'iphone-player-volume', width: 0.039, z: VOLUME_Z, Y,
    knobColor: 0xffffff, knobR: 0.0013,
  });

  // The card under, everything on it over — see the note on the card.
  group.traverse((node) => {
    if (node.isMesh) node.renderOrder = node === card.mesh ? 0 : 1;
  });

  // ---- what the behaviour layer drives -----------------------------------
  let playing = false;
  drawPlayGlyph(play, playing);

  // The text is first drawn before the screen's face is in: drawn again once it is.
  loadFace(SCREEN_FACE).then(() => {
    for (const text of [device, title, artist, elapsed, remaining]) text.redraw();
  });

  // A theme switch paints the card again in the other theme's colours.
  onThemeChange(() => {
    drawGlass(card, { radius: 0.08 });
    drawDisc(download, 'download');
    drawDisc(prev, 'prev');
    drawDisc(next, 'next');
    if (!spinner) drawPlayGlyph(play, playing);
    drawIcon(quiet, 'quiet', { fit: 0.75 });
    drawIcon(loud, 'loud', { fit: 0.75 });
    for (const text of [device, title, artist, elapsed, remaining]) text.redraw();
    progress.paint();
    volume.paint();
  });

  /**
   * The spinner runs on its own frame loop rather than the room's: it is up for a few
   * seconds a session at most, and the card has no other reason to be ticked. Stopping
   * it puts the play glyph back for whatever `playing` says.
   */
  let spinner = 0;
  let spinStart = 0;
  const spin = (now) => {
    drawSpinner(play, (now - spinStart) / 1000);
    spinner = requestAnimationFrame(spin);
  };

  /** The elapsed/remaining pair is a canvas each; only repaint on a whole second. */
  let shownTime = '';

  return {
    group,

    /** The meshes a tap can land on, by the name they were given. */
    controls: new Map([
      ['iphone-player-prev', prev.mesh],
      ['iphone-player-play', play.mesh],
      ['iphone-player-next', next.mesh],
      ['iphone-player-progress', progress.hit],
      ['iphone-player-volume', volume.hit],
      ['iphone-player-volume-down', quiet.mesh],
      ['iphone-player-volume-up', loud.mesh],
      ['iphone-player-download', download.mesh],
      ['iphone-player-art', art.mesh],
    ]),

    /** The bars, so a tap can be turned into a fraction along the one it landed on. */
    bars: new Map([
      ['iphone-player-progress', progress],
      ['iphone-player-volume', volume],
    ]),

    setTrack(track) {
      title.draw(track.title, { px: 140, weight: 700, fill: 'ink' });
      artist.draw(track.artist, { px: 120, weight: 600, fill: 'ink' });
      drawArtwork(art, track);
      shownTime = '';
    },

    setPlaying(value) {
      if (value === playing) return;
      playing = value;
      if (!spinner) drawPlayGlyph(play, playing);
    },

    /** Swaps the ▶/⏸ glyph for a turning arc while the track is buffering. */
    setLoading(value) {
      if (value === Boolean(spinner)) return;
      if (value) {
        spinStart = performance.now();
        spinner = requestAnimationFrame(spin);
      } else {
        cancelAnimationFrame(spinner);
        spinner = 0;
        drawPlayGlyph(play, playing);
      }
    },

    setProgress(current, duration) {
      const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
      progress.set(total ? Math.min(current / total, 1) : 0);
      const line = `${clock(current)}|${total ? `-${clock(total - current)}` : '--:--'}`;
      if (line === shownTime) return;
      shownTime = line;
      const [left, right] = line.split('|');
      elapsed.draw(left, { px: 118, weight: 600, fill: 'dim', align: 'left' });
      remaining.draw(right, { px: 118, weight: 600, fill: 'dim', align: 'right' });
    },

    setVolume(value) {
      volume.set(clamp01(value));
    },
  };
}

/* ------------------------------------------------------------------------ */

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** m:ss, the way the phone writes it. */
function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * A slider: a dark track, a filled part, a knob, and an invisible plane over the lot that
 * is what a tap actually hits — a 0.4 mm line is not a target. `set()` takes 0..1 read
 * from the screen's left, and `fractionAt()` turns a world-space hit back into one.
 */
function bar(parent, { name, width, z, Y, knobColor, knobR }) {
  // Flat, in the theme's ink: the track dim, the filled part and the knob full.
  const trackMat = keep(new THREE.MeshBasicMaterial({
    name: `${name}_track`, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  const fillMat = keep(new THREE.MeshBasicMaterial({ name: `${name}_fill` }));
  const knobMat = keep(new THREE.MeshBasicMaterial({ name: `${name}_knob` }));
  const paint = () => {
    const { glyph, glyphDim, accent } = screenPalette();
    trackMat.color.set(glyphDim);
    // In the Paralives look the filled part and the knob are the accent.
    fillMat.color.set(PARALIVES ? accent : glyph);
    knobMat.color.set(PARALIVES ? accent : glyph);
  };
  paint();

  const H = 0.0007;
  slab(parent, width, H, 0.0002, H / 2, trackMat, `${name}-track`)
    .position.set(0, Y.art, z);

  const fill = slab(parent, width, H, 0.0002, H / 2, fillMat, `${name}-fill`);
  fill.position.set(0, Y.art + 0.00005, z);

  const knob = new THREE.Mesh(new THREE.CylinderGeometry(knobR, knobR, 0.0003, 20), knobMat);
  knob.name = `${name}-knob`;
  parent.add(knob);
  knob.position.set(0, Y.knob, z);

  // The target: a plane as tall as a fingertip, invisible but still cast against.
  const hit = new THREE.Mesh(
    flat(width + 0.002, 0.0055),
    // Fully transparent *and* alpha-tested: the first makes it invisible, the second
    // keeps it out of the shadow map, which would otherwise lay a dark rectangle across
    // the screen where nothing is drawn.
    keep(new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, alphaTest: 1,
    }))
  );
  hit.name = name;
  hit.position.set(0, Y.hit, z);
  parent.add(hit);

  const set = (fraction) => {
    const f = clamp01(fraction);
    // The screen's left edge is +x, so the filled part grows towards -x.
    fill.scale.x = Math.max(f, 0.0001);
    fill.position.x = width / 2 - (f * width) / 2;
    knob.position.x = width / 2 - f * width;
  };
  set(0);

  /** Where along the bar a world-space point landed, 0 at its left end. */
  const fractionAt = (point) => {
    const local = hit.worldToLocal(point.clone());
    return clamp01(0.5 - local.x / width);
  };

  return { hit, set, fractionAt, paint };
}

/** A plane lying face-up on the screen, the right way round to be read. */
function flat(w, l) {
  const geo = new THREE.PlaneGeometry(w, l);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI);
  return geo;
}

/**
 * A face-up panel with its own canvas behind it. The glyphs are drawn dark and the map is
 * used as the alpha as well, so what is not drawn is not there — the card shows through.
 */
function canvasPanel(parent, w, l, cw, ch, name) {
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy();

  const mat = keep(new THREE.MeshStandardMaterial({
    // Shown by its glow alone, at full strength, so the canvas's flat colours come out
    // exactly as painted — the room's light does not shade a drawing.
    name: `${name}_mat`, color: 0x000000, roughness: 0.45, metalness: 0,
    emissive: 0xffffff, emissiveIntensity: 1,
    // The canvas's own alpha channel is what makes the tile a cut-out — deliberately
    // *not* an `alphaMap`, which the rest of the phone uses. An alphaMap is read from the
    // green channel, and these glyphs are drawn dark ink on cream: as an alphaMap they
    // would be all but transparent. The map's alpha says what was drawn regardless of
    // what colour it was drawn in.
    //
    // The alpha test is not about how it draws but about the shadow pass, so a tile that
    // is mostly cut-out casts its glyph rather than its square — `prepare()` in
    // `deskApple.js` turns shadows on for every mesh under the phone, this one included.
    map: tex, emissiveMap: tex,
    transparent: true, depthWrite: false, alphaTest: 0.02,
  }));

  const mesh = new THREE.Mesh(flat(w, l), mat);
  mesh.name = name;
  parent.add(mesh);
  return { mesh, canvas, ctx, tex };
}

/**
 * A flat pane of Liquid Glass, `w` by `l`, lying on the screen: the card's pane, and the
 * dock's in `iphone15Pro.js`, so the two are the same glass. `radius` is the corner as a
 * share of the width. Its canvas follows the pane's aspect, so the rim is even all round.
 */
export function glassPanel(parent, w, l, radius, name) {
  const panel = canvasPanel(parent, w, l, 1024, Math.round(1024 * (l / w)), name);
  panel.mesh.material.roughness = 0.6;
  panel.mesh.material.alphaTest = 0;
  drawGlass(panel, { radius });
  onThemeChange(() => drawGlass(panel, { radius }));
  return panel;
}

/**
 * A line of text on such a panel. The canvas is 5:1 or so and the panel's height follows
 * its aspect, so the glyphs are never stretched — the same bargain `iphone15Pro.js` makes
 * with its clock.
 */
function textPanel(parent, w, cw, ch, name) {
  const panel = canvasPanel(parent, w, w * (ch / cw), cw, ch, name);
  let last = null;
  panel.draw = (text, { px = 100, weight = 500, fill = 'ink', align = 'left' } = {}) => {
    last = [text, { px, weight, fill, align }];
    const { ctx, canvas, tex } = panel;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${weight} ${px * TEXT_SCALE}px ${TEXT_FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour(fill);
    const x = align === 'left' ? 0 : align === 'right' ? canvas.width : canvas.width / 2;
    ctx.fillText(text, x, canvas.height / 2, canvas.width);
    tex.needsUpdate = true;
  };
  /** Draws the last text again, in the current theme's colours. */
  panel.redraw = () => {
    if (last) panel.draw(...last);
  };
  return panel;
}

/**
 * The cover: a wash in the track's own colours with a mark drawn on it. The mark is
 * drawn rather than set as an emoji — a canvas glyph is at the mercy of whatever font
 * the machine has, and this tile is 11 mm across, where a missing one is just a blank
 * square.
 */
function drawArtwork(panel, track) {
  const { canvas } = panel;
  cancelAnimationFrame(Number(canvas.dataset.spinner) || 0);
  canvas.dataset.track = track.cover ?? '';

  if (!track.cover) {
    drawPlaceholder(panel, track);
    return;
  }

  // The real cover, or — while it is still on its way — a neutral tile with a turning
  // arc rather than the placeholder, which read as the wrong cover until it was painted
  // over. A track skipped before its image lands must not have that image paint over
  // the next one's tile, so each step checks what the tile is showing now.
  const image = cover(track.cover);
  if (image.complete && image.naturalWidth) {
    drawCover(panel, image);
    return;
  }

  const current = () => canvas.dataset.track === track.cover;
  const startedAt = performance.now();
  const spin = (now) => {
    if (!current()) return;
    drawArtSpinner(panel, (now - startedAt) / 1000);
    canvas.dataset.spinner = String(requestAnimationFrame(spin));
  };
  canvas.dataset.spinner = String(requestAnimationFrame(spin));

  const settle = (paint) => () => {
    if (!current()) return;
    cancelAnimationFrame(Number(canvas.dataset.spinner) || 0);
    paint();
  };
  image.addEventListener('load', settle(() => drawCover(panel, image)), { once: true });
  // A cover that never arrives falls back to the drawn placeholder, not a tile left
  // spinning for good.
  image.addEventListener('error', settle(() => drawPlaceholder(panel, track)), { once: true });
}

/** The track's own wash with its mark drawn on it, for a track without a cover image. */
function drawPlaceholder({ ctx, canvas, tex }, track) {
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);

  rounded(ctx, w, h);

  const wash = ctx.createLinearGradient(0, 0, w, h);
  const [from, to] = (track.art ?? COVER.wash).map(coverColour);
  wash.addColorStop(0, from);
  wash.addColorStop(1, to);
  ctx.fillStyle = wash;
  ctx.fill();
  // The mark is drawn inside the rounded fill, so a stroke that runs wide is trimmed
  // by the corner rather than squaring it off.
  ctx.save();
  ctx.clip();

  ctx.fillStyle = COVER.mark;
  ctx.strokeStyle = COVER.mark;
  ctx.lineWidth = w * 0.055;
  ctx.lineCap = 'round';
  MARKS[track.mark ?? 'disc'](ctx, w, h);

  ctx.restore();
  tex.needsUpdate = true;
}

/** The downloaded cover, clipped to the tile's corners. */
function drawCover({ ctx, canvas, tex }, image) {
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  rounded(ctx, w, h);
  ctx.clip();
  ctx.drawImage(image, 0, 0, w, h);
  ctx.restore();
  // A hairline of light round the cover, so it sits on the glass like the tiles do.
  rounded(ctx, w, h);
  rim(ctx, w, h, w * 0.012);
  tex.needsUpdate = true;
}

/** The empty tile a cover is loading into: a soft grey square and an arc turning once a second. */
function drawArtSpinner({ ctx, canvas, tex }, seconds) {
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  rounded(ctx, w, h);
  ctx.fillStyle = COVER.blank;
  ctx.fill();
  rim(ctx, w, h, w * 0.012);
  const from = seconds * Math.PI * 2;
  ctx.strokeStyle = COVER.blankMark;
  ctx.lineWidth = w * 0.035;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.13, from, from + Math.PI * 1.5);
  ctx.stroke();
  tex.needsUpdate = true;
}

/** The tile's outline — a square with rounded corners — as the current path. */
function rounded(ctx, w, h, { radius = w * 0.16, inset = 0 } = {}) {
  const r = radius, x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x1, y0, x1, y1, r);
  ctx.arcTo(x1, y1, x0, y1, r);
  ctx.arcTo(x0, y1, x0, y0, r);
  ctx.arcTo(x0, y0, x1, y0, r);
  ctx.closePath();
}

/** One Image per cover, however many times its track comes round. */
const covers = new Map();
function cover(url) {
  let image = covers.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    covers.set(url, image);
  }
  return image;
}

/**
 * The three covers, each a couple of paths. Which one a track wears is its own `mark`.
 */
const MARKS = {
  /** A crescent, cut by punching a second circle out of the first. */
  moon(ctx, w, h) {
    ctx.beginPath();
    ctx.arc(w * 0.52, h * 0.5, w * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(w * 0.38, h * 0.42, w * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  },
  /** A record: two rings and the label in the middle. */
  disc(ctx, w, h) {
    for (const radius of [0.3, 0.19]) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.06, 0, Math.PI * 2);
    ctx.fill();
  },
  /** Three swells, drawn as arcs of a common centre well below the tile. */
  wave(ctx, w, h) {
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(w / 2, h * 1.05, w * (0.2 + i * 0.16), -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
    }
  },
};

/**
 * Paints one of the hand-drawn control glyphs (`drawGlyph()` in `phoneScreen.js`)
 * centred on a tile. `fit` is how much of the tile its box spans — under 1 leaves air
 * round the glyph, which these tiles want: they are sized as touch targets, and a glyph
 * filling one reads as heavy on a 6 cm screen.
 */
function drawIcon({ ctx, canvas, tex }, name, { fit = 1, fill = 'ink', clear = true } = {}) {
  const { width: w, height: h } = canvas;
  if (clear) ctx.clearRect(0, 0, w, h);
  drawGlyph(ctx, name, w / 2, h / 2, w * fit, colour(fill));
  tex.needsUpdate = true;
}

/** ▶ / ⏸ — whichever the tap would *do*, the way a phone shows it. */
function drawPlayGlyph(panel, playing) {
  drawDisc(panel, playing ? 'pause' : 'play', { primary: true });
}

/** A three-quarter arc turning once a second, on the play tile's disc. */
function drawSpinner({ ctx, canvas, tex }, seconds) {
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  disc(ctx, w, h, { primary: true });
  const from = seconds * Math.PI * 2;
  ctx.strokeStyle = PARALIVES ? ON_ACCENT : screenPalette().ink;
  ctx.lineWidth = w * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.26, from, from + Math.PI * 1.5);
  ctx.stroke();
  tex.needsUpdate = true;
}

/**
 * Every button on the card: a flat disc with the glyph set into it in the card's ink. `fit` is the glyph's box as a
 * share of the tile; the disc itself fills the tile. `primary` is the play button, filled blue in the Paralives look.
 */
function drawDisc(panel, name, { fit = 0.45, primary = false } = {}) {
  const { ctx, canvas } = panel;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  disc(ctx, w, h, { primary });
  const fill = PARALIVES ? (primary ? ON_ACCENT : screenPalette().accent) : 'ink';
  drawIcon(panel, name, { fit, fill, clear: false });
}

/**
 * The disc under every glyph: the card's own flat fill, round, its edge inked — or in the
 * Paralives look, no edge: the accent for the `primary` button, its wash for the rest.
 */
function disc(ctx, w, h, { primary = false } = {}) {
  const lw = w * 0.04;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.47 - lw / 2, 0, Math.PI * 2);
  const { card, lit, accentTint } = screenPalette();
  ctx.fillStyle = PARALIVES ? (primary ? lit : accentTint) : card;
  ctx.fill();
  rim(ctx, w, h, lw);
}

/** An ink edge: the current path stroked in the sketch theme's line; none where the palette has no line. */
function rim(ctx, w, h, width) {
  if (!screenPalette().line) return;
  ctx.strokeStyle = screenPalette().line;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * The card's pane: a flat card in the theme's fill, a little see-through, its edge
 * inked. `radius` is the corner as a share of the canvas's width.
 *
 * In the Paralives look a soft cream card instead: rounder, no ink, a light wash down
 * from its top edge and a faint bright rim, so it parts from the wallpaper the way the
 * page's cards part from the room — by light, not by a line.
 */
function drawGlass({ ctx, canvas, tex }, { radius }) {
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const line = w * 0.008;
  // Never more than half the short side, so a thin pane (the dock) stays a pill.
  const corner = Math.min(w * radius * (PARALIVES ? 1.3 : 1), Math.min(w, h) / 2 - line);
  rounded(ctx, w, h, { radius: corner, inset: line / 2 });
  ctx.fillStyle = screenPalette().card;
  ctx.fill();
  if (PARALIVES) {
    const light = ctx.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    light.addColorStop(Math.min(1, (w * 0.12) / h), 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = light;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.lineWidth = line * 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();
    ctx.restore();
  }
  rim(ctx, w, h, line);
  tex.needsUpdate = true;
}

/**
 * A rounded-rectangle slab lying flat, centred on its own origin — `iphone15Pro.js`'s
 * `slab()`, kept local so this module can be dropped in without threading helpers through.
 */
function slab(parent, w, l, t, r, mat, name) {
  const s = new THREE.Shape();
  const hw = w / 2, hl = l / 2, rr = Math.min(r, hw, hl);
  s.moveTo(-hw + rr, -hl);
  s.lineTo(hw - rr, -hl);
  s.quadraticCurveTo(hw, -hl, hw, -hl + rr);
  s.lineTo(hw, hl - rr);
  s.quadraticCurveTo(hw, hl, hw - rr, hl);
  s.lineTo(-hw + rr, hl);
  s.quadraticCurveTo(-hw, hl, -hw, hl - rr);
  s.lineTo(-hw, -hl + rr);
  s.quadraticCurveTo(-hw, -hl, -hw + rr, -hl);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -t / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

/** These colours are authored, not inherited — `darkenScene()` must not re-tint them. */
function keep(material) {
  material.userData.keepColor = true;
  // Painted colours, shown as painted (see `keep()` in `iphone15Pro.js`).
  material.toneMapped = false;
  return material;
}
