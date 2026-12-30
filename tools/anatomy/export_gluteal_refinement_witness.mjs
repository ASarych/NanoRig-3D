// Only changed gluteal formula, on the exact saved P58 actual bone
// and neighbor meshes. No skeleton surface or unrelated muscle generation.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {femurHipWorld} from '../../src/postcranial.ts';
import {buildFemaleGlutealLayers} from '../../src/femaleGlutealLayers.ts';
import {MUSCLE_VOLUME_FIT} from '../../src/bodySoftFit.ts';
const q=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,glutealDevelopment:0}),s='left';
const fixed=q.objects.filter(x=>x.kind!=='glute'),ids=Object.keys(MUSCLE_VOLUME_FIT);
const mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),bones=new Map(fixed.filter(o=>o.kind==='bone').map(o=>[o.id,mesh(o)])),neighbors=fixed.filter(o=>o.kind==='neighbor').map(o=>({id:o.id,name:ids.find(n=>n.toLowerCase().replaceAll(' ','_')===o.id.split('.').at(-1)),...mesh(o)}));
if(neighbors.some(m=>!m.name))throw Error('Saved neighbor identity missing');
const raw=femurHipWorld(r.longBones.find(b=>b.id==='left.femur'),r.hips.left.lt),f=bones.get('left.femur').positions;let lt=raw,min=Infinity;
for(let i=0;i<f.length;i+=3){const p=[f[i],f[i+1],f[i+2]],d=Math.hypot(...p.map((v,k)=>v-raw[k]));if(d<min){min=d;lt=p;}}
if(Math.abs(lt[1]-q.witness[0].reference.mappedLtYmm)>1e-3)throw Error('Different stored skeletal registration');
const witness=[],objects=[...fixed];
for(const level of [0,1]){
 const rr={...r,params:{...r.params,glutealDevelopment:level}},attachments=Object.fromEntries(q.witness.filter(w=>w.level===level).map(w=>{const dev=JSON.parse(w.reference.actualSourceDevelopment);return [['Gluteus maximus','Gluteus medius','Gluteus minimus'].find(n=>w.id.endsWith(n.toLowerCase().replaceAll(' ','_'))),{origin:w.origin,insertion:w.insertion,target:{volume:w.targetMl,model:dev.source,r2:null,development:dev}}];}));
 const ms=buildFemaleGlutealLayers(rr,s,bones,q.external,attachments,{bone:'left.femur',point:lt},neighbors);
 for(const m of ms){objects.push({id:m.id,kind:'glute',level,p:Array.from(m.positions),i:Array.from(m.indices)});witness.push({level,id:m.id,targetMl:m.volumeTargetMl,actualMl:m.actualVolumeMl,origin:m.origin,insertion:m.insertion,reference:m.reference});}
}
console.log(JSON.stringify({...q,model:'P59 female gluteal chart continuity differential, exact P58 saved bones and neighbors',objects,witness}));
