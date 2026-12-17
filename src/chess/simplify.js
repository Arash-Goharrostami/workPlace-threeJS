import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The pieces drawn simply: the set's Staunton shapes without the source's fine work.
 * Every ring and groove of the turned originals was traced in ink, which read as
 * scribble rather than a drawn piece.
 *
 * The five turned kinds are rebuilt from their own profile, measured off the model at
 * load, so the shape stays the model's: the outer radius at each height, its narrow
 * grooves filled in, reduced to a handful of points and turned on a lathe. A corner
 * that turns sharply stays a crease, which the ink traces; a gentle turn is smooth, and
 * the crease-only ink (`sketchObject({ creasesOnly })`) leaves it. What a lathe cannot
 * turn is added plainly: the rook's battlements and the king's cross. The knight, the
 * one carved piece, is smoothed rather than rebuilt.
 *
 * Every piece keeps its meshes and their names, which the game reads (see `board.js`):
 * a piece's first mesh takes the new shape, and the rest of a piece split over several
 * meshes (the bishops' three) are hidden.
 */

/** Heights the profile is measured at, bottom to top. */
const SAMPLES = 240;

/** Grooves narrower than this share of a piece's height are filled in. */
const GROOVE = 0.04;

/**
 * Beads — thin rings standing out — narrower than this share are taken off. Under the
 * pawn's collar (about 3%), which is the piece.
 */
const BEAD = 0.035;

/**
 * How far the reduced profile may stray from the measured one, as a share of the
 * height. Tight, so a round head keeps enough points to turn smoothly instead of in a
 * few creased facets: the simplicity comes from the grooves filled in, not from this.
 */
const TOLERANCE = 0.004;

/** A profile turning by more than this many degrees at a point keeps it as a crease. */
const CREASE_ANGLE = 30;

/**
 * A rounded bend — a ring that rounds off over a few points, none turning a crease's
 * worth — is split like a crease where the profile turns more than `BEND_ANGLE` degrees
 * within `BEND_SPAN` of the height, at its tightest point. A round head turns far less
 * over that stretch (the pawn's about 13°), so it stays one smooth run.
 */
const BEND_ANGLE = 45;
const BEND_SPAN = 0.03;

/**
 * The least distance between two rings, as a share of the height, measured along the
 * profile: rings closer than this are drawn as one (see `splitsOf()`).
 */
const RING_GAP = 0.045;

/** Around the turned body. */
const SEGMENTS = 48;

/** `Piece_NN` numbers, as `board.js` reads them. */
const KNIGHT = '03';
const ROOK = '02';
const KING = '06';

/**
 * The rook's battlements: `count` merlons round the rim, the gaps between them `gap`
 * of the turn, cut `depth` (a share of the height) down into the crown.
 */
const BATTLEMENTS = { count: 4, gap: 0.3, depth: 0.075, wall: 0.3 };

/**
 * The king's cross, as shares of his height: where it starts (the top of his crown),
 * the post's width, the bar's span, height and place, and the thickness.
 */
const CROSS = { from: 0.835, post: 0.035, span: 0.085, bar: 0.04, barAt: 0.9, thickness: 0.04 };

/**
 * The knight: turned up to his collar (`base`, a share of his height) like the others,
 * the carved head above it smoothed — Taubin rounds of a shrink step and an inflate step.
 * His head leans off the axis, so the axis is found from the bottom (`axisBelow`) alone.
 */
const KNIGHT_SHAPE = { base: 0.32, overlap: 0.03, axisBelow: 0.15, rounds: 4, lambda: 0.5, mu: -0.53 };

/** Simplifies every piece under `set`, sharing one shape per turned kind. */
export function simplifyPieces(set) {
  set.updateMatrixWorld(true);
  const pieces = new Map();
  set.traverse((node) => {
    const match = node.isMesh && /^Piece_(\d\d)(?:_(\d+))?_(White|Black)_/i.exec(node.name);
    if (!match) return;
    const id = `${match[1]}_${match[2] ?? '000'}_${match[3].toLowerCase()}`;
    if (!pieces.has(id)) pieces.set(id, { kind: match[1], meshes: [] });
    pieces.get(id).meshes.push(node);
  });

  const turned = new Map();
  for (const { kind, meshes } of pieces.values()) {
    const [first, ...rest] = meshes;
    const old = first.geometry;
    if (kind === KNIGHT) {
      // Each knight on his own: they face different ways in their own geometry.
      first.geometry = knightPiece(first);
    } else {
      if (!turned.has(kind)) turned.set(kind, turnedPiece(meshes, kind));
      first.geometry = turned.get(kind);
    }
    old.dispose();
    for (const mesh of rest) mesh.visible = false;
  }
}

/**
 * The outer radius at `SAMPLES` heights through `meshes`, in the first one's space: at
 * each height, the farthest any edge crossing it lies from the axis. Edges rather than
 * vertices, since a decimated turned piece has long stretches with no vertex in them.
 */
function profileOf(meshes, axisBelow = 1) {
  const [first] = meshes;
  const toFirst = new THREE.Matrix4().copy(first.matrixWorld).invert();
  const points = [];
  for (const mesh of meshes) {
    const matrix = new THREE.Matrix4().multiplyMatrices(toFirst, mesh.matrixWorld);
    const position = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
      points.push(v.x, v.y, v.z);
    }
  }

  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < points.length; i += 3) {
    minY = Math.min(minY, points[i]);
    maxY = Math.max(maxY, points[i]);
  }
  const height = maxY - minY;
  // The axis: the middle of the piece, or of its part below `axisBelow` of the height.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < points.length; i += 3) {
    if (points[i + 1] > minY + axisBelow * height) continue;
    minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
    minZ = Math.min(minZ, points[i + 2]); maxZ = Math.max(maxZ, points[i + 2]);
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const radius = new Float64Array(SAMPLES);
  const at = (s) => minY + (s / (SAMPLES - 1)) * height;

  // Every triangle's three edges: points are listed three to a triangle.
  for (let t = 0; t < points.length; t += 9) {
    for (let e = 0; e < 3; e++) {
      const a = t + e * 3;
      const b = t + ((e + 1) % 3) * 3;
      const [x0, y0, z0, x1, y1, z1] = [points[a], points[a + 1], points[a + 2], points[b], points[b + 1], points[b + 2]];
      const lo = Math.ceil(((Math.min(y0, y1) - minY) / height) * (SAMPLES - 1));
      const hi = Math.floor(((Math.max(y0, y1) - minY) / height) * (SAMPLES - 1));
      for (let s = Math.max(0, lo); s <= Math.min(SAMPLES - 1, hi); s++) {
        const k = y1 === y0 ? 0 : (at(s) - y0) / (y1 - y0);
        const r = Math.hypot(x0 + (x1 - x0) * k - cx, z0 + (z1 - z0) * k - cz);
        if (r > radius[s]) radius[s] = r;
      }
    }
  }
  return { radius, minY, height, centre: new THREE.Vector2(cx, cz) };
}

