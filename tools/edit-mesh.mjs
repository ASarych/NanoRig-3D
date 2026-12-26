// Node 24+. Inspect, preview a recipe or create a new file without overwriting.
import {readFileSync,writeFileSync} from 'node:fs';
import {bindBody,walkClip,rigGLB} from '../src/rig.mjs';
import {cleanMesh,knobs} from '../src/mesh.ts';

const [src,...args]=process.argv.slice(2);
if(!src) throw Error('node tools/edit-mesh.mjs source.glb [output.glb] [--rig | --walk] [stride=.5 seconds=1.12] [key=value ... | @recipe.json]');
const bytes=readFileSync(src);
const mesh=cleanMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
const dst=args[0]?.toLowerCase().endsWith('.glb')?args.shift():null;
const edit=Object.create(null), gait={},explicit={};
let mode;
for(const token of args){
  if(token==='--walk'||token==='--rig')mode=token.slice(2);
  else if(token.startsWith('@')){
    const preset=JSON.parse(readFileSync(token.slice(1),'utf8'));
    if(preset?.edit && ['static','walk','rig'].includes(preset.mode)){
      Object.assign(edit,preset.edit);
      mode??=preset.mode==='static'?undefined:preset.mode;
      if(mode==='walk')Object.assign(gait,{stride:preset.stride,seconds:preset.seconds},explicit);
    } else Object.assign(edit,preset);
  }
  else {
    const [k,v,...extra]=token.split('=');
    if(!v || extra.length) throw Error('Expected key=value');
    if(k==='seconds'||k==='stride')gait[k]=explicit[k]=Number(v);
    else edit[k]=Number(v);
  }
}
mesh.apply(edit);
if(Object.keys(gait).length && mode!=='walk')throw Error('Use --walk for gait settings');
const rig=mode?bindBody(mesh)():null;
const clip=mode==='walk'?walkClip(rig,gait):null;
if(dst) writeFileSync(dst,new Uint8Array(rig?rigGLB(mesh,rig,clip):mesh.exportGLB()),{flag:'wx'});
console.log(JSON.stringify({vertices:mesh.info.vertices,triangles:mesh.info.triangles,
  ...(rig?{bones:rig.names.length,motion:mode,...(clip?{seconds:clip.period,stride:clip.distance}:{})}:{}),
  quality:((q)=>[q.unique,q.parts,q.open,q.nonManifold])(mesh.info.quality),
  ...(dst?{file:dst,edit}:{controls:knobs,edit})}));
