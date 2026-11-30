import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { materialsOf } from './materials.js';
import { sketchObject, print, printMaterial, litPrint, onQuad, STYLE } from './sketch.js';

/**
 * The two Apple Pro Display XDRs: the main one on the monitor riser, and a second
 * standing beside it, portrait, on a position set by hand. Run `npm run apple` to
 * (re-)import the model and its Draco decoder.
 *
 * One module for both, the way `deskApple.js` owns four products: they are the same
 * display, and split apart they would repeat the scale, the shadow flags and the
 * seating twice over.
 *
 * Like the MacBook, the source is authored in metres, Y-up, standing on y = 0 and
 * centred on its stand's footprint — so it only needs scaling and seating.
 *
 * The second one then turns portrait, and only its panel does: the screen and its shell
 * roll a quarter turn about the mount's centre while the stand and the mount plate stay
 * square, so the plate's bolts keep facing the stand they bolt to. That is possible
 * because the plate is a node of its own in the GLB — `scripts/split-display-mount.py`
 * is what cut it out — so nothing here has to cut geometry or hold a seam together.
 */

/**
 * The display's one model, cut for the sketch theme:
 *
 *     npm run shrink:parts -- proDisplayXdr --drop nssRtVtXVzpjuEl,KDNlYFMSPLuuFmB \
 *       --keep <the twelve other materials> 512 85 --coarse \
 *       --no-textures --keep-textures YZsKmgdmwlRdfBy
 *
 * 4.65 MB to 150 KB. Before the theme it was 565 KB, behind a 149 KB lite shown while it
 * downloaded; at 150 the placeholder cost more than it saved, so there is only this. The sketch theme paints every
 * part flat, so only the screen (`YZsKmgdmwlRdfBy`) keeps its maps, at 512 since it is
 * the picture. Of the 253k triangles, 224k were the 3D lattice on the display's back —
 * two materials, `nssRtVtXVzpjuEl` and `KDNlYFMSPLuuFmB` — sitting in a plate
 * (`WMVfKEaOnnOqrKt`) whose holes were a cut-out texture. They are dropped, the plate is
 * drawn solid and flat, and the holes are printed from the plate's own cells instead
 * (`holesOf()`, which is why the plate keeps its UVs).
 * The bezel, stand, mount and recess keep every triangle the import had; 29k in all.
 * Normals stay too: the ink pass draws its folds from them.
 *
 * The `panel` and `xdr_mount` nodes `PANEL` and `MOUNT` look up by name survive all of
 * it, as does the mount split that `scripts/split-display-mount.py` produced.
 */
export const MODEL_URL = 'models/proDisplayXdr.glb';

/**
 * How the sketch theme (`sketch.js`) draws the display. Sizes are in the geometry's own
 * units, which are centimetres here: the GLB's root node carries the 0.01 that `SCALE`
 * undoes.
 *
 * - Every piece under 2.5 cm across is dropped: the bolts, the screw heads, the blob of
 *   a fitting beside the mount. The ports are printed instead (`printBack()`).
 * - The back plate (`WMVfKEaOnnOqrKt`) becomes one flat quad over the whole back. It was
 *   a plate cut full of holes, every rim of which inked as a dot, on a surface that is
 *   flat; the quad also covers the band of shell between its two strips.
 * - The plate and the shell round it are one part, so their join draws no seam.
 */
const SKETCH_OPTIONS = {
  minSize: 2.5,
  flatten: ['WMVfKEaOnnOqrKt'],
  together: [['WMVfKEaOnnOqrKt', 'MSkMQXmvZdOsszM']],
};

/** The back plate, which `printBack()` prints on. */
const BACK = 'WMVfKEaOnnOqrKt';

/** Metres (the model's units) to this scene's centimetres. */
const SCALE = 100;

/**
 * Where the main display stands, in world centimetres — set by hand in edit mode and
 * copied out of its readout.
 *
 * This is the one knob for the whole cluster: the riser is built under this point
 * (`addDeskAccessories` in `deskAccessories.js`) and the ScreenBar hangs off the display
 * itself (`screenbar.js`), so moving the monitor is moving these two numbers. Height is
 * not among them — that still comes off the riser's top face.
 */
export const MAIN_DISPLAY_ANCHOR = { x: -4.0, z: -115.5 };

/** The screen and its shell, the one part of the display that turns. */
export const PANEL = 'panel';

