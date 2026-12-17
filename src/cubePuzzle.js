import * as THREE from 'three';
const axes = ['x', 'y', 'z'];
export const faces = { R: 'x', L: 'x', U: 'y', D: 'y', F: 'z', B: 'z' };
export function faceMove(face, reverse = false) {
  const layer = 'RUF'.includes(face) ? 1 : -1;
  return { axis: faces[face], layer, dir: reverse ? layer : -layer };
}

export function createPuzzle(cube) {
  const root = cube.getObjectByName('Mirror_Cube');
  root.updateWorldMatrix(true, true);
  const pivot = new THREE.Group();
  root.add(pivot);

  // The GLB bakes each piece's offset into its vertices. Its pivot is the core,
  // and the unequal widths of the mirror pieces must survive every turn.
  const pieces = root.children.filter(node => /^Piece_\d+$/.test(node.name)).map(node => {
    const home = root.worldToLocal(new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()));
    for (const axis of axes) home[axis] = Math.abs(home[axis]) > .3 ? Math.sign(home[axis]) : 0;
    return { node, home, cell: home.clone(), initial: node.quaternion.clone() };
  });

  function pick(hit) {
    let node = hit.object;
    while (node && node.parent !== root) node = node.parent;
    const piece = pieces.find(p => p.node === node);
    if (!piece || !hit.face) return null;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      .applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()).invert()).round();
    return { piece, normal };
  }

  function begin({ axis, layer, dir }) {
    const slice = pieces.filter(p => p.cell[axis] === layer);
    for (const { node } of slice) pivot.add(node);
    return t => {
      pivot.rotation[axis] = dir * Math.PI / 2 * t;
      if (t < 1) return;
      for (const { node, cell } of slice) {
        cell.applyQuaternion(pivot.quaternion).round();
        node.quaternion.premultiply(pivot.quaternion).normalize();
        root.add(node);
      }
      pivot.rotation.set(0, 0, 0);
    };
  }

  // Middle slices can rotate the whole solution. Compare against one corner's
  // frame, ignoring spins around the normal of a single-faced centre.
  const corner = pieces.find(p => p.home.lengthSq() === 3);
  function solved() {
    const orientation = corner.node.quaternion.clone().multiply(corner.initial.clone().invert());
    return pieces.every(({ node, home, cell, initial }) => {
      if (!home.clone().applyQuaternion(orientation).round().equals(cell)) return false;
      return home.lengthSq() === 1 || orientation.clone().multiply(initial).angleTo(node.quaternion) < 1e-5;
    });
  }

  function* scramble() {
    let previous;
    const keys = Object.keys(faces);
    for (let i = 0; i < 25; i++) {
      const choices = keys.filter(key => faces[key] !== previous);
      const move = faceMove(choices[Math.floor(Math.random() * choices.length)], Math.random() < .5);
      yield move;
      previous = move.axis;
    }
    if (solved()) yield faceMove('R');
  }
  return { root, pick, begin, solved, scramble };
}
