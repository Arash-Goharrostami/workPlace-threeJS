import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';
import { currentTheme, onThemeChange } from './theme.js';
import { currentLook } from './look.js';
import { BASE, paletteFor } from './palette.js';
import { buildWindow } from './roomWindow.js';

/**
 * The rest of the room's shell — the window — and the shadows the props cast on it.
 * The walls and floor are painted by `wallMaterials.js` and `floorMaterial.js`; this
 * runs after them and after `dressSkirting()`, whose board is filed under the window
 * and is painted with it.
 *
 * The window is drawn in both looks (`look.js`), its pane in each look's colours: the
 * sketch look keeps the model's own window, the Paralives look builds a new one in its
 * place (`roomWindow.js`). The shadow overlays are the sketch look's only: the Paralives
 * look's surfaces catch the real shadows themselves.
 */

/** The window's pane, and the material the source gives it. */
const GLASS = 'glass';

/**
 * The glass's tint, and how much of what is behind it shows through, and its glints:
 * a pale sky by day, and at night a deep blue with the glints only just catching.
 */
const PANE = {
  light: { tint: 'rgba(196, 222, 238, 0.42)', glint: 'rgba(255, 255, 255, 0.85)' },
  dark: { tint: 'rgba(22, 32, 62, 0.7)', glint: 'rgba(170, 190, 235, 0.22)' },
};

/** `hex` as a CSS colour at `alpha`. */
const rgba = (hex, alpha) => `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`;

/**
 * The Paralives look's pane, from the palette: by day a clear, cool glass, the sky
 * above paling toward the misty white low down, with white glints; at dusk the evening
 * sky, the glints only just there. `tint` is the top of the pane and `low` its foot.
 */
const PANE_PARALIVES = {
  light: { tint: rgba(paletteFor('light').skyLight, 0.45), low: rgba(BASE.cream, 0.45), glint: rgba(BASE.cream, 0.8) },
  dark: { tint: rgba(paletteFor('dark').skyLight, 0.7), low: rgba(paletteFor('dark').skyLight, 0.7), glint: rgba(BASE.cream, 0.12) },
};

/**
 * How dark a shadow falls on the paint, and its colour: one flat tone, cel style, in
 * the walls' own cold navy rather than grey so it reads as shade and not as dirt.
 * `night` is how dark it falls in the dark theme, where the lamp is the only light.
 */
const SHADOW = { color: 0x0b0e18, opacity: 0.32, night: 0.75 };

/**
 * Paints the window's frame and the skirting flat and inked, and gives the pane its
 * glass: a pale sky tint with two white glints across it, the way a window is drawn.
 * The pane is see-through, so it is left out of the ink — its edges are the frame's.
 */
export function sketchWindow(model) {
  const win = model.getObjectByName('window');
  if (!win) return null;
  win.updateMatrixWorld(true);
  // Glass this faint is left out of the drawing by `sketchObject()`; it is put back
  // below, as the drawn pane.
  sketchObject(win, STYLE.room);
  if (currentLook() !== 'sketch' && buildWindow(win, paneMaterial)) return win;

  // The hidden pane keeps the source's material, which is how it is found.
  win.traverse((node) => {
    if (node.isMesh && node.material?.name === GLASS) dressPane(node);
  });
  return win;
}

/** Lays the glints canvas onto the pane, mapped across its two wide axes. */
function dressPane(mesh) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const box = new THREE.Box3().setFromObject(mesh);
  const size = box.getSize(new THREE.Vector3());
  // The pane is thin along the wall's normal; across it runs the long horizontal axis.
  const across = size.x >= size.z ? 'x' : 'z';
  const v = new THREE.Vector3();
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    uv[i * 2] = (v[across] - box.min[across]) / (size[across] || 1);
    uv[i * 2 + 1] = (v.y - box.min.y) / (size.y || 1);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  mesh.material = paneMaterial(size[across], size.y);
  mesh.visible = true;
  mesh.castShadow = false;
}

/**
 * The glass for a pane `width` × `height`: the look's tint and glints on a canvas of the
 * pane's own proportions, redrawn when the theme changes. Shared with `roomWindow.js`.
 */
export function paneMaterial(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = Math.max(64, Math.round(256 * (height / (width || 1))));
  const panes = currentLook() === 'sketch' ? PANE : PANE_PARALIVES;
  drawPane(canvas, panes[currentTheme()] ?? panes.light);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  onThemeChange((theme) => {
    drawPane(canvas, panes[theme] ?? panes.light);
    map.needsUpdate = true;
  });

  const material = new THREE.MeshBasicMaterial({
    name: GLASS,
    map,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  material.userData.keepColor = true;
  material.userData.sketch = true;
  return material;
}

/** The pane: a tint (fading to `low` at its foot, if given), two glints leaning across its upper half. */
function drawPane(canvas, pane) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  if (pane.low) {
    // The texture is flipped onto the pane, so the canvas's top row is the pane's top.
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, pane.tint);
    gradient.addColorStop(1, pane.low);
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = pane.tint;
  }
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = pane.glint;
  const band = (x, width) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + width, 0);
    ctx.lineTo(x + width - h * 0.5, h * 0.5);
    ctx.lineTo(x - h * 0.5, h * 0.5);
    ctx.closePath();
    ctx.fill();
  };
  band(w * 0.55, w * 0.09);
  band(w * 0.72, w * 0.035);
}

