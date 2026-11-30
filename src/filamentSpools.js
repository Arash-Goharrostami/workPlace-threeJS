import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { currentLook } from './look.js';

/**
 * The stack of three filament rolls standing on the floor in front of the desk.
 *
 * It arrives inside `3D_Printer.usdz` as one node of the printer's own scene, and is cut
 * out of it into a model of its own:
 *
 *     cp tmp/originals/printer3d.orig.glb public/models/filamentSpools.glb
 *     npm run shrink -- filamentSpools 256 85 --only Filament_Spool_Stack --no-textures \
 *       --keep-textures _D_Printer --keep-slots baseColorTexture --prune-attributes
 *
 * 6.32 MB to about 20 KB (132 KB before the sketch theme). Painted flat like the
 * printer, the atlas is only read for its tones, so only its colour map stays, at the
 * printer's 256². Two files rather than one so the rolls are a prop in their own
 * right — a direct child of the room, which is what makes edit mode pick them on their
 * own and move them without dragging the printer along. `printer.js` cuts the same
 * original the other way and documents its half.
 *
 * The stack shares the printer's material, so it carries its own copy of that atlas.
 * Reverting is `mv tmp/originals/printer3d.orig.glb` — the two models come
 * from that one file, so it is the backup for both.
 *
 * Like the printer, the source is authored in centimetres, Y-up and standing on y = 0,
 * so it only needs seating.
 */

export const MODEL_URL = 'models/filamentSpools.glb';

/** The one material, the printer's atlas, whose tones every part is painted from. */
const MATERIAL = '_D_Printer';

/**
 * Where the stack stands, in world centimetres — set by hand in edit mode and copied out
 * of its readout. The rolls came off the desk and onto the tiles in front of it: the free
 * arm was never wide enough for the machine and the stack both, and on the floor they
 * read as the spare filament they are rather than as clutter beside the printer.
 *
 * Absolute, like the room's other hand-placed props: move the printer or the desk and the
 * rolls stay put. Re-dressing them in edit mode and pasting the numbers back here is the
 * way to follow them. The model's origin sits at the base of the stack, so the y is the
 * floor it stands on.
 */
const TRANSFORM = {
  position: [116.5, 12.9, -48.3],
  rotation: [0, 0, 0],
};

/** Loads the rolls and stands them where they were left on the floor. */
export async function addFilamentSpools(parent) {
  const gltf = await loadGLB(MODEL_URL);

  const spools = gltf.scene;
  spools.name = 'Filament_spools';
  spools.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  // Drawn as the printer is: its atlas only read, for which flat tone of the printer's
  // palette each triangle takes, with the odd grey spot of grime on the cardboard
  // flanges — which would read as the frame's white — given its neighbours' tone. The atlas glows (an emissive map), so the sketch must
  // not take the rolls for a screen and leave them out.
  // The tones by look, as the printer picks them: the Paralives look's terracotta
  // filament on honey cardboard.
  const { palette } = currentLook() === 'sketch' ? STYLE.printer : STYLE.printer.paralives;
  sketchObject(spools, STYLE.printer, {
    byMap: { [MATERIAL]: { palette, despeckle: 2 } },
    keepScreen: false,
  });

  parent.add(spools);

  // The transform is world-space and the parent carries an offset of its own.
  spools.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  spools.position.copy(
    parent.worldToLocal(new THREE.Vector3().fromArray(TRANSFORM.position))
  );
  spools.updateMatrixWorld(true);

  return spools;
}
