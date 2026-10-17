import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder': await draco3d.createDecoderModule()});
const doc = await io.read(process.argv[2]);
const count=(n)=>(n.getMesh()?.listPrimitives().length??0)+n.listChildren().reduce((a,c)=>a+count(c),0);
const walk=(n,d)=>{ if(d>Number(process.argv[3]??3)) return; console.log('  '.repeat(d)+n.getName()+' ['+count(n)+']'+(n.getMesh()?' mesh:'+n.getMesh().listPrimitives().map(p=>p.getMaterial()?.getName()).join(','):'')); n.listChildren().forEach(c=>walk(c,d+1)); };
for (const s of doc.getRoot().listScenes()) s.listChildren().forEach(c=>walk(c,0));
