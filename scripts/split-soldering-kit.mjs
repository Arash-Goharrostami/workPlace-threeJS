#!/usr/bin/env node
/**
 * Prepares the soldering kit's GLB before `npm run shrink solderingKit`.
 *
 *     node scripts/split-soldering-kit.mjs <Soldering_Kit_PCB.glb>
 *
 * The source has the station, its iron holder and the iron on the mat in one node
 * (`Solder_Kit_Solder_Kit_0`), so the station could not be moved on its own. Every
 * triangle whose centre lies at x < `CUT` (the station and holder, x −0.35…−0.20) goes to a
 * node of its own, `Solder_Station`; the rest (the iron, x −0.12…−0.03) stays, renamed
 * `Solder_Iron`. The source's iron lead (`Solder_Cable_Solder_Kit_0`) is dropped: it was a
 * fixed loop from the station to the iron, and `solderingKit.js` draws the lead instead.
 *
 * The result is written as `tmp/originals/solderingKit.orig.glb`, which `shrink-glb`
 * always starts from, and copied to `public/models/solderingKit.glb`.
 */
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, prune } from '@gltf-transform/functions';

const CUT = -0.15;
const ORIGINAL = 'tmp/originals/solderingKit.orig.glb';
const PUBLIC = 'public/models/solderingKit.glb';

const [input] = process.argv.slice(2);
if (!input) {
  console.error('usage: node scripts/split-soldering-kit.mjs <Soldering_Kit_PCB.glb>');
  process.exit(1);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const nodes = doc.getRoot().listNodes();
const find = (name) => {
  const node = nodes.find((n) => n.getName() === name);
  if (!node) throw new Error(`no node "${name}" in ${input}`);
  return node;
};

find('Solder_Cable_Solder_Kit_0').dispose();

const iron = find('Solder_Kit_Solder_Kit_0').setName('Solder_Iron');
const station = doc.createNode('Solder_Station').setMesh(doc.createMesh('Solder_Station'));
iron.getParentNode().addChild(station);

for (const prim of iron.getMesh().listPrimitives()) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices().getArray();
  const keep = [];
  const moved = [];
  const v = [0, 0, 0];
  for (let i = 0; i < idx.length; i += 3) {
    let x = 0;
    for (let k = 0; k < 3; k++) x += pos.getElement(idx[i + k], v)[0];
    (x / 3 < CUT ? moved : keep).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const Indices = idx.constructor;
  const copy = prim.clone();
  copy.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Indices(moved)));
  station.getMesh().addPrimitive(copy);
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Indices(keep)));
  compactPrimitive(prim);
  compactPrimitive(copy);
  console.log(`station ${moved.length / 3} triangles, iron ${keep.length / 3}`);
}

await doc.transform(prune());
fs.mkdirSync('tmp/originals', { recursive: true });
await io.write(ORIGINAL, doc);
fs.copyFileSync(ORIGINAL, PUBLIC);
console.log(`wrote ${ORIGINAL} and ${PUBLIC}; now run: npm run shrink solderingKit 512`);
