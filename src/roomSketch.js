import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';
import { currentTheme, onThemeChange } from './theme.js';
import { BASE, paletteFor } from './palette.js';
import { buildWindow } from './roomWindow.js';

/**
 * The rest of the room's shell — the window — and the walls' shadows. The walls and
 * floor are painted by `wallMaterials.js` and `floorMaterial.js`; this runs after them
 * and after `dressSkirting()`, whose board is filed under the window and is painted
 * with it. The window is built new in the model's place (`roomWindow.js`); the model's
 * own is kept only if that fails.
 */

/** The window's pane, and the material the source gives it. */
const GLASS = 'glass';

/** `hex` as a CSS colour at `alpha`. */
const rgba = (hex, alpha) => `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`;

/**
 * The pane, from the palette: by day a clear, cool glass, the sky
 * above paling toward the misty white low down, with white glints; at night mostly clear
 * dark glass with a faint sheen of the moon's colour, a little paler low down, and pale
 * glints. `tint` is the top of the pane and `low` its foot.
 */
const PANE = {
  light: { tint: rgba(paletteFor('light').skyLight, 0.45), low: rgba(BASE.cream, 0.45), glint: rgba(BASE.cream, 0.8) },
  dark: { tint: rgba(paletteFor('dark').keyLight, 0.14), low: rgba(paletteFor('dark').keyLight, 0.24), glint: rgba(paletteFor('dark').keyLight, 0.18) },
};

/**
 * Styles the window's frame and the skirting, and gives the pane its glass: a pale sky
 * tint with two white glints across it.
 */
export function sketchWindow(model) {
  const win = model.getObjectByName('window');
  if (!win) return null;
  win.updateMatrixWorld(true);
  // Glass this faint is left out of the drawing by `sketchObject()`; it is put back
  // below, as the drawn pane.
  sketchObject(win, STYLE.room);
  if (buildWindow(win, paneMaterial)) return win;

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
  drawPane(canvas, PANE[currentTheme()] ?? PANE.light);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  onThemeChange((theme) => {
    drawPane(canvas, PANE[theme] ?? PANE.light);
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

/** The pane: a tint fading to `low` at its foot, two glints leaning across its upper half. */
function drawPane(canvas, pane) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  // The texture is flipped onto the pane, so the canvas's top row is the pane's top.
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, pane.tint);
  gradient.addColorStop(1, pane.low);
  ctx.fillStyle = gradient;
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

/** The room's walls, which cast shadows (`castWallShadows()`). */
const WALLS = ['wall1', 'wall2'];

/**
 * Lets the walls cast shadows: `STYLE.room` keeps the whole shell from casting, so the
 * sun shone through the walls as if they were not there. The floor still casts none —
 * everything stands on it.
 */
export function castWallShadows(model) {
  for (const name of WALLS) {
    model.getObjectByName(name)?.traverse((node) => {
      if (node.isMesh) node.castShadow = true;
    });
  }
}
