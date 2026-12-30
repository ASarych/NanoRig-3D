import {solveAnatomyRig} from '../../src/anatomy.ts';
import {longBoneMesh} from '../../src/postcranial.ts';
import {handBoneMesh} from '../../src/hand.ts';
const cases=[];
for(const sexProfile of ['male','female'])for(const humerusLength of [-1,0,1]){
 const femurLength=-humerusLength,r=solveAnatomyRig({sexProfile,humerusLength,femurLength});
 const bones=[...r.longBones,...r.pairedBones].filter(b=>/left\.(humerus|radius|ulna)$/.test(b.id)).map(b=>{
  const m=longBoneMesh(b);return {id:b.id,p:Array.from(m.positions),i:Array.from(m.indices)};
 });
 for(const b of r.hands.left.bones.filter(b=>b.kind==='carpal')){
  const m=handBoneMesh(b);bones.push({id:b.id,p:Array.from(m.positions),i:Array.from(m.indices)});
 }
 cases.push({case:sexProfile+'/arm'+humerusLength+'/leg'+femurLength,wrist:r.body.left.wrist,elbow:r.body.left.elbow,bones});
}
console.log(JSON.stringify(cases));
