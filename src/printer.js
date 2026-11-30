import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { setupPrinterJob } from './printerJob.js';
import { setupPrinterSound } from './printerSound.js';
import { soundMuted } from './sound.js';
import { currentLook } from './look.js';

/**
 * The open-frame 3D printer standing on the desk's free right-hand arm — a gantry, a
 * heated bed, a spool on the crossbar and a stack of spare filament beside it. Run
 * `npm run convert 3D_Printer` to (re-)import the model.
 *
 * It replaced the low-poly `3d-printer` that `npm run apple` fetched — one 5,886-triangle
 * mesh that read as a box on the desk. The Sketchfab source is the same machine modelled
 * properly: a separate shell, spool stack and spools, and 2048² maps instead of the
 * baked-down set.
 *
 *     npm run shrink -- printer3d 256 85 --only _D_Printer,Filament_Spools
 *
 * takes it from 6.32 MB to 71 KB (404 KB at 1024² before the sketch theme). The atlas is
 * only read at load now, for the flat tones `loadPrinter()` paints with, and 256² holds
 * every part's colour; at 128² the spools' cardboard ran into the white. The `--only` list is the machine and the roll on its
 * crossbar, and it leaves two things behind. One is the rest of the source's scene — a
 * device shell and three printed firearm parts posed beside the machine, which belong to
 * whoever staged the render and not to this desk; dropping them takes the second material
 * and its three maps with it, which is most of that saving. The other is
 * `Filament_Spool_Stack`, the three rolls on the desk: `filamentSpools.js` cuts the same
 * original the other way and serves them as a model of their own, so that they are a prop
 * edit mode can pick and move without the printer. Re-importing brings all of it back, so
 * the flag has to come with it.
 *
 * The geometry is untouched: no simplify ratio, since detail is the whole point of the
 * swap. `printerJob.js` runs the carriage along the crossbar by bending the mesh's own
 * vertices, at the pace of the motors `printerSound.js` plays from the machine; the
 * per-frame step is left on `userData.update` for `main.js` to call, and the sound's
 * `start(camera)` on `userData.startSound`, for the opening click to call — audio needs
 * a gesture — its `setMuted` on `userData.setSoundMuted`, for the dock's button, and its
 * `setDucked` on `userData.setSoundDucked`, for the résumé to turn the motors down while
 * a prop is being read.
 *
 * Like the MacBook and the display, the source is Y-up, standing on y = 0 and centred on
 * its own footprint — so it only needs seating. It is 70 cm wide, 50 cm deep and 70 cm
 * tall, a little broader than the box it replaced.
 *
 * It is drawn in the sketch theme (`loadPrinter()`): the file carries one material,
 * `_D_Printer`, shared by the body and the roll on the crossbar, its colours in one atlas
 * — so each part is painted the flat tone its patch of the atlas is nearest to, and the
 * bed, which the atlas has as light as the frame, is told apart by where it is.
 */

export const MODEL_URL = 'models/printer3d.glb';

/**
 * The source is authored in centimetres, which is this scene's own unit — unlike the
 * Apple models beside it, which arrive in metres. It came in at 70 units tall and that
 * is the 70 cm it should be. The extra 8.5% is edit mode's: at true size the machine
 * looked slight beside the display, and this is where it settled.
 */
const SCALE = 1.085;

/**
 * How far the printer is turned off the desk's axis, in degrees — a few degrees
 * towards the chair, settled in edit mode, so it does not sit dead square to the wall.
 */
const TURN = -4.2;

/**
 * Where edit mode left the printer relative to where `standOnDesk()` centres it, in
 * scene centimetres. Applied after seating, so the centring is still measured live.
 */
const NUDGE = new THREE.Vector3(-0.8, 0, 0);

/** The one material the machine and its spool share, painted off its atlas. */
const MATERIAL = '_D_Printer';
/** The machine's own mesh, as against the spool on its crossbar. */
const BODY_MESH = '_D_Printer_3D_Printer_0';

/** Gap left between the laptop stand and the printer's near side. */
const SIDE_CLEARANCE = 6;

/** Gap left between the desk's back edge and the printer's back. */
const BACK_MARGIN = 8;

/**
 * Room kept clear on the printer's left for the filament stack — its 22 cm plus the gap
 * `filamentSpools.js` leaves. The machine is centred on what is left rather than on the
 * whole arm: the arm is about 79 cm and the two props together need 74, so centring the
 * printer alone would slide it left and stand the rolls over the laptop stand.
 */
const SPOOLS_ALLOWANCE = 24;

