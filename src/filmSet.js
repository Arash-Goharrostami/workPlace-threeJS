import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createParalivesMaterial } from './paralivesMaterial.js';
import { recipe } from './materialRecipes.js';
import { BASE, paletteFor } from './palette.js';
import { currentTheme, onThemeChange } from './theme.js';
import { fade, FADE_MS } from './fade.js';

/**
 * The room as a sitcom set. Inside, nothing changes. Swing round behind it and it is a
 * set: each wall is a flat, painted only on its room side and bare plywood everywhere
 * else, held up by timber studs and stage braces; the room
 * stands on a plywood riser on timber legs, on a soft ground a little bigger than the
 * room whose edges fade into the paper (white by day, dark by night). All drawn,
 * nothing loaded.
 *
 * Everything follows the room's real outlines, not their boxes: the walls' open ends
 * have their top corners cut off and the floor its outer corners, so the framing runs
 * along each wall's own edge and the riser is the floor's own shape. The framing is cut
 * round the window and the story so neither is crossed. The set hangs beside the room
 * rather than in it, so the room's bounds and centre (the camera fit, the resume's
 * orbit) never count it.
 */

/** The flats: the room's two walls. */
const WALLS = ['wall1', 'wall2'];

/**
 * Things written on a flat that the framing is cut round: the story on the back wall.
 * A wall's own openings (the window) are read off its geometry instead — the `window`
 * object's box takes in its sill board and spans the whole wall.
 */
const OPENINGS = ['Wall_story'];

/**
 * How much clear plywood is left round a written opening before the framing, and round
 * a wall's own opening (its framing sits right at the hole's edge), in cm.
 */
const OPENING_MARGIN = 6;
const HOLE_MARGIN = 0.5;

/** A header or sill this close to the ring fills the gap solid rather than over cripple studs. */
const SOLID_BELOW = 24;

/** The studs: face width, depth off the plywood, and the most they are apart. */
const STUD = { width: 5, depth: 9, spacing: 60 };

/** The plates, the mid rail, and each opening's header and sill: their thickness. */
const PLATE = 5;

/** How near a wall's outline a side face must lie to be one of its edges (plywood), in cm. */
const ON_EDGE = 1.5;

/**
 * The stage braces, two per flat, standing on the studio floor: how high up the flat
 * they reach, how far their foot runs back against their own height, and how far they
 * keep clear of an opening.
 */
const BRACE = { height: 0.5, foot: 0.35, clear: 20 };

/**
 * The riser: how far under the room floor's surface its deck sits (so the two never
 * fight inside the room), its height above the studio floor, the deck slab's thickness,
 * how far a wall's own slab is held inside its faces, and the legs' section and spacing.
 */
const RISER = { sink: 0.4, height: 30, slab: 12, inset: 0.3, leg: 7, legSpacing: 120 };

/**
 * The ground under the riser: how far past the riser it runs, and how much of that
 * outer band fades into the paper, in cm.
 */
const GROUND = { reach: 90, fade: 75 };

/** The ground's colour by theme: white by day, the night's paper by night. */
const GROUND_COLOUR = { light: 0xffffff, dark: paletteFor('dark').paper };

const COLOURS = {
  plywood: 0xc4b39a,
  timber: BASE.honey,
};

/** The height of the ground the riser stands on, under the room's `floor`. */
export function studioFloorOf(floor) {
  return new THREE.Box3().setFromObject(floor).max.y - RISER.sink - RISER.height;
}

