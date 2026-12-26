// Node 24+. Inspect, preview a recipe or create a new file without overwriting.
import {readFileSync,writeFileSync} from 'node:fs';
import {cleanMesh,knobs} from '../src/mesh.ts';

const [src,...args]=process.argv.slice(2);
if(!src) throw Error('node tools/edit-mesh.mjs source.glb [output.glb] [key=value ... | @recipe.json]');
const bytes=readFileSync(src);
const mesh=cleanMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
const dst=args[0]?.toLowerCase().endsWith('.glb')?args.shift():null;
const edit=Object.create(null);
for(const token of args){
  if(token.startsWith('@')) Object.assign(edit,JSON.parse(readFileSync(token.slice(1),'utf8')));
  else {
    const [k,v,...extra]=token.split('=');
    if(!v || extra.length) throw Error('Expected key=value');
    edit[k]=Number(v);
  }
}
mesh.apply(edit);
if(dst) writeFileSync(dst,new Uint8Array(mesh.exportGLB()),{flag:'wx'});
console.log(JSON.stringify({vertices:mesh.info.vertices,triangles:mesh.info.triangles,
  quality:((q)=>[q.unique,q.parts,q.open,q.nonManifold])(mesh.info.quality),
  ...(dst?{file:dst,edit}:{controls:knobs,edit})}));
