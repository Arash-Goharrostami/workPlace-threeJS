import * as THREE from 'three';
import { maxAnisotropy } from './textures.js';
import { loadGLB } from './gltfLoader.js';
import { buildPhonePlayer, glassPanel } from './phonePlayer.js';
import { sketchObject, STYLE } from './sketch.js';
import { drawWallpaper, drawAppIcon, drawStatus, screenPalette, SCREEN_FONT, SCREEN_FACE, TEXT_SCALE } from './phoneScreen.js';
import { loadFace } from './fonts.js';
import { onThemeChange } from './theme.js';

/**
 * The iPhone 15 Pro Max on the desk. The body (titanium band, back glass, camera
 * plateau, buttons, port) is the imported `iphone15ProMax.glb`; the lit screen on top
 * of it is still built in code, because it is live: a clock that follows the machine's,
 * app tiles the resume taps and the Now Playing card.
 *
 * Everything drawn on the screen is marked `keepColor`, and so is every material the
 * model brings, because `darkenScene()` would otherwise tint the titanium and, worse,
 * the lit screen.
 *
 * The wallpaper, the app icons and the handwritten type are all drawn in code
 * (`phoneScreen.js`); nothing on the screen is an image file.
 *
 * The body is drawn in the sketch theme (`sketch.js`), painted flat, and the wallpaper
 * is painted in code (`phoneScreen.js`), so none of the model's maps is shown any more.
 * Cut from the 5.7 MB source with
 *
 *     npm run shrink:parts -- iphone15ProMax --drop <the seven hidden materials> \
 *       --keep <the other twenty-nine> 1024 75 --coarse --no-textures
 *
 * to 185 KB (1.2 MB before the theme): no texture at all, and none of the parts
 * `SKETCH_OPTIONS` hides — the second skin over the back glass, the lens elements, the
 * cover glass and two near-invisible glass layers. The hide list stays, so a re-cut
 * that keeps them still draws right. The display keeps its UVs, which the painted
 * wallpaper is laid on.
 */

export const MODEL_URL = 'models/iphone15ProMax.glb';

// The model is authored in centimetres, lying on its back with its length along +y
// (top end up), its screen facing −z. The numbers below are measured off it.
const MODEL_SCALE = 0.01;
const MODEL_BACK_Z = 0.413;        // the back glass
const MODEL_SCREEN = { w: 7.128, l: 15.403 };   // the model's own display panel
const MODEL_ISLAND_Y = 7.21;       // the Dynamic Island's centre
// The display's material, the phone's own wallpaper: node names do not survive the
// shrink, material names do.
const MODEL_DISPLAY_MATERIAL = 'pIJKfZsazmcpEiU';
const MODEL_COVER_GLASS = 'zFdeDaGNRwzccye';
const MODEL_LOGO = 'dwrMminMXjXXeek';
/** The painted wallpaper's width in pixels; its height follows the screen's aspect. */
const WALLPAPER_WIDTH = 1000;
/** The icons are drawn (`drawAppIcon()`) at this many pixels square. */
const ICON_ART_SIZE = 256;
/** How far the logo stands off the back glass once brought up onto it, in model cm. */
const LOGO_PROUD = 0.003;

/**
 * How the sketch theme (`sketch.js`) draws the body. Sizes in the model's own units,
 * centimetres.
 */
const SKETCH_OPTIONS = {
  minSize: 0,
  hide: [
    // A second skin over the back glass, the logo cut out of its texture: painted, it
    // was a solid sheet over the logo.
    'oZRkkORNzkufnGD',
    // The lens elements inside each camera, which inked as rings within rings.
    'xNrofRCqOXXHVZt', 'jlzuBkUzuJqgiAK', 'yQQySPTfbEJufve',
  ],
};

export const IPHONE_W = 0.0768;    // across the phone
export const IPHONE_H = 0.1595;    // along it
export const IPHONE_D = 0.0103;    // back glass to screen glass
const CORNER_R = 0.0095;           // the rounded corners of the screen
const BUMP_H = 0.0020;             // how far the camera plateau stands proud

// Face-up, the phone rests on its camera plateau, not on its back — so the
// body sits a plateau's height off the ground and nothing sinks through it.
export const IPHONE_LIFT = BUMP_H;
export const IPHONE_TOTAL_D = IPHONE_D + BUMP_H;

// The face everything drawn on the screen uses — geometric rather than the
// system default.
const TEXT_FONT = SCREEN_FONT;