/** Builds the set round the room. Returns the set's group, or null without the room's shell. */
export function addFilmSet(model) {
  const floor = model.getObjectByName('floor');
  const walls = WALLS.map((name) => model.getObjectByName(name)).filter(Boolean);
  if (!floor || !walls.length) return null;
  model.updateMatrixWorld(true);

  const materials = makeMaterials();
  const parts = new Map();
  const add = (material, geometry) => {
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(geometry);
  };

  const floorBox = new THREE.Box3().setFromObject(floor);
  const centre = floorBox.getCenter(new THREE.Vector3());
  const deckTop = floorBox.max.y - RISER.sink;
  const stageTop = studioFloorOf(floor);
  const openings = OPENINGS
    .map((name) => model.getObjectByName(name))
    .filter(Boolean)
    .map((object) => new THREE.Box3().setFromObject(object));
  const footprint = hull(worldPoints(floor).map((p) => [p.x, p.z]));

  const frames = walls.map((wall) => frameOf(wall, centre));
  addCornerColumns(frames, stageTop, add, materials);
  for (const frame of frames) {
    skinWall(frame, materials.plywood);
    frameWall(frame, openings, stageTop, add, materials);
  }
  const deck = addRiser(footprint, frames, deckTop, stageTop, add, materials);

  const set = new THREE.Group();
  set.name = 'Film_set';
  for (const [material, geometries] of parts) {
    // The extruded deck has no index and the boxes have one; merging needs them alike.
    const flat = geometries.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
    const mesh = new THREE.Mesh(mergeGeometries(flat), material);
    mesh.name = `Film_set_${material.name}`;
    mesh.castShadow = material.userData.casts;
    mesh.receiveShadow = true;
    set.add(mesh);
    for (const geometry of new Set([...geometries, ...flat])) geometry.dispose();
  }
  set.add(groundUnder(deck, stageTop));
  // Built in world centimetres, beside the room: `attach` keeps it where it was built.
  (model.parent ?? model).attach(set);
  return set;
}

function makeMaterials() {
  const make = (name, params, casts = true) => {
    // Outside the room: its lamps would light it through the flats (`roomLamps`).
    const material = createParalivesMaterial(params, { name, roomLamps: false });
    // Authored for this look, so `darkenScene()` leaves it alone.
    material.userData.keepColor = true;
    material.userData.casts = casts;
    return material;
  };
  return {
    plywood: make('film_set_plywood', recipe('wood', { color: COLOURS.plywood, sheen: 0.12, grain: { kind: 'wood', scale: 1.6, contrast: 0.07 } })),
    timber: make('film_set_timber', recipe('wood', { color: COLOURS.timber })),
  };
}

/** Every vertex of every mesh under `root`, in world space. */
function worldPoints(root) {
  const points = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    }
  });
  return points;
}

/**
 * A flat's own axes: `thin` the world axis across it, `along` the one along it, `out`
 * the sign that points away from the room, `face` where its back face is, and
 * `outline` that face's shape in (along, height), corners cut where the wall's are.
 */
function frameOf(wall, centre) {
  const box = new THREE.Box3().setFromObject(wall);
  const size = box.getSize(new THREE.Vector3());
  const thin = size.x < size.z ? 'x' : 'z';
  const along = thin === 'x' ? 'z' : 'x';
  const out = centre[thin] < (box.min[thin] + box.max[thin]) / 2 ? 1 : -1;
  const face = out > 0 ? box.max[thin] : box.min[thin];
  const onFace = worldPoints(wall)
    .filter((p) => Math.abs(p[thin] - face) < 0.5)
    .map((p) => [p[along], p.y]);
  const outline = onFace.length >= 3
    ? hull(onFace)
    : hull([[box.min[along], box.min.y], [box.max[along], box.min.y], [box.max[along], box.max.y], [box.min[along], box.max.y]]);
  // The wall's own opening (the window): the back face's vertices off its outline.
  const holed = onFace.filter((p) => distanceToOutline(outline, p) > 0.5);
  const opening = holed.length >= 4 ? {
    u0: Math.min(...holed.map(([u]) => u)),
    u1: Math.max(...holed.map(([u]) => u)),
    y0: Math.min(...holed.map(([, y]) => y)),
    y1: Math.max(...holed.map(([, y]) => y)),
  } : null;
  return { wall, box, thin, along, out, face, outline, opening, cornered: new Set() };
}