/**
 * The profile with its grooves filled — a closing: the widest within half a groove's
 * width either side, then the narrowest of that — and reduced to the few points that
 * stay within `TOLERANCE` of it (Douglas–Peucker). Returns points as (radius, y).
 */
function simplifyProfile({ radius, minY, height }, top = 1) {
  const last = Math.round(top * (SAMPLES - 1));
  const span = (share) => Math.max(1, Math.round((share * (SAMPLES - 1)) / 2));
  const half = span(GROOVE);
  const window = (values, pick, reach = half) => values.map((_, s) => {
    let best = values[s];
    for (let k = Math.max(0, s - reach); k <= Math.min(values.length - 1, s + reach); k++) best = pick(best, values[k]);
    return best;
  });
  // Padded with nothing above and below, so a head that rounds off to the axis keeps
  // its curve instead of being squared off where the window runs out.
  const pad = new Array(half * 2).fill(0);
  const measured = [...pad, ...radius.slice(0, last + 1), ...pad];
  const closed = window(window(measured, Math.max), Math.min);
  // …then an opening, the narrowest then the widest, for the beads.
  const bead = span(BEAD);
  const opened = window(window(closed, Math.min, bead), Math.max, bead).slice(pad.length, pad.length + last + 1);

  const points = opened.map((r, s) => new THREE.Vector2(r, minY + (s / (SAMPLES - 1)) * height));
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const reduce = (from, to) => {
    let worst = 0;
    let at = -1;
    const a = points[from];
    const b = points[to];
    const ab = b.clone().sub(a);
    const length = ab.length() || 1;
    for (let i = from + 1; i < to; i++) {
      const off = Math.abs(ab.x * (points[i].y - a.y) - ab.y * (points[i].x - a.x)) / length;
      if (off > worst) {
        worst = off;
        at = i;
      }
    }
    if (worst > TOLERANCE * height) {
      keep[at] = 1;
      reduce(from, at);
      reduce(at, to);
    }
  };
  reduce(0, points.length - 1);
  return points.filter((_, i) => keep[i]);
}

