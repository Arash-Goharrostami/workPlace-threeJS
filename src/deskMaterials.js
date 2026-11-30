import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';
import { currentLook } from './look.js';

/**
 * The desk's paint, in the sketch theme: a flat mahogany top with a few darker grain
 * streaks drawn along the board, the trestles' shelf boards the same wood a step
 * darker, and the legs and frame near-black — all inked like the props
 * (`STYLE.desk`).
 *
 * It used to wear the Computer Workspace Pack's photographed wood and metal, eight PBR
 * maps; flat paint reads none of them, and the planar grain here is drawn in code.
 *
 * `desk.glb` is one mesh, one material as it comes out of the conversion, so it is
 * split here into the three — cut at the underside of the top slab, the shelves found
 * by their flat faces — and the corner patch `fillDeskCorner()` adds joins the top.
 * The file carries positions and normals only — the grain's UVs are projected here —
 * and was cut for the theme with
 *
 *     npm run shrink -- desk 1024 85 0.5 --no-textures --prune-attributes
 *
 * 5.57 MB → 20 KB (79 KB before, when it kept the UVs the pack's metal maps needed).
 * The 0.5 leaves the trestles' outline as it was; nothing here measures finer than the
 * slab and the shelf boards.
 */

/** The three paints' names, which `STYLE.desk.fills` colours. */
const TOP = 'desk_wood_top';
const SHELF = 'desk_wood_shelf';
const FRAME = 'desk_metal_frame';

/** The grain drawing's pixels per scene unit (centimetre) along the board. */
const GRAIN_PER_UNIT = 6;

/** Vertices within this of the top surface delimit the tabletop slab. */
const TOP_EPSILON = 0.5;

/** A face this flat counts as a horizontal surface. */
const HORIZONTAL = 0.9;

/** Height bin, and the flat area a bin needs before it reads as a shelf board. */
const SHELF_BIN = 1;
const SHELF_MIN_AREA = 1000;

/** Bins closer than this belong to the same board — its top face and its underside. */
const SHELF_MERGE_GAP = 4;

/**
 * Splits the desk into a top, shelf boards and a frame, paints them flat and inks
 * them, and lays the drawn grain over the top. The corner patch joins the top so the
 * surface stays continuous.
 */
export function applyDeskMaterials(desk) {
  desk.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(desk);
  const top = new THREE.MeshBasicMaterial({ name: TOP });
  const shelf = new THREE.MeshBasicMaterial({ name: SHELF });
  const frame = new THREE.MeshBasicMaterial({ name: FRAME });
  const cutY = tabletopUndersideY(desk);

  desk.traverse((node) => {
    if (!node.isMesh) return;
    addPlanarUVs(node, box);

    if (node.name === 'Desk_corner_patch') {
      node.material = top;
      return;
    }
    const shelves = detectShelfBands(node, cutY);
    node.material = splitByMaterial(node, cutY, shelves) ? [top, shelf, frame] : top;
  });

  sketchObject(desk, STYLE.desk);
  // The Paralives look's grain is the shader's (`wood`): no canvas to draw it on.
  if (currentLook() !== 'sketch') return null;

  // The top's flat paint, swapped for the same colour with its grain drawn on.
  const grained = grainMaterial(box);
  desk.traverse((node) => {
    if (!node.isMesh) return;
    const swap = (material) => (material?.name === TOP ? grained : material);
    node.material = Array.isArray(node.material) ? node.material.map(swap) : swap(node.material);
  });

  return { top: grained };
}

/**
 * The top's paint with its grain: long, gently wavering streaks a shade darker than the
 * board, and a few lighter ones, running along the desk's length — drawn once over the
 * whole top, which the planar UVs below span 0…1.
 */
function grainMaterial(box) {
  const size = box.getSize(new THREE.Vector3());
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(2048, Math.round(size.x * GRAIN_PER_UNIT));
  canvas.height = Math.min(2048, Math.round(size.z * GRAIN_PER_UNIT));
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const colour = (hex) => `#${new THREE.Color(hex).getHexString()}`;
  ctx.fillStyle = colour(STYLE.desk.fills[TOP]);
  ctx.fillRect(0, 0, w, h);

  // Seeded, so the board is the same on every visit.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  ctx.lineCap = 'round';
  const streak = (y, style, width) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    const amplitude = h * (0.004 + random() * 0.01);
    const waves = 1 + random() * 2;
    const phase = random() * Math.PI * 2;
    const from = random() * w * 0.3 - w * 0.1;
    const to = w * (0.6 + random() * 0.5);
    ctx.beginPath();
    for (let x = from; x <= to; x += 8) {
      const at = y + Math.sin(phase + (x / w) * Math.PI * 2 * waves) * amplitude;
      if (x === from) ctx.moveTo(x, at);
      else ctx.lineTo(x, at);
    }
    ctx.stroke();
  };
  const rows = Math.round(h / 28);
  for (let i = 0; i < rows; i++) {
    const y = (i + random()) * (h / rows);
    if (random() < 0.7) streak(y, colour(STYLE.desk.grain), 2 + random() * 2.5);
    else streak(y, colour(STYLE.desk.grainLight), 1.5 + random() * 1.5);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({ name: TOP, map, toneMapped: false });
  material.userData.keepColor = true;
  material.userData.sketch = true;
  return material;
}

