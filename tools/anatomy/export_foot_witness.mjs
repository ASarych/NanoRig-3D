import {solveAnatomyRig} from '../../src/anatomy.ts';
import {footBoneMesh} from '../../src/foot.ts';
const cases=[];
for(const sexProfile of ['male','female'])for(const femurLength of [-1,0,1]){
  const f=solveAnatomyRig({sexProfile,femurLength}).feet.left;
  cases.push({case:`${sexProfile}/${femurLength}`,bones:f.bones.map(b=>{
    const m=footBoneMesh(b);return {id:b.id,p:Array.from(m.positions),i:Array.from(m.indices)};
  })});
}
console.log(JSON.stringify(cases));
