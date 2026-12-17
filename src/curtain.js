import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';

/**
 * The curtain from `tmp/3DObjects/Amazon_Curtain_4-*` (Sketchfab), hung in the room's
 * window: two pleated panels on a chrome rod with its own finials and wall brackets.
 * The rod, finials and brackets are the model's; the cloth is rebuilt in code
 * (`hangCloth`), since the source's tore.
 *
 * Like the blind it replaced, it has to *cover* an opening rather than stand on a
 * surface, so it is fitted: scaled to the window it finds and hung from the wall above
 * it down to the floor. The source is authored closed; its telescope-side panel is
 * drawn open here and the inner one left closed (`drawOpen`).
 */

export const MODEL_URL = 'models/curtain.glb';

/**
 * How far inside the glazing the opening is taken, all round. The window's frame
 * members are about 4 units thick.
 */
const REVEAL_INSET = 4;

/** How much wider than the opening the rod runs, so the drawn panels clear the glass. */
const OVERSIZE = 1.25;

/** How far above the window's head the rod's top is mounted — under the ~290 cm ceiling. */
const HEAD_RISE = 15;

/** Gap between the hem and the floor. */
const HEM_GAP = 1;

/**
 * The curtain's whole depth, brackets on the wall to the fabric's front. The desk stands
 * about 12 cm off this wall (`WALL_CLEARANCE` in `replaceDesks.js` on top of the old
 * desk's own gap), so the curtain has to hang in that gap rather than in the desk.
 */
const DEPTH = 10;

/**
 * How much of its width the open panel keeps. Gathering is a squeeze along
 * the rod, so the pleats tighten the way a drawn curtain's do.
 */
const GATHER = 0.38;

/**
 * Where the two panels part, on the source's own x axis: the left panel ends at about
 * -0.5 and the right begins at about 1.5, with nothing between.
 */
const PANEL_SPLIT = 0.5;

/**
 * The cloth's pleats, in cm: how wide one runs across the panel and how deep it is
 * front to back. The source's own cloth is replaced (`hangCloth`), so these are the
 * whole look of the folds.
 */
const PLEAT_WIDTH = 12;
const PLEAT_DEPTH = 5;
/** Segments across one pleat, and rows from rod to hem. */
const PLEAT_SEGMENTS = 12;
const CLOTH_ROWS = 16;

/** The model's own colours, keyed by its material names. */
const PAINT = {
  Fabric_Blue: { color: 0x585d66, roughness: 0.95, metalness: 0 },
  Chrome: { color: 0x141416, roughness: 0.5, metalness: 0.3 },
};

/** Loads the curtain and hangs it in the window, half drawn. */
export async function addCurtain(model) {
  const win = model.getObjectByName('window');
  if (!win) return null;

  const opening = openingOf(win);
  if (!opening) return null;

  const wallFace = mountWallFaceOf(model, win);
  if (wallFace === null) return null;

  const floor = model.getObjectByName('floor');
  if (!floor) return null;
  const floorTop = new THREE.Box3().setFromObject(floor).max.y;

  const gltf = await loadGLB(MODEL_URL);

  const curtain = gltf.scene;
  curtain.name = 'Window_curtain';
  drawOpen(curtain);
  curtain.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    paint(node);
  });

  // Parented before measuring: the model root carries an offset, so a box taken
  // while the curtain is still detached would be in the wrong frame.
  model.add(curtain);
  curtain.position.set(0, 0, 0);
  // The source runs along x with its wall brackets on -z; a quarter turn this way puts
  // the width across the window (world z) and the brackets on the wall (high x).
  curtain.rotation.y = -Math.PI / 2;
  curtain.updateMatrixWorld(true);

  fitToOpening(curtain, opening, wallFace, floorTop);
  hangCloth(curtain);
  // Styled once it hangs: butter fabric on a cream rod (`STYLE.curtain`).
  sketchObject(curtain, STYLE.curtain);

  return curtain;
}

