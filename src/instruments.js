import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { paintMultimeter } from './multimeterPaint.js';
import { dressDeskLamp } from './deskLamp.js';

/**
 * Three bench instruments on the desk's right, where the book piles used to stand: a
 * 20 MHz lab oscilloscope, a digital multimeter and an Icom R7000 receiver.
 *
 * The oscilloscope is `npm run convert Laboratory_Oscilloscope_20MHz`, then
 * `npm run shrink oscilloscope 1024 85 0.25` (13.8 MB, 287 K triangles → 380 KB; the
 * simplify is lossy, so its knobs and panel lettering are the thing to look at). The
 * other two are Sketchfab GLBs (`tmp/3DObjects/…`) copied into `public/models/` under
 * their `model-names.txt` names and run through `npm run shrink`: 955 → 45 KB and
 * 492 → 25 KB. Those two came without their maps, one material each: the receiver is
 * one flat colour (`STYLE.radioReceiver`), the multimeter is painted per piece in the
 * Paralives look (`multimeterPaint.js`, its `paint`). The oscilloscope has twenty
 * coloured materials and keeps them (`STYLE.own`).
 *
 * With them, beside the chess board: a Luxo L-1 architect's lamp, re-posed and lit at
 * night (`deskLamp.js`). `npm run convert Luxo_L-1P_Orange_Architects_Table_Lamp`, then
 * `npm run shrink deskLamp 1024 85` (9.77 MB → 656 KB, 24 K triangles). One material over
 * one atlas, read into deep grey and steel by `STYLE.deskLamp.palette` (`byMap`, its
 * `options`).
 */
export const MODELS = {
  oscilloscope: 'models/oscilloscope.glb',
  multimeter: 'models/multimeter.glb',
  radioReceiver: 'models/radioReceiver.glb',
  deskLamp: 'models/deskLamp.glb',
};

/**
 * Each instrument: `size` is the longer of its two horizontal extents in cm, since the
 * sources are each in a scale of their own; `position` is the centre of its underside,
 * in world centimetres, and `rotation` the editor readout's `YXZ` degrees. `scale`, when
 * present, is the editor's own scale on top of that fit. Set by hand in edit mode and
 * copied out of its readout; the multimeter stands on top of the receiver.
 */
export const INSTRUMENTS = [
  { name: 'Oscilloscope', url: MODELS.oscilloscope, style: STYLE.own, size: 40, position: [130.0, 85.5, -25.4], rotation: [0, -87.7, 0], scale: 0.654 },
  { name: 'Multimeter', url: MODELS.multimeter, style: STYLE.multimeter, paint: paintMultimeter, size: 19, position: [126.0, 95.7, 1.0], rotation: [0, -90, 0] },
  { name: 'Radio_receiver', url: MODELS.radioReceiver, style: STYLE.radioReceiver, size: 33, position: [130.6, 84.9, 1.0], rotation: [5.6, -97, 0], scale: 0.856 },
  // At the desk's front edge beside the chess board, lighting it at night where the candle
  // stood (`dress`: re-posed and lit, `deskLamp.js`). It has no foot, only a desk-insert
  // pin, so y sinks the pin into the top.
  { name: 'Desk_lamp', url: MODELS.deskLamp, style: STYLE.deskLamp, options: { byMap: { Material_001: { palette: STYLE.deskLamp.palette } } }, dress: dressDeskLamp, size: 45, position: [119.8, 78.9, 56.1], rotation: [0, 1.2, 0] },
];

/** Loads one instrument, sized and painted, at the origin. The lab shows it as it is. */
export async function loadInstrument(parent, spec) {
  const gltf = await loadGLB(spec.url);
  const model = gltf.scene;
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  sketchObject(model, spec.style, spec.options);
  // Detail the download's maps would have carried, painted on in the Paralives look.
  spec.paint?.(model);

  const group = new THREE.Group();
  group.name = spec.name;
  group.add(model);
  // Parented before measuring, so the box is taken in the room's frame.
  parent.add(group);
  group.updateMatrixWorld(true);

  let box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const across = Math.max(size.x, size.z);
  if (across > 0) model.scale.multiplyScalar(spec.size / across);
  group.updateMatrixWorld(true);

  // Recentre so the group's origin is the middle of the underside.
  box = new THREE.Box3().setFromObject(group);
  const centre = box.getCenter(new THREE.Vector3());
  model.position.sub(group.worldToLocal(new THREE.Vector3(centre.x, box.min.y, centre.z)));
  group.updateMatrixWorld(true);
  // After the fit, so a re-pose cannot move what the readout placed.
  spec.dress?.(model);
  return group;
}

/** Loads each and stands it where it was left. */
export async function addInstruments(parent) {
  const placed = [];
  for (const spec of INSTRUMENTS) {
    const group = await loadInstrument(parent, spec);
    group.rotation.set(...spec.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
    // About the group's origin, the underside's centre, so it stays on its point.
    if (spec.scale) group.scale.setScalar(spec.scale);
    // World-space placement, converted into `parent`'s own frame.
    group.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(spec.position)));
    group.updateMatrixWorld(true);
    placed.push(group);
  }
  return placed;
}

