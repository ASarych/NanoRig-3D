// Node 24+. Static GLB -> fitted humanoid and reusable animation set.
import {readFileSync,writeFileSync} from 'node:fs';
import {bindBody,library,motionClip,motions,builds,rigGLB} from '../src/rig.mjs';
import {cleanMesh,knobs} from '../src/mesh.ts';

const [src,...args]=process.argv.slice(2);
if(!src) throw Error('node tools/edit-mesh.mjs input.glb new.glb --library profile=female');
const dst=args[0]?.toLowerCase().endsWith('.glb')?args.shift():null;
const edit=Object.create(null), gait={},explicit={};
let mode, preset;
for(const token of args){
  if(token.startsWith('--'))mode=token.slice(2);
  else if(token.startsWith('@')){
    const r=JSON.parse(readFileSync(token.slice(1),'utf8'));
    if(r?.edit&&r.mode){preset=r;Object.assign(edit,r.edit)}
    else Object.assign(edit,r);
  }else{
    const [k,v,...extra]=token.split('=');
    if(!v||extra.length)throw Error('Expected key=value');
    if(k==='profile'||k==='seconds'||k==='stride'||k==='hipSwing'||k==='bow')explicit[k]=k==='profile'?v:Number(v);
    else edit[k]=Number(v);
  }
}
mode??=preset?.mode??'static';
if(!['rig','static','library',...motions].includes(mode))throw Error('Unknown motion '+mode);
if(preset?.mode===mode&&motions.includes(mode))Object.assign(gait,{seconds:preset.seconds,stride:preset.stride,hipSwing:preset.hipSwing,bow:preset.bow});
Object.assign(gait,{profile:preset?.profile??'neutral'},explicit);
if(!builds.includes(gait.profile))throw Error('Expected profile='+builds.join('|'));
if(!motions.includes(mode)&&(gait.stride!=null||gait.seconds!=null||gait.hipSwing!=null||gait.bow!=null))throw Error('Select one clip for custom timing');
const bytes=readFileSync(src);
const mesh=cleanMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
mesh.apply(edit);
const rig=mode==='static'?null:bindBody(mesh)();
const clip=mode==='library'?library(rig,gait.profile):motions.includes(mode)?motionClip(rig,mode,gait):null;
if(dst)writeFileSync(dst,new Uint8Array(rig?rigGLB(mesh,rig,clip):mesh.exportGLB()),{flag:'wx'});
const {vertices,triangles,quality:q}=mesh.info;
console.log(JSON.stringify({vertices,triangles,quality:[q.unique,q.parts,q.open,q.nonManifold],
  ...(rig?{bones:rig.names.length,motion:mode,profile:gait.profile}:{}),
  ...(Array.isArray(clip)?{clips:clip.map(c=>c.name)}:clip?{seconds:clip.period,stride:clip.distance}:{}),
  ...(dst?{file:dst,edit}:{controls:knobs,motions,builds,edit})}));
