import * as THREE from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';

const down = new THREE.Vector3(0, -1, 0);

export function deskHeight(cube, root) {
  const desk = cube.parent.getObjectByName('Desk_replacement');
  if (desk) {
    desk.updateWorldMatrix(true, true);
    const ray = new THREE.Raycaster(root.getWorldPosition(new THREE.Vector3()), down);
    const hit = ray.intersectObject(desk)[0];
    if (hit) return hit.point.y;
  }
  return new THREE.Box3().setFromObject(cube, true).min.y;
}

// A supporting plane can bridge several protruding pieces. It is stable when
// the centre of mass projects inside the triangle of contact points.
export function restingPose(cube, root, surfaceY) {
  root.updateWorldMatrix(true, true);
  const core = root.getWorldPosition(new THREE.Vector3());
  const points = [];
  const centre = new THREE.Vector3();
  let mass = 0;
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return;
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    const matrix = mesh.matrixWorld.clone();
    matrix.elements[12] -= core.x;
    matrix.elements[13] -= core.y;
    matrix.elements[14] -= core.z;
    for (let i = 0; i < position.count; i++) {
      points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix));
    }
    // Approximate each solid block by its local box, ignoring the thin tiles.
    if (!mesh.name.includes('Base')) return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const size = box.getSize(new THREE.Vector3());
    const weight = size.x * size.y * size.z * Math.abs(matrix.determinant());
    centre.addScaledVector(box.getCenter(new THREE.Vector3()).applyMatrix4(matrix), weight);
    mass += weight;
  });
  if (mass) centre.divideScalar(mass);

  const hull = new ConvexHull().setFromPoints(points);
  const triangle = new THREE.Triangle();
  const projection = new THREE.Vector3();
  let support;
  for (const { normal, constant, edge } of hull.faces) {
    if (normal.y >= (support?.y ?? 0)) continue;
    triangle.set(edge.tail().point, edge.head().point, edge.next.head().point);
    projection.copy(centre).addScaledVector(normal, constant - normal.dot(centre));
    if (triangle.containsPoint(projection)) support = normal;
  }
  const normal = support ?? hull.faces.reduce((a, b) => a.normal.y < b.normal.y ? a : b).normal;
  const tilt = new THREE.Quaternion().setFromUnitVectors(normal, down);
  const rotation = root.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
    .multiply(tilt).multiply(root.getWorldQuaternion(new THREE.Quaternion())).normalize();
  let depth = 0;
  for (const point of points) depth = Math.max(depth, point.dot(normal));
  const position = cube.getWorldPosition(new THREE.Vector3());
  position.y += surfaceY + depth - core.y;
  return { position: cube.parent.worldToLocal(position), rotation };
}
