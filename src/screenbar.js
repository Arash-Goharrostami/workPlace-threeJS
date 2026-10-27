import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';

/**
 * A BenQ ScreenBar Halo hooked over the top edge of the main Pro Display XDR. Run
 * `npm run convert BenQ_Screenbar_Halo` to (re-)import the model.
 *
 * Cut for the sketch theme from the 13.7 MB source with
 *
 *     npm run shrink -- benqScreenbar 512 85 --no-textures --prune-attributes \
 *         --only Caps,Hinge,Lamp,Reflector,Sensor,Sheet,Solid,Tube
 *
 * to 62 KB (273 KB before the theme). It is painted flat (`loadScreenbar()`), so none of
 * its maps is shown, and `--only` keeps every part but two: `Wire`, a short moulded
 * cable stub that hung off the bar and ran nowhere, and `LEDs`, the lamp array under the
 * bar — 46 K of its 60 K triangles, which the reflector now stands for. Re-importing the
 * model brings both back, so the flag has to come with it.
 */

export const MODEL_URL = 'models/benqScreenbar.glb';

/**
 * How it was left, in degrees and the scale it was stretched to — set by hand in edit
 * mode and copied out of its readout, the rotation in that readout's own `YXZ` order.
 *
 * The position is not among them: the bar hangs off the display by `OFFSET` below, so
 * moving the monitor carries the lamp with it. Re-dressing it in edit mode means
 * subtracting the display's world position from the readout before pasting it back.
 */
const TRANSFORM = {
  rotation: [0, -0.1, 0],
  scale: [1.108, 1.269, 1.335],
};

/** Where the bar sits relative to the display's own origin, in world centimetres. */
const OFFSET = new THREE.Vector3(0, 58.7, 5.2);

/**
 * The LED array under the bar: hundreds of tiny lamps, which in ink are only speckle.
 * Hidden, and dropped from the file by the shrink above; the reflector stands for them.
 */
const LEDS = 'Leds';

/**
 * Loads the bar in the sketch theme (`STYLE.screenbar`): the tube light grey, its clamp
 * and caps charcoal, the reflector under it warm white, inked; the LEDs left out.
 */
export async function loadScreenbar() {
  const bar = (await loadGLB(MODEL_URL)).scene;
  bar.name = 'BenQ_ScreenBar_Halo';
  bar.traverse((node) => {
    if (node.isMesh) node.castShadow = true;
  });
  sketchObject(bar, STYLE.screenbar, { hide: [LEDS] });
  return bar;
}

/** Loads the bar and hooks it over the display's top edge. */
export async function addScreenbar(parent, display) {
  if (!display) return null;

  const bar = await loadScreenbar();

  // The scale is the world one the readout reports, which is also the local one: the
  // room root carries an offset but no scale of its own.
  bar.scale.fromArray(TRANSFORM.scale);
  bar.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');

  parent.add(bar);
  display.updateMatrixWorld(true);
  const target = display.getWorldPosition(new THREE.Vector3()).add(OFFSET);
  bar.position.copy(parent.worldToLocal(target));
  bar.updateMatrixWorld(true);

  return bar;
}