/**
 * Moves `mesh` along the model's z (out of the back) until it stands `LOGO_PROUD` off
 * the back glass. The shift is worked out in the model's frame and carried into the
 * mesh's own, which the exporter turned.
 */
function liftOntoBack(model, mesh) {
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld);
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox.clone().applyMatrix4(toModel);
  const shift = new THREE.Vector3(0, 0, MODEL_BACK_Z + LOGO_PROUD - box.max.z)
    .applyMatrix3(new THREE.Matrix3().setFromMatrix4(toModel).invert());
  mesh.geometry.translate(shift.x, shift.y, shift.z);
}

export async function buildIphone15Pro() {
  const root = new THREE.Group();
  root.name = 'iphone-15-pro-max';
  const gltf = await loadGLB(MODEL_URL);

  // What is painted in the theme's colours (`phoneScreen.js`), to paint again when the
  // device theme changes.
  const repaints = [];

  const M = {
    island: new THREE.MeshStandardMaterial({ name: 'iphone_dynamic_island', color: 0x000000, roughness: 0.3, metalness: 0 }),
    lensGlass: new THREE.MeshStandardMaterial({ name: 'iphone_lens_glass', color: 0x0a0d12, roughness: 0.06, metalness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ name: 'iphone_dark_trim', color: 0x141517, roughness: 0.5, metalness: 0.2 }),
    // The page indicator's dots: the same self-lit white the status bar's
    // glyphs use, and a dimmed one for the pages you are not on.
    pageDot: new THREE.MeshStandardMaterial({
      name: 'iphone_page_dot', color: 0x0b0e12, roughness: 0.35, metalness: 0,
      emissive: 0xf2f6fb, emissiveIntensity: 1.0,
    }),
    pageDotDim: new THREE.MeshStandardMaterial({
      name: 'iphone_page_dot_dim', color: 0x0b0e12, roughness: 0.35, metalness: 0,
      emissive: 0x5b6470, emissiveIntensity: 0.7,
    }),
  };

  // Everything here is an authored colour or a lit panel; darkenScene() must not
  // tint any of it.
  Object.values(M).forEach(keep);

  const add = (geo, mat, name, parent = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    parent.add(m);
    return m;
  };

  // A rounded-rectangle slab lying flat: `w` across (x), `l` along (z), `t`
  // thick (y), plan corners radiused by `r`, centred on its own origin. Same
  // ExtrudeGeometry trick the other objects use.
  function slab(w, l, t, r, mat, name, parent = root) {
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
    // The extrusion runs along +z and rotating it down puts the slab at
    // y = 0..t; pull it back half its thickness so it is centred.
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -t / 2, 0);
    return add(geo, mat, name, parent);
  }

  // The body sits on the camera plateau; everything below is written in the
  // phone's own coordinates, y = 0 at the back glass.
  const body = new THREE.Group();
  body.position.y = IPHONE_LIFT;
  // The parts below are all written with the phone's top end at +z, which is
  // the side the default camera sits on — so from it the phone read upside
  // down, dock at the top of the view and camera at the bottom. A half turn
  // here points the top end away from the camera and leaves every part's own
  // arithmetic alone.
  body.rotation.y = Math.PI;
  root.add(body);

  // ---- the imported body -------------------------------------------------
  // Turned a quarter about x so its top end runs along +z and its screen faces up,
  // then lifted so the back glass lands on y = 0 like the rest of this frame.
  const model = gltf.scene;
  model.name = 'iphone-model';
  model.scale.setScalar(MODEL_SCALE);
  model.rotation.x = Math.PI / 2;
  model.position.y = MODEL_BACK_Z * MODEL_SCALE;
  model.traverse((node) => {
    if (!node.isMesh) return;
    [].concat(node.material).forEach(keep);
    // The screen's cover glass is see-through and glossy: it carried the lamp
    // across the display as a white blob. The display under it is the surface.
    if (node.material.name === MODEL_COVER_GLASS) node.visible = false;
    // The Apple logo sits inside the back glass and showed through it; the sketch paints
    // the glass solid, so the logo is brought up onto its face.
    if (node.material.name === MODEL_LOGO) liftOntoBack(model, node);
    // The model's display carries the wallpaper, painted here (`phoneScreen.js`) — an
    // anime sky by day or by night — and lit by its emissive map alone, at its own
    // colours, so it does not go dark where the room's lights miss it.
    if (node.material.name === MODEL_DISPLAY_MATERIAL) {
      const canvas = document.createElement('canvas');
      canvas.width = WALLPAPER_WIDTH;
      canvas.height = Math.round(WALLPAPER_WIDTH * (MODEL_SCREEN.l / MODEL_SCREEN.w));
      const wallpaper = new THREE.CanvasTexture(canvas);
      wallpaper.colorSpace = THREE.SRGBColorSpace;
      wallpaper.anisotropy = maxAnisotropy();
      const paint = () => {
        drawWallpaper(canvas);
        wallpaper.needsUpdate = true;
      };
      paint();
      repaints.push(paint);
      const mat = node.material;
      mat.map = null;
      mat.color.set(0x000000);
      mat.roughness = 0.9;
      mat.metalness = 0;
      mat.emissive.set(0xffffff);
      mat.emissiveMap?.dispose();
      mat.emissiveMap = wallpaper;
      mat.emissiveIntensity = 1;
      mat.toneMapped = false;
      mat.needsUpdate = true;
    }
  });
  // The body in the sketch theme: flat paint and ink. Only the model — the lit display
  // (the biggest glowing mesh) is left as it is, and so is everything drawn on it here.
  sketchObject(model, STYLE.iphone, SKETCH_OPTIONS);
  body.add(model);

  // The face of the screen glass: everything drawn on the display stacks up from it.
  const SCREEN_TOP = IPHONE_D;

  // The screen's drawable area; the wallpaper under it is the model's own.
  const DISPLAY_W = MODEL_SCREEN.w * MODEL_SCALE;
  const DISPLAY_L = MODEL_SCREEN.l * MODEL_SCALE;

  // ---- the dock, along the bottom of the panel ---------------------------
  const DOCK_L = 0.0164;                 // the bar's depth, front to back
  const DOCK_INSET = 0.0028;             // and how far it sits off the bottom
  const ICON = 0.0108;
  // The Pro Max home screen's grid: four columns of 64 pt icons across 440 pt,
  // about 34 pt apart.
  const ICON_GAP = 0.0055;
  const SCREEN_Y = SCREEN_TOP + 0.0004;

  const DOCK_R = 0.0034;                 // a soft rounding, not a full pill
  const DOCK_W = ICON * 4 + ICON_GAP * 3 + 0.006;
  const dockZ = -(DISPLAY_L / 2) + DOCK_INSET + DOCK_L / 2;
  // Liquid Glass, drawn by the same pane the Now Playing card is. Transparent like
  // the icons on it, so it is drawn first and they after.
  const dock = glassPanel(body, DOCK_W, DOCK_L, DOCK_R / DOCK_W, 'iphone-dock').mesh;
  dock.position.set(0, SCREEN_Y - 0.0001, dockZ);
  dock.renderOrder = 0;

  // ---- the page indicator, just above the dock ---------------------------
  // iOS's row of dots, one per home screen page, the current page's dot lit
  // and the rest dimmed. This phone has a single page — the one on screen —
  // so the row is one lit dot, and PAGES is all it takes to add more.
  const PAGES = 1;
  const CURRENT_PAGE = 0;
  const DOT_R = 0.00042;
  const DOT_GAP = 0.0016;              // centre to centre
  const dotsZ = dockZ + DOCK_L / 2 + 0.0032;
  for (let i = 0; i < PAGES; i += 1) {
    const dot = add(new THREE.CylinderGeometry(DOT_R, DOT_R, 0.0002, 16),
      i === CURRENT_PAGE ? M.pageDot : M.pageDotDim,
      `iphone-page-dot-${i + 1}`, body);
    dot.position.set((i - (PAGES - 1) / 2) * DOT_GAP, SCREEN_Y + 0.0001, dotsZ);
  }

  // The dock's apps, in the order they read on screen from the left. The body
  // carries a half turn, so the row runs back to front against the model's own x —
  // index 1 is the rightmost tile, which is why this list is the on-screen order
  // reversed.
  const ICON_ART = ['Phone', 'Message', 'Telegram', 'Instagram'].reverse();

  /** An app's icon, drawn (`phoneScreen.js`) and laid on its tile. */
  function iconTexture(app, mat) {
    const tex = new THREE.CanvasTexture(drawAppIcon(app, ICON_ART_SIZE));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy();
    // Extruded UVs are the shape's own meters, so the art is scaled to the
    // tile and offset by a half, or it lands half a meter off the tile.
    tex.center.set(0, 0);
    tex.repeat.set(1 / ICON, 1 / ICON);
    tex.offset.set(0.5, 0.5);
    tex.rotation = Math.PI;
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.needsUpdate = true;
  }

  ICON_ART.forEach((app, i) => {
    const mat = keep(new THREE.MeshStandardMaterial({
      name: `iphone_icon_${i + 1}`, color: 0x000000, roughness: 0.35, metalness: 0,
      emissive: 0xffffff, emissiveIntensity: 0.95, transparent: true,
    }));
    iconTexture(app, mat);
    // Centred as a row: four tiles and the gaps between them, laid out from
    // the middle so the dock stays symmetric whatever the sizes above are.
    const x = (i - 1.5) * (ICON + ICON_GAP);
    const icon = slab(ICON, ICON, 0.0002, 0.0028, mat, `iphone-dock-icon-${i + 1}`, body);
    icon.position.set(x, SCREEN_Y + 0.0001, dockZ);
    icon.renderOrder = 1;
  });

  // ---- the Dynamic Island ------------------------------------------------
  // A pill floating on the lit panel, clear of the bezel — the 15 Pro's whole
  // tell, and where the Jolla has a notch cut into the top edge of its screen.
  // It is a thin rounded slab rather than a capsule solid: a capsule reads as
  // a dome from any angle off straight down. Its corner radius is half its
  // depth, which is what makes the ends properly round.
  const ISLAND_W = 0.0254;
  const ISLAND_L = 0.0078;
  const ISLAND_TOP_Y = SCREEN_Y;
  const island = slab(ISLAND_W, ISLAND_L, 0.0004, ISLAND_L / 2, M.island,
    'iphone-dynamic-island', body);
  // Right over the model's own island.
  const ISLAND_Z = MODEL_ISLAND_Y * MODEL_SCALE;
  island.position.set(0, ISLAND_TOP_Y, ISLAND_Z);

  // The front camera in one end of the pill and the Face ID dot in the other,
  // both sunk just below its face so they read as holes in it.
  const frontCam = add(new THREE.CylinderGeometry(0.0016, 0.0016, 0.0004, 20),
    M.lensGlass, 'iphone-front-camera', body);
  frontCam.position.set(0.0076, ISLAND_TOP_Y + 0.0002, ISLAND_Z);
  const faceId = add(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0004, 16),
    M.dark, 'iphone-face-id', body);
  faceId.position.set(-0.0074, ISLAND_TOP_Y + 0.0002, ISLAND_Z);

  // ---- home screen row, on the wallpaper itself --------------------------
  // Four more apps sitting straight on the background — no dock behind them —
  // each with its name underneath. Same tile size and spacing as the dock, so
  // the two rows line up with each other.
  const HOME_APPS = [
    { app: 'Github', label: 'GitHub' },
    { app: 'Gmail', label: 'Gmail' },
    { app: 'Linkedin', label: 'LinkedIn' },
    { app: 'Whatsapp', label: 'WhatsApp' },
  ].reverse();   // on-screen order reversed, as the dock's list is

  // Just above the dock.
  const HOME_Z = dockZ + 0.026;
  const LABEL_W = ICON * 1.7;

  // The names: centred under their tile, drawn to a canvas like the clock is,
  // with the same shadow so they hold up over a bright patch of wallpaper.
  function labelPanel(text, x, z, name) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const c = canvas.getContext('2d');
    // Caveat runs small against a sans at the same size (`TEXT_SCALE`).
    const px = 74 * TEXT_SCALE;
    const tex = new THREE.CanvasTexture(canvas);
    // In the theme's ink, flat: on a painted wallpaper a label needs no shadow to read.
    const paint = () => {
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.font = `600 ${px}px ${TEXT_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = screenPalette().ink;
      c.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.96);
      tex.needsUpdate = true;
    };
    paint();
    repaints.push(paint);

    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy();
    const mat = keep(new THREE.MeshStandardMaterial({
      name: `iphone_${name}`, color: 0x000000, roughness: 0.4, metalness: 0,
      emissive: 0xffffff, emissiveIntensity: 1.0,
      // The canvas's own alpha is the cut-out, not an alphaMap: that reads the green
      // channel, and ink is drawn dark — as an alphaMap it would vanish.
      map: tex, emissiveMap: tex,
      transparent: true, depthWrite: false,
    }));
    // The panel's height follows the canvas's aspect, so the text is never
    // stretched (see the clock).
    const geo = new THREE.PlaneGeometry(LABEL_W, LABEL_W * (canvas.height / canvas.width));
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI);
    const mesh = add(geo, mat, name, body);
    mesh.position.set(x, SCREEN_Y + 0.0002, z);
    return mesh;
  }

  function homeIcon({ app, label }, i, column, z) {
    const mat = keep(new THREE.MeshStandardMaterial({
      name: `iphone_home_icon_${i + 1}`, color: 0x000000, roughness: 0.35, metalness: 0,
      emissive: 0xffffff, emissiveIntensity: 0.95, transparent: true,
    }));
    iconTexture(app, mat);
    const x = (column - 1.5) * (ICON + ICON_GAP);
    const icon = slab(ICON, ICON, 0.0002, 0.0028, mat,
      `iphone-home-icon-${i + 1}`, body);
    icon.position.set(x, SCREEN_Y + 0.0001, z);
    labelPanel(label, x, z - ICON / 2 - 0.0022, `iphone-home-label-${i + 1}`);
  }
  HOME_APPS.forEach((app, i) => homeIcon(app, i, i, HOME_Z));
  homeIcon({ app: 'MidnightInk', label: 'Music Channel' }, 4, 3, HOME_Z + 0.019);

  // ---- the status bar clock ----------------------------------------------
  // Drawn to a canvas and mapped onto a flat panel — the same trick the walnut
  // grain in js/objects/laptop-stand.js and the chair's mesh weave use, since
  // there is no font in the scene to extrude. The canvas is redrawn in place
  // on a timer, so the phone shows the machine's own clock rather than a
  // baked-in time.
  const clockText = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };
  // Text drawn to a canvas is hung off one edge of its panel, TEXT_SIDE
  // picking which.
  // How far the panel's outer edge sits off the screen's: small, so the clock
  // sits well out towards the corner rather than crowding the island.
  const TEXT_INSET = 0.0012;
  const TEXT_SIDE = 1;            // -1 puts the block back on the other side

  // `align` is the glyphs' place inside the panel: the status-bar clock is
  // centred in its short panel so it sits square in the strip beside the
  // island, where a left-hung line would drift towards the screen's edge.
  function textPanel(px, weight, w, z, name, read, align = 'left') {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 512;
    const c = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy();

    const paint = () => {
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.font = `${weight} ${px * TEXT_SCALE}px ${TEXT_FONT}`;
      c.textAlign = align;
      c.textBaseline = 'middle';
      // In the theme's ink, flat: the painted wallpaper is calm enough not to need
      // the drop shadow and halo the photo one did.
      c.fillStyle = screenPalette().ink;
      const drawX = align === 'center' ? canvas.width / 2 : 24;
      c.fillText(read(), drawX, canvas.height / 2);
      tex.needsUpdate = true;
    };
    paint();
    repaints.push(paint);

    const mat = keep(new THREE.MeshStandardMaterial({
      name: `iphone_${name}`, color: 0x000000, roughness: 0.4, metalness: 0,
      emissive: 0xffffff, emissiveIntensity: 1.0,
      // The canvas's own alpha is the cut-out, not an alphaMap: that reads the green
      // channel, and ink is drawn dark — as an alphaMap it would vanish.
      map: tex, emissiveMap: tex,
      transparent: true, depthWrite: false,
    }));
    // The panel's height follows the canvas's own aspect rather than being
    // given: the glyphs are stretched by exactly the mismatch between the two.
    const geo = new THREE.PlaneGeometry(w, w * (canvas.height / canvas.width));
    // Laid flat the panel arrives turned end-for-end; a half turn about the
    // vertical puts the text back the right way round. It is a rotation, not a
    // mirror, so the glyphs stay readable rather than coming out backwards.
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI);
    const mesh = add(geo, mat, name, body);
    mesh.position.set(TEXT_SIDE * (DISPLAY_W / 2 - TEXT_INSET - w / 2),
      SCREEN_Y + 0.0002, z);
    return paint;
  }

  // The time lives in the status bar, in the strip of screen left of the
  // Dynamic Island — the corner iOS puts it in — so it is a short, small panel
  // on the island's own baseline rather than the big lock-screen block. Its
  // width is what sizes the glyphs: the canvas aspect fixes the panel's height
  // to a quarter of it, so a narrower panel is a smaller clock.
  const CLOCK_W = 0.021;
  const repaintClock = textPanel(380, 700, CLOCK_W, ISLAND_Z,
    'iphone-clock', clockText, 'center');
  // Checked once a second but only redrawn when the time it would draw has
  // actually changed — so the minute rolls over within a second of the real
  // one, without repainting a big canvas every tick.
  let shownClock = clockText();
  setInterval(() => {
    const nowClock = clockText();
    if (nowClock !== shownClock) {
      shownClock = nowClock;
      repaintClock();
    }
  }, 1000);

  // ---- status bar, in the panel's top corner -----------------------------
  // Signal bars and a battery, on the strip of screen beside the island, drawn as
  // marker strokes on one panel (`drawStatus()` in `phoneScreen.js`). Its extent is
  // the one the solid bars and battery once took: laid out right-to-left and then
  // flipped across the panel by MIRROR, so which corner it lives in is one sign, and
  // its whole size is the one STATUS_S factor.
  const STATUS_S = 0.7;                          // everything scaled down
  const MIRROR = -1;                             // 1 puts it back on the right
  const STATUS_Y = SCREEN_Y + 0.0001;
  const STATUS_EDGE = DISPLAY_W / 2 - 0.003;     // inset from the panel's edge
  const STATUS_BASE = ISLAND_Z - 0.0015;         // the glyphs' common baseline
  const BATT_W = 0.0074 * STATUS_S, BATT_L = 0.0036 * STATUS_S;
  const battX = STATUS_EDGE - BATT_W / 2;
  const BAR_W = 0.0008 * STATUS_S, BAR_GAP = 0.0005 * STATUS_S;
  const barsRight = battX - BATT_W / 2 - 0.0018;
  const statusRight = battX + BATT_W / 2 + 0.0006;
  const statusLeft = barsRight - 3 * (BAR_W + BAR_GAP) - BAR_W;
  const STATUS_W = statusRight - statusLeft;

  const statusCanvas = document.createElement('canvas');
  statusCanvas.width = 512;
  statusCanvas.height = 160;
  const statusTex = new THREE.CanvasTexture(statusCanvas);
  statusTex.colorSpace = THREE.SRGBColorSpace;
  statusTex.anisotropy = maxAnisotropy();
  const paintStatus = () => {
    drawStatus(statusCanvas, screenPalette().ink);
    statusTex.needsUpdate = true;
  };
  paintStatus();
  repaints.push(paintStatus);
  const statusGeo = new THREE.PlaneGeometry(STATUS_W, STATUS_W * (statusCanvas.height / statusCanvas.width));
  // Laid flat and turned to read the right way round, as the clock's panel is.
  statusGeo.rotateX(-Math.PI / 2);
  statusGeo.rotateY(Math.PI);
  const status = add(statusGeo, keep(new THREE.MeshStandardMaterial({
    name: 'iphone_status', color: 0x000000, roughness: 0.4, metalness: 0,
    emissive: 0xffffff, emissiveIntensity: 1, map: statusTex, emissiveMap: statusTex,
    transparent: true, depthWrite: false,
  })), 'iphone-status', body);
  status.position.set(MIRROR * (statusLeft + statusRight) / 2, STATUS_Y, STATUS_BASE + BATT_L / 2);

  // ---- the Now Playing card ---------------------------------------------
  // The iOS media widget, filling the empty screen between the island and the app row.
  // Its parts are in `phonePlayer.js`; what it plays is in `resume/phonePlayer.js`, which
  // finds the card through the handle left on the root here.
  root.userData.player = buildPhonePlayer(body, { screenY: SCREEN_Y });

  // The page indicator's dots, in the theme's ink.
  const glyphs = () => {
    const { glyph, glyphDim } = screenPalette();
    M.pageDot.emissive.set(glyph);
    M.pageDotDim.emissive.set(glyphDim);
  };
  glyphs();
  repaints.push(glyphs);
  const repaint = () => {
    for (const paint of repaints) paint();
  };
  onThemeChange(repaint);
  // The text is first drawn before the screen's face is in: drawn again once it is.
  loadFace(SCREEN_FACE).then(repaint);

  return root;
}

/** These colours are authored, not inherited — darkenScene() must not re-tint them. */
function keep(material) {
  material.userData.keepColor = true;
  // Painted colours, shown as painted: the screen is drawn, not lit through a lens.
  material.toneMapped = false;
  return material;
}