/** The mount plate, whose centre the panel turns about — it sits on the screen's axis. */
const MOUNT = 'xdr_mount';

/**
 * Where the second display ended up, in world centimetres and degrees — set by hand in
 * edit mode and copied out of its readout. Absolute rather than measured off the desk:
 * it was walked well clear of the right-hand corner it first stood in, so a corner is
 * no longer what places it. Scale is the loader's, so only these two are kept.
 */
const SIDE_TRANSFORM = {
  // y is the desk surface: the riser no longer reaches under this one, so it stands
  // on the desk itself rather than on the plate.
  position: [-63.9, 85.4, -107.7],
  rotationY: 20,
};

/** Loads the main display and stands it on the riser's top surface. */
export async function addProDisplay(parent, riser) {
  if (!riser) return null;

  const display = await loadDisplay(parent, 'Pro_Display_XDR');
  standOnRiser(display, riser);

  return display;
}

/** Loads the second display, turns its panel portrait and sets it where it was left. */
export async function addSideDisplay(parent) {
  const display = await loadDisplay(parent, 'Pro_Display_XDR_2');

  // Before the yaw: the portrait turn takes the screen's axis to be world Z, which it
  // only is while the display still faces straight forward.
  turnPanelPortrait(display);
  placeSideDisplay(display);

  return display;
}

/** Puts the second display on its hand-set world position and yaw. */
function placeSideDisplay(display) {
  const parent = display.parent;

  display.rotation.set(0, THREE.MathUtils.degToRad(SIDE_TRANSFORM.rotationY), 0, 'YXZ');
  display.position.copy(
    parent.worldToLocal(new THREE.Vector3().fromArray(SIDE_TRANSFORM.position))
  );
  display.updateMatrixWorld(true);
}

/**
 * Loads one display, draws it in the sketch theme and scales it to the scene.
 *
 * What comes back is a wrapper group, not the GLB's own scene: the name, scale and
 * position live on it — the ScreenBar, the cables and the résumé anchors all find
 * `Pro_Display_XDR` by name.
 */
export async function loadDisplay(parent, name) {
  const model = (await loadGLB(MODEL_URL)).scene;
  prepare(model);
  solidify(model);
  // Read before the plate is flattened, which throws its cells away.
  let plate = null;
  model.traverse((node) => {
    if (node.isMesh && materialsOf(node)[0]?.name === BACK) plate = node;
  });
  const holes = plate ? holesOf(plate.geometry) : null;
  sketchObject(model, STYLE.display, SKETCH_OPTIONS);
  simplifyArm(model);
  printBack(model, holes);

  const display = new THREE.Group();
  display.name = name;
  display.scale.setScalar(SCALE);
  display.add(model);

  // Parented before measuring: the model root carries an offset, so a box taken
  // while the display is still detached would be in the wrong frame.
  parent.add(display);
  display.position.set(0, 0, 0);
  display.updateMatrixWorld(true);

  return display;
}

/** Shadow flags every mesh of a display carries. */
function prepare(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
}

/**
 * Draws the cut-out materials solid. The back plate carried its holes as an alpha mask,
 * and with the lattice behind them gone they would open straight onto the inside of the
 * shell.
 */
function solidify(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    for (const mat of materialsOf(node)) {
      if (!mat.alphaTest) continue;
      mat.alphaTest = 0;
      mat.transparent = false;
      mat.needsUpdate = true;
    }
  });
}


/**
 * The arm between the stand and the panel, in its node's own centimetres. Seen from the
 * side it is a stadium — straight top and bottom, round at the stand end and the panel
 * end — and it is flat across its width. The bar is `xdr_recess_5`; the model builds the
 * joint round it from eight more parts (a recess ring, screw heads, sockets, side caps,
 * end plates).
 */
const ARM = { part: 'xdr_recess_5', width: 8.8, thickness: 3.2, from: -14.6, to: -2.8 };

/**
 * The arm's details after the original, in the same units, all of them printed rather
 * than modelled: the round mount plate the arm sits in on the panel's back (drawn by
 * `printBack()`), and on each side face of the arm a border `inset` in from its edge and
 * the screw at the middle of each round end — a countersunk ring, the flat head in it,
 * and a hexagon socket (`printArmFaces()`). Modelled, each was a step of a millimetre or
 * two, and wherever its edge sloped away from the camera the ink lost it: the circles
 * broke as the view turned. A print reads the same from every side.
 */