/**
 * Where two flats meet, a timber column standing on the studio floor and running to
 * their top, a centimetre prouder than both frames: it covers the two flats' ends and
 * the step between their back faces, so the corner reads as one post, not a seam.
 * Marks each flat's end there as cornered, so no brace goes on it.
 */
function addCornerColumns(frames, stageTop, add, materials) {
  const near = (value, min, max) => value > min - 1 && value < max + 1;
  for (const [i, a] of frames.entries()) {
    for (const b of frames.slice(i + 1)) {
      if (a.along !== b.thin) continue;
      const endA = ['min', 'max'].find((end) => near(a.box[end][a.along], b.box.min[b.thin], b.box.max[b.thin]));
      const endB = ['min', 'max'].find((end) => near(b.box[end][b.along], a.box.min[a.thin], a.box.max[a.thin]));
      if (!endA || !endB) continue;
      const p = new THREE.Vector3(0, stageTop, 0);
      const q = new THREE.Vector3(0, Math.max(a.box.max.y, b.box.max.y), 0);
      p[a.along] = a.box[endA][a.along];
      q[a.along] = b.face + b.out * (STUD.depth + 1);
      p[b.along] = b.box[endB][b.along];
      q[b.along] = a.face + a.out * (STUD.depth + 1);
      add(materials.timber, block(p, q));
      a.cornered.add(endA);
      b.cornered.add(endB);
    }
  }
}

/** The world point `u` along the flat, at height `y`, `d` behind its back face. */
function onFlat({ thin, along, out, face }, u, y, d) {
  const point = new THREE.Vector3(0, y, 0);
  point[along] = u;
  point[thin] = face + out * d;
  return point;
}

/**
 * Paints the flat on its room side only: every triangle facing the room keeps the
 * paint, and so does a window's reveal; the back face and every edge on the wall's
 * outline (its top, its cut corner, its ends) become plywood. Sorted by world normal
 * into two groups of a fresh index.
 */
function skinWall(frame, plywood) {
  const { wall, thin, along, out, outline } = frame;
  const inward = new THREE.Vector3();
  inward[thin] = -out;
  const isPlywood = (normal, middle) => {
    const facing = normal.dot(inward);
    if (facing > 0.5) return false;
    if (facing < -0.5) return true;
    // A side face: plywood on the wall's outline, painted inside it (a window's reveal).
    return distanceToOutline(outline, [middle[along], middle.y]) < ON_EDGE;
  };

  wall.traverse((mesh) => {
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const geometry = mesh.geometry.clone();
    const position = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const index = geometry.index;
    const count = index ? index.count : position.count;
    const toNormal = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const flip = mesh.matrixWorld.determinant() < 0 ? -1 : 1;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const n = new THREE.Vector3();
    const painted = [];
    const bare = [];
    for (let t = 0; t < count; t += 3) {
      const ids = [t, t + 1, t + 2].map((i) => (index ? index.getX(i) : i));
      a.fromBufferAttribute(position, ids[0]).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ids[1]).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ids[2]).applyMatrix4(mesh.matrixWorld);
      if (normals) {
        normal.set(0, 0, 0);
        for (const id of ids) normal.add(n.fromBufferAttribute(normals, id));
        normal.applyMatrix3(toNormal).normalize();
      } else {
        normal.subVectors(c, b).cross(n.subVectors(a, b)).multiplyScalar(flip).normalize();
      }
      const middle = a.add(b).add(c).divideScalar(3);
      (isPlywood(normal, middle) ? bare : painted).push(...ids);
    }
    if (!bare.length) return;
    geometry.setIndex([...painted, ...bare]);
    geometry.clearGroups();
    geometry.addGroup(0, painted.length, 0);
    geometry.addGroup(painted.length, bare.length, 1);
    mesh.geometry = geometry;
    mesh.material = [mesh.material, plywood];
  });
}