/**
 * Turns a profile into a body: closed at the axis top and bottom, and lathed as one
 * smooth run between each pair of creases or rounded bends, so each ring there keeps a
 * hard edge — and is a seam to the ink pass, inked all the way round — while the rest
 * shades smooth.
 */
function lathe(profile, centre, height) {
  const bottom = profile[0];
  const top = profile[profile.length - 1];
  const points = [new THREE.Vector2(0, bottom.y), ...profile, new THREE.Vector2(0, top.y)];
  const splits = splitsOf(points, height);
  const runs = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    runs[runs.length - 1].push(points[i]);
    if (i < points.length - 1 && splits.has(i)) runs.push([points[i]]);
  }
  const parts = runs
    .filter((run) => run.length > 1)
    .map((run) => {
      // A lathe faces outward when its profile runs up the outside; this one does.
      const geometry = new THREE.LatheGeometry(run, SEGMENTS);
      geometry.translate(centre.x, 0, centre.y);
      return geometry;
    });
  return parts;
}

/** Where `lathe()` splits a profile: its creases, and the tightest point of each rounded bend. */
function splitsOf(points, height) {
  const splits = new Set();
  const angle = (a, b) => THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)));
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + points[i].distanceTo(points[i - 1]));
  const reach = (BEND_SPAN * height) / 2;

  // How much the profile turns at each point: right there, and across the stretch round it.
  const sharp = [];
  const bend = [];
  for (let i = 1; i < points.length - 1; i++) {
    const into = points[i].clone().sub(points[i - 1]).normalize();
    const out = points[i + 1].clone().sub(points[i]).normalize();
    sharp[i] = angle(into, out);
    let j = i - 1;
    while (j > 0 && along[i] - along[j] < reach) j--;
    let k = i + 1;
    while (k < points.length - 1 && along[k] - along[i] < reach) k++;
    bend[i] = angle(points[i].clone().sub(points[j]).normalize(), points[k].clone().sub(points[i]).normalize());
  }

  for (let i = 1; i < points.length - 1; i++) {
    if (sharp[i] > CREASE_ANGLE) splits.add(i);
  }
  for (let i = 1; i < points.length - 1; i++) {
    if (bend[i] <= BEND_ANGLE) continue;
    // Only the tightest point of a bend, and none where a crease already splits it.
    let tightest = true;
    for (let k = 1; k < points.length - 1 && tightest; k++) {
      if (k === i || Math.abs(along[k] - along[i]) > reach) continue;
      if (splits.has(k) && sharp[k] > CREASE_ANGLE) tightest = false;
      else if (bend[k] > bend[i] || (bend[k] === bend[i] && k < i)) tightest = false;
    }
    if (tightest) splits.add(i);
  }

  // Rings closer than `RING_GAP` are one ring: drawn at the marker's weight, a collar's
  // stack of steps would otherwise run together into a solid black band. The sharpest
  // turn of each cluster keeps its ring; the others become part of a smooth run.
  const gap = RING_GAP * height;
  const strength = (i) => Math.max(sharp[i], bend[i]);
  const kept = [];
  for (const i of [...splits].sort((a, b) => strength(b) - strength(a))) {
    if (kept.every((k) => Math.abs(along[k] - along[i]) >= gap)) kept.push(i);
  }
  return new Set(kept);
}

