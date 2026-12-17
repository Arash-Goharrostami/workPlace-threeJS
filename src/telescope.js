import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { piecesOf, paint } from './facePaint.js';

/**
 * A 70 mm refractor on its tripod, standing in the room's free corner by the window with
 * its objective turned toward the glass.
 *
 * The source is a Sketchfab download (`tmp/3DObjects/Telescope_Saxon-…`, "Telescope
 * Saxon"), already a GLB, copied to `public/models/telescope.glb` and brought down with
 * `npm run shrink telescope 1024 80 0.7`: 2.72 MB → 82 KB, 50k → 25k triangles (the
 * pieces `piecesOf()` finds, the three legs among them, survive it). It came without its maps — one grey
 * material for the whole instrument and a black one for the glass — so in the Paralives
 * look it is painted per piece instead (`paintTelescope()`), in the source's own colours:
 * a black tube and finder, a dark metal mount, silver aluminium legs on black feet, and a
 * chrome eyepiece.
 *
 * The source is y-up, in arbitrary units: the feet's rubber tips at y −351.9, the tube along x with the
 * objective at −x and the eyepiece at +x.
 */
export const MODEL_URL = 'models/telescope.glb';

/**
 * Floor to the top of the tube with the legs as the source has them, in cm: what sets the
 * instrument's size. Its legs are then drawn out (`LEGS`), which stands it taller. 115
 * scaled ×0.809 in edit mode: about 126 cm tall with the legs out.
 */
const HEIGHT = 93;

/**
 * The tripod's legs drawn out by `extension` of their length, as Arash asked, the way a
 * telescoping leg is: each lower section slides out along its own leg below `joint` (y in
 * the source's units, under the spreader's arms at −229), with its foot, so the head, the
 * spreader and the upper sections stay as they are. +60 % stands it about a third taller
 * and spreads the feet about 15 cm further out.
 */
const LEGS = { extension: 0.6, joint: -240 };

/** The point it stands on, in the source's units, across the floor: under the mount's axis. */
const PIVOT_XZ = [-11, 0];

/** The source's two materials, by the names their copies take. */
const PARTS = { '01 - Default': 'Body', '02 - Default': 'Lenses' };

/**
 * Where its pivot stands, in world centimetres and degrees (`YXZ`, as edit mode's readout
 * prints it): the front-right corner by the window, its feet about 38 cm round the pivot.
 * Set by hand in edit mode and copied out of its readout.
 */
const TRANSFORM = {
  position: [125.3, 5.3, 99.6],
  rotation: [0, -133.6, 0],
};

const COLOURS = {
  tube: 0x202126,
  mount: 0x3a3c41,
  leg: 0xb9bdc2,
  foot: 0x1c1d20,
  bracket: 0x2b2c30,
  bolt: 0xa9adb3,
  chrome: 0xcdd1d5,
};

/** Loads the telescope at `HEIGHT`, its pivot at its origin. The lab shows it as it is. */
export async function loadTelescope(parent) {
  const gltf = await loadGLB(MODEL_URL);
  const telescope = gltf.scene;
  telescope.name = 'Telescope';

  let body = null;
  telescope.traverse((mesh) => {
    const name = mesh.isMesh && PARTS[mesh.material.name];
    if (!name) return;
    mesh.material = Object.assign(mesh.material.clone(), { name });
    if (name === 'Body') body = mesh;
  });
  // Sized as the source stands, before its legs are drawn out.
  const box = new THREE.Box3().setFromObject(telescope);
  const scale = HEIGHT / (box.max.y - box.min.y);
  if (body) extendLegs(body.geometry);
  sketchObject(telescope, STYLE.telescope);
  if (body) paintTelescope(body);
  telescope.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    // The tube's long sides shadowed themselves in streaks (acne), as the sticky notes did.
    node.receiveShadow = false;
  });

  const ground = new THREE.Box3().setFromObject(telescope).min.y;
  const pivot = new THREE.Vector3(PIVOT_XZ[0], ground, PIVOT_XZ[1]);
  for (const child of telescope.children) child.position.sub(pivot);
  telescope.scale.setScalar(scale);
  parent.add(telescope);
  telescope.updateMatrixWorld(true);
  return telescope;
}

/** Loads the telescope and stands it in its corner. */
export async function addTelescope(parent) {
  const telescope = await loadTelescope(parent);
  telescope.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  // The placement is world-space but `parent` carries an offset of its own, so it has to
  // be converted into its local space.
  telescope.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(TRANSFORM.position)));
  telescope.updateMatrixWorld(true);
  return telescope;
}