/** An axis-aligned box between two world corners. */
function block(p, q) {
  const min = p.clone().min(q);
  const max = p.clone().max(q);
  const size = max.clone().sub(min);
  const centre = min.add(max).multiplyScalar(0.5);
  return new THREE.BoxGeometry(size.x, size.y, size.z).translate(centre.x, centre.y, centre.z);
}

/**
 * A timber from `from` to `to` (never vertical): `across` is its size along the
 * horizontal square to it, `up` the other way.
 */
function beam(from, to, across, up) {
  const holder = new THREE.Object3D();
  holder.position.copy(from).add(to).multiplyScalar(0.5);
  holder.lookAt(to);
  holder.updateMatrix();
  return new THREE.BoxGeometry(across, up, from.distanceTo(to)).applyMatrix4(holder.matrix);
}

/** `[from, to]` with every interval in `cuts` taken out of it. */
function subtract([from, to], cuts) {
  let pieces = [[from, to]];
  for (const [c0, c1] of cuts) {
    pieces = pieces.flatMap(([p0, p1]) => {
      if (c1 <= p0 || c0 >= p1) return [[p0, p1]];
      return [[p0, c0], [c1, p1]].filter(([s, e]) => e - s > 1);
    });
  }
  return pieces;
}

/**
 * A matrix taking the flat's own (along, height, depth behind its back face) to world
 * space, for extruding a shape drawn on it, and the sign its along axis is drawn with:
 * flipped where needed so the matrix keeps its handedness and no face turns inside out.
 */
function flatMatrix(frame) {
  const x = new THREE.Vector3();
  x[frame.along] = 1;
  const z = new THREE.Vector3();
  z[frame.thin] = frame.out;
  const y = new THREE.Vector3(0, 1, 0);
  const matrix = new THREE.Matrix4().makeBasis(x, y, z);
  let sign = 1;
  if (matrix.determinant() < 0) {
    sign = -1;
    matrix.makeBasis(x.negate(), y, z);
  }
  matrix.setPosition(onFlat(frame, 0, 0, 0));
  return { matrix, sign };
}

/**
 * The flat's framing on its back face:
 *
 * - a ring round its whole outline, `PLATE` wide, extruded as one piece, so the plates,
 *   the raking plate along a cut corner and the end studs meet mitred, with no notch;
 * - studs at most `STUD.spacing` apart and a mid rail, inside the ring;
 * - each opening boxed in: jambs where the ring leaves room (else the ring is the jamb),
 *   a header and a sill, solid to the ring when the gap is small, over cripple studs
 *   when not;
 * - stage braces down to the studio floor.
 *
 * Members inside the ring reach a little into it rather than stopping at its inner
 * edge: on a raking edge a square end would leave a notch, and timber overlapping
 * timber (one material, grain from world position) does not show. Each is measured off
 * the ring's inner edge so it never reaches past the wall's own.
 */
