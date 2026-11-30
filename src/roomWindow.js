import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';

/**
 * The window in the Paralives look, built in place of the room model's: the source's is
 * one sheet of glass the full height of the wall, 208 × 256 cm, with a thin grey frame,
 * which read as a pane stuck on the wall rather than a window. This one follows the
 * room's sketch (`tmp/sketch/workplace-a4.png`): an outer frame, a transom band across
 * the top, and below it two tall sashes either side of a mullion, the right one set back
 * behind the left as a sliding pair, each with a handle at the meeting stile.
 *
 * It is sized from the source frame's own bounds, so it fills the same opening and
 * everything measured off the window (the blind, the sun's side) is unchanged; the
 * source's frame and glass stay in the model, hidden (`SOURCE`). The panes are drawn by
 * `paneMaterial()` (`roomSketch.js`), the same sky and glints the old pane had.
 *
 * Built in world centimetres along the wall's own axes — `u` across the opening (world
 * z), `v` up, `w` into the wall from the room (world x; the room is the wall's low-x
 * side) — and then hung under `window` with its offset undone.
 */

/** The source's frame parts and its pane, hidden once the new window stands in for them. */
const SOURCE = ['group1', 'pCube1', 'pCube2', 'pCube3', 'pCube4', 'pCube5', 'pCube10'];

/** The source's outer frame, whose bounds are the opening this window fills. */
const OUTER = ['pCube2', 'pCube3', 'pCube4', 'pCube5'];

/**
 * In cm. `frame`: the outer frame's and the mullion's face width and depth; `transom`:
 * the bar's centre below the head; `sash`: each sash's face width and depth, and how far
 * the right sash sits behind the left and how far the left stands off the frame's room
 * face; `handle`: its height off the sill, and the rose's and the lever's depth, height
 * and width.
 */
const SIZE = {
  frame: { face: 6, depth: 7 },
  transom: 50,
  sash: { face: 4.5, depth: 3.5, setBack: 2.4, inset: 0.8 },
  handle: { height: 105, rose: [0.8, 6, 2.6], lever: [1.4, 12, 1.2] },
};

/**
 * Builds the window under `win` and hides the source's. `paneMaterial(width, height)`
 * gives each pane its glass. Returns the new group, or null if the source frame is not
 * where it is expected.
 */