/**
 * Gathers the telescope's panel towards its end of the rod and leaves the other, the
 * room's inner side, closed as authored. Done on the geometry, in the source's frame,
 * before anything is turned or scaled. Under the quarter turn in `addCurtain` the
 * source's +x is world +z, the window's telescope end, so that panel is the one past
 * `PANEL_SPLIT`.
 *
 * shortcut: assumes the GLB's nodes carry identity transforms (they do, as imported),
 * so geometry x is the source's x; take node matrices into account if a re-import
 * changes that.
 */
function drawOpen(root) {
  const fabric = [];
  root.traverse((node) => {
    if (node.isMesh && node.material?.name === 'Fabric_Blue') fabric.push(node.geometry);
  });
  if (!fabric.length) return;

  const extent = new THREE.Box3();
  for (const geometry of fabric) {
    geometry.computeBoundingBox();
    extent.union(geometry.boundingBox);
  }
  const { max } = extent;

  for (const geometry of fabric) {
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      if (x > PANEL_SPLIT) position.setX(i, max.x - (max.x - x) * GATHER);
    }
    position.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometry.computeVertexNormals();
  }
}

/**
 * Fabric_Blue stores only the two original panel bounds as boxes. Fit and gather
 * those with the rod, then replace them with continuous pleated sheets. A fresh
 * import with the original fabric chunks also works because we split by vertex.
 */
function hangCloth(curtain) {
  const fabric = [];
  curtain.traverse((node) => {
    if (node.isMesh && node.material?.name === 'Fabric_Blue') fabric.push(node);
  });
  if (!fabric.length) return;

  // [the inner panel, the open one], split as `drawOpen` split them, in the source's x.
  const panels = [new THREE.Box3(), new THREE.Box3()];
  const vertex = new THREE.Vector3();
  for (const mesh of fabric) {
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      const panel = panels[vertex.x > PANEL_SPLIT ? 1 : 0];
      panel.expandByPoint(vertex.applyMatrix4(mesh.matrixWorld));
    }
  }

  const { material } = fabric[0];
  for (const mesh of fabric) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  const toCurtain = curtain.matrixWorld.clone().invert();
  for (const box of panels) {
    if (box.isEmpty()) continue;
    const panel = new THREE.Mesh(cloth(box).applyMatrix4(toCurtain), material);
    panel.name = 'Curtain_cloth';
    panel.castShadow = true;
    panel.receiveShadow = true;
    curtain.add(panel);
  }
}

/**
 * One panel filling `box` (world cm): whole pleats across its width (world z), a sine
 * front to back (world x) about the box's middle, a little fuller at the hem than under
 * the rod, the way cloth falls.
 */
