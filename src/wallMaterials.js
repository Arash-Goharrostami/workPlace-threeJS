import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';

/**
 * The room's walls, in the sketch theme: flat slate navy, inked at every edge and
 * corner like the props (`STYLE.room`).
 *
 * They used to wear a photographed bare concrete, tinted navy and split into a lit and
 * an unlit tone so the faces the key light misses matched the rest. Flat paint takes
 * no light, so neither the photograph nor the split is wanted; the shadows the props
 * cast on them are drawn over the paint (`roomSketch.js`).
 *
 * In the Paralives look the same call draws them warm cream (`STYLE.room.paralives`),
 * taking the props' real shadows instead of the drawn ones.
 *
 * The walls share `GreyMaterial` with the window and the old chair, so the material is
 * replaced rather than mutated, under a name of its own the style paints by.
 */

/** Children of the `walls` group that are not walls. */
const NON_WALLS = new Set(['floor', 'ceiling']);

/** The name the walls are painted under (`STYLE.room.fills`). */
const WALL = 'room_wall';

/**
 * Paints every wall of the room. Call it after `extendBackWall()`, which stretches one
 * of them — the paint does not care, but the ink pass measures the final shape.
 */
export function applyWallMaterials(model) {
  const walls = model.getObjectByName('walls');
  if (!walls) return null;

  const named = new THREE.MeshBasicMaterial({ name: WALL });
  for (const child of walls.children) {
    if (NON_WALLS.has(child.name)) continue;
    child.updateMatrixWorld(true);
    child.traverse((node) => {
      if (node.isMesh) node.material = named;
    });
    sketchObject(child, STYLE.room);
  }

  return named;
}

/**
 * Writes a world-space planar mapping over the mesh's `uv`, using two world axes and
 * a fixed span in scene units — so the grain stays the same size whatever the surface
 * measures, rather than stretching to fit it. `channels` names the UV sets to fill;
 * three reads `aoMap` from `uv1`, so a material with AO needs both. `fit` instead
 * spans the box 0…1 on each axis, as a baked texture over the whole surface needs.
 */
export function projectPlanarUVs(mesh, { uAxis, vAxis, span, fit = false, channels = ['uv'] }) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const box = new THREE.Box3().setFromObject(mesh);
  const size = box.getSize(new THREE.Vector3());
  const uSpan = fit ? Math.max(size[uAxis], 1e-6) : span;
  const vSpan = fit ? Math.max(size[vAxis], 1e-6) : span;

  const vertex = new THREE.Vector3();
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    uv[i * 2] = (vertex[uAxis] - box.min[uAxis]) / uSpan;
    uv[i * 2 + 1] = (vertex[vAxis] - box.min[vAxis]) / vSpan;
  }

  for (const channel of channels) {
    geometry.setAttribute(channel, new THREE.BufferAttribute(uv, 2));
  }
}