export function buildWindow(win, paneMaterial) {
  const outerParts = OUTER.map((name) => win.getObjectByName(name)).filter(Boolean);
  if (!outerParts.length) return null;
  win.updateMatrixWorld(true);
  const outer = new THREE.Box3();
  for (const part of outerParts) outer.union(new THREE.Box3().setFromObject(part));

  const { frame, sash, handle } = SIZE;
  const u0 = outer.min.z;
  const u1 = outer.max.z;
  const v0 = outer.min.y;
  const v1 = outer.max.y;
  const w0 = outer.min.x;
  const uMid = (u0 + u1) / 2;
  const vTransom = v1 - SIZE.transom;

  const group = new THREE.Group();
  group.name = 'Window_new';
  const frameMat = new THREE.MeshStandardMaterial({ name: 'Window_frame' });
  const handleMat = new THREE.MeshStandardMaterial({ name: 'Window_handle' });

  // A box from (u, v, w) min to max, in the wall's axes.
  const box = (name, material, [ua, ub], [va, vb], [wa, wb]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wb - wa, vb - va, ub - ua), material);
    mesh.name = name;
    mesh.position.set((wa + wb) / 2, (va + vb) / 2, (ua + ub) / 2);
    group.add(mesh);
    return mesh;
  };
  const frameDepth = [w0, w0 + frame.depth];

  // The outer frame, the transom and the mullion under it.
  box('Window_jamb_left', frameMat, [u0, u0 + frame.face], [v0, v1], frameDepth);
  box('Window_jamb_right', frameMat, [u1 - frame.face, u1], [v0, v1], frameDepth);
  box('Window_head', frameMat, [u0, u1], [v1 - frame.face, v1], frameDepth);
  box('Window_sill', frameMat, [u0, u1], [v0, v0 + frame.face], frameDepth);
  box('Window_transom', frameMat, [u0, u1], [vTransom - frame.face / 2, vTransom + frame.face / 2], frameDepth);
  box('Window_mullion', frameMat, [uMid - frame.face / 2, uMid + frame.face / 2], [v0, vTransom], frameDepth);

  // The panes go in after the frame is styled, so `sketchObject()` leaves them alone.
  const panes = [];
  const pane = (name, [ua, ub], [va, vb], w) => panes.push({ name, u: [ua, ub], v: [va, vb], w });

  // The transom's glass, in the middle of the frame's depth.
  pane('Window_pane_transom', [u0 + frame.face, u1 - frame.face], [vTransom + frame.face / 2, v1 - frame.face], w0 + frame.depth / 2);

  // The two sashes: each fills its half of the opening below the transom, the left one
  // at the room's side of the frame, the right one set back behind it.
  const sashV = [v0 + frame.face, vTransom - frame.face / 2];
  const sashes = [
    { side: 'left', u: [u0 + frame.face, uMid - frame.face / 2], w: w0 + sash.inset, meet: 1 },
    { side: 'right', u: [uMid + frame.face / 2, u1 - frame.face], w: w0 + sash.inset + sash.setBack, meet: 0 },
  ];
  for (const { side, u: [ua, ub], w, meet } of sashes) {
    const depth = [w, w + sash.depth];
    const [va, vb] = sashV;
    box(`Window_sash_${side}_left`, frameMat, [ua, ua + sash.face], sashV, depth);
    box(`Window_sash_${side}_right`, frameMat, [ub - sash.face, ub], sashV, depth);
    box(`Window_sash_${side}_top`, frameMat, [ua, ub], [vb - sash.face, vb], depth);
    box(`Window_sash_${side}_bottom`, frameMat, [ua, ub], [va, va + sash.face], depth);
    pane(`Window_pane_${side}`, [ua + sash.face, ub - sash.face], [va + sash.face, vb - sash.face], w + sash.depth / 2);

    // The handle on the meeting stile, the one beside the mullion: a rose on the
    // sash's room face and a lever hanging from it.
    const stile = meet ? ub - sash.face / 2 : ua + sash.face / 2;
    const hv = v0 + handle.height;
    const [rw, rh, rd] = handle.rose;
    const [lw, lh, ld] = handle.lever;
    box(`Window_handle_${side}_rose`, handleMat, [stile - rd / 2, stile + rd / 2], [hv - rh / 2, hv + rh / 2], [w - rw, w]);
    box(`Window_handle_${side}_lever`, handleMat, [stile - ld / 2, stile + ld / 2], [hv - lh + rh / 2, hv + rh / 2], [w - rw - lw, w - rw]);
  }

  // Hung under the window, its offset undone, so the boxes keep their world places.
  win.add(group);
  group.applyMatrix4(win.matrixWorld.clone().invert());
  group.updateMatrixWorld(true);
  sketchObject(group, STYLE.roomWindow);

  const local = new THREE.Group();
  local.name = 'Window_panes';
  for (const { name, u: [ua, ub], v: [va, vb], w } of panes) {
    const width = ub - ua;
    const height = vb - va;
    // A plane faces +z; a quarter turn about y lays it across the opening, its u along
    // world z as `dressPane()` maps the old pane.
    const geometry = new THREE.PlaneGeometry(width, height).rotateY(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, paneMaterial(width, height));
    mesh.name = name;
    mesh.position.set(w, (va + vb) / 2, (ua + ub) / 2);
    mesh.castShadow = false;
    mesh.userData.styled = true;
    local.add(mesh);
  }
  group.add(local);

  for (const name of SOURCE) {
    const part = win.getObjectByName(name);
    if (part) part.visible = false;
  }
  return group;
}