/** One turned kind's shape, from its own profile, with what the lathe cannot make. */
function turnedPiece(meshes, kind) {
  const measured = profileOf(meshes);
  const { height, minY, centre } = measured;
  const parts = [];

  if (kind === KING) {
    parts.push(...lathe(simplifyProfile(measured, CROSS.from), centre, height));
    parts.push(cross(minY + CROSS.from * height, minY + height, height, centre));
  } else if (kind === ROOK) {
    const crown = BATTLEMENTS.depth * height;
    const profile = simplifyProfile(measured);
    const rim = profile[profile.length - 1];
    // The top dropped to the floor of the battlements; the merlons stand on it.
    profile[profile.length - 1] = new THREE.Vector2(rim.x, rim.y - crown);
    const outer = Math.max(...profile.slice(-3).map((p) => p.x));
    parts.push(...lathe(profile, centre, height));
    parts.push(battlements(outer, rim.y - crown, crown, centre));
  } else {
    parts.push(...lathe(simplifyProfile(measured), centre, height));
  }

  return merge(parts);
}

/**
 * Parts as one geometry: positions and normals, unindexed. Disposes the parts.
 *
 * Each part — a smooth run of the lathe, the battlements, the cross, the knight's head —
 * is numbered in a `sketchRun` attribute, and their count kept as `userData.runs`, so
 * the ink pass takes each for a part of its own (see `sketchObject()`). A ring where
 * two runs meet is then a seam, inked all the way round: as a crease alone it broke off
 * where it passes in front of the piece's own curve, seen from above.
 */
function merge(parts) {
  const merged = mergeGeometries(parts.map((part, run) => {
    const flat = part.index ? part.toNonIndexed() : part.clone();
    for (const name of Object.keys(flat.attributes)) {
      if (!['position', 'normal'].includes(name)) flat.deleteAttribute(name);
    }
    const count = flat.attributes.position.count;
    flat.setAttribute('sketchRun', new THREE.Float32BufferAttribute(new Float32Array(count).fill(run), 1));
    return flat;
  }));
  merged.userData.runs = parts.length;
  for (const part of parts) part.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** A knight: a turned base to the collar, and his own head above it, smoothed. */
function knightPiece(mesh) {
  const measured = profileOf([mesh], KNIGHT_SHAPE.axisBelow);
  const { minY, height, centre } = measured;
  const base = lathe(simplifyProfile(measured, KNIGHT_SHAPE.base), centre, height);

  // The head: every triangle above the collar, reaching a little down into the base so
  // no gap opens where the two meet.
  const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const position = source.attributes.position;
  const cut = minY + (KNIGHT_SHAPE.base - KNIGHT_SHAPE.overlap) * height;
  const kept = [];
  for (let i = 0; i < position.count; i += 3) {
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    if (y < cut) continue;
    for (let k = i; k < i + 3; k++) kept.push(position.getX(k), position.getY(k), position.getZ(k));
  }
  source.dispose();
  const head = new THREE.BufferGeometry();
  head.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
  return merge([...base, smoothed(head)]);
}

/** The rook's merlons: plain blocks round the rim, from `y` up `depth`. */
function battlements(outer, y, depth, centre) {
  const { count, gap } = BATTLEMENTS;
  const inner = outer * (1 - BATTLEMENTS.wall);
  const step = (Math.PI * 2) / count;
  const span = step * (1 - gap);
  const blocks = [];
  for (let i = 0; i < count; i++) {
    const from = i * step + (step - span) / 2;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outer, from, from + span, false);
    shape.absarc(0, 0, inner, from + span, from, true);
    shape.closePath();
    const block = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
    // Extruded along z; stood up so it rises along y.
    block.rotateX(-Math.PI / 2);
    block.translate(centre.x, y, centre.y);
    // Already non-indexed, as an extrusion always is; the floor below is indexed and
    // flattened to match, since `mergeGeometries` wants all or none.
    blocks.push(block);
  }
  // The floor inside the ring, so the crown is not open from above.
  const floor = new THREE.CircleGeometry(inner, SEGMENTS);
  floor.rotateX(-Math.PI / 2);
  floor.translate(centre.x, y + depth * 0.02, centre.y);
  blocks.push(floor.toNonIndexed());
  floor.dispose();
  const merged = mergeGeometries(blocks);
  for (const block of blocks) block.dispose();
  return merged;
}

