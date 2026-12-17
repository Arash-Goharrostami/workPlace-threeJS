import * as THREE from 'three';

/**
 * Re-poses the desk lamp's arm (deskLamp.glb is one mesh, posed with its elbow hanging out
 * past the desk's edge): the lower arm stood more upright, the upper arm reaching out
 * flatter, the head carried to the new wrist and turned to the soldering mat beside the
 * chess board, so its pool takes in both, the mat's side the brighter.
 *
 * Everything is in the model's own frame (the GLB's scene: y up, the desk top at y 0),
 * where the arm lies in the y–z plane, so every move is a turn about the x axis. Measured
 * once off the GLB: the shoulder axle `S`, the elbow `E` (between its two axles) and the
 * wrist `W`, as [y, z].
 */
const S = [2.45, 0];
const E = [38.8, 27.7];
const W = [69.6, -7.05];

/** Degrees about x, + turning +y toward +z: the lower arm about S, the upper arm about
 *  the moved elbow, the head about the moved wrist. */
export const POSE = { lower: -25, upper: 4, head: 2 };

// The mesh falls apart into 49 parts once coincident vertices are welded. A part is
// "short" under this y–z diagonal and moves whole; a longer one (bar, rod, spring) whose
// two ends sit in different zones is stretched between them, so it stays joined at both.
const SHORT = 8;
const NEAR_LOWER_ARM = 5;

/** A turn and shift in the y–z plane: p' = R p + t. */
const turnAbout = ([cy, cz], deg) => {
  const a = THREE.MathUtils.degToRad(deg);
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { c, s, ty: cy - (c * cy - s * cz), tz: cz - (s * cy + c * cz) };
};
const apply = (T, [y, z]) => [T.c * y - T.s * z + T.ty, T.s * y + T.c * z + T.tz];
/** `B` after `A`. */
const then = (A, B) => ({
  c: B.c * A.c - B.s * A.s,
  s: B.s * A.c + B.c * A.s,
  ty: B.c * A.ty - B.s * A.tz + B.ty,
  tz: B.s * A.ty + B.c * A.tz + B.tz,
});

/** The four rigid moves: base, lower arm, upper arm, head. */
function transforms() {
  const base = { c: 1, s: 0, ty: 0, tz: 0 };
  const lower = turnAbout(S, POSE.lower);
  const upper = then(lower, turnAbout(apply(lower, E), POSE.upper));
  const wrist = apply(upper, W);
  const carry = { c: 1, s: 0, ty: wrist[0] - W[0], tz: wrist[1] - W[1] };
  const head = then(carry, turnAbout(wrist, POSE.head));
  return { base, lower, upper, head };
}

/** Which rigid move a point follows. */
function zoneOf([y, z]) {
  if (y < 10) return 'base';
  if (y > 58 || z < -4) return 'head';
  const dy = E[0] - S[0];
  const dz = E[1] - S[1];
  const t = THREE.MathUtils.clamp(((y - S[0]) * dy + (z - S[1]) * dz) / (dy * dy + dz * dz), 0, 1);
  return Math.hypot(y - (S[0] + t * dy), z - (S[1] + t * dz)) < NEAR_LOWER_ARM ? 'lower' : 'upper';
}

/**
 * Poses the lamp's mesh in place and returns the head's move, for whatever is placed in
 * the head after (the bulb, the light): `{ point([y, z]) → [y, z], turn }` (turn in degrees).
 */
