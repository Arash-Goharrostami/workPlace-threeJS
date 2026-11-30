import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { buildCable } from './cable.js';
import { currentLook } from './look.js';
import { paintSolderingKit } from './solderingKitPaint.js';

/**
 * A soldering kit on the desk: a silicone mat with the iron and a few circuit boards on
 * it, the soldering station standing on its own behind the mat, and the iron's lead
 * between them.
 *
 * The source is a Sketchfab download (`tmp/3DObjects/Soldering_Kit_PCB-…`), already a
 * GLB. `node scripts/split-soldering-kit.mjs <it>` cuts the station off the iron (the
 * source has them in one node) and drops the source's lead, then
 * `npm run shrink solderingKit 512` brings it to 66 KB. Every part shares one material,
 * so each gets a copy of its own under a name (`PARTS`), which `STYLE.solderingKit`
 * colours. The download came without the source's maps, so in the Paralives look the
 * station, the iron and the boards have their detail painted on per face instead
 * (`solderingKitPaint.js`), and the station's display is drawn.
 *
 * Loaded as one scene but stood as two props — `Soldering_kit` (the mat and what is on
 * it) and `Soldering_station` — each directly under the room with a spot of its own, so
 * edit mode picks, moves and reads out each one on its own.
 */
export const MODEL_URL = 'models/solderingKit.glb';

/** The model is in metres; the room in centimetres. Its sizes are real: the mat is 52 × 33 cm. */
const SCALE = 100;

/** The source's nodes, by the name their material copy takes. */
const PARTS = {
  Solder_Mat_Solder_Kit_0: 'Mat',
  Solder_Station: 'Station',
  Solder_Iron: 'Iron',
  PCB_Board_1_PCB_0: 'Board',
  PCB_Board_3_PCB_0: 'Board',
  PCB_Board_4_PCB_0: 'Board',
  PCB_Board_5_PCB_0: 'Board',
  PCB_Board_6_PCB_0: 'Board',
  CPU_PCB_0: 'Chip',
  CPU_Cover_PCB_0: 'Chip',
  PCB_Board_CPU_PCB_0: 'Chip',
  PCB_Board_LooseParts_PCB_0: 'Parts',
};

/**
 * Where each prop's origin sits, in world centimetres and degrees (`YXZ`, as edit mode's
 * readout prints it). The kit's origin is the source's, under the mat; the station's is
 * the middle of its foot. Set by hand in edit mode and copied out of its readout.
 */
const TRANSFORM = {
  // Arash's readout put it at x 91.5; 3.5 cm back from there the iron's tip, which
  // overhangs the mat, rests on the desk instead of past its front edge (x 77).
  position: [95, 85.4, -22.3],
  rotation: [0, -90.1, 0],
};
const STATION_TRANSFORM = {
  position: [106, 85.4, -50.5],
  rotation: [0, -90.1, 0],
};

/**
 * The iron's lead. Its ends are in the source's metres and follow the props: where it
 * leaves the station (its socket, on the back corner) and where it enters the iron (the
 * strain relief at its tail). `via` is the run between them, in world `[x, z]` cm, laid
 * on whatever is under each point — the mat's top or the desk's: out of the socket,
 * along the station's back and in front of the books (`Set_Book_3` starts at x 119.8,
 * z −34.8), and up over the mat's back edge (x 115.1) to the iron, coming into its tail along its axis. Authored, not derived, like the
 * room's other runs: move either prop far and re-dress it in edit mode.
 */
const LEAD = {
  socket: [-0.268, 0.017, -0.045],
  tail: [-0.1125, 0.0165, -0.025],
  via: [[117.6, -47.5], [117.8, -43.5], [117.4, -38.5], [117.2, -35.3], [114.4, -35.6], [108, -36.2], [102.7, -35.5]],
  /** A silicone lead is about 4 mm across; in cm. */
  radius: 0.2,
  color: 0x15161c,
};