const JOINT = {
  plate: { radius: 4.4 },
  border: { inset: 0.1 },
  screw: { ring: 0.9, head: 0.6, socket: 0.24 },
};

/** The arm's long edges, rounded off this far. */
const ARM_ROUNDING = 0.3;

/**
 * Draws the arm as the one bar it reads as. Each of the joint's parts is small and
 * finely faceted, and together they inked as a knot of hatching; the bar alone, its
 * round ends and rounded long edges smooth enough to draw no facet lines, is the shape a
 * drawing gives it. The rest of the joint is hidden. Its details are printed on
 * (`printArmFaces()`).
 */
function simplifyArm(model) {
  const bar = model.getObjectByName(ARM.part);
  if (!bar) return;
  const r = ARM.thickness / 2;
  const half = (ARM.to - ARM.from) / 2 - r;
  // The bevel rounds the long edges and grows the shape by its size, so the profile
  // starts that much smaller and the bar keeps the original's outer size.
  const geometry = new THREE.ExtrudeGeometry(stadium(half, r - ARM_ROUNDING), {
    depth: ARM.width - ARM_ROUNDING * 2,
    bevelEnabled: true,
    bevelThickness: ARM_ROUNDING,
    bevelSize: ARM_ROUNDING,
    bevelSegments: 4,
    curveSegments: 16,
  });
  toArmAxes(geometry);
  geometry.translate(-ARM.width / 2 + ARM_ROUNDING, (ARM.from + ARM.to) / 2, 0);
  geometry.userData.simplified = true;
  bar.geometry.dispose();
  bar.geometry = geometry;

  for (const name of ['xdr_mount', 'xdr_recess']) {
    model.getObjectByName(name)?.traverse((node) => {
      if (node.isMesh && node !== bar) node.visible = false;
    });
  }
  printArmFaces(bar, half, r - ARM_ROUNDING);
}

/** A stadium centred on the origin: straight for `half` each way, round ends of `r`. */
function stadium(half, r) {
  const shape = new THREE.Shape();
  shape.moveTo(-half, -r);
  shape.lineTo(half, -r);
  shape.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(-half, r);
  shape.absarc(-half, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return shape;
}

/**
 * Turns a shape extruded along z into the arm's axes: the shape's x runs along the arm
 * (y), its y through the arm's thickness (z), and the extrusion across its width (x).
 */
function toArmAxes(geometry) {
  geometry.applyMatrix4(new THREE.Matrix4().set(
    0, 0, 1, 0,
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 1,
  ));
}

/**
 * Prints the arm's two side faces — the extrusion's caps, whose UVs are the profile's
 * own centimetres — with the border and the two screws, in a material of their own; the
 * bar's sides keep the plain paint. `half` and `r` are the cap's straight half-length
 * and the radius of its round ends.
 */
function printArmFaces(bar, half, r) {
  const width = (half + r) * 2;
  const height = r * 2;
  const draw = (ctx) => {
    // The border, just inside the face's edge.
    const inset = JOINT.border.inset;
    ctx.beginPath();
    ctx.moveTo(-half, -(r - inset));
    ctx.lineTo(half, -(r - inset));
    ctx.arc(half, 0, r - inset, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-half, r - inset);
    ctx.arc(-half, 0, r - inset, Math.PI / 2, (3 * Math.PI) / 2);
    ctx.stroke();

    // The screws: ring, head, hexagon socket.
    const { ring, head, socket } = JOINT.screw;
    for (const x of [-half, half]) {
      for (const radius of [ring, head]) {
        ctx.beginPath();
        ctx.arc(x, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * socket, Math.sin(a) * socket);
      }
      ctx.closePath();
      ctx.stroke();
    }
  };
  // The caps' UVs run from -width/2 to width/2 across and -r to r up: onto 0…1.
  const toField = new THREE.Matrix3().set(1 / width, 0, 0.5, 0, 1 / height, 0.5, 0, 0, 1);
  // The screw's ring and head are 3 mm apart, so its lines stay finer than that.
  const printed = printMaterial(`#${bar.material.color.getHexString()}`, width, height, draw, { toField, finest: 0.08 });
  printed.name = bar.material.name;
  // On the Paralives look's silver the caps' print is lit with it (`litPrint()`).
  const faces = bar.material.userData.paralives ? litPrint(printed, bar.material) : printed;
  // ExtrudeGeometry's groups: 0 the caps, 1 the sides.
  bar.material = [faces, bar.material];
}

/**
 * Measured off the original model (`tmp/originals/proDisplayXdr.orig.glb`), in the
 * panel's own centimetres. The band between the two hole areas carries, right of the
 * mount as seen from behind: the Apple logo, four ports, and the name.
 */
const BAND = {
  logo: new THREE.Vector3(-8.13, -2.73, -0.04),
  ports: [-11.9, -13.35, -14.8, -16.3],
  name: -21.2,
};

/**
 * The finest the back's lines are drawn, as a half-width in centimetres: neighbouring
 * holes are 2.8 mm apart, so a line any wider would run them together from afar.
 */
const BACK_FINEST = 0.09;

/** A lattice hole's radius against its cell's width: the circle the cell's map draws. */
const HOLE = 0.44;

/**
 * The back's lattice, one hole per hexagonal cell of the model's plate: each cell
 * is a fan round a centre vertex, which its circle map is centred on (UV 1.5, 0.5).
 * Returns each hole's centre, in the plate's own space, and the cells' width.
 */
function holesOf(geometry) {
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const centres = [];
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(uv.getX(i) - 1.5) < 0.01 && Math.abs(uv.getY(i) - 0.5) < 0.01) {
      centres.push(new THREE.Vector3().fromBufferAttribute(position, i));
    }
  }
  // The cell width: the nearest neighbour across a row.
  let width = Infinity;
  for (const c of centres.slice(0, 40)) {
    for (const d of centres) {
      const dx = Math.abs(d.x - c.x);
      if (dx > 0.1 && Math.abs(d.z - c.z) < 0.01) width = Math.min(width, dx);
    }
  }
  return { centres, width: Number.isFinite(width) ? width : 2.28 };
}

