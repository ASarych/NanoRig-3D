// Node 24+. Static GLB -> fitted humanoid, deformation audit, retargeted export, and animation sets.
import {readFileSync,writeFileSync} from 'node:fs';
import {auditRig,allMotions,bindBody,boneStandards,builds,library,motionClip,motions,rigGLB} from '../src/rig.mjs';
import {allKnobs,cleanMesh} from '../src/mesh.ts';

const [src,...args]=process.argv.slice(2);
if(!src) throw Error('node tools/edit-mesh.mjs input.glb [new.glb] [--library|--library-full|--rig|--<clip>] [--audit] [bones=nanorig|mixamo|ue|unity] [profile=female] [@recipe.json]');
const dst=args[0]?.toLowerCase().endsWith('.glb')?args.shift():null;
const edit=Object.create(null), gait={}, explicit={};
let mode, preset, doAudit=false, bones;

for(const token of args){
  if(token==='--audit'){doAudit=true;continue}
  if(token.startsWith('--'))mode=token.slice(2);
  else if(token.startsWith('@')){
    const r=JSON.parse(readFileSync(token.slice(1),'utf8'));
    if(r?.edit||r?.mode||r?.jointOffsets||r?.rigidAttach||r?.equipment!==undefined||r?.bones){
      preset=r;
      if(r.edit)Object.assign(edit,r.edit);
    }else Object.assign(edit,r);
  }else{
    const eq=token.indexOf('=');
    if(eq<1)throw Error('Expected key=value: '+token);
    const k=token.slice(0,eq), v=token.slice(eq+1);
    if(k==='equipment'||k==='jointOffsets'||k==='rigidAttach')explicit[k]=JSON.parse(v);
    else if(k==='bones')bones=v;
    else if(k==='profile'||k==='seconds'||k==='stride'||k==='hipSwing'||k==='bow')explicit[k]=k==='profile'?v:Number(v);
    else edit[k]=Number(v);
  }
}

const hasRigOpts=explicit.equipment!==undefined||explicit.jointOffsets!==undefined||explicit.rigidAttach!==undefined||doAudit||bones!==undefined;
mode??=preset?.mode??(hasRigOpts?'rig':'static');
const equipment=explicit.equipment!==undefined?explicit.equipment:preset?.equipment===undefined?true:preset.equipment;
const jointOffsets=explicit.jointOffsets!==undefined?explicit.jointOffsets:preset?.jointOffsets;
const rigidAttach=explicit.rigidAttach!==undefined?explicit.rigidAttach:preset?.rigidAttach;
bones??=preset?.bones??'nanorig';
if(!boneStandards.includes(bones))throw Error('Expected bones='+boneStandards.join('|'));
if(mode==='static'&&(explicit.equipment!==undefined||explicit.jointOffsets!==undefined||explicit.rigidAttach!==undefined))
  throw Error('Rig options require a humanoid rig mode');
delete explicit.equipment;delete explicit.jointOffsets;delete explicit.rigidAttach;

if(!['rig','static','library','library-full',...allMotions].includes(mode))throw Error('Unknown motion '+mode);
if(preset?.mode===mode&&allMotions.includes(mode))Object.assign(gait,{seconds:preset.seconds,stride:preset.stride,hipSwing:preset.hipSwing,bow:preset.bow});
Object.assign(gait,{profile:preset?.profile??'neutral'},explicit);
if(!builds.includes(gait.profile))throw Error('Expected profile='+builds.join('|'));
if(!allMotions.includes(mode)&&(gait.stride!=null||gait.seconds!=null||gait.hipSwing!=null||gait.bow!=null))
  throw Error('Select one clip for custom timing');

const bytes=readFileSync(src);
const mesh=cleanMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
mesh.apply(edit);
const rig=mode==='static'?null:bindBody(mesh,{equipment,jointOffsets,rigidAttach})();
const clip=mode==='library'?library(rig,gait.profile):
  mode==='library-full'?library(rig,gait.profile,{includeExtra:true}):
  allMotions.includes(mode)?motionClip(rig,mode,gait):null;
if(dst)writeFileSync(dst,new Uint8Array(rig?rigGLB(mesh,rig,clip,{bones}):mesh.exportGLB()),{flag:'wx'});

// Audit the exported clip itself; library exports and plain rigs keep the default stress set.
const audit=doAudit&&rig?auditRig(mesh,rig,{profile:gait.profile,...(allMotions.includes(mode)?{modes:[mode]}:{})}):undefined;
const {vertices,triangles,quality:q,hasTextures,hasUV}=mesh.info;
console.log(JSON.stringify({
  vertices,triangles,hasTextures,hasUV,
  quality:[q.unique,q.parts,q.open,q.nonManifold],
  ...(rig?{bones:rig.names.length,boneStandard:bones,motion:mode,profile:gait.profile,equipment:rig.equipment.parts}:{}),
  ...(audit?{audit}:{}),
  ...(Array.isArray(clip)?{clips:clip.map(c=>c.name)}:clip?{seconds:clip.period,stride:clip.distance}:{}),
  ...(dst?{file:dst,edit}:{controls:allKnobs,motions,allMotions,builds,boneStandards,edit})
}));
