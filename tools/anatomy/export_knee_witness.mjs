import {solveAnatomyRig,extractAnatomyLayer} from '../../src/anatomy.ts';
import {longBoneMesh} from '../../src/postcranial.ts';
import {patellaMesh,hyoidMesh} from '../../src/kneeHyoid.ts';
import {sampleVertebra} from '../../src/spine.ts';
const data=(id,m,origin=[0,0,0])=>({id,p:Array.from(m.positions,(p,i)=>p+origin[i%3]),i:Array.from(m.indices)});
const cases=[];
for(const sexProfile of ['male','female'])for(const femurLength of [-1,0,1]){
  const r=solveAnatomyRig({sexProfile,femurLength});
  const bones=[...r.longBones,...r.pairedBones].filter(b=>['left.femur','left.tibia','left.fibula'].includes(b.id));
  cases.push({case:`${sexProfile}/${femurLength}/knee`,bones:[...bones.map(b=>data(b.id,longBoneMesh(b))),data('left.patella',patellaMesh(r.patellae.left))]});
  if(femurLength===0&&!process.argv.includes("--knee-only")){
    const v=r.vertebrae.filter(v=>['C3','C4'].includes(v.id)).map(spec=>{
      const {volume,evaluate}=sampleVertebra(r,spec);
      return data(spec.id,extractAnatomyLayer(volume,'bone','#ffffff',evaluate),spec.center);
    });
    cases.push({case:`${sexProfile}/neck`,bones:[data('hyoid',hyoidMesh(r.hyoid)),...v]});
  }
}
console.log(JSON.stringify(cases));