/** Loads the kit at `SCALE`, its origin under the mat, station and all. The lab shows it as it is. */
export async function loadSolderingKit(parent) {
  const gltf = await loadGLB(MODEL_URL);
  const kit = gltf.scene;
  kit.name = 'Soldering_kit';

  const copies = {};
  for (const [node, name] of Object.entries(PARTS)) {
    kit.getObjectByName(node)?.traverse((mesh) => {
      if (!mesh.isMesh) return;
      copies[name] ??= Object.assign(mesh.material.clone(), { name });
      mesh.material = copies[name];
    });
  }
  sketchObject(kit, STYLE.solderingKit);
  if (currentLook() !== 'sketch') paintSolderingKit(kit);
  kit.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  // The station's broad front and the iron's grip shadowed themselves in streaks (acne),
  // as the sticky notes did.
  for (const name of ['Solder_Station', 'Solder_Iron']) {
    const mesh = kit.getObjectByName(name);
    if (mesh) mesh.receiveShadow = false;
  }

  kit.scale.setScalar(SCALE);
  parent.add(kit);
  kit.updateMatrixWorld(true);
  return kit;
}

/** Lays the kit where it was left, stands the station on its own spot and runs the lead. */
export async function addSolderingKit(parent) {
  const kit = await loadSolderingKit(parent);
  place(kit, TRANSFORM, parent);

  const station = standStation(kit, parent);
  place(station, STATION_TRANSFORM, parent);

  const lead = runLead(kit, station, parent);
  if (lead) parent.add(lead);
  return kit;
}

/** Puts `object` at a world-space `transform`, converted into `parent`'s own frame. */
function place(object, { position, rotation }, parent) {
  object.rotation.set(...rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  object.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(position)));
  object.updateMatrixWorld(true);
}

/**
 * Takes the station out of the kit into a prop of its own, `Soldering_station`, whose
 * origin is the middle of the station's foot and which carries the kit's scale. The
 * station's mesh keeps its place inside it, offset by that foot.
 */
function standStation(kit, parent) {
  const mesh = kit.getObjectByName('Solder_Station');
  const station = new THREE.Group();
  station.name = 'Soldering_station';
  station.scale.setScalar(SCALE);
  if (!mesh) return station;

  const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
  const foot = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
  station.add(mesh);
  mesh.position.sub(foot);
  station.userData.foot = foot;
  parent.add(station);
  return station;
}

/**
 * The iron's lead along `LEAD`: from the station's socket through `via` into the iron's
 * tail. Edit mode can re-dress it as any other cord.
 */
function runLead(kit, station, parent) {
  const iron = kit.getObjectByName('Solder_Iron');
  const mat = kit.getObjectByName('Solder_Mat_Solder_Kit_0');
  if (!iron || !mat || !station.userData.foot) return null;

  const socket = station.localToWorld(new THREE.Vector3().fromArray(LEAD.socket).sub(station.userData.foot));
  const tail = kit.localToWorld(new THREE.Vector3().fromArray(LEAD.tail));
  // Each point rests on the mat where it is over the mat, on the desk elsewhere — a
  // millimetre proud of it, which the spline's sag off the socket takes back.
  const matBox = new THREE.Box3().setFromObject(mat);
  const onTop = ([x, z]) => {
    const overMat = x >= matBox.min.x && x <= matBox.max.x && z >= matBox.min.z && z <= matBox.max.z;
    return new THREE.Vector3(x, (overMat ? matBox.max.y : TRANSFORM.position[1]) + LEAD.radius + 0.1, z);
  };

  return buildCable({
    name: 'Soldering_lead',
    points: [socket, ...LEAD.via.map(onTop), tail],
    radius: LEAD.radius,
    material: Object.assign(new THREE.MeshStandardMaterial({ name: 'Soldering_lead', color: LEAD.color, roughness: 0.9 }), {
      userData: { keepColor: true },
    }),
    parent,
  });
}
