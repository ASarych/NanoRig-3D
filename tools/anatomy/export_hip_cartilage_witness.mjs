// Articular cartilage on the actual generated oriented hip bones.
import {solveAnatomyRig} from '../../src/anatomy.ts';
import {hemipelvisMesh} from '../../src/pelvis.ts';
import {longBoneMesh} from '../../src/postcranial.ts';
import {buildArticularCartilage} from '../../src/articularCartilage.ts';
for(const sexProfile of ['male','female']){
 const r=solveAnatomyRig({sexProfile}),p=r.pelvisAnatomy,origin=[0,r.body.pelvis[1],r.body.left.hip[2]],bones=new Map(),objects=[];
 for(const side of ['left','right']){
  const fem=longBoneMesh(r.longBones.find(x=>x.id===side+'.femur')),pel=hemipelvisMesh(p,side==='left'?1:-1);
  bones.set(side+'.femur',fem);bones.set(side+'.osCoxae',{positions:pel.positions.map((v,i)=>v+origin[i%3]),indices:pel.indices});
 }
 for(const [id,m] of bones)objects.push({id,kind:'bone',p:Array.from(m.positions),i:Array.from(m.indices)});
 const cartilage=buildArticularCartilage(r,bones,id=>id.includes('.hip.'));
 for(const q of cartilage)objects.push({id:q.id,kind:q.kind,p:Array.from(q.positions),i:Array.from(q.indices),boneIds:q.boneIds,volumeMl:q.volumeMl,reference:q.reference});
 console.log(JSON.stringify({sexProfile,objects}));
}
