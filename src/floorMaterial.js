import * as THREE from 'three';
import { projectPlanarUVs } from './wallMaterials.js';
import { printMaterial, sketchObject, STYLE } from './sketch.js';
import { currentLook } from './look.js';

/**
 * The room's floor, in the sketch theme: a flat warm grey with the tiles' joints
 * printed in ink, the way the chess board's squares are (`printMaterial()` in
 * `sketch.js`) — so a joint keeps the outline's weight on screen, near or far.
 *
 * It used to be the ceramic tiles of the WorkDesk3D project, three photographed maps;
 * the tiles are now only their joints. One tile is printed and repeated: the print is
 * a cross through the middle of a tile-sized square, and the floor's UVs count tiles,
 * so the field wraps tile by tile with no seam to show.
 *
 * The floor shares `GreyMaterial` with the shell and has no UVs of its own, so its
 * material is replaced, under a name of its own, and the mapping is projected here.
 */

/** A tile's side, in scene units (centimetres): the 0.30 m the floor is laid at. */
const TILE = 30;

/** The name the floor is painted under (`STYLE.room.fills`). */
const FLOOR = 'room_floor';

/** Paints the floor and prints its joints. */
export function applyFloorMaterial(model) {
  const floor = model.getObjectByName('floor');
  if (!floor) return null;

  floor.updateMatrixWorld(true);
  floor.traverse((node) => {
    if (node.isMesh) node.material = new THREE.MeshBasicMaterial({ name: FLOOR });
  });
  sketchObject(floor, STYLE.room);
  // The Paralives look's boards and their joints are the shader's (`floorWood`), from
  // the world position: no print over them and no UVs to lay it by.
  if (currentLook() !== 'sketch') return floor;

  const joints = printMaterial(STYLE.room.fills[FLOOR], TILE, TILE, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-TILE / 2, 0);
    ctx.lineTo(TILE / 2, 0);
    ctx.moveTo(0, -TILE / 2);
    ctx.lineTo(0, TILE / 2);
    ctx.stroke();
  });
  joints.name = FLOOR;
  const field = joints.uniforms.field.value;
  field.wrapS = field.wrapT = THREE.RepeatWrapping;
  field.needsUpdate = true;

  floor.traverse((node) => {
    if (!node.isMesh) return;
    projectPlanarUVs(node, { uAxis: 'x', vAxis: 'z', span: TILE });
    node.material = joints;
  });

  return joints;
}
