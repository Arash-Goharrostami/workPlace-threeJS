import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, printMaterial, litPrint, STYLE } from './sketch.js';
import { simplifyPieces } from './chess/simplify.js';
import { tonePaint } from './style.js';

/**
 * A wooden chess set standing on the desk, pieces in their opening ranks. Run
 * `npm run convert Chess_Set` to (re-)import it and
 * `npm run shrink -- chessSet 512 75 0.03 --no-textures --positions-only --coarse`
 * to bring it back to 96 KB, from a 50 MB source of 1.55 M triangles. The sketch theme
 * paints the set flat and prints the board's squares in code, so no texture is shown,
 * and the pieces are rebuilt from their measured shapes (`chess/simplify.js`), so the
 * geometry only has to hold where each surface is: no normals or UVs, and decimated
 * until it stalls (about 30 K triangles). The textures alone were 729 KB of the 1 MB.
 *
 * Every piece is a mesh of its own and the names survive the shrink, which the game
 * will lean on: `Piece_01_*` are the pawns, `_02_` rooks, `_03_` knights, `_04_` bishops
 * (three meshes each), `_05_` queens and `_06_` kings; the colour is in the material
 * name, `White_player_001` or `Black_Player_001`, and the board is `Chess_board`. So
 * nothing here merges geometry or renames materials — the set stays a tree of pieces.
 *
 * The source is far larger than life (the exporter's ×100), so it is scaled to
 * `BOARD_SIZE` across; its origin stays where the exporter put it, so the editor's
 * readout is exactly what `TRANSFORM` holds.
 */
export const MODEL_URL = 'models/chessSet.glb';
/** A small desk set: under half a tournament board. */
const BOARD_SIZE = 31.7;

/**
 * Where its origin sits, in world centimetres and degrees — set by hand in edit mode
 * and copied out of its readout, the rotation in that readout's own `YXZ` order.
 * Absolute, like the room's other dressed props: move the desk and it stays where it
 * is, and re-dressing it in edit mode is how it follows.
 */
const TRANSFORM = {
  position: [98.5, 85.4, 28.4],
  rotation: [0, 85.7, 0],
};

/** The board's grid, as a fraction of its half-width: the squares stop short of the frame. */
const GRID = 0.766;

/**
 * The finest a printed square edge is drawn, in cm. A square is about 3 cm, far from
 * the cap that keeps the monitor's dense lattice apart, so a grid line keeps the
 * outline's own weight almost all the way out.
 */
const BOARD_FINEST = 0.3;

/**
 * Loads the set in the sketch theme and scales it to `BOARD_SIZE` across, its origin
 * where the exporter put it. For the room `addChessSet()` places it; the lab shows it
 * as it is.
 */
export async function loadChessSet(parent) {
  const gltf = await loadGLB(MODEL_URL);
  const set = gltf.scene;
  set.name = 'Chess_set';
  // The source's fine rings and carving, traced in ink, read as scribble: the pieces are
  // simplified to their plain shapes first (see `chess/simplify.js`).
  simplifyPieces(set);
  sketchObject(set, STYLE.chess, { creasesOnly: true, sizeEach: true });
  set.traverse((node) => {
    if (node.isMesh) node.castShadow = true;
  });

  // Parented before measuring: the exporter's rotation and ×100 sit on nodes of their
  // own, so a box taken while the set is still detached would be in the wrong frame.
  parent.add(set);
  set.position.set(0, 0, 0);
  set.rotation.set(0, 0, 0);
  set.updateMatrixWorld(true);

  const size = new THREE.Box3().setFromObject(set).getSize(new THREE.Vector3());
  set.scale.setScalar(BOARD_SIZE / Math.max(size.x, size.z));
  set.updateMatrixWorld(true);

  printBoard(set);
  return set;
}

/** Loads the set and stands it where it was left, on the right-hand end of the desk. */
export async function addChessSet(parent) {
  const set = await loadChessSet(parent);
  set.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  // The placement is world-space but `parent` carries an offset of its own, so it has to
  // be converted into its local space.
  set.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(TRANSFORM.position)));
  set.updateMatrixWorld(true);
  return set;
}

/**
 * The board's squares, printed on its top the way the monitor's back is: the light
 * squares are the paper, the frame and the dark squares a charcoal fill, and every
 * square's edge is inked like the outline.
 *
 * The model's board is a plain box whose look is all texture, so its geometry is
 * swapped for the same box with a group per face — same mesh, same size, so the game
 * still picks squares off it and measures it as before — and the top face takes the
 * print while the rest keeps the paint.
 */
function printBoard(set) {
  let board = null;
  set.traverse((node) => {
    if (node.isMesh && node.name.startsWith('Chess_board')) board = node;
  });
  if (!board) return;

  board.geometry.computeBoundingBox();
  const box = board.geometry.boundingBox;
  const size = box.getSize(new THREE.Vector3());
  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  geometry.translate(...box.getCenter(new THREE.Vector3()).toArray());
  board.geometry.dispose();
  board.geometry = geometry;

  // The print is laid out in cm, the world's units: the board's own times its scale.
  const scale = board.getWorldScale(new THREE.Vector3());
  const width = size.x * scale.x;
  const height = size.z * scale.z;
  const paint = board.material;
  // A box's top face runs u with +x and v against z, and a print's y runs down: the
  // print's x, y are the board's own x, z.
  // On the Paralives look's ceramic the squares are toned (`tonePaint()`), printed into
  // the board and lit with it (`litPrint()`).
  const lit = Boolean(paint.userData.paralives);
  const printed = printMaterial(lit ? tonePaint(STYLE.chess.squares) : STYLE.chess.squares, width, height, (ctx) => {
    const half = (width / 2) * GRID;
    const pitch = (half * 2) / 8;
    // The frame and the dark squares in one fill, the light squares cut out of it.
    // The corner square at −x, −z is light, as on the model.
    ctx.beginPath();
    ctx.rect(-width / 2, -height / 2, width, height);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        if ((row + col) % 2 === 0) ctx.rect(-half + col * pitch, -half + row * pitch, pitch, pitch);
      }
    }
    ctx.fill('evenodd');
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) {
      ctx.moveTo(-half + k * pitch, -half);
      ctx.lineTo(-half + k * pitch, half);
      ctx.moveTo(-half, -half + k * pitch);
      ctx.lineTo(half, -half + k * pitch);
    }
    ctx.stroke();
  }, { fill: paint.color, finest: BOARD_FINEST });
  printed.name = paint.name;
  const top = lit ? litPrint(printed, paint) : printed;
  // BoxGeometry's groups: +x, −x, +y (the top), −y, +z, −z.
  board.material = [paint, paint, top, paint, paint, paint];
}