function frameWall(frame, openingBoxes, stageTop, add, materials) {
  const { box, along, thin, outline, opening } = frame;
  const W = STUD.width;
  const D = STUD.depth;
  const timber = (a0, a1, y0, y1, d0 = 0, d1 = D) => add(materials.timber, block(onFlat(frame, a0, y0, d0), onFlat(frame, a1, y1, d1)));

  // The ring: the outline with its inset cut out of it.
  const inset = offsetOutline(outline, PLATE);
  const { matrix, sign } = flatMatrix(frame);
  const toShape = ([u, y]) => new THREE.Vector2(sign * u, y);
  const outer = outline.map(toShape);
  let inner = inset.map(toShape);
  // `ExtrudeGeometry` only turns a hole round when the shape is anticlockwise, and a
  // flipped `sign` leaves it clockwise: wind the hole against the shape here.
  if (THREE.ShapeUtils.isClockWise(outer) === THREE.ShapeUtils.isClockWise(inner)) inner = inner.reverse();
  const ring = new THREE.Shape(outer);
  ring.holes.push(new THREE.Path(inner));
  add(materials.timber, new THREE.ExtrudeGeometry(ring, { depth: D, bevelEnabled: false }).applyMatrix4(matrix));

  const us = inset.map(([u]) => u);
  const ys = inset.map(([, y]) => y);
  const iu0 = Math.min(...us);
  const iu1 = Math.max(...us);
  const iy0 = Math.min(...ys);
  const iy1 = Math.max(...ys);
  const u0 = Math.min(...outline.map(([u]) => u));
  const u1 = Math.max(...outline.map(([u]) => u));
  /** A stud `W` wide at `u`: from the lower of its two edges' inset bottoms to the higher top. */
  const upright = (u) => {
    const a = spanAt(inset, THREE.MathUtils.clamp(u - W / 2, iu0, iu1), 0);
    const b = spanAt(inset, THREE.MathUtils.clamp(u + W / 2, iu0, iu1), 0);
    return a && b ? [Math.min(a[0], b[0]), Math.max(a[1], b[1])] : null;
  };
  /** A member from `y0` to `y1` high: as wide as the wider of the inset's spans there. */
  const across = (y0, y1) => {
    const a = spanAt(inset, THREE.MathUtils.clamp(y0, iy0, iy1), 1);
    const b = spanAt(inset, THREE.MathUtils.clamp(y1, iy0, iy1), 1);
    return a && b ? [Math.min(a[0], b[0]), Math.max(a[1], b[1])] : null;
  };
  /** The inset's lowest and highest top over `[a0, a1]`, and its lowest and highest bottom. */
  const edgesOver = (a0, a1) => {
    const samples = [a0, a1, ...us.filter((u) => u > a0 && u < a1)]
      .map((u) => spanAt(inset, THREE.MathUtils.clamp(u, iu0, iu1), 0))
      .filter(Boolean);
    return {
      top: [Math.min(...samples.map(([, t]) => t)), Math.max(...samples.map(([, t]) => t))],
      bottom: [Math.min(...samples.map(([b]) => b)), Math.max(...samples.map(([b]) => b))],
    };
  };

  // The openings, in the flat's own (u, y): its own hole, and what is written on it.
  const raw = [];
  if (opening) raw.push({ ...opening, margin: HOLE_MARGIN });
  for (const o of openingBoxes) {
    if (o.max[thin] < box.min[thin] - 30 || o.min[thin] > box.max[thin] + 30) continue;
    if (o.max[along] < u0 || o.min[along] > u1) continue;
    raw.push({ u0: o.min[along], u1: o.max[along], y0: o.min.y, y1: o.max.y, margin: OPENING_MARGIN });
  }
  const holes = raw.map((o) => {
    const h = { u0: o.u0 - o.margin, u1: o.u1 + o.margin, y0: o.y0 - o.margin, y1: o.y1 + o.margin, raw: o };
    // Jambs only where the ring leaves room for them; otherwise the ring is the jamb.
    h.jambs = [h.u0 - W >= iu0 ? h.u0 - W / 2 : null, h.u1 + W <= iu1 ? h.u1 + W / 2 : null];
    const a0 = h.jambs[0] === null ? iu0 : h.u0 - W;
    const a1 = h.jambs[1] === null ? iu1 : h.u1 + W;
    const { top, bottom } = edgesOver(a0, a1);
    // The header: solid up to the ring if the gap is small and the ring is level there.
    h.head = [h.y1, h.y1 + PLATE];
    if (top[0] - h.head[1] < SOLID_BELOW && top[1] - top[0] < 0.5) h.head[1] = top[0] + 1;
    h.sill = [h.y0 - PLATE, h.y0];
    if (h.sill[0] - bottom[1] < SOLID_BELOW && bottom[1] - bottom[0] < 0.5) h.sill[0] = bottom[1] - 1;
    for (const [y0, y1] of [h.head, h.sill]) {
      if (y1 - y0 < 1) continue;
      const span = across(y0, y1);
      if (!span) continue;
      const from = Math.max(span[0], a0);
      const to = Math.min(span[1], a1);
      // Tucked a little into the ring where it ends on it.
      timber(from - (from === span[0] ? 1 : 0), to + (to === span[1] ? 1 : 0), y0, y1);
    }
    for (const u of h.jambs) {
      if (u === null) continue;
      const span = upright(u);
      if (span) timber(u - W / 2, u + W / 2, span[0] - 1, span[1] + 1);
    }
    return h;
  });

  // The regular studs, between the ring's ends, kept off the jambs; cut round each
  // opening from its sill's foot to its header's head, which leaves the cripples.
  const jambs = holes.flatMap((h) => h.jambs.filter((u) => u !== null));
  const runs = Math.max(1, Math.ceil((iu1 - iu0) / STUD.spacing));
  for (let i = 1; i < runs; i++) {
    const u = iu0 + ((iu1 - iu0) * i) / runs;
    if (jambs.some((j) => Math.abs(j - u) < W * 2)) continue;
    const span = upright(u);
    if (!span) continue;
    const cuts = holes
      .filter((h) => u + W / 2 > h.u0 - W && u - W / 2 < h.u1 + W)
      .map((h) => [h.sill[0] + 1, h.head[1] - 1]);
    for (const [y0, y1] of subtract([span[0] - 1, span[1] + 1], cuts)) timber(u - W / 2, u + W / 2, y0, y1);
  }

  // The mid rail, halfway up, cut round the openings and their jambs.
  const railY = (iy0 + iy1) / 2;
  const rail = across(railY - PLATE / 2, railY + PLATE / 2);
  if (rail) {
    const cuts = holes
      .filter((h) => h.sill[0] < railY + PLATE / 2 && h.head[1] > railY - PLATE / 2)
      .map((h) => [h.u0 - W, h.u1 + W]);
    for (const [a0, a1] of subtract([rail[0] - 1, rail[1] + 1], cuts)) timber(a0, a1, railY - PLATE / 2, railY + PLATE / 2);
  }

  // The braces: a quarter and three quarters along, moved off any opening; failing
  // that, on the ring's end at a free end (not one a corner column holds).
  const clearOf = (u, gap) => raw.every((o) => u + W / 2 + gap <= o.u0 || u - W / 2 - gap >= o.u1);
  const spots = [];
  for (const share of [0.25, 0.75]) {
    let u = u0 + (u1 - u0) * share;
    for (const o of raw) {
      if (!clearOf(u, BRACE.clear) && u > o.u0 - BRACE.clear - W && u < o.u1 + BRACE.clear + W) {
        const left = o.u0 - BRACE.clear - W / 2;
        const right = o.u1 + BRACE.clear + W / 2;
        u = u - left < right - u ? left : right;
      }
    }
    if (u > iu0 && u < iu1 && clearOf(u, BRACE.clear)) spots.push(u);
  }
  for (const end of ['min', 'max']) {
    if (spots.length >= 2) break;
    if (frame.cornered.has(end)) continue;
    const u = end === 'min' ? u0 + W / 2 : u1 - W / 2;
    if (clearOf(u, 0) && spots.every((s) => Math.abs(s - u) > 30)) spots.push(u);
  }
  for (const u of spots) {
    const span = spanAt(outline, u, 0);
    if (!span) continue;
    const top = span[0] + (span[1] - span[0]) * BRACE.height;
    const foot = (top - stageTop) * BRACE.foot;
    // The upright against the frame, from the studio floor; the foot along the floor;
    // the strut between them.
    timber(u - W / 2, u + W / 2, stageTop, top, D, D * 2);
    timber(u - W / 2, u + W / 2, stageTop, stageTop + PLATE, D * 2, D + foot);
    add(materials.timber, beam(
      onFlat(frame, u, top - 6, D * 1.5),
      onFlat(frame, u, stageTop + PLATE, D + foot - 4),
      W,
      D,
    ));
  }
}

