import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, printMaterial, litPrint, STYLE } from './sketch.js';

/**
 * A Mac Pro tower on the floor beside the open box under the desk's right-hand
 * return. Run `npm run convert Mac_Pro` to (re-)import the model.
 *
 * The source is authored in this scene's centimetres at true size — 45 x 53.2 x 21.9,
 * a real tower's depth, height and width — but laid out with its depth along X, so it
 * needs a quarter turn to face the room.
 *
 * Cut for the sketch theme from the 10.2 MB source with
 *
 *     npm run shrink:parts -- macPro --drop <the INTERNALS below> \
 *       --keep PlscZKCkDvyYAPH --ratio 0.10 256 80 --coarse --no-textures
 *
 * to 115 KB (418 KB before the theme). The weight was geometry, and most of it was the
 * inside of the machine, seen only through the lattice's holes: with the lattice printed
 * solid those parts are dropped, and what is left is decimated as before, but for the
 * logos, which kept every triangle so their curve stays smooth. No map is shown any
 * more — everything is painted, and the lattice's one round hole is printed (see
 * `LATTICE`) — so none is kept. The cells keep their UVs, which the print runs on.
 */

export const MODEL_URL = 'models/macPro.glb';

/**
 * The lattice: front and back are each a field of small quads, every one showing the
 * same single round hole of a cut-out map across its own 0–1 UVs. In the sketch theme
 * each cell prints one ink circle instead — `HOLE` its radius, as a share of the cell,
 * read off that map — drawn finer from afar (`finest`, in cm) rather than run together.
 * A cell is 2.55 across, so neighbouring rings stand about 0.59 apart; a half-width of
 * 0.16 draws them 0.32 wide and still leaves half that gap clear. Finer than that (it
 * was 0.07) the rings thinned to grey hairlines from the chair, and faded out sooner.
 * Across the room a cell is a few pixels and even that pen is under one, so the print
 * is held (`hold`): the rings stay a pixel wide there, a dense honeycomb, not gone.
 */
const LATTICE = 'TjPEZGncNvObzCC';
const HOLE = 0.385;
const LATTICE_FINEST = 0.16;

/**
 * The parts inside the case — boards, fans, the black inner shell — which were only ever
 * seen through the lattice's holes. The printed lattice is solid, so they are hidden,
 * and the shrink drops them from the file too (see above). The rear I/O panel is not
 * among them: it fills an opening in the back.
 */
const INTERNALS = [
  'ZrYzvSROTDqODuV', 'QMMTQykzaTqbssH', 'wxGmKIeytYUmxsA', 'RtdcYDBMXjeYZGl',
  'JvSuPGqBQPzetyM', 'LNwIhajVGzdwYkW', 'PwDdEkNhQvBWTJh', 'CLyHDKnMKNyMLJm',
  'sOpKEfeBXGpUCAO', 'vTeynUkQqoWEQvO', 'LdkVQOZTEMPzskO', 'nxnNtoKyvmjSgRn',
  'VmTFdaSmKlRsdIQ', 'xCizVSQPKOdyiMO', 'xbEqEiRAfzMHawA_0', 'XyanMTNygllvpah',
  'qEjkkTOOFfvUKLv', 'GxTKlcCyLEmzGvK', 'LeEpAqTZvpUgIHr', 'VIOwlcpDfwzdlAv',
];

/** Turns the machine's front from -x round to +z, out towards the room. */
const FACE_ROOM = Math.PI / 2;

/**
 * A point known to be inside the box under the desk, used to feel out its panels.
 * Anywhere in the open volume does; this is roughly its middle.
 */
const PROBE = new THREE.Vector3(75, 30, -85);

/** Clear floor between the box's outer wall and the tower. */
const SIDE_GAP = 5;

/** How far forward of the box's own middle the tower stands, out towards the room. */
const FORWARD = 10;

/** Loads the tower and stands it on the floor alongside the box. */
export async function addMacPro(parent, desk, floor) {
  if (!desk || !floor) return null;

  const box = measureBox(desk);
  if (!box) return null;

  const tower = await loadMacPro();

  // Parented before measuring: the model root carries an offset of its own, so a box
  // taken while the tower is still detached would be in the wrong frame.
  parent.add(tower);
  tower.position.set(0, 0, 0);
  tower.updateMatrixWorld(true);

  standBeside(tower, box, floor);

  return tower;
}