/**
 * Draws the legs out (`LEGS`). A leg is a piece reaching from the head (above y 0) to the
 * floor; its direction runs from the middle of its top to the middle of its bottom. Every
 * leg vertex below the joint moves along that direction by `extension` of the leg's length,
 * and so does every piece wholly below the joint (the feet and their bolts), with the leg
 * whose bottom is nearest. Faces across the joint stretch: that is the drawn-out section.
 */
function extendLegs(geometry) {
  const pos = geometry.attributes.position;
  const pieces = piecesOf(geometry);
  const bounds = new Map();
  const v = new THREE.Vector3();
  pieces.vertex.forEach((piece, i) => {
    v.fromBufferAttribute(pos, i);
    if (!bounds.has(piece)) bounds.set(piece, new THREE.Box3());
    bounds.get(piece).expandByPoint(v);
  });

  const legs = new Map();
  for (const [piece, box] of bounds) {
    if (box.max.y > 0 && box.min.y < -290) legs.set(piece, { top: new THREE.Vector3(), bottom: new THREE.Vector3(), nTop: 0, nBottom: 0 });
  }
  pieces.vertex.forEach((piece, i) => {
    const leg = legs.get(piece);
    if (!leg) return;
    v.fromBufferAttribute(pos, i);
    const box = bounds.get(piece);
    if (v.y > box.max.y - 5) { leg.top.add(v); leg.nTop++; }
    if (v.y < box.min.y + 5) { leg.bottom.add(v); leg.nBottom++; }
  });
  for (const leg of legs.values()) {
    leg.top.divideScalar(leg.nTop);
    leg.bottom.divideScalar(leg.nBottom);
    leg.delta = leg.bottom.clone().sub(leg.top).multiplyScalar(LEGS.extension);
  }
  if (legs.size !== 3) console.warn(`[telescope] found ${legs.size} legs, not 3`);

  // Each piece below the joint follows the leg whose bottom is nearest across the floor.
  const centre = new THREE.Vector3();
  const follows = new Map();
  for (const [piece, box] of bounds) {
    if (legs.has(piece) || box.max.y >= LEGS.joint) continue;
    box.getCenter(centre);
    let best = null;
    let nearest = Infinity;
    for (const leg of legs.values()) {
      const d = Math.hypot(leg.bottom.x - centre.x, leg.bottom.z - centre.z);
      if (d < nearest) [best, nearest] = [leg, d];
    }
    if (best) follows.set(piece, best);
  }

  pieces.vertex.forEach((piece, i) => {
    const leg = legs.get(piece);
    const moved = leg ? (pos.getY(i) < LEGS.joint ? leg : null) : follows.get(piece);
    if (!moved) return;
    pos.setXYZ(i, pos.getX(i) + moved.delta.x, pos.getY(i) + moved.delta.y, pos.getZ(i) + moved.delta.z);
  });
  pos.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/**
 * Paints the instrument piece by piece, each piece a connected part of the mesh judged by
 * its bounds in the source's units, the low ones measured off the floor (`ground`) since
 * the legs were drawn out: the rubber feet at the bottom, the three legs below
 * the head, the brackets that spread them, the small bolts and knobs anywhere, the mount
 * head, the eyepiece's chrome barrel at the far end, and the tube, finder and rings.
 */
function paintTelescope(mesh) {
  const geometry = mesh.geometry;
  const pieces = piecesOf(geometry);
  const pos = geometry.attributes.position;
  const bounds = new Map();
  const v = new THREE.Vector3();
  pieces.vertex.forEach((piece, i) => {
    v.fromBufferAttribute(pos, i);
    if (!bounds.has(piece)) bounds.set(piece, new THREE.Box3());
    bounds.get(piece).expandByPoint(v);
  });
  const size = new THREE.Vector3();
  const ground = new THREE.Box3().setFromBufferAttribute(pos).min.y;
  paint(mesh, (c, n, face) => {
    const box = bounds.get(pieces.face[face]);
    box.getSize(size);
    if (box.max.y < ground + 60) return COLOURS.foot;
    if (box.min.y < ground + 62 && box.max.y < 25) return COLOURS.leg;
    if (box.max.y < -200) return COLOURS.bracket;
    if (Math.max(size.x, size.y, size.z) < 16) return COLOURS.bolt;
    if (box.min.x > 238 && c.x > 262) return COLOURS.chrome;
    if (box.max.y < 80 && box.min.y > -30) return COLOURS.mount;
    return COLOURS.tube;
  });
}