function cloth(box) {
  const width = box.max.z - box.min.z;
  const pleats = Math.max(2, Math.round(width / PLEAT_WIDTH));
  const columns = pleats * PLEAT_SEGMENTS;
  const middle = (box.min.x + box.max.x) / 2;
  const positions = [];
  const uvs = [];
  for (let row = 0; row <= CLOTH_ROWS; row++) {
    const down = row / CLOTH_ROWS;
    const y = box.max.y - (box.max.y - box.min.y) * down;
    const depth = (PLEAT_DEPTH / 2) * (0.75 + 0.25 * down);
    for (let column = 0; column <= columns; column++) {
      const across = column / columns;
      positions.push(
        middle + depth * Math.sin(Math.PI * 2 * pleats * across),
        y,
        box.min.z + width * across
      );
      uvs.push(across, 1 - down);
    }
  }
  const index = [];
  for (let row = 0; row < CLOTH_ROWS; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The window's glazed opening. Its largest child by face area is the pane that fills
 * the frame; the opening is that pane pulled in by the frame's own thickness.
 */
function openingOf(win) {
  let pane = null;
  for (const child of win.children) {
    const box = new THREE.Box3().setFromObject(child);
    const size = box.getSize(new THREE.Vector3());
    const area = size.y * size.z;
    if (!pane || area > pane.area) pane = { box, area };
  }
  if (!pane) return null;

  const box = pane.box.clone();
  box.min.add(new THREE.Vector3(0, REVEAL_INSET, REVEAL_INSET));
  box.max.sub(new THREE.Vector3(0, REVEAL_INSET, REVEAL_INSET));
  return box;
}

/**
 * The room-side face of the wall the window sits in — the surface the rod's brackets
 * are fixed to. The wall is found by overlap with the window rather than by name.
 *
 * Containment is the wrong test here: the window group carries a sill board that runs
 * wider than the wall itself, so the window's box is not inside the wall's.
 */
function mountWallFaceOf(model, win) {
  const walls = model.getObjectByName('walls');
  if (!walls) return null;

  const winBox = new THREE.Box3().setFromObject(win);
  let best = null;
  for (const child of walls.children) {
    if (child.name === 'floor' || child.name === 'ceiling') continue;
    const box = new THREE.Box3().setFromObject(child);
    const overlap = overlapVolume(box, winBox);
    if (!best || overlap > best.overlap) best = { box, overlap };
  }
  if (!best || best.overlap <= 0) return null;

  // Of the wall's two faces, the room's is whichever is nearer the window's own
  // room-side edge.
  const { min, max } = best.box;
  return Math.abs(min.x - winBox.min.x) <= Math.abs(max.x - winBox.min.x) ? min.x : max.x;
}

function overlapVolume(a, b) {
  const span = (axis) =>
    Math.max(0, Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]));
  return span('x') * span('y') * span('z');
}

/**
 * Scales the curtain to the opening's width and to the drop from the rod to the floor,
 * then hangs it with its brackets on the wall, centred across the opening.
 *
 * The scale is **not** uniform: a curtain's folds run vertically, so stretching it to
 * the room's drop reads as a longer curtain rather than a distorted one. Depth is held
 * to `DEPTH`, which flattens the pleats but keeps the curtain out of the desk.
 * Under the quarter turn, local x is world z (the width) and local z is world x.
 */
function fitToOpening(curtain, opening, wallFace, floorTop) {
  const current = new THREE.Box3().setFromObject(curtain).getSize(new THREE.Vector3());
  const wanted = opening.getSize(new THREE.Vector3());

  const rodTop = opening.max.y + HEAD_RISE;
  const width = (wanted.z * OVERSIZE) / Math.max(current.z, 1e-6);
  const drop = (rodTop - floorTop - HEM_GAP) / Math.max(current.y, 1e-6);
  const depth = DEPTH / Math.max(current.x, 1e-6);
  curtain.scale.set(width, drop, depth);
  curtain.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(curtain);
  const center = box.getCenter(new THREE.Vector3());

  // Brackets against the wall (the room is its low-x side), rod's top at `rodTop`.
  const target = new THREE.Vector3(wallFace, rodTop, opening.getCenter(new THREE.Vector3()).z);
  const anchor = new THREE.Vector3(box.max.x, box.max.y, center.z);

  const delta = target.sub(anchor);
  const parent = curtain.parent;
  const origin = parent.worldToLocal(new THREE.Vector3());
  curtain.position.copy(parent.worldToLocal(delta).sub(origin));
  curtain.updateMatrixWorld(true);
}

/**
 * Repaints the model's materials to the room's palette. Safe to mutate in place: this
 * GLB is loaded once, so nothing else shares these materials.
 *
 * `keepColor` opts them out of `darkenScene()` — the colours here are authored, and
 * that pass would tint them a second time.
 */
function paint(mesh) {
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
    const spec = PAINT[material?.name];
    if (!spec) continue;
    material.color.setHex(spec.color);
    material.roughness = spec.roughness;
    material.metalness = spec.metalness;
    material.userData.keepColor = true;
  }
}
