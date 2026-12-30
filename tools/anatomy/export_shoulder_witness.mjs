import {solveAnatomyRig,extractAnatomyLayer} from '../../src/anatomy.ts';
import {longBoneMesh} from '../../src/postcranial.ts';
import {sampleScapula,scapulaWorld,clavicleMesh} from '../../src/shoulder.ts';
const cases=[],data=(id,m,p=Array.from(m.positions))=>({id,p,i:Array.from(m.indices)});
for(const sexProfile of ['male','female'])for(const humerusLength of [-1,0,1]){
  const r=solveAnatomyRig({sexProfile,humerusLength}),g=r.shoulderGirdle.left,h=r.longBones.find(b=>b.id==='left.humerus'),m=longBoneMesh(h);
  const {volume,evaluate}=sampleScapula(r,g.scapula),s=extractAnatomyLayer(volume,'bone','#ffffff',evaluate),p=[];
  for(let i=0;i<s.positions.length;i+=3)p.push(...scapulaWorld(g.scapula,Array.from(s.positions.slice(i,i+3))));
  const c=clavicleMesh(g.clavicle);
  cases.push({case:sexProfile+'/'+humerusLength,bones:[data('left.humerus',m),data('left.scapula',s,p),data('left.clavicle',c)]});
}
console.log(JSON.stringify(cases));
