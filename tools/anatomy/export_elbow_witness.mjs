import {solveAnatomyRig} from '../../src/anatomy.ts';
import {longBoneMesh} from '../../src/postcranial.ts';
const cases=[];
for(const sexProfile of ['male','female'])for(const humerusLength of [-1,0,1]){
  const r=solveAnatomyRig({sexProfile,humerusLength});
  const bones=[...r.longBones,...r.pairedBones].filter(b=>/left\.(radius|ulna|humerus)/.test(b.id)).map(b=>{
    const m=longBoneMesh(b);return {id:b.id,p:Array.from(m.positions),i:Array.from(m.indices)};
  });
  cases.push({case:sexProfile+'/'+humerusLength,bones});
}
console.log(JSON.stringify(cases));
