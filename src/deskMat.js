import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';
import { recipe } from './materialRecipes.js';
import { BASE } from './palette.js';

/**
 * The felt desk mat the keyboard sits on, ported from WorkDesk3D's
 * js/objects/desk-mat.js — 90 x 30 cm and 3 mm thick, in charcoal.
 *
 * A rounded slab, painted flat and inked in the sketch theme (`buildFeltMat()`).
 *
 * The source is authored in metres. This scene runs in centimetres, so the build is
 * left exactly as written and the finished group is scaled by SCALE; rewriting the
 * constants, UV maths and texture repeats into centimetres would only invite drift.
 */

const MAT_WIDTH = 0.90; // across the desk
const MAT_DEPTH = 0.30; // front to back
export const MAT_H = 0.003; // what a felt pad actually is

const CORNER_R = 0.012;

/** Metres (the port's units) to this scene's centimetres. */
const SCALE = 100;

/** Gap left between the mat's front edge and the tray's, in scene units. */
const FRONT_GAP = 4;

/** Nudges across and along the tray, in scene units. */
const OFFSET = new THREE.Vector2(0, 0);

/** Only faces this flat count as the tray's surface. */
const HORIZONTAL = 0.9;

/** Height bin used when hunting for the tray, in scene units. */
const TRAY_BIN = 1;

/** How far below the desktop to look for it. */
const TRAY_SEARCH_DEPTH = 30;

/**
 * ...and how far below it the tray must at least be. Without this the search finds
 * the frame right under the desktop, which is flat and upward-facing but has no
 * clearance to put anything on.
 */
const TRAY_MIN_CLEARANCE = 10;

/** Lays the mat on the desk's keyboard tray, centred on it. */
export function addDeskMat(parent, desk) {
  if (!desk) return null;

  const tray = findKeyboardTray(desk);
  if (!tray) return null;

  const mat = buildFeltMat(MAT_WIDTH, MAT_DEPTH);
  mat.name = 'Desk_mat';
  mat.scale.setScalar(SCALE);

  // Parented before measuring: the model root carries an offset, so a box taken
  // while the mat is still detached would be in the wrong frame.
  parent.add(mat);
  mat.position.set(0, 0, 0);
  mat.updateMatrixWorld(true);

  // Centred across the tray, but anchored by its *front* edge so it sits up near
  // the tray's lip — where hands reach it — rather than centred and out of reach.
  const box = new THREE.Box3().setFromObject(mat);
  const centre = tray.box.getCenter(new THREE.Vector3());
  const target = new THREE.Vector3(
    centre.x + OFFSET.x,
    tray.topY,
    tray.box.max.z - FRONT_GAP + OFFSET.y
  );
  const anchor = new THREE.Vector3(
    box.getCenter(new THREE.Vector3()).x,
    box.min.y,
    box.max.z
  );

  // Both are world-space; the parent carries its own offset, so convert the delta.
  const delta = target.sub(anchor);
  const origin = parent.worldToLocal(new THREE.Vector3());
  mat.position.copy(parent.worldToLocal(delta).sub(origin));
  mat.updateMatrixWorld(true);

  return mat;
}

/**
 * The tray is the largest flat, upward-facing surface in the space below the
 * desktop — found by binning those faces by height and taking the biggest cluster,
 * rather than hard-coding a level that a different desk model would not share.
 */