export function poseDeskLamp(model) {
  let mesh = null;
  model.traverse((node) => { if (node.isMesh && !mesh) mesh = node; });
  const moves = transforms();
  if (!mesh) return headMove(moves.head);

  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld);
  const toLocal = toModel.clone().invert();
  const normalToModel = new THREE.Matrix3().setFromMatrix4(toModel);
  const normalToLocal = new THREE.Matrix3().setFromMatrix4(toLocal);

  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const count = position.count;
  const points = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) points.push(v.fromBufferAttribute(position, i).applyMatrix4(toModel).toArray());

  const parts = partsOf(geometry, points);
  const n = new THREE.Vector3();
  for (const part of parts) {
    const move = moveOf(part, points, moves);
    for (const i of part) {
      const [x, y, z] = points[i];
      const [py, pz] = move.point([y, z]);
      position.setXYZ(i, ...v.set(x, py, pz).applyMatrix4(toLocal).toArray());
      if (!normal) continue;
      n.fromBufferAttribute(normal, i).applyMatrix3(normalToModel);
      const [ny, nz] = turn(move.turn, [n.y, n.z]);
      n.set(n.x, ny, nz).applyMatrix3(normalToLocal).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  position.needsUpdate = true;
  if (normal) normal.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return headMove(moves.head);
}

const turn = (deg, [y, z]) => apply(turnAbout([0, 0], deg), [y, z]);
const degOf = (T) => THREE.MathUtils.radToDeg(Math.atan2(T.s, T.c));
const headMove = (T) => ({ point: (p) => apply(T, p), turn: degOf(T) });

/** Vertex groups joined by a triangle or by sharing a position (indexed or not). */
function partsOf(geometry, points) {
  const parent = Int32Array.from({ length: points.length }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const join = (a, b) => { parent[find(a)] = find(b); };
  const index = geometry.index;
  const corners = index ? index.count : points.length;
  for (let t = 0; t + 2 < corners; t += 3) {
    const [a, b, c] = index ? [index.getX(t), index.getX(t + 1), index.getX(t + 2)] : [t, t + 1, t + 2];
    join(a, b);
    join(a, c);
  }
  const seen = new Map();
  points.forEach((p, i) => {
    const key = p.map((value) => value.toFixed(3)).join();
    if (seen.has(key)) join(i, seen.get(key));
    else seen.set(key, i);
  });
  const groups = new Map();
  points.forEach((_, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(i);
  });
  return [...groups.values()];
}

/** How one part moves: whole with one zone, or stretched between the zones of its ends. */
function moveOf(part, points, moves) {
  let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, sy = 0, sz = 0;
  for (const i of part) {
    const [, y, z] = points[i];
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    sy += y; sz += z;
  }
  const centre = [sy / part.length, sz / part.length];
  const rigid = (zone) => ({ point: (p) => apply(moves[zone], p), turn: degOf(moves[zone]) });
  if (Math.hypot(y1 - y0, z1 - z0) < SHORT) return rigid(zoneOf(centre));

  // Its two ends: the bounding box's corners along the way it runs.
  let lean = 0;
  for (const i of part) lean += (points[i][1] - centre[0]) * (points[i][2] - centre[1]);
  const a = [y0, lean >= 0 ? z0 : z1];
  const b = [y1, lean >= 0 ? z1 : z0];
  const [za, zb] = [zoneOf(a), zoneOf(b)];
  if (za === zb) return rigid(za);

  const a2 = apply(moves[za], a);
  const b2 = apply(moves[zb], b);
  const d = [b[0] - a[0], b[1] - a[1]];
  const d2 = [b2[0] - a2[0], b2[1] - a2[1]];
  const length = Math.hypot(...d);
  const stretch = Math.hypot(...d2) / length;
  const deg = THREE.MathUtils.radToDeg(Math.atan2(d2[1], d2[0]) - Math.atan2(d[1], d[0]));
  const along = [d[0] / length, d[1] / length];
  return {
    turn: deg,
    point: ([y, z]) => {
      const ry = y - a[0];
      const rz = z - a[1];
      const grow = (stretch - 1) * (ry * along[0] + rz * along[1]);
      const [ty, tz] = turn(deg, [ry + grow * along[0], rz + grow * along[1]]);
      return [a2[0] + ty, a2[1] + tz];
    },
  };
}
