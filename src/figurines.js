import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';

/**
 * Two Hollow Knight figurines standing on the desk: the Knight and Hornet. Run
 * `npm run convert Hornet Holow_Knight` to (re-)import them — the second source spells
 * its own name wrong, and `scripts/model-names.txt` maps it to `hollowKnight`.
 *
 * Both are Sketchfab models exported at about 3 m tall, so each is measured and scaled
 * to a figurine's height rather than trusted.
 *
 *     npm run shrink -- hollowKnight 512 85 --coarse --no-textures \
 *       --keep-textures hollow_mat --keep-slots baseColorTexture   698 KB → 89 KB (22 k triangles)
 *     npm run shrink -- hornet 512 85 0.35 --coarse        5.01 MB → 170 KB
 *
 * Hornet arrived at 263 k triangles — a needle and a cloak do not need that on a 14 cm
 * figure — and was simplified to 41 k. That is the one lossy step in here; if her
 * silhouette ever looks chewed, re-run without the ratio (670 KB) and look again.
 * `--coarse` (12-bit Draco positions, a hundredth of a millimetre on a figurine) is
 * worth about a sixth of each file; note it has to go through npm's `--` or npm eats
 * it. Neither model's maps carry alpha, so the JPEG re-encode was safe.
 *
 * Hornet is drawn in the sketch theme (`STYLE.hornet`): her cloak a flat red — the
 * maroon bake it wore is gone from the file — and her mask white with its two eyes, the
 * one map she keeps (`Material_007`), read pixel by pixel so the eyes stay sharp.
 * Re-cut for it with
 *
 *     npm run shrink -- hornet 512 85 0.35 --coarse --no-textures \
 *       --keep-textures Material_007 --keep-slots baseColorTexture
 *     cp public/models/hornet.glb tmp/originals/hornet.base.orig.glb
 *     npm run shrink:hornet-base -- 0.7 --bare
 *
 * Hornet's plinth is edited, not as shipped: Sketchfab stands her on a disc a good
 * twice her width, dressed with thread spools and needles. `npm run shrink:hornet-base
 * -- 0.7 --bare` is what she stands on now: the discs scaled in about their centre and
 * the dressing deleted, leaving her, her needle planted beside her and the bare discs —
 * 170 KB to 63 KB. Her own meshes and her height are never touched. It works from
 * `tmp/originals/hornet.base.orig.glb`, so a new factor does not compound, and moving
 * that file back is the undo; without `--bare` the dressing slides inward instead.
 *
 * One table drives both, so a third figure is one more line.
 */

/**
 * The figures, in world centimetres and degrees — set by hand in edit mode and copied
 * out of its readout, the rotation in that readout's own `YXZ` order. `height` is how
 * tall the figure stands; `position` is the point on the desk it stands on, since each
 * root is recentred on the middle of its underside. Absolute, like the room's other
 * dressed props: move the desk and they stay where they are, and re-dressing them in
 * edit mode is how they follow. (The Knight's readout said ×0.727 on a 12 cm fit —
 * that is folded into its `height`.)
 *
 * `sketch` is how the figure is drawn in the sketch theme: `sketchObject()` with that
 * style and those options.
 */
export const FIGURES = [
  {
    name: 'Hollow_Knight', url: 'models/hollowKnight.glb', height: 8.7, position: [0.2, 100.4, -107.9], rotation: [0, -18.9, 0],
    // Drawn as Hornet is, his atlas — mask, eyes, cloak and nail — read pixel by pixel.
    sketch: {
      style: STYLE.knight,
      options: { byMap: { hollow_mat: { texel: true, palette: STYLE.knight.palette } } },
    },
  },
  {
    // Moved off the desk's far corner to stand beside the Knight once her plinth was
    // shrunk; the readout's ×1.029 is folded into `height`.
    name: 'Hornet', url: 'models/hornet.glb', height: 14.4, position: [-7.3, 100.0, -111.3], rotation: [0, 17.7, 0],
    // Drawn in the sketch theme: flat paint and ink, her mask's eyes read off its map.
    // `inkFull`: her cloak, legs and needle are far more detail than the room's simple
    // props, so from the desk view she takes a finer pen and drops her inside lines,
    // and only from about twice as close is she drawn with the full line.
    // `creasesOnly`: her cloak is rippled and simplified, and traced every ripple in ink.
    sketch: {
      style: STYLE.hornet,
      options: { byMap: { Material_007: { texel: true, threshold: 0.5, light: STYLE.hornet.mask } }, inkFull: 140, creasesOnly: true },
    },
  },
];

/** Loads both figures and stands each where it was left. One failing does not drop the other. */
export async function addFigurines(parent) {
  const placed = [];
  for (const spec of FIGURES) {
    try {
      placed.push(await addFigure(parent, spec));
    } catch (error) {
      console.warn(`[figurines] ${spec.name} failed to load:`, error);
    }
  }
  return placed;
}

async function addFigure(parent, spec) {
  const gltf = await loadGLB(spec.url);
  const figure = gltf.scene;
  figure.name = spec.name;

  figure.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  sketchObject(figure, spec.sketch.style, spec.sketch.options);

  // Parented before measuring: the root carries an offset of its own, so a box taken
  // while the figure is still detached would be in the wrong frame.
  parent.add(figure);
  figure.position.set(0, 0, 0);
  figure.rotation.set(0, 0, 0);
  figure.scale.setScalar(1);
  figure.updateMatrixWorld(true);

  fitHeight(figure, spec.height);

  // Recentre on the middle of the underside, so `position` is the point it stands on.
  // The root is the loaded scene, so it is its children that shift — by the foot point
  // taken in the root's own frame.
  const box = new THREE.Box3().setFromObject(figure);
  const centre = box.getCenter(new THREE.Vector3());
  const foot = figure.worldToLocal(new THREE.Vector3(centre.x, box.min.y, centre.z));
  for (const child of figure.children) child.position.sub(foot);

  figure.rotation.set(...spec.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  // The placement is world-space but `parent` carries an offset of its own, so it has to
  // be converted into its local space.
  figure.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(spec.position)));
  figure.updateMatrixWorld(true);

  return figure;
}

/** Scales the loaded root so it stands `height` tall, whatever the exporter left. */
function fitHeight(object, height) {
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  if (size.y > 1e-6) object.scale.setScalar(height / size.y);
  object.updateMatrixWorld(true);
}
