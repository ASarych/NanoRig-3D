// One actual production posterior side, no unrelated body/head surface.
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {buildUpperBackWitness} from '../../src/bodySoftTissue.ts';
const r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,sexProfile:'female',femurLength:0,adiposity:0,breastVolumeMl:0}),s=buildUpperBackWitness(r,'left'),objects=[];
const add=(id,kind,m)=>objects.push({id,kind,p:Array.from(m.positions),i:Array.from(m.indices)});
for(const [id,m]of s.boneMeshes)if(/^[CTL]\d+$/.test(id)||id==='sacrum'||id==='left.osCoxae'||id.startsWith('left.rib')||['left.scapula','left.clavicle','left.humerus'].includes(id))add(id,'bone',m);
for(const m of s.cartilageMeshes)if(m.kind==='disc'||m.side==='left'&&(m.kind==='costal'||m.boneIds.includes('left.scapula')))add(m.id,'bone',m);
for(const m of s.muscles){add(m.id,'muscle',m);if(['Latissimus dorsi','Teres major','Pectoralis major'].includes(m.name))for(let i=0;i<m.tendonMeshes.length;i++)add(m.id+'.tendon'+i,'tendon',m.tendonMeshes[i]);}
add(s.fascia.id,'fascia',s.fascia);
console.log(JSON.stringify({sexProfile:'female',model:'actual-back-local',objects,muscleWitness:s.muscles.map(m=>({id:m.id,targetMl:m.volumeTargetMl,actualMl:m.actualVolumeMl,origin:m.origin,insertion:m.insertion,reference:m.reference,maxBellyShiftMm:m.maxBellyShiftMm})),fascia:{id:s.fascia.id,volumeMl:s.fascia.volumeMl,reference:s.fascia.reference}}));
