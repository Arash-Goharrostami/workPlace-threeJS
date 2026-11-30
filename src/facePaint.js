import * as THREE from 'three';

/**
 * Colouring a model per face from its own geometry, for the models whose maps never
 * came with them (`solderingKitPaint.js`, `telescope.js`). A painted mesh is made
 * non-indexed first, so a face's colour stops at its own edges rather than bleeding into
 * its neighbours through shared vertices.
 */

/** Connected pieces, joining vertices that share an index or a position. */
export function piecesOf(geometry) {
  const pos = geometry.attributes.position;
  const parent = Array.from({ length: pos.count }, (_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (i, j) => { parent[find(i)] = find(j); };
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    if (seen.has(key)) join(i, seen.get(key));
    else seen.set(key, i);
  }
  const index = geometry.index;
  const count = index ? index.count : pos.count;
  const at = (k) => (index ? index.getX(k) : k);
  for (let i = 0; i < count; i += 3) {
    join(at(i), at(i + 1));
    join(at(i), at(i + 2));
  }
  const face = [];
  for (let i = 0; i < count; i += 3) face.push(find(at(i)));
  return { vertex: parent.map((_, i) => find(i)), face };
}

/** Calls `visit(centroid, normal, faceIndex, area)` for each face, in index order. */
export function forEachFace(geometry, visit) {
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const count = index ? index.count : pos.count;
  const at = (k) => (index ? index.getX(k) : k);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const centre = new THREE.Vector3(), normal = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(pos, at(i));
    b.fromBufferAttribute(pos, at(i + 1));
    c.fromBufferAttribute(pos, at(i + 2));
    centre.copy(a).add(b).add(c).divideScalar(3);
    normal.crossVectors(b.clone().sub(a), c.clone().sub(a));
    const area = normal.length() / 2;
    if (area > 0) normal.divideScalar(area * 2);
    visit(centre, normal, i / 3, area);
  }
}

/**
 * Gives `mesh` a colour per face from `colourOf(centroid, normal, faceIndex)`, in the
 * mesh's own (source) space, and switches its material to vertex colours over white.
 */
export function paint(mesh, colourOf) {
  const faces = [];
  forEachFace(mesh.geometry, (c, n, face) => faces.push(colourOf(c, n, face)));
  const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const colours = new Float32Array(geometry.attributes.position.count * 3);
  const colour = new THREE.Color();
  faces.forEach((hex, face) => {
    colour.setHex(hex);
    for (let k = 0; k < 3; k++) colour.toArray(colours, (face * 3 + k) * 3);
  });
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  mesh.geometry = geometry;
  mesh.material.vertexColors = true;
  mesh.material.color.set(0xffffff);
  mesh.material.needsUpdate = true;
}
