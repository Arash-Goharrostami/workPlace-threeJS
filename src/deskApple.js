import * as THREE from 'three';
import { loadFace } from './fonts.js';
import { loadGLB } from './gltfLoader.js';
import { buildIphone15Pro } from './iphone15Pro.js';
import { dressWatchFace } from './watchFace.js';
import { sketchObject, STYLE } from './sketch.js';
import { drawWallpaper } from './phoneScreen.js';
import { onThemeChange } from './theme.js';

/**
 * The four Apple products laid out on the desk in front of the display: an iPad Pro
 * and an iPhone behind, an Apple Watch and a Pencil in front of them.
 *
 * One module rather than four: they share a surface, a scale and a layout, and split
 * apart they would repeat the same seating code four times over. Three come from the
 * WorkDesk3D project as GLBs; the iPhone's model is dressed with a live screen in
 * `iphone15Pro.js`.
 *
 * All four are authored in metres, lying flat on y = 0 and centred on their own
 * footprints, so like the other imports they need scaling and seating and no turn.
 *
 * The three GLBs are drawn in the sketch theme (`sketch.js`) and were cut for it with
 *
 *     npm run shrink:parts -- ipadPro --keep Custom,Metal,Metal_2,Metal_4,Custom_1,Custom_2,Material_17 \
 *       --ratio 0.3 --no-textures --prune-attributes
 *     npm run shrink -- appleWatchSe 1024 85 0.5 --no-textures --prune-attributes
 *     npm run shrink -- applePencil --no-textures --prune-attributes
 *
 * 232 → 62 KB, 89 → 28 KB and 29 → 18 KB. Painted flat, none of them reads a map: the
 * iPad's screen is drawn here and the watch face in `watchFace.js`, each on UVs of its
 * own making. The iPad's frame and back go to 0.3, its screen, bezel and camera staying
 * whole; the watch goes to 0.5.
 */

/** Metres (the models' units) to this scene's centimetres. */
const SCALE = 100;

/**
 * Where each piece sits, as an offset from the display's own centre — so the group
 * follows the display rather than sitting at fixed coordinates. +z is towards the
 * front of the desk.
 *
 * The iPad and Pencil lie right of the display, where the paper tablet used to be;
 * the phone and watch keep their places.
 */
const LAYOUT = {
  ipad: { x: 75.6, z: 48.7 },
  iphone: { x: 45.8, z: 52.9 },
  watch: { x: 52.2, z: 49.8 },
  pencil: { x: 58.0, z: 53.8 },
};

/**
 * How far each piece is turned off the desk's axis, in degrees. The watch and the
 * Pencil were laid across the desk rather than along it, the iPad turned with them and
 * the phone just knocked off square. Applied after seating, so a turn moves nothing.
 */
const YAW = {
  ipad: 78.4,
  iphone: -8.7,
  watch: 95.6,
  pencil: 93.8,
};

/** The iPad's display: the material its screen is drawn on. */
const IPAD_SCREEN = 'Custom';

/** The drawn wallpaper's long side, in pixels; the short side follows the screen. */
const IPAD_WALLPAPER = 1024;

export const MODELS = {
  ipad: 'models/ipadPro.glb',
  pencil: 'models/applePencil.glb',
  watch: 'models/appleWatchSe.glb',
};

/** Loads all four and lays them on the desk top in front of the display. */
export async function addDeskApple(parent, deskBox, display) {
  if (!deskBox || !display) return null;

  const anchor = new THREE.Box3().setFromObject(display).getCenter(new THREE.Vector3());
  const surfaceY = deskBox.max.y;

  const [ipad, pencil, watch, iphone] = await Promise.all([
    loadIpad(),
    loadPencil(),
    loadWatch(),
    buildIphone15Pro(),
  ]);

  const placed = {
    ipad,
    pencil,
    watch,
    // Its own module loads the model and brings it to metres, like the others.
    iphone: prepare(iphone, 'iPhone_15_Pro_Max'),
  };

  for (const [key, object] of Object.entries(placed)) {
    // Parented before measuring: each root carries an offset, so a box taken while
    // the object is still detached would be in the wrong frame.
    parent.add(object);
    object.position.set(0, 0, 0);
    object.updateMatrixWorld(true);
    restOnDesk(object, surfaceY, anchor.x + LAYOUT[key].x, anchor.z + LAYOUT[key].z);
    if (YAW[key]) {
      object.rotation.y = THREE.MathUtils.degToRad(YAW[key]);
      object.updateMatrixWorld(true);
    }
  }

  addMusicNote(parent);
  return placed;
}

/** Scales a loaded root to this scene and turns its shadows on. */
function prepare(object, name, scale = SCALE) {
  object.name = name;
  object.scale.setScalar(scale);
  object.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return object;
}

/**
 * The iPad Pro in the sketch theme: Space Grey, inked, its screen showing the phone's
 * wallpaper (`phoneScreen.js`) — drawn again when the device theme changes.
 */