function findKeyboardTray(desk) {
  desk.updateMatrixWorld(true);

  const deskTop = new THREE.Box3().setFromObject(desk).max.y;
  const clusters = new Map();

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const normal = new THREE.Vector3();

  desk.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.attributes.position;
    const index = node.geometry.getIndex();
    const count = index ? index.count : position.count;
    const at = (i) => (index ? index.getX(i) : i);

    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(position, at(i)).applyMatrix4(node.matrixWorld);
      b.fromBufferAttribute(position, at(i + 1)).applyMatrix4(node.matrixWorld);
      c.fromBufferAttribute(position, at(i + 2)).applyMatrix4(node.matrixWorld);

      const y = (a.y + b.y + c.y) / 3;
      if (y > deskTop - TRAY_MIN_CLEARANCE || y < deskTop - TRAY_SEARCH_DEPTH) continue;

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      normal.crossVectors(ab, ac);
      const area = normal.length() / 2;
      if (area < 1e-6 || normal.y / (area * 2) < HORIZONTAL) continue;

      const key = Math.round(y / TRAY_BIN);
      const cluster = clusters.get(key) ?? { area: 0, box: new THREE.Box3(), y };
      cluster.area += area;
      cluster.box.expandByPoint(a);
      cluster.box.expandByPoint(b);
      cluster.box.expandByPoint(c);
      clusters.set(key, cluster);
    }
  });

  let best = null;
  for (const cluster of clusters.values()) {
    if (!best || cluster.area > best.area) best = cluster;
  }

  return best ? { topY: best.box.max.y, box: best.box } : null;
}

/**
 * Builds a felt mat of the given size, at the authored (metre) scale, drawn in the
 * sketch theme: flat charcoal felt, inked at its edge (`STYLE.desk`). `tint` multiplies
 * the felt's colour, so a second mat — the mouse's — can read darker than the first.
 * In the Paralives look it is grey felt (`felt`), tinted the same way, or
 * `paralivesColour` as it is when one is given (the mouse mat, lighter than the first).
 * `plain` draws it with no felt grain and keeps it out of its own shadow, whose acne
 * striped the thin slab under the low key light (the mouse mat).
 *
 * It used to be drawn as felt — clouds and 46,000 fibre strokes on three canvases, for
 * colour, roughness and bump — which flat paint has no use for.
 */
export function buildFeltMat(width, depth, tint = 0xffffff, paralivesColour = null, { plain = false } = {}) {
  const root = new THREE.Group();
  root.name = 'Felt_mat';

  const felt = new THREE.Color(STYLE.desk.fills.mat_felt).multiply(new THREE.Color(tint));
  const feltMaterial = new THREE.MeshBasicMaterial({ name: 'mat_felt' });

  function roundedRectPath(path, w, d, r) {
    const hw = w / 2;
    const hd = d / 2;
    const rr = Math.min(r, hw, hd);
    path.moveTo(-hw + rr, -hd);
    path.lineTo(hw - rr, -hd);
    path.quadraticCurveTo(hw, -hd, hw, -hd + rr);
    path.lineTo(hw, hd - rr);
    path.quadraticCurveTo(hw, hd, hw - rr, hd);
    path.lineTo(-hw + rr, hd);
    path.quadraticCurveTo(-hw, hd, -hw, hd - rr);
    path.lineTo(-hw, -hd + rr);
    path.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
    return path;
  }

  // One slab, bevelled top and bottom — a cut felt edge is slightly compressed and
  // soft, never a sharp 90° corner.
  const BEV = 0.0004;
  const shape = roundedRectPath(
    new THREE.Shape(), width - BEV * 2, depth - BEV * 2, CORNER_R - BEV
  );
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: MAT_H - BEV * 2,
    bevelEnabled: true,
    bevelThickness: BEV,
    bevelSize: BEV,
    bevelSegments: 2,
    curveSegments: 12,
  });
  // The shape is cut in (x, y) and extruded along +z; lay it down so the extrusion
  // becomes the mat's thickness. The bevel hangs BEV below the extrusion's own start,
  // so lifting by exactly that puts the underside on the ground.
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, BEV, 0);

  const mesh = new THREE.Mesh(geometry, feltMaterial);
  mesh.name = 'felt mat';
  mesh.receiveShadow = true;
  mesh.castShadow = !plain;
  root.add(mesh);

  const greyFelt = paralivesColour === null
    ? new THREE.Color(BASE.felt).multiply(new THREE.Color(tint))
    : new THREE.Color(paralivesColour);
  sketchObject(root, {
    fill: felt.getHex(),
    fills: {},
    paralives: {
      parts: { mat_felt: recipe('felt', { color: greyFelt.getHex(), ...(plain && { grain: null }) }) },
      ...(plain && { castShadow: false }),
    },
  });
  return root;
}
