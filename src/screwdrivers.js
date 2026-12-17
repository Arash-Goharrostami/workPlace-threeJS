import * as THREE from 'three';
import { STYLE } from './sketch.js';
import { loadInstrument } from './instruments.js';
import { forEachFace, paint } from './facePaint.js';

/**
 * A screwdriver set on the desk: its case lying open with four screwdrivers in their
 * slots, and the fifth taken out and laid beside it — a prop of its own
 * (`Screwdriver_loose`), to be swapped for another model later.
 *
 * The source is a Sketchfab GLB (`tmp/3DObjects/Screwdrivers-…`), copied to
 * `public/models/screwdrivers.glb` and run through `npm run shrink screwdrivers`:
 * 1.20 MB → 69 KB. It came without its maps — nine meshes, all named `defaultMaterial`,
 * on one white material — so its pieces are told apart by their bounds, and in the
 * Paralives look painted per face (`paintScrewdrivers`). Loaded, sized and stood like
 * the bench instruments (`loadInstrument`).
 */
export const MODEL_URL = 'models/screwdrivers.glb';

/**
 * The case, as `instruments.js` takes it: `size` is its longer horizontal extent — the
 * open case is 2.0 source units across, a screwdriver 1.566, and a screwdriver is 18 cm.
 */
export const CASE = {
  name: 'Screwdriver_case',
  url: MODEL_URL,
  style: STYLE.screwdrivers,
  paint: paintScrewdrivers,
  size: 23,
  position: [97.9, 85.5, -50.9],
  rotation: [0, 5.9, 0],
  scale: 0.707,
};

/**
 * Where each lies: the middle of its underside, in world centimetres and `YXZ` degrees,
 * and the editor's scale on top of the fit. Set by hand in edit mode and copied out of
 * its readout.
 */
const LOOSE = { position: [103.1, 85.5, -20.3], rotation: [0, 96.9, 0], scale: 0.713 };

const COLOURS = { case: 0x3b4250, clip: 0x1e1f22, handle: 0x2e3034, steel: 0xb9bec4 };

/** A face further than this from a screwdriver's axis is its handle (source units). */
const HANDLE_RADIUS = 0.03;

/** The pieces, by their source bounds: the case's halves span its width, the clips are thin bars. */
const kindOf = (box) => {
  const size = box.getSize(new THREE.Vector3());
  if (size.x > 1.9) return 'case';
  if (size.x < 0.2) return 'clip';
  return 'screwdriver';
};
const boxOf = (mesh) => {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox.clone();
};

/** Paints every piece: they share one material, which `paint()` switches to vertex colours. */
export function paintScrewdrivers(model) {
  const meshes = [];
  model.traverse((node) => { if (node.isMesh) meshes.push(node); });
  for (const mesh of meshes) {
    const box = boxOf(mesh);
    const kind = kindOf(box);
    if (kind !== 'screwdriver') {
      paint(mesh, () => COLOURS[kind]);
      continue;
    }
    // Lying along x: the axis is the box's centre line, and the handle is the thick part.
    const centre = box.getCenter(new THREE.Vector3());
    paint(mesh, (c) => (Math.hypot(c.y - centre.y, c.z - centre.z) > HANDLE_RADIUS ? COLOURS.handle : COLOURS.steel));
  }
}

/** Stands the case where it was left and lays its outermost screwdriver beside it. */
export async function addScrewdrivers(parent) {
  const box = await loadInstrument(parent, CASE);
  box.rotation.set(...CASE.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  box.scale.setScalar(CASE.scale);
  box.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(CASE.position)));
  box.updateMatrixWorld(true);

  const model = box.children[0];
  let loose = null;
  let far = -Infinity;
  model.traverse((node) => {
    if (!node.isMesh) return;
    const b = boxOf(node);
    if (kindOf(b) === 'screwdriver' && b.max.z > far) [loose, far] = [node, b.max.z];
  });
  if (!loose) return box;

  // Out of its slot into a group whose origin is the middle of its underside, at the
  // case's scale (the source's nodes carry no transforms of their own).
  const group = new THREE.Group();
  group.name = 'Screwdriver_loose';
  const b = boxOf(loose);
  const scale = model.scale.x;
  loose.removeFromParent();
  loose.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).multiplyScalar(scale);
  loose.scale.setScalar(scale);
  group.add(loose);
  group.rotation.set(...LOOSE.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  group.scale.setScalar(LOOSE.scale);
  group.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(LOOSE.position)));
  parent.add(group);
  group.updateMatrixWorld(true);
  return box;
}