/** The king's cross: a plain one with softened edges, from `from` to `to`. */
function cross(from, to, height, centre) {
  const post = (CROSS.post * height) / 2;
  const span = (CROSS.span * height) / 2;
  const bar = (CROSS.bar * height) / 2;
  const barY = (CROSS.barAt - CROSS.from) * height;
  const top = to - from;
  const round = post * 0.35;
  const shape = new THREE.Shape();
  shape.moveTo(-post, 0);
  shape.lineTo(post, 0);
  shape.lineTo(post, barY - bar);
  shape.lineTo(span, barY - bar);
  shape.lineTo(span, barY + bar);
  shape.lineTo(post, barY + bar);
  shape.lineTo(post, top - round);
  shape.lineTo(-post, top - round);
  shape.lineTo(-post, barY + bar);
  shape.lineTo(-span, barY + bar);
  shape.lineTo(-span, barY - bar);
  shape.lineTo(-post, barY - bar);
  shape.closePath();
  const thickness = CROSS.thickness * height;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - round * 2,
    bevelEnabled: true,
    bevelThickness: round,
    bevelSize: round,
    bevelSegments: 2,
  });
  geometry.translate(centre.x, from, centre.y - (thickness - round * 2) / 2);
  return geometry;
}

/**
 * A carved shape smoothed: its carving softened into curves while its silhouette — the
 * knight's head, ears and the line of the mane — stays. Taubin's two steps, one
 * shrinking and one inflating, so it does not shrink as plain smoothing would.
 */
function smoothed(source) {
  const welded = source.clone();
  for (const name of Object.keys(welded.attributes)) {
    if (name !== 'position') welded.deleteAttribute(name);
  }
  const geometry = mergeVertices(welded, 1e-5);
  welded.dispose();
  source.dispose();
  const position = geometry.attributes.position;
  const index = geometry.index;
  const neighbours = Array.from({ length: position.count }, () => new Set());
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    neighbours[a].add(b).add(c);
    neighbours[b].add(a).add(c);
    neighbours[c].add(a).add(b);
  }
  const lists = neighbours.map((set) => [...set]);
  const p = position.array;
  const next = new Float32Array(p.length);
  const step = (factor) => {
    for (let v = 0; v < lists.length; v++) {
      const around = lists[v];
      let x = 0, y = 0, z = 0;
      for (const n of around) {
        x += p[n * 3];
        y += p[n * 3 + 1];
        z += p[n * 3 + 2];
      }
      const k = around.length || 1;
      next[v * 3] = p[v * 3] + factor * (x / k - p[v * 3]);
      next[v * 3 + 1] = p[v * 3 + 1] + factor * (y / k - p[v * 3 + 1]);
      next[v * 3 + 2] = p[v * 3 + 2] + factor * (z / k - p[v * 3 + 2]);
    }
    p.set(next);
  };
  for (let round = 0; round < KNIGHT_SHAPE.rounds; round++) {
    step(KNIGHT_SHAPE.lambda);
    step(KNIGHT_SHAPE.mu);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
