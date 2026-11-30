import * as THREE from 'three';
import { forEachFace, piecesOf, paint } from './facePaint.js';

/**
 * The soldering kit's detail, painted in code. The source's own maps were never in the
 * download (its two materials are a flat 0.8 grey), so the station, the iron and the
 * boards are coloured per face from their geometry instead: each face takes the colour
 * of the part it belongs to, found by where it sits and which way it faces in the
 * source's own metres. The colours are the source's, read off its Sketchfab preview.
 *
 * The painting itself is `facePaint.js`'s.
 */

const STATION = {
  body: 0xc3c6cf,
  panel: 0x5a5e63,
  knob: 0x1f2124,
  holder: 0x2a2b2f,
  sponge: 0xe3cb3f,
  switch: 0xb8322a,
  socket: 0x1d1f22,
};
const IRON = { grip: 0xd5d8dc, sleeve: 0xaeb4ba, tip: 0x3a3d42, readout: 0xff7a2a, tail: 0x1d1e21 };
const BOARD = { pcb: 0x3d8a4e, chip: 0x1e2124, metal: 0xa9aeb3 };

/** The station's front panel: a sloped face, this way out. */
const PANEL_NORMAL = new THREE.Vector3(0, 0.774, 0.633).normalize();

/** A part above its board taller than this is a connector or a shield (metal), else a chip. */
const METAL_HEIGHT = 0.002;

/** Paints the station, the iron and the boards. Run after the look has made the materials. */
export function paintSolderingKit(kit) {
  const station = kit.getObjectByName('Solder_Station');
  if (station) paintStation(station);
  const iron = kit.getObjectByName('Solder_Iron');
  if (iron) paint(iron, ironColour);
  for (const name of ['PCB_Board_1_PCB_0', 'PCB_Board_3_PCB_0', 'PCB_Board_4_PCB_0', 'PCB_Board_5_PCB_0', 'PCB_Board_6_PCB_0']) {
    const board = kit.getObjectByName(name);
    if (board) paintBoard(board, true);
  }
  const parts = kit.getObjectByName('PCB_Board_LooseParts_PCB_0');
  if (parts) paintBoard(parts, false);
  for (const name of ['CPU_PCB_0', 'CPU_Cover_PCB_0', 'PCB_Board_CPU_PCB_0']) {
    const metal = kit.getObjectByName(name);
    if (metal) paint(metal, () => BOARD.metal);
  }
}

/** Box test in the source's metres: `[min, max]` on each axis. */
const inBox = (c, [x0, x1], [y0, y1], [z0, z1]) => c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1 && c.z >= z0 && c.z <= z1;

/**
 * The station: a light grey body with a dark front panel, the knob on it, the yellow
 * sponge in the top tray, the red switch and the dark sockets along the foot of the
 * front, and the iron holder on its side in black. Its display is drawn on the panel
 * (`addDisplay`), not painted.
 */
function paintStation(mesh) {
  const plane = panelPlane(mesh.geometry);
  paint(mesh, (c, n) => {
    // The holder starts where the body's right side ends (x −0.233): that side, facing out, is body.
    if (c.x > -0.234 && !(n.x > 0.9 && c.x < -0.2315)) return STATION.holder;
    if (inBox(c, [-0.346, -0.321], [0, 0.0135], [0.154, 0.167])) return STATION.switch;
    if (inBox(c, [-0.300, -0.254], [0, 0.0135], [0.150, 0.167])) return STATION.socket;
    const onPanel = n.dot(PANEL_NORMAL) > 0.995 && Math.abs(PANEL_NORMAL.dot(c) - plane) < 0.0008;
    if (inBox(c, [-0.305, -0.281], [0.041, 0.069], [0.117, 0.146]) && !onPanel) return STATION.knob;
    if (onPanel) return STATION.panel;
    if (inBox(c, [-0.338, -0.249], [0.0825, 0.0905], [0.003, 0.066])) return STATION.sponge;
    return STATION.body;
  });
  addDisplay(mesh, plane);
}

