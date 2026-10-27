import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';

/**
 * A pair of AirPods Max lying on the desk, in Space Grey. Run
 * `npm run convert AirPods_Max` to (re-)import the model.
 *
 * Cut for the sketch theme from the 5.03 MB source with
 *
 *     npm run shrink -- airPodsMax 256 85 0.4 --coarse --no-textures \
 *       --keep-textures Bake --keep-slots baseColorTexture --prune-attributes
 *
 * to 75 KB (295 KB before the theme, when its three maps were lit and every one of the
 * 46,640 triangles kept). Painted flat (`loadAirPodsMax()`), only the bake's colours are
 * read, so its normal and roughness maps go and the colour map is 256²; the mesh takes
 * 0.4 — at 0.2 the headband crumpled into facets.
 *
 * It is exported about 1.6× life size, so it is fitted to a real pair's width, and baked
 * as the Space Grey pair, which is the one shown: in the sketch theme the bake is only
 * read, for which flat tone each part takes (`loadAirPodsMax()`).
 */

export const MODEL_URL = 'models/airPodsMax.glb';

/** A real pair, ear cup to ear cup. What the import is scaled to fit. */
const REAL_WIDTH = 16.84;

/**
 * Where the pair ended up, in world centimetres and degrees — set by hand in edit mode
 * and copied out of its readout, the rotation in that readout's own `YXZ` order. Absolute,
 * like the room's other dressed props: move the desk and it stays where it is, and
 * re-dressing it in edit mode is how it follows.
 *
 * The scale is not written down — `fitWidth()` derives it from the model's own measured
 * width, which is where the readout's ×0.625 comes from in the first place.
 */
const TRANSFORM = {
  position: [-3.9, 89.3, -90.8],
  rotation: [-82.4, -103, 176.7],
};

/** The one material, whose bake every part's paint is read off. */
const BAKE = 'Bake';

/**
 * Loads the pair in the sketch theme: Space Grey, each part painted the flat tone its
 * patch of the bake is nearest to (`STYLE.airpods`), inked.
 */
export async function loadAirPodsMax() {
  const headphones = (await loadGLB(MODEL_URL)).scene;
  headphones.name = 'AirPods_Max';
  headphones.traverse((node) => {
    if (node.isMesh) node.castShadow = true;
  });
  sketchObject(headphones, STYLE.airpods, { byMap: { [BAKE]: { palette: STYLE.airpods.palette } } });
  return headphones;
}

/** Loads the pair and sets it where it was left. */
export async function addAirPodsMax(parent) {
  const headphones = await loadAirPodsMax();

  // Parented before measuring: the root carries an offset of its own, so a box taken
  // while the pair is still detached would be in the wrong frame.
  parent.add(headphones);
  headphones.position.set(0, 0, 0);
  headphones.rotation.set(0, 0, 0);
  headphones.scale.setScalar(1);
  headphones.updateMatrixWorld(true);

  fitWidth(headphones, REAL_WIDTH);

  headphones.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  // The placement is world-space but `parent` carries an offset of its own, so it has to
  // be converted into its local space.
  headphones.position.copy(
    parent.worldToLocal(new THREE.Vector3().fromArray(TRANSFORM.position))
  );
  headphones.updateMatrixWorld(true);

  return headphones;
}

/** Scales the loaded root so it measures `width` across, whatever the exporter left. */
function fitWidth(object, width) {
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  const widest = Math.max(size.x, size.z);
  if (widest > 1e-6) object.scale.setScalar(width / widest);
  object.updateMatrixWorld(true);
}