/** Height of the tabletop slab's underside: the highest vertex level below the top. */
function tabletopUndersideY(desk) {
  const vertex = new THREE.Vector3();
  let topY = -Infinity;
  const levels = [];

  desk.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      levels.push(vertex.y);
      if (vertex.y > topY) topY = vertex.y;
    }
  });

  const below = levels.filter((y) => y < topY - TOP_EPSILON);
  return below.length ? Math.max(...below) : topY - 1;
}

/** Walks a mesh's triangles, handing each one its three world-space corners. */
function eachTriangle(mesh, visit) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  const at = (i) => (index ? index.getX(i) : i);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();

  for (let i = 0; i < count; i += 3) {
    const ia = at(i);
    const ib = at(i + 1);
    const ic = at(i + 2);
    a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
    visit([ia, ib, ic], a, b, c);
  }
}

/** Signed area and up-ness of a triangle, used to pick out flat surfaces. */
function faceInfo(a, b, c) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const normal = new THREE.Vector3().crossVectors(ab, ac);
  const area = normal.length() / 2;
  return { area, up: area > 1e-9 ? Math.abs(normal.y / (area * 2)) : 0 };
}

/**
 * Finds the trestles' shelf boards below the tabletop: bin the flat faces by height,
 * keep the bins carrying real area, and merge neighbouring ones so a board's top face
 * and underside come back as a single band. On this desk that yields three.
 */
function detectShelfBands(mesh, cutY) {
  const areaByBin = new Map();

  eachTriangle(mesh, (_, a, b, c) => {
    const y = (a.y + b.y + c.y) / 3;
    if (y >= cutY) return;
    const { area, up } = faceInfo(a, b, c);
    if (up < HORIZONTAL) return;
    const bin = Math.round(y / SHELF_BIN);
    areaByBin.set(bin, (areaByBin.get(bin) ?? 0) + area);
  });

  const levels = [...areaByBin.entries()]
    .filter(([, area]) => area >= SHELF_MIN_AREA)
    .map(([bin]) => bin * SHELF_BIN)
    .sort((p, q) => p - q);

  const bands = [];
  for (const level of levels) {
    const last = bands[bands.length - 1];
    if (last && level - last.max <= SHELF_MERGE_GAP) last.max = level;
    else bands.push({ min: level, max: level });
  }

  // Pad by a bin so a board's own faces sit comfortably inside its band.
  return bands.map(({ min, max }) => ({ min: min - SHELF_BIN, max: max + SHELF_BIN }));
}

/**
 * Reorders the mesh's triangles into three runs — the tabletop, the flat faces of the
 * trestles' shelf boards, and the metal of everything else — and gives it a geometry
 * group per run, so one mesh can carry all three materials in that order.
 *
 * Returns false when every triangle lands on the tabletop — the caller then just
 * assigns the single material.
 */
function splitByMaterial(mesh, cutY, shelves) {
  const top = [];
  const shelf = [];
  const metal = [];

  eachTriangle(mesh, (indices, a, b, c) => {
    const y = (a.y + b.y + c.y) / 3;
    if (y >= cutY) top.push(...indices);
    else if (
      shelves.some((band) => y >= band.min && y <= band.max) &&
      faceInfo(a, b, c).up >= HORIZONTAL
    ) shelf.push(...indices);
    else metal.push(...indices);
  });

  if (!shelf.length && !metal.length) return false;
  mesh.geometry.setIndex([...top, ...shelf, ...metal]);
  mesh.geometry.clearGroups();
  mesh.geometry.addGroup(0, top.length, 0);
  mesh.geometry.addGroup(top.length, shelf.length, 1);
  mesh.geometry.addGroup(top.length + shelf.length, metal.length, 2);
  return true;
}

/**
 * A planar XZ mapping over the whole desk, 0…1 across its box, so the drawn grain runs
 * along the board and continues across the corner patch, which is mapped the same way.
 */
function addPlanarUVs(mesh, box) {
  const position = mesh.geometry.attributes.position;
  const size = box.getSize(new THREE.Vector3());
  const spanX = Math.max(size.x, 1e-6);
  const spanZ = Math.max(size.z, 1e-6);

  const vertex = new THREE.Vector3();
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    uv[i * 2] = (vertex.x - box.min.x) / spanX;
    uv[i * 2 + 1] = (vertex.z - box.min.z) / spanZ;
  }
  mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