/** Loads the printer and stands it on the desk, clear of the laptop stand. */
export async function addPrinter(parent, deskBox, stand) {
  if (!deskBox) return null;

  const printer = await loadPrinter();
  printer.rotation.y = THREE.MathUtils.degToRad(TURN);

  // Parented before measuring: the model root carries an offset, so a box taken
  // while the printer is still detached would be in the wrong frame.
  parent.add(printer);
  printer.position.set(0, 0, 0);
  printer.updateMatrixWorld(true);

  standOnDesk(printer, deskBox, stand);
  printer.position.add(NUDGE);
  printer.updateMatrixWorld(true);

  const sound = setupPrinterSound(printer);
  // A room muted on an earlier visit starts muted (`sound.js`).
  sound.setMuted(soundMuted());
  printer.userData.update = setupPrinterJob(printer, sound).update;
  printer.userData.startSound = sound.start;
  printer.userData.setSoundMuted = sound.setMuted;
  printer.userData.setSoundDucked = sound.setDucked;

  return printer;
}

/**
 * Loads the printer in the sketch theme, at its scale: flat paint read off its own atlas
 * (`STYLE.printer`), inked. Colours go on per vertex so the body stays indexed, which is
 * how `printerJob.js` finds and moves the carriage.
 */
export async function loadPrinter() {
  const printer = (await loadGLB(MODEL_URL)).scene;
  printer.name = '3D_printer';
  printer.scale.setScalar(SCALE);
  printer.traverse((node) => {
    if (node.isMesh) node.castShadow = true;
  });
  // The atlas's tones by look: the sketch's paints, or the Paralives look's.
  const { palette } = currentLook() === 'sketch' ? STYLE.printer : STYLE.printer.paralives;
  sketchObject(printer, STYLE.printer, {
    byMap: { [MATERIAL]: { palette, perVertex: true } },
    // Its touch screen glows from the same material as the frame: not a display to
    // leave alone, as `sketchObject()` would take the biggest glowing mesh for.
    keepScreen: false,
  });
  paintBed(printer);
  return printer;
}

/**
 * The print bed's two pieces — the sheet and the plate under it — in the printer's own
 * frame, before its scale: anything wholly inside this box is the bed.
 */
const BED = new THREE.Box3(new THREE.Vector3(-15.5, 7, -16.5), new THREE.Vector3(15.5, 9.2, 16.5));

/**
 * Paints the bed charcoal. The atlas gives it the same light grey as the frame — its
 * darkness was the studio render's lighting — so it is told apart by where it is: each
 * connected piece of the body that lies wholly inside `BED`.
 */
function paintBed(printer) {
  const body = printer.getObjectByName(BODY_MESH);
  const colour = body?.geometry.getAttribute('color');
  if (!colour) return;
  const position = body.geometry.getAttribute('position');
  const index = body.geometry.getIndex();
  const count = position.count;

  // Pieces: vertices joined by the triangles, and by sharing a place (UV seams split them).
  const parent = new Int32Array(count).map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const join = (a, b) => {
    parent[find(a)] = find(b);
  };
  const at = new Map();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(position.getX(i) * 500)},${Math.round(position.getY(i) * 500)},${Math.round(position.getZ(i) * 500)}`;
    if (at.has(key)) join(i, at.get(key));
    else at.set(key, i);
  }
  for (let t = 0; t < index.count; t += 3) {
    join(index.getX(t), index.getX(t + 1));
    join(index.getX(t), index.getX(t + 2));
  }

  printer.updateMatrixWorld(true);
  const toPrinter = new THREE.Matrix4().copy(printer.matrixWorld).invert().multiply(body.matrixWorld);
  const inside = new Map();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const root = find(i);
    v.fromBufferAttribute(position, i).applyMatrix4(toPrinter);
    inside.set(root, (inside.get(root) ?? true) && BED.containsPoint(v));
  }
  const bed = new THREE.Color((currentLook() === 'sketch' ? STYLE.printer : STYLE.printer.paralives).bed);
  for (let i = 0; i < count; i++) {
    if (inside.get(find(i))) colour.setXYZ(i, bed.r, bed.g, bed.b);
  }
  colour.needsUpdate = true;
}

/**
 * Centres the printer across the desk top's free right-hand arm, less the room the
 * filament stack needs beside it, and sets it back against the desk's back edge. The arm
 * is measured live — it runs from the laptop stand's outer edge to the desk's own — so
 * the printer follows if either moves.
 */
function standOnDesk(printer, deskBox, stand) {
  const standBox = stand ? new THREE.Box3().setFromObject(stand) : null;
  const armMinX = standBox ? standBox.max.x + SIDE_CLEARANCE : deskBox.min.x;

  const box = new THREE.Box3().setFromObject(printer);
  const size = box.getSize(new THREE.Vector3());

  const target = new THREE.Vector3(
    (armMinX + SPOOLS_ALLOWANCE + deskBox.max.x) / 2,
    deskBox.max.y,
    deskBox.min.z + BACK_MARGIN + size.z / 2
  );

  const center = box.getCenter(new THREE.Vector3());
  const anchor = new THREE.Vector3(center.x, box.min.y, center.z);

  // Both are world-space; the parent carries its own offset, so convert the delta.
  const delta = target.sub(anchor);
  const parent = printer.parent;
  const origin = parent.worldToLocal(new THREE.Vector3());
  printer.position.copy(parent.worldToLocal(delta).sub(origin));
  printer.updateMatrixWorld(true);
}