/**
 * The outline moved in by `distance` on every edge (it runs anticlockwise, so each
 * edge's outward normal is (dy, -du)); each corner where two moved edges meet.
 */
function offsetOutline(outline, distance) {
  const lines = edgesOf(outline).map(([p, q]) => {
    const du = q[0] - p[0];
    const dv = q[1] - p[1];
    const length = Math.hypot(du, dv);
    return { p: [p[0] - (dv / length) * distance, p[1] + (du / length) * distance], d: [du, dv] };
  });
  return lines.map((line, i) => {
    const prev = lines[(i + lines.length - 1) % lines.length];
    const cross = prev.d[0] * line.d[1] - prev.d[1] * line.d[0];
    const t = ((line.p[0] - prev.p[0]) * line.d[1] - (line.p[1] - prev.p[1]) * line.d[0]) / cross;
    return [prev.p[0] + t * prev.d[0], prev.p[1] + t * prev.d[1]];
  });
}

/**
 * The riser: the floor's own outline as a plywood slab just under the floor's surface,
 * a slab under each wall where it runs past the floor's edge, and timber legs round the
 * edge down to the studio floor. Returns the riser's box.
 */
function addRiser(footprint, frames, deckTop, stageTop, add, materials) {
  const under = deckTop - RISER.slab;
  const shape = new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, z)));
  // The shape's y is the world's z once turned; the extrusion then runs down from 0.
  const slab = new THREE.ExtrudeGeometry(shape, { depth: RISER.slab, bevelEnabled: false });
  slab.rotateX(Math.PI / 2);
  slab.translate(0, deckTop, 0);
  add(materials.plywood, slab);

  const L = RISER.leg;
  const leg = (x, z) => add(materials.timber, block(new THREE.Vector3(x - L / 2, stageTop, z - L / 2), new THREE.Vector3(x + L / 2, under, z + L / 2)));
  const [cx, cz] = footprint
    .reduce(([sx, sz], [x, z]) => [sx + x, sz + z], [0, 0])
    .map((sum) => sum / footprint.length);
  for (const [p, q] of edgesOf(footprint)) {
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / RISER.legSpacing));
    for (let i = 0; i < n; i++) {
      const x = p[0] + ((q[0] - p[0]) * i) / n;
      const z = p[1] + ((q[1] - p[1]) * i) / n;
      // Pulled in toward the middle so the leg stands under the slab, not past it.
      const toward = Math.hypot(cx - x, cz - z) || 1;
      leg(x + ((cx - x) / toward) * L, z + ((cz - z) / toward) * L);
    }
  }

  const deck = new THREE.Box3();
  for (const [x, z] of footprint) deck.expandByPoint(new THREE.Vector3(x, deckTop, z));
  for (const { box, thin } of frames) {
    const corners = [];
    for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) corners.push([x, z]);
    const outside = corners.filter((corner) => !insideOutline(footprint, corner));
    if (!outside.length) continue;
    // Just the wall's own footprint, held a hair inside its faces so they never fight.
    const min = new THREE.Vector3(box.min.x, under, box.min.z);
    const max = new THREE.Vector3(box.max.x, deckTop, box.max.z);
    min[thin] += RISER.inset;
    max[thin] -= RISER.inset;
    add(materials.plywood, block(min, max));
    deck.expandByPoint(min).expandByPoint(max);
    // A leg under each outside corner: across the wall at its middle, along it just in
    // from the end.
    for (const corner of outside) {
      const at = {};
      ['x', 'z'].forEach((axis, i) => {
        at[axis] = axis === thin
          ? (box.min[axis] + box.max[axis]) / 2
          : corner[i] + (corner[i] === box.min[axis] ? 1 : -1) * (L / 2 + 1);
      });
      leg(at.x, at.z);
    }
  }
  return deck;
}