export async function loadIpad() {
  const ipad = prepare((await loadGLB(MODELS.ipad)).scene, 'iPad_Pro');
  sketchObject(ipad, STYLE.ipad);
  ipad.traverse((node) => {
    if (node.isMesh && node.material.name === IPAD_SCREEN) dressIpadScreen(node);
  });
  return ipad;
}

/** The Apple Pencil in the sketch theme. */
export async function loadPencil() {
  const pencil = prepare((await loadGLB(MODELS.pencil)).scene, 'Apple_Pencil');
  sketchObject(pencil, STYLE.pencil);
  return pencil;
}

/**
 * The Apple Watch SE in the sketch theme, in black. Its face is dressed after the
 * paint, so `watchFace.js` swaps the screen's flat paint for its lit one and the screen
 * is still inked with the rest. The face lights up when the Contact section opens —
 * see `resume/index.js`.
 */
export async function loadWatch() {
  const watch = prepare((await loadGLB(MODELS.watch)).scene, 'Apple_Watch_SE');
  sketchObject(watch, STYLE.watch);
  dressWatchFace(watch);
  return watch;
}

/**
 * Lays the wallpaper on the iPad's screen. The model's own UVs on it wrap several times
 * over (they mapped a tiled texture), so the screen is given a planar set from its own
 * box: its two wide axes are the face, the longer of them the wallpaper's height — the
 * picture is portrait, as on the phone, and the iPad shows it turned.
 */
function dressIpadScreen(mesh) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = box.getSize(new THREE.Vector3());
  const axes = ['x', 'y', 'z'].sort((a, b) => size[b] - size[a]);
  const [along, across] = axes;

  const uv = new Float32Array(position.count * 2);
  const get = (axis, i) => position[`get${axis.toUpperCase()}`](i);
  for (let i = 0; i < position.count; i++) {
    // Across runs from the max side: from the min side the picture came out mirrored.
    uv[i * 2] = (box.max[across] - get(across, i)) / size[across];
    uv[i * 2 + 1] = (get(along, i) - box.min[along]) / size[along];
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  const canvas = document.createElement('canvas');
  canvas.height = IPAD_WALLPAPER;
  canvas.width = Math.round(IPAD_WALLPAPER * (size[across] / size[along]));
  const wallpaper = new THREE.CanvasTexture(canvas);
  wallpaper.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    drawWallpaper(canvas);
    wallpaper.needsUpdate = true;
  };
  paint();
  onThemeChange(paint);

  // Lit by itself at its own colours, like the phone's, so it does not go dark where
  // the room's lights miss it.
  const material = new THREE.MeshBasicMaterial({ name: IPAD_SCREEN, map: wallpaper, toneMapped: false });
  material.userData.keepColor = true;
  material.userData.sketch = true;
  mesh.material = material;
}

/** Sets one piece's underside on the desk top, centred on the given spot. */
function restOnDesk(object, surfaceY, x, z) {
  const box = new THREE.Box3().setFromObject(object);
  const centre = box.getCenter(new THREE.Vector3());

  const target = new THREE.Vector3(x, surfaceY, z);
  const anchor = new THREE.Vector3(centre.x, box.min.y, centre.z);

  // Both are world-space; the parent carries its own offset, so convert the delta.
  const delta = target.sub(anchor);
  const parent = object.parent;
  const origin = parent.worldToLocal(new THREE.Vector3());
  object.position.copy(parent.worldToLocal(delta).sub(origin));
  object.updateMatrixWorld(true);
}


/** Keep the note beside the phone without changing the phone's camera bounds. */
function addMusicNote(parent) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    ctx.clearRect(0, 0, 768, 768);
    const paper = ctx.createLinearGradient(0, 0, 0, 768);
    paper.addColorStop(0, '#ffeb86');
    paper.addColorStop(0.13, '#ffeb86');
    paper.addColorStop(0.14, '#fff3a7');
    paper.addColorStop(1, '#ffe986');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 768, 768);
    ctx.fillStyle = '#243653';
    ctx.font = '600 86px Caveat, cursive';
    ctx.textAlign = 'center';
    ctx.fillText('I share a new song', 384, 218, 688);
    ctx.fillText('every day on my', 384, 316, 688);
    ctx.fillText('Telegram channel.', 384, 414, 688);

    // A looping pen stroke ending level with the Music Channel icon.
    ctx.strokeStyle = '#2362a1';
    ctx.lineWidth = 12;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(194, 505);
    ctx.bezierCurveTo(238, 678, 477, 684, 446, 536);
    ctx.bezierCurveTo(422, 435, 264, 578, 697, 620);
    ctx.moveTo(631, 556);
    ctx.lineTo(701, 620);
    ctx.lineTo(618, 667);
    ctx.stroke();
    texture.needsUpdate = true;
  };
  paint();
  loadFace('Caveat').then(paint);

  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  material.userData.keepColor = true;
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.066), material);
  note.name = 'MusicChannelNote';
  // Editor coordinates are world-space, with YXZ rotation.
  note.position.set(34.1, 85.8, -63.2);
  note.rotation.set(-Math.PI / 2, THREE.MathUtils.degToRad(-0.9), 0, "YXZ");
  note.scale.setScalar(100);
  parent.attach(note);
}
