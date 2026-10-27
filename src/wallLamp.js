import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { NIGHT } from './sketchOutline.js';
import { currentTheme, onThemeChange } from './theme.js';

/**
 * A bar lamp on the back wall, over the certificates: a metal bar with a light strip
 * along its underside, held out from the wall on an arm, the way a picture light is.
 * Run `npm run convert Wall_lamp` to (re-)import the model.
 *
 * In the model's own axes the bar runs along x, the light strip faces down, and the
 * arm reaches back in -z to its wall plate — so, like the outlet and the frames, it
 * already faces +z the way the back wall's inner face does and needs no turn of its
 * own, only lifting off the model root's transform when it is re-parented.
 */

/**
 * `npm run shrink -- wallLamp --no-textures` took it from 48 KB to 10 KB. It carries
 * no maps; that is all Draco on the geometry.
 */
export const MODEL_URL = 'models/wallLamp.glb';

/**
 * How long the bar is, in centimetres. The source comes in at a scale of its own
 * (its root multiplies by 53,500), so it is fitted to this rather than used as is.
 */
const TARGET_WIDTH = 60;

/** How far above the top of the frames the bar hangs, in cm. */
const ABOVE_FRAMES = 14;

/** The least gap left between the lamp's top and the top of the wall, in cm. */
const CEILING_GAP = 4;

/** The light strip's material, painted in the ScreenBar's warm white. */
const STRIP = 'Emissive';
const WARM = 0xfff1dc;

/** The strip's paint at night, a step brighter, as the ScreenBar's reflector is. */
const LIT_STRIP = 0xfffaf0;

/**
 * The night light's shape on the wall (`NIGHT.picture`): it starts `DROP` cm under the
 * strip — any higher and its brightest part lit the bare wall over the frames rather
 * than the top row — and there it is `TOP` of the strip's length across. It widens by `SPREAD` cm for every cm it falls, and it fades
 * out `BELOW` cm under the frames' bottom edge. `WALL` and `FRONT` are how far behind
 * and in front of the frames' faces it reaches — the wall behind them takes it, the
 * lamp's body, which stands well off the wall, does not.
 */
const PICTURE = { drop: 12, top: 0.95, spread: 0.4, below: 10, wall: 3, front: 2 };

/**
 * Where it hangs, in world centimetres and degrees (`YXZ`, as edit mode's readout
 * prints it). Null centres it over the frames instead — see `mountOnWall()`.
 */
const TRANSFORM = null;

/**
 * Loads the lamp and mounts it on the back wall, centred over the frames. Placed
 * against what the scene actually has — the wall's face, the frames' box — so it
 * follows the composition if that is re-hung. Without the frames (the lab) it sits
 * at the wall's own middle.
 */
export async function addWallLamp(parent, wall, frames) {
  if (!wall) return null;

  const gltf = await loadGLB(MODEL_URL);
  const lamp = gltf.scene;
  lamp.name = 'Wall_lamp';
  const strips = [];
  lamp.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material?.name === STRIP) {
      strips.push(node);
      node.material.color.set(WARM);
      node.material.emissive?.set(0x000000);
    }
  });
  // Drawn in the sketch theme: the metal bar and arm in their own grey, the switch
  // near-black, the strip a warm white — flat and inked.
  sketchObject(lamp, STYLE.own);

  // Parented before measuring: the model root carries an offset of its own, so a box
  // taken while the lamp is still detached would be in the wrong frame.
  parent.add(lamp);
  lamp.position.set(0, 0, 0);
  lamp.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  lamp.updateMatrixWorld(true);

  fitWidth(lamp);
  if (TRANSFORM) {
    // World-space, and the parent carries an offset of its own.
    lamp.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
    lamp.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(TRANSFORM.position)));
    lamp.updateMatrixWorld(true);
  } else {
    mountOnWall(lamp, wall, frames);
  }

  if (frames && strips.length) lightFrames(strips, frames);

  return lamp;
}

/**
 * Makes the lamp the frames' light at night: a wash down the wall from the strip,
 * widening as it falls and soft at its edges, handed to the night pass
 * (`NIGHT.picture` in `sketchOutline.js`) — so it lights the certificates and the wall
 * behind them, and the room stays dark. Of the lamp itself only the strip, where the
 * light comes out, stays lit: it keeps its own light at night as a screen does
 * (`hidesInk`), and the bar and its arm darken with the room. By day the night pass is
 * off, and the light with it.
 */
function lightFrames(strips, frames) {
  const strip = new THREE.Box3();
  for (const mesh of strips) strip.union(new THREE.Box3().setFromObject(mesh));
  const box = new THREE.Box3().setFromObject(frames);

  const picture = NIGHT.picture;
  picture.centre.set((strip.min.x + strip.max.x) / 2, strip.min.y, (strip.min.z + strip.max.z) / 2);
  picture.halfTop = (strip.max.x - strip.min.x) / 2 * PICTURE.top;
  picture.spread = PICTURE.spread;
  picture.drop = PICTURE.drop;
  picture.bottom = box.min.y - PICTURE.below;
  picture.zMin = box.min.z - PICTURE.wall;
  picture.zMax = box.max.z + PICTURE.front;
  picture.on = true;

  // The paint `sketchObject()` gave the strip, brightened and kept lit at night.
  const paints = [...new Set(strips.map((mesh) => mesh.material))];
  const useTheme = (theme) => {
    const night = theme === 'dark';
    for (const paint of paints) paint.color.set(night ? LIT_STRIP : WARM);
    for (const mesh of strips) mesh.userData.hidesInk = night;
  };
  useTheme(currentTheme());
  onThemeChange(useTheme);
}

/** Scales the lamp until the bar spans `TARGET_WIDTH`, keeping its proportions. */
function fitWidth(lamp) {
  const width = new THREE.Box3().setFromObject(lamp).getSize(new THREE.Vector3()).x;
  if (!width) return;

  lamp.scale.multiplyScalar(TARGET_WIDTH / width);
  lamp.updateMatrixWorld(true);
}

/** Sets the arm's wall plate against the wall, the bar over the frames' middle. */
function mountOnWall(lamp, wall, frames) {
  const wallBox = new THREE.Box3().setFromObject(wall);
  const box = new THREE.Box3().setFromObject(lamp);
  const centre = box.getCenter(new THREE.Vector3());
  const height = box.max.y - box.min.y;

  let x = (wallBox.min.x + wallBox.max.x) / 2;
  let bottom = wallBox.max.y - CEILING_GAP - height;
  if (frames) {
    const framesBox = new THREE.Box3().setFromObject(frames);
    x = (framesBox.min.x + framesBox.max.x) / 2;
    bottom = Math.min(framesBox.max.y + ABOVE_FRAMES, bottom);
  }

  const target = new THREE.Vector3(x, bottom, wallBox.max.z);
  const anchor = new THREE.Vector3(centre.x, box.min.y, box.min.z);

  // Both are world-space; the parent carries its own offset, so convert the delta.
  const delta = target.sub(anchor);
  const parent = lamp.parent;
  const origin = parent.worldToLocal(new THREE.Vector3());
  lamp.position.add(parent.worldToLocal(delta).sub(origin));
  lamp.updateMatrixWorld(true);
}