/**
 * The ground: a plane `GROUND.reach` past the riser all round, its outer `GROUND.fade`
 * fading out through an alpha mask so its corners blur into the paper. It catches the
 * set's shadows and follows the theme, faded with it.
 */
function groundUnder(deck, y) {
  const r = GROUND.reach;
  const width = deck.max.x - deck.min.x + 2 * r;
  const depth = deck.max.z - deck.min.z + 2 * r;
  const material = new THREE.MeshLambertMaterial({
    color: GROUND_COLOUR[currentTheme()],
    alphaMap: fadeMask(width, depth),
    transparent: true,
    depthWrite: false,
  });
  material.userData.keepColor = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  ground.name = 'Film_set_ground';
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((deck.min.x + deck.max.x) / 2, y, (deck.min.z + deck.max.z) / 2);
  ground.receiveShadow = true;

  let stop = null;
  onThemeChange((theme) => {
    stop?.();
    const from = material.color.clone();
    const to = new THREE.Color(GROUND_COLOUR[theme]);
    stop = fade(FADE_MS, (t) => material.color.lerpColors(from, to, t));
  });
  return ground;
}

/**
 * An alpha mask for a `width` × `depth` cm plane: opaque inside, fading to nothing over
 * the outer `GROUND.fade` cm, with rounded corners (distance to the inner rectangle).
 */
