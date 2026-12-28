// Real generated thorax/spine and cartilage geometry. No render or atlas mesh.
import {solveAnatomyRig,extractAnatomyLayer} from '../../src/anatomy.ts';
import {skeletonMeshes} from '../../src/bodySoftTissue.ts';
import {buildBodyCartilage} from '../../src/bodyCartilage.ts';
import {ribMesh} from '../../src/ribs.ts';
import {sternumMeshes} from '../../src/sternum.ts';
import {sampleVertebra,vertebraWorld} from '../../src/spine.ts';
import {sampleUpperCervical} from '../../src/upperCervical.ts';
import {sacrumMesh} from '../../src/pelvis.ts';
const scalar=s=>extractAnatomyLayer(s.volume,'bone','#ffffff',s.evaluate);
for(const sexProfile of ['male','female']){
 const r=solveAnatomyRig({sexProfile}),objects=[],boneMap=skeletonMeshes(r),c=buildBodyCartilage(r,boneMap);
 const add=(id,m,kind='bone',offset=[0,0,0],extra={})=>objects.push({id,kind,p:Array.from(m.positions,(v,i)=>v+offset[i%3]),i:Array.from(m.indices),...extra});
 for(const b of r.ribs)add(b.id,ribMesh(b));
 for(const b of sternumMeshes(r.sternum))add(b.id,b);
 for(const b of r.vertebrae){
  const m=scalar(sampleVertebra(r,b)),p=[];
  for(let i=0;i<m.positions.length;i+=3)p.push(...vertebraWorld(b,Array.from(m.positions.slice(i,i+3))));
  add(b.id,{positions:p,indices:m.indices});
 }
 const used=new Set(c.flatMap(x=>x.boneIds));
 for(const [id,m] of boneMap)if(used.has(id)&&!objects.some(o=>o.id===id))add(id,m);
 const ax=r.craniovertebral.axis;add('C2',scalar(sampleUpperCervical(r,ax)),'bone',ax.center);
 const p=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]];if(!objects.some(o=>o.id==='sacrum'))add('sacrum',sacrumMesh(r),'bone',p);
 for(const q of c)add(q.id,q,q.kind,[0,0,0],{boneIds:q.boneIds,volumeMl:q.volumeMl,reference:q.reference});
 console.log(JSON.stringify({sexProfile,objects}));
}
