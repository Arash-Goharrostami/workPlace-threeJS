import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { materialsOf } from './materials.js';

/**
 * Folds a prop's many meshes into one per material, so it costs the GPU one draw call per
 * material rather than one per part. The Mac Pro was 137 draw calls for a tower under the
 * desk; merged, it is about one per material it really uses.
 *
 * Only for props nothing touches after they are placed: nothing clicks them, the resume
 * neither frames nor picks them, and no module looks up one of their parts by name. A
 * merged prop keeps its root — its name, transform and place in the tree — so the
 * editor still picks and drags it whole; what goes is the parts under it, their names
 * and their own transforms, which are baked into the merged geometry. Materials are the
 * same objects as before, so anything that recolours a material still reaches it, and
 * material names, which `floorSocket.js` and others rely on, are untouched.
 *
 * Left as they are, whatever the prop:
 *  - transparent materials, whose parts three sorts back-to-front one by one; merged,
 *    they would draw in a fixed order and show through each other wrongly;
 *  - multi-material meshes, skinned and instanced meshes and morph targets;
 *  - mirrored parts (a negative-scale transform), whose winding would turn inside out
 *    once the transform is baked;
 *  - cables (`userData.cable`), whose route the cable editor rebuilds;
 *  - a part with interleaved attributes, which `mergeGeometries` does not take.
 */

/**
 * The props merged: names exactly as their modules set them. The strips and plugs come
 * in numbered copies, hence the patterns; `Power_strip_cable_*` are cables, and must
 * not match.
 */
export const STATIC_PROPS = [
  /^Mac_Pro$/,
  /^Floor_socket$/,
  /^Power_strip_\d+$/,
  /^Wall_plug_\d+$/,
  /^Hollow_Knight$/,
  /^Hornet$/,
  /^BenQ_ScreenBar_Halo$/,
  /^Dumbbells$/,
];

/**
 * Merges every prop at or under `model` whose name matches `patterns` — the whole room
 * once it is placed, or one prop that arrived after that. Returns how many meshes there
 * were and how many are left, for the console.
 */
export function mergeStatic(model, patterns = STATIC_PROPS) {
  const roots = [];
  model.traverse((node) => {
    if (patterns.some((pattern) => pattern.test(node.name))) roots.push(node);
  });

  // A geometry shared with a mesh outside the merge (the power strips are clones of one
  // part) must outlive it, so only geometries nothing else draws are disposed — counted
  // across the whole tree, not just the part being merged.
  let top = model;
  while (top.parent) top = top.parent;
  const users = new Map();
  top.traverse((node) => {
    if (node.isMesh) users.set(node.geometry, (users.get(node.geometry) ?? 0) + 1);
  });

  let before = 0;
  let after = 0;
  for (const root of roots) {
    const result = mergeProp(root, users);
    before += result.before;
    after += result.after;
  }
  return { props: roots.length, before, after };
}

function mergeProp(root, users) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();

  /** Mergeable parts, by everything a merged mesh has to share. */
  const buckets = new Map();
  let total = 0;
  root.traverse((node) => {
    if (!node.isMesh) return;
    total += 1;
    if (!mergeable(node, root)) return;
    const matrix = toRoot.clone().multiply(node.matrixWorld);
    if (matrix.determinant() < 0) return;
    const key = bucketKey(node);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ mesh: node, matrix });
  });

  let merged = 0;
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const geometries = parts.map(({ mesh, matrix }) => {
      const geometry = new THREE.BufferGeometry();
      // Only the attributes every part shares — the key already guarantees they match.
      for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) {
        geometry.setAttribute(name, attribute.clone());
      }
      if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index.clone());
      return geometry.applyMatrix4(matrix);
    });
    const geometry = mergeGeometries(geometries, false);
    for (const part of geometries) part.dispose();
    if (!geometry) continue;

    const [{ mesh: first }] = parts;
    const mesh = new THREE.Mesh(geometry, first.material);
    mesh.name = `${root.name}_${first.material.name || 'merged'}`;
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    // Drawn as the parts were (`sketch.js`): on the ink's layer, as their one part.
    mesh.layers.mask = first.layers.mask;
    for (const key of ['sketch', 'sketchPart', 'sketchCreases']) {
      if (first.userData[key] !== undefined) mesh.userData[key] = first.userData[key];
    }
    // What the ink's weight is measured by (`sketchOutline.js`): the prop as a whole.
    if (first.userData.inkEach) mesh.userData.inkEach = true;
    if (first.userData.inkFull) mesh.userData.inkFull = first.userData.inkFull;
    root.add(mesh);

    for (const { mesh: part } of parts) {
      part.removeFromParent();
      const left = users.get(part.geometry) - 1;
      users.set(part.geometry, left);
      if (left === 0) part.geometry.dispose();
    }
    merged += parts.length - 1;
  }
  return { before: total, after: total - merged };
}

/** Whether a mesh can be folded into its prop's merged geometry. */
function mergeable(mesh, root) {
  if (mesh.isSkinnedMesh || mesh.isInstancedMesh || Array.isArray(mesh.material)) return false;
  const geometry = mesh.geometry;
  if (!geometry?.attributes.position || Object.keys(geometry.morphAttributes).length) return false;
  if (Object.values(geometry.attributes).some((attribute) => attribute.isInterleavedBufferAttribute)) {
    return false;
  }
  // Baking the transform writes floats back into these; a quantized array would take
  // them rounded to its integers.
  for (const name of ['position', 'normal', 'tangent']) {
    const attribute = geometry.attributes[name];
    if (attribute && !(attribute.array instanceof Float32Array)) return false;
  }
  if (materialsOf(mesh).some((material) => material.transparent)) return false;
  // Hidden parts, and anything under a cable, stay exactly as they are.
  for (let node = mesh; node && node !== root.parent; node = node.parent) {
    if (!node.visible || node.userData?.cable) return false;
  }
  return true;
}

/** What parts have to share to be drawn as one. */
function bucketKey(mesh) {
  const { geometry } = mesh;
  const attributes = Object.entries(geometry.attributes)
    .map(([name, a]) => `${name}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`)
    .sort()
    .join(',');
  return [
    mesh.material.uuid,
    // A sketched part keeps its own ink: only parts of one part, on the same layers,
    // are folded together (`sketch.js`).
    mesh.layers.mask,
    mesh.userData.sketchPart ?? 0,
    mesh.userData.sketchCreases ?? false,
    mesh.castShadow,
    mesh.receiveShadow,
    mesh.renderOrder,
    geometry.index ? 'indexed' : 'flat',
    attributes,
  ].join('|');
}
