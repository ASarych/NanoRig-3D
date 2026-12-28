import {solveAnatomyRig} from '../../src/anatomy.ts';
import {longBoneMesh} from '../../src/postcranial.ts';
import {footBoneMesh} from '../../src/foot.ts';
const cases=[];
for(const sexProfile of ['male','female'])for(const femurLength of [-1,0,1]){
 const r=solveAnatomyRig({sexProfile,femurLength}),bones=[...r.longBones,...r.pairedBones].filter(b=>/left\.(tibia|fibula)/.test(b.id)).map(b=>{
  const m=longBoneMesh(b);return {id:b.id,p:Array.from(m.positions),i:Array.from(m.indices)};
 });
 for(const b of r.feet.left.bones.filter(b=>/\.(talus|calcaneus)$/.test(b.id))){
  const m=footBoneMesh(b);bones.push({id:b.id,p:Array.from(m.positions),i:Array.from(m.indices)});
 }
 cases.push({case:sexProfile+'/'+femurLength,bones});
}
console.log(JSON.stringify(cases));