/**
 * Prints the back in marker, to the original's layout: the lattice holes as ink
 * circles (where the plate's cells were, see `holesOf()`), and on the band the logo,
 * the four ports — one Thunderbolt, three USB-C — and the name.
 */
function printBack(model, holes = null) {
  let back = null;
  model.traverse((node) => {
    if (node.isMesh && node.material?.name === BACK && node.geometry.userData.quad) back = node;
  });
  if (!back) return;
  const at = (point) => onQuad(back.geometry, point);
  const band = (x) => at(new THREE.Vector3(x, BAND.logo.y, BAND.logo.z));

  print(back, (ctx) => {
    if (holes) {
      const radius = holes.width * HOLE;
      for (const centre of holes.centres) {
        const [x, y] = at(centre);
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // The round mount plate the arm sits in, centred on the arm.
    const [px, py] = at(new THREE.Vector3(0, BAND.logo.y, 0));
    ctx.beginPath();
    ctx.arc(px, py, JOINT.plate.radius, 0, Math.PI * 2);
    ctx.stroke();

    const [lx, ly] = at(BAND.logo);
    drawAppleLogo(ctx, lx, ly, 2.0);

    BAND.ports.forEach((portX, i) => {
      const [x, y] = band(portX);
      // Upright, as the display's ports stand.
      roundedSlot(ctx, x, y, 0.32, 0.95);
      if (i === 0) drawBolt(ctx, x, y - 0.95, 0.45);
    });

    const [nx, ny] = band(BAND.name);
    ctx.font = '500 1px "Avenir Next", "Helvetica Neue", Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Pro Display XDR', nx, ny);
  }, { finest: BACK_FINEST });
}

/** A USB-C port: a pill outline, centred on (x, y), its ends round on the short side. */
function roundedSlot(ctx, x, y, width, height) {
  const r = Math.min(width, height) / 2;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, r);
  ctx.stroke();
}

/** The Thunderbolt mark: a small lightning bolt, centred on (x, y), `size` tall. */
function drawBolt(ctx, x, y, size) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(x + 0.1 * s, y - 0.5 * s);
  ctx.lineTo(x - 0.25 * s, y + 0.05 * s);
  ctx.lineTo(x + 0.02 * s, y + 0.05 * s);
  ctx.lineTo(x - 0.1 * s, y + 0.5 * s);
  ctx.lineTo(x + 0.25 * s, y - 0.08 * s);
  ctx.lineTo(x - 0.02 * s, y - 0.08 * s);
  ctx.closePath();
  ctx.fill();
}

