import {solveAnatomyRig} from '../../src/anatomy.ts';
import {longBoneMesh,femurHipWorld} from '../../src/postcranial.ts';
import {hemipelvisMesh} from '../../src/pelvis.ts';
const data=(id,m,origin=[0,0,0])=>({id,p:Array.from(m.positions,(p,i)=>p+origin[i%3]),i:Array.from(m.indices)});
const cases=[];
for(const sexProfile of ['male','female'])for(const femurLength of [-1,0,1]){
  const r=solveAnatomyRig({sexProfile,femurLength}),f=r.longBones.find(b=>b.id==='left.femur'),p=r.pelvisAnatomy;
  const fem=longBoneMesh(f),pel=hemipelvisMesh(p,1),origin=[0,r.body.pelvis[1],r.body.left.hip[2]];
  const bones=[data('left.femur',fem),data('left.osCoxae',pel,origin)];
  const q=p.acetabulum,w=pel.acetabularWitness;
  cases.push({case:`${sexProfile}/${femurLength}`,bones,headRadius:r.pelvisAnatomy.headRadius,hip:r.body.left.hip,
    rimExpectedMinGapMm:Math.hypot(Math.min(q.radiusAP,q.radiusSI),q.rimOffsetMm)-p.headRadius,
    domeExpectedGapMm:p.socketRadius-p.headRadius,
    domePoint:w.domePoint.map((v,i)=>Math.fround(v)+origin[i]),rimPoints:w.rimPoints.map(v=>v.map((a,i)=>Math.fround(a)+origin[i])),
    app:{anteversionDeg:q.app.anteversionDeg,inclinationDeg:q.app.inclinationDeg},gt:femurHipWorld(f,r.hips.left.gt),lt:femurHipWorld(f,r.hips.left.lt)});
}
console.log(JSON.stringify(cases));