/**
 * Loads the tower in the sketch theme, turned to face the room: painted aluminium, its
 * lattice printed in ink, its insides left out.
 */
export async function loadMacPro() {
  const tower = (await loadGLB(MODEL_URL)).scene;
  tower.name = 'Mac_Pro';
  tower.rotation.y = FACE_ROOM;
  tower.traverse((node) => {
    if (node.isMesh) node.castShadow = true;
  });
  // Every join between parts is inked whether or not the surface turns there: the
  // housing meets the frame in a groove too fine to show from across the room, which
  // drew as a dashed line otherwise, and the flush logo gets its outline.
  sketchObject(tower, STYLE.macPro, { hide: INTERNALS, creasesOnly: true });

  // On the Paralives look's silver the cell's hole is drawn into it and lit with it
  // (`litPrint()`); still held at any distance, still both sides.
  let cell = null;
  tower.traverse((node) => {
    if (!node.isMesh || node.material.name !== LATTICE) return;
    if (!cell) {
      const printed = latticeCell(cellSize(node.geometry));
      cell = node.material.userData.paralives ? litPrint(printed, node.material) : printed;
    }
    node.material = cell;
  });
  return tower;
}

/** One cell of the lattice, its hole drawn as an ink circle, shared by every cell. */
function latticeCell(size) {
  return printMaterial(STYLE.macPro.fill, size, size, (ctx) => {
    ctx.beginPath();
    ctx.arc(0, 0, size * HOLE, 0, Math.PI * 2);
    ctx.stroke();
  }, { finest: LATTICE_FINEST, hold: true, side: THREE.DoubleSide });
}

/**
 * How wide one lattice cell is, in cm: how far a step across a triangle goes in space
 * against how far it goes in UV, where one cell is one unit. The middle of all of them,
 * so a sliver at the lattice's edge cannot skew it.
 */
function cellSize(geometry) {
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const index = geometry.index;
  const at = (i) => (index ? index.getX(i) : i);
  const ratios = [];
  for (let i = 0; i < (index ? index.count : position.count); i += 3) {
    const a = at(i);
    const b = at(i + 1);
    const span = Math.hypot(uv.getX(b) - uv.getX(a), uv.getY(b) - uv.getY(a));
    if (span < 0.2) continue;
    const length = Math.hypot(
      position.getX(b) - position.getX(a),
      position.getY(b) - position.getY(a),
      position.getZ(b) - position.getZ(a)
    );
    ratios.push(length / span);
  }
  ratios.sort((x, y) => x - y);
  return ratios[Math.floor(ratios.length / 2)] ?? 2;
}

/**
 * Feels out the box under the desk by casting along each axis from a point inside it,
 * then once more from outside to find the far side of its right-hand panel. Measured
 * rather than written down so the placement survives a re-fitted desk.
 */
function measureBox(desk) {
  const caster = new THREE.Raycaster();
  const hit = (from, direction) => {
    caster.set(from, direction);
    return caster.intersectObject(desk, true)[0] ?? null;
  };

  const inside = hit(PROBE, new THREE.Vector3(1, 0, 0));
  if (!inside) return null;

  // Back at the same panel from well outside it: its first hit is the outer face.
  const outside = hit(
    new THREE.Vector3(inside.point.x + 50, PROBE.y, PROBE.z),
    new THREE.Vector3(-1, 0, 0)
  );

  return { outerX: (outside ?? inside).point.x, centreZ: PROBE.z + FORWARD };
}

/** Sets the tower's feet on the floor, its left side clear of the box's outer wall. */
function standBeside(tower, box, floor) {
  const floorY = new THREE.Box3().setFromObject(floor).max.y;

  const bounds = new THREE.Box3().setFromObject(tower);
  const centre = bounds.getCenter(new THREE.Vector3());

  const target = new THREE.Vector3(
    box.outerX + SIDE_GAP + (bounds.max.x - bounds.min.x) / 2,
    floorY,
    box.centreZ
  );
  const anchor = new THREE.Vector3(centre.x, bounds.min.y, centre.z);

  // Both are world-space; the parent carries its own offset, so convert the delta.
  const delta = target.sub(anchor);
  const parent = tower.parent;
  const origin = parent.worldToLocal(new THREE.Vector3());
  tower.position.copy(parent.worldToLocal(delta).sub(origin));
  tower.updateMatrixWorld(true);
}