/** An apple with a bite and a leaf, drawn solid, centred on (x, y), `size` across. */
function drawAppleLogo(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0.5, 0.3);
  ctx.bezierCurveTo(0.58, 0.24, 0.8, 0.22, 0.88, 0.37);
  ctx.quadraticCurveTo(0.7, 0.48, 0.9, 0.64);
  ctx.bezierCurveTo(0.85, 0.8, 0.74, 0.96, 0.64, 0.96);
  ctx.bezierCurveTo(0.57, 0.97, 0.55, 0.93, 0.5, 0.93);
  ctx.bezierCurveTo(0.45, 0.93, 0.43, 0.97, 0.36, 0.96);
  ctx.bezierCurveTo(0.24, 0.95, 0.1, 0.73, 0.1, 0.56);
  ctx.bezierCurveTo(0.1, 0.36, 0.26, 0.25, 0.4, 0.27);
  ctx.bezierCurveTo(0.45, 0.28, 0.47, 0.3, 0.5, 0.3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.5, 0.25);
  ctx.bezierCurveTo(0.49, 0.14, 0.57, 0.05, 0.67, 0.04);
  ctx.bezierCurveTo(0.68, 0.15, 0.6, 0.24, 0.5, 0.25);
  ctx.fill();
  ctx.restore();
}

/** Sits the display's foot on the riser's top face, at MAIN_DISPLAY_ANCHOR. */
function standOnRiser(display, riser) {
  riser.updateMatrixWorld(true);

  const top = riser.getObjectByName('riser top');
  if (!top) return;

  // Height off the riser, position across the desk from the anchor.
  const box = new THREE.Box3().setFromObject(display);
  const target = top.getWorldPosition(new THREE.Vector3());
  target.x = MAIN_DISPLAY_ANCHOR.x;
  target.z = MAIN_DISPLAY_ANCHOR.z;

  const anchor = new THREE.Vector3(
    box.getCenter(new THREE.Vector3()).x,
    box.min.y,
    box.getCenter(new THREE.Vector3()).z
  );

  // Both are world-space; the parent carries its own offset, so convert the delta.
  const delta = target.sub(anchor);
  const parent = display.parent;
  const origin = parent.worldToLocal(new THREE.Vector3());
  display.position.copy(parent.worldToLocal(delta).sub(origin));
  display.updateMatrixWorld(true);
}

/**
 * Rolls the panel a quarter turn into portrait, leaving the stand and the joint alone.
 *
 * The display faces straight forward with no yaw of its own, so the axis through the
 * screen is world Z and turning about it stands the panel on its short edge. The turn
 * pivots on the mount rather than on the display's origin, which sits down at the
 * stand's foot: turning about that would swing the screen away sideways instead of
 * rotating it where it stands.
 *
 * The joint stays behind: `xdr_mount` — the arm's plate — and `xdr_recess`, the recess
 * it seats into, are both nodes of their own, so the turn never reaches them. That is
 * right for both. The plate slots in one way up whichever way the screen faces, and the
 * recess it mates with has to keep facing it. `scripts/split-display-mount.py` is what
 * cuts them out; the recess's rim is a circle on the axis the panel turns about, so the
 * hole it leaves in the shell reads the same at any angle.
 */
export function turnPanelPortrait(display) {
  const panel = display.getObjectByName(PANEL);
  if (!panel) {
    console.warn(`[display] no "${PANEL}" node to turn portrait`);
    return;
  }

  const pivot = mountCentre(display);
  const turn = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    THREE.MathUtils.degToRad(90)
  );

  // T(pivot) · R · T(-pivot), left-multiplied onto where the panel already is: one
  // world-space turn about the pivot, so nothing has to be shifted back afterwards.
  const about = new THREE.Matrix4()
    .makeTranslation(pivot.x, pivot.y, pivot.z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));

  restoreWorld(panel, about.multiply(panel.matrixWorld));
}

/** Where the mount plate sits, in world space — the point the panel turns about. */
function mountCentre(display) {
  const mount = display.getObjectByName(MOUNT);
  return new THREE.Box3().setFromObject(mount ?? display).getCenter(new THREE.Vector3());
}

/** Puts an object onto a world matrix, through whatever its parent does to it. */
function restoreWorld(object, world) {
  const local = object.parent.matrixWorld.clone().invert().multiply(world);
  local.decompose(object.position, object.quaternion, object.scale);
  object.updateMatrixWorld(true);
}