/** The room's walls, which cast shadows in the Paralives look (`castWallShadows()`). */
const WALLS = ['wall1', 'wall2'];

/**
 * Lets the walls cast shadows, in the Paralives look, where the surfaces catch real
 * ones: `STYLE.room` keeps the whole shell from casting, so the sun, which comes in from
 * the window's side, shone through the window wall as if it were not there. With the
 * walls casting it comes in through the opening only. The floor still casts none —
 * everything stands on it.
 */
export function castWallShadows(model) {
  for (const name of WALLS) {
    model.getObjectByName(name)?.traverse((node) => {
      if (node.isMesh) node.castShadow = true;
    });
  }
}

/**
 * The props' shadows on the floor and walls. Flat paint takes no light, shadows
 * included, so without this every prop would float; a shadow-only copy of each surface
 * is laid over it instead, and darkens the paint where a shadow falls and nowhere else.
 * The copy shares the surface's geometry, draws nothing else, and is never picked.
 */
export function addRoomShadows(model) {
  const walls = model.getObjectByName('walls');
  if (!walls) return;
  const material = roomShadow = new THREE.ShadowMaterial({
    color: SHADOW.color,
    opacity: currentTheme() === 'dark' ? SHADOW.night : SHADOW.opacity,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.userData.keepColor = true;
  // At night the only light is the lamp (`lampLight.js`), and what it does not reach
  // under the desk has to read as shade: the shadows are drawn much darker then.
  onThemeChange((theme) => {
    material.opacity = theme === 'dark' ? SHADOW.night : SHADOW.opacity;
  });

  const surfaces = [];
  walls.traverse((node) => {
    if (node.isMesh && !node.userData.overlay) surfaces.push(node);
  });
  // Only the walls' faces turned into the room: the shadow map does not care which way a
  // face points, so a copy of the whole wall printed the props' shadows on its outer face
  // too, behind the mural (`wallStory.js`). The floor sits under `walls` as well, and
  // faces up rather than in, so it keeps its whole copy — cut with the walls, it lost
  // every shadow, and at night the shade under the desk with them.
  const floor = model.getObjectByName('floor');
  const centre = new THREE.Box3().setFromObject(floor ?? walls).getCenter(new THREE.Vector3());
  const onFloor = (node) => {
    for (let o = node; o; o = o.parent) if (o === floor) return true;
    return false;
  };
  overlay(surfaces, material, (surface) => (onFloor(surface) ? surface.geometry : facesToward(surface, centre)));
}

/**
 * `mesh`'s geometry cut down to the triangles whose normal points horizontally toward
 * `centre` — a wall's inner face, without its outer, end and top faces. The vertex data
 * is shared; only the index is new.
 */
function facesToward(mesh, centre) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const index = geometry.index;
  const count = index ? index.count : position.count;
  const vertex = (i) => (index ? index.getX(i) : i);
  mesh.updateMatrixWorld(true);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const toCentre = new THREE.Vector3();
  const kept = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const ia = vertex(i);
    const ib = vertex(i + 1);
    const ic = vertex(i + 2);
    a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
    normal.subVectors(c, b).cross(toCentre.subVectors(a, b)).normalize();
    toCentre.copy(centre).sub(a.add(b).add(c).divideScalar(3));
    normal.y = 0;
    toCentre.y = 0;
    if (normal.lengthSq() > 0.25 && normal.dot(toCentre) > 0) kept.push(ia, ib, ic);
  }

  const cut = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    cut.setAttribute(name, attribute);
  }
  cut.setIndex(kept);
  return cut;
}

/** The room's shadow-only material, once `addRoomShadows()` has made it. */
let roomShadow = null;

/**
 * Lays the room's own shadow-only copy over every mesh of `object`, as the floor and
 * walls have, for a flat-painted thing lying on them that would otherwise hide their
 * shadows and show none of its own: the rug.
 */
export function addShadowOverlay(object) {
  if (!roomShadow) return;
  const surfaces = [];
  object.traverse((node) => {
    if (node.isMesh && !node.userData.overlay) surfaces.push(node);
  });
  overlay(surfaces, roomShadow);
}

function overlay(surfaces, material, geometryOf = (surface) => surface.geometry) {
  for (const surface of surfaces) {
    const shade = new THREE.Mesh(geometryOf(surface), material);
    shade.name = `${surface.name}_shadow`;
    shade.userData.overlay = true;
    shade.receiveShadow = true;
    shade.castShadow = false;
    shade.raycast = () => {};
    surface.add(shade);
  }
}
