import * as THREE from 'three';
import { forEachFace, piecesOf, paint } from './facePaint.js';

/**
 * The multimeter's colours, painted in code: the download came without its maps (one
 * flat grey material), so each face takes the colour of the piece it belongs to, read
 * off the model's Sketchfab render — a charcoal body with red strips in its bumper, a
 * black dial, one red and one black lead, each with its plug and its probe. The display
 * is drawn on (`addDisplay`). The panel's printing is not painted.
 *
 * The source lies flat in its own units (about centimetres), top face up (+y), display
 * end toward −z; the leads and probes lie off its +x side. Its pieces are told apart by
 * their bounds, not by vertex order, which Draco reshuffles.
 */
const COLOURS = {
  body: 0x2a2b2f,
  strip: 0xc4282e,
  dial: 0x1a1b1e,
  red: 0xc4282e,
  black: 0x1e1f22,
  tip: 0xb9bec4,
};

/** The display's recess on the top face, in the source's units. */
const DISPLAY = { x: 0, z: -4.8, y: 0.75, width: 5.0, depth: 0.9 };

/** A probe's metal tip: this far from its −z end. */
const TIP = 1.0;

/** Paints the multimeter's one mesh and draws its display. Run after the look has made the material. */
export function paintMultimeter(model) {
  let mesh = null;
  model.traverse((node) => { if (node.isMesh) mesh ??= node; });
  if (!mesh) return;

  const { face } = piecesOf(mesh.geometry);
  const boxes = new Map();
  forEachFace(mesh.geometry, (c, n, f) => {
    if (!boxes.has(face[f])) boxes.set(face[f], new THREE.Box3());
    boxes.get(face[f]).expandByPoint(c);
  });
  const colourOf = new Map([...boxes].map(([piece, box]) => [piece, pieceColour(box)]));

  paint(mesh, (c, n, f) => {
    const colour = colourOf.get(face[f]);
    if (typeof colour === 'function') return colour(c, n);
    return colour;
  });
  addDisplay(mesh);
}

/** A piece's colour from its bounds, or a function of the face for the body and probes. */
function pieceColour(box) {
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  if (Math.abs(centre.x) < 1 && size.x > 6) return bodyColour;
  if (Math.abs(centre.x) < 1) return COLOURS.dial;
  // The plugs sit in the jacks: the red one nearer the display.
  if (size.z < 1.2) return centre.z < 4.5 ? COLOURS.red : COLOURS.black;
  if (size.x < 2.5 && size.z > 11) {
    const colour = centre.x < 11.3 ? COLOURS.red : COLOURS.black;
    return (c) => (c.z < box.min.z + TIP ? COLOURS.tip : colour);
  }
  // The leads: the red one ends at the nearer probe.
  return box.max.x < 11 ? COLOURS.red : COLOURS.black;
}

/**
 * The body: charcoal, with red in the bumper — along both long sides, and in two short
 * runs either side of the middle at each end. The bumper's top stays charcoal.
 */
function bodyColour(c, n) {
  const top = n.y > 0.9 && c.y > 0.95;
  if (top || c.y < -0.2) return COLOURS.body;
  if (Math.abs(c.x) > 3.25 && Math.abs(c.z) < 5) return COLOURS.strip;
  if (Math.abs(c.z) > 6.1 && Math.abs(n.z) > 0.7 && Math.abs(c.x) > 0.8 && Math.abs(c.x) < 2.8) return COLOURS.strip;
  return COLOURS.body;
}

/** The display: red digits on dark glass, unlit so it reads as lit day and night. */
function addDisplay(mesh) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 92;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#16100f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ff3a30';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 76px "Courier New", monospace';
  ctx.fillText('00.0', 470, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(DISPLAY.width, DISPLAY.depth),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  display.name = 'Multimeter_display';
  // Face up, the digits' top toward the display end (−z).
  display.rotation.x = -Math.PI / 2;
  display.position.set(DISPLAY.x, DISPLAY.y + 0.01, DISPLAY.z);
  mesh.add(display);
}