function fadeMask(width, depth) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const inX = width / 2 - GROUND.fade;
  const inZ = depth / 2 - GROUND.fade;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = Math.max(0, Math.abs(((i + 0.5) / size - 0.5) * width) - inX);
      const z = Math.max(0, Math.abs(((j + 0.5) / size - 0.5) * depth) - inZ);
      const t = Math.min(1, Math.hypot(x, z) / GROUND.fade);
      const a = 255 * (1 - t * t * (3 - 2 * t));
      const k = (j * size + i) * 4;
      image.data[k] = image.data[k + 1] = image.data[k + 2] = a;
      image.data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

/** The convex hull of 2D points `[a, b]`, anticlockwise (monotone chain). */
function hull(points) {
  const sorted = points
    .map(([a, b]) => [Math.round(a * 100) / 100, Math.round(b * 100) / 100])
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const chain = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...chain(sorted), ...chain([...sorted].reverse())];
}

/** The outline's edges, each `[from, to]`, closing back to the start. */
function edgesOf(outline) {
  return outline.map((p, i) => [p, outline[(i + 1) % outline.length]]);
}

/**
 * Where the line at `value` on coordinate `axis` (0 or 1) crosses a convex outline: the
 * `[min, max]` of the other coordinate there, or null if it misses.
 */
function spanAt(outline, value, axis) {
  const other = 1 - axis;
  let lo = Infinity;
  let hi = -Infinity;
  for (const [p, q] of edgesOf(outline)) {
    const a0 = p[axis];
    const a1 = q[axis];
    if (value < Math.min(a0, a1) || value > Math.max(a0, a1)) continue;
    if (a0 === a1) {
      lo = Math.min(lo, p[other], q[other]);
      hi = Math.max(hi, p[other], q[other]);
      continue;
    }
    const v = p[other] + ((value - a0) / (a1 - a0)) * (q[other] - p[other]);
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return lo <= hi ? [lo, hi] : null;
}

/** How far a point is from the nearest edge of the outline. */
function distanceToOutline(outline, [a, b]) {
  let best = Infinity;
  for (const [p, q] of edgesOf(outline)) {
    const du = q[0] - p[0];
    const dv = q[1] - p[1];
    const t = THREE.MathUtils.clamp(((a - p[0]) * du + (b - p[1]) * dv) / (du * du + dv * dv || 1), 0, 1);
    best = Math.min(best, Math.hypot(a - (p[0] + t * du), b - (p[1] + t * dv)));
  }
  return best;
}

/** Whether a point is inside an anticlockwise convex outline (or on it). */
function insideOutline(outline, [a, b]) {
  return edgesOf(outline).every(([p, q]) => (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]) >= -0.5);
}