/**
 * The panel plane's offset along `PANEL_NORMAL`. Two layers face that way 3.5 mm apart —
 * the recessed panel and the frame round it — so it is the half-millimetre band that
 * carries the most area, which is the panel.
 */
function panelPlane(geometry) {
  const area = new Map();
  forEachFace(geometry, (c, n, face, size) => {
    if (c.x > -0.236 || n.dot(PANEL_NORMAL) < 0.995) return;
    const key = Math.round(PANEL_NORMAL.dot(c) * 2000);
    area.set(key, (area.get(key) ?? 0) + size);
  });
  let best = 0;
  let most = -1;
  for (const [key, a] of area) if (a > most) [best, most] = [key, a];
  return best / 2000;
}

/**
 * The station's temperature readout: orange digits on a dark glass, on the upper left of
 * the front panel beside the knob, as on the source. Unlit, so it reads as lit both day
 * and night, and kept out of the night pass's ink (`hidesInk`).
 */
function addDisplay(mesh, plane) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17120f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ff7a24';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 84px "Courier New", monospace';
  ctx.fillText('372', 8, 56);
  ctx.font = 'bold 42px "Courier New", monospace';
  ctx.fillText('°C', 166, 62);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(0.027, 0.011),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  display.name = 'Soldering_station_display';
  display.userData.hidesInk = true;
  // Up the slope, and the panel's outward normal: the plane's own y and z.
  const up = new THREE.Vector3(0, PANEL_NORMAL.z, -PANEL_NORMAL.y);
  const side = new THREE.Vector3().crossVectors(up, PANEL_NORMAL);
  display.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, PANEL_NORMAL));
  // Centred on the panel's upper left, just proud of it.
  const y = 0.0625;
  const z = (plane - PANEL_NORMAL.y * y) / PANEL_NORMAL.z;
  display.position.set(-0.3165, y, z).addScaledVector(PANEL_NORMAL, 0.0003);
  mesh.add(display);
}

/**
 * The iron, tail to tip: a black strain relief, the pale grip with its small orange
 * readout, then the metal sleeve and the dark tip.
 */
function ironColour(c) {
  if (c.z < -0.006) return IRON.tail;
  if (c.z > 0.150) return IRON.tip;
  if (c.z > 0.101) return IRON.sleeve;
  if (inBox(c, [-0.084, -0.073], [0.0265, 0.031], [0.049, 0.060])) return IRON.readout;
  return IRON.grip;
}

/**
 * A board: green where it is the board itself, and each part standing on it black (a
 * chip) or metal (a connector or shield, taller than `METAL_HEIGHT`). The parts are told
 * apart as connected pieces of the mesh. Loose parts have no board: all of it is parts.
 */
function paintBoard(mesh, hasBoard) {
  const geometry = mesh.geometry;
  const top = hasBoard ? boardTop(geometry) : -Infinity;
  const pieces = piecesOf(geometry);
  const pos = geometry.attributes.position;
  const height = new Map();
  const v = new THREE.Vector3();
  const base = new THREE.Box3().setFromBufferAttribute(pos).min.y;
  pieces.vertex.forEach((piece, i) => {
    v.fromBufferAttribute(pos, i);
    height.set(piece, Math.max(height.get(piece) ?? -Infinity, v.y - (hasBoard ? top : base)));
  });
  paint(mesh, (c, n, face) => {
    if (hasBoard && c.y <= top + 0.0004) return BOARD.pcb;
    return height.get(pieces.face[face]) > METAL_HEIGHT ? BOARD.metal : BOARD.chip;
  });
}

/** The board's top: the height carrying the most upward-facing area. */
function boardTop(geometry) {
  const area = new Map();
  forEachFace(geometry, (c, n, face, size) => {
    if (n.y < 0.99) return;
    const key = Math.round(c.y * 10000);
    area.set(key, (area.get(key) ?? 0) + size);
  });
  let best = 0;
  let most = -1;
  for (const [key, a] of area) if (a > most) [best, most] = [key, a];
  return best / 10000;
}
