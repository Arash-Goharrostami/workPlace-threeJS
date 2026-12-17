import * as THREE from 'three';
import { sketchObject, STYLE } from './sketch.js';

/**
 * The room's floor. It shares `GreyMaterial` with the shell, so its material is
 * replaced under a name of its own (`STYLE.room.fills`, `STYLE.room.paralives.parts`)
 * before it is styled. The boards and their joints are the shader's (`floorWood`), laid
 * from the world position, so the floor needs no UVs.
 */

/** The name the floor is styled under. */
const FLOOR = 'room_floor';

/** Styles the floor. */
export function applyFloorMaterial(model) {
  const floor = model.getObjectByName('floor');
  if (!floor) return null;

  floor.updateMatrixWorld(true);
  floor.traverse((node) => {
    if (node.isMesh) node.material = new THREE.MeshBasicMaterial({ name: FLOOR });
  });
  sketchObject(floor, STYLE.room);
  return floor;
}
