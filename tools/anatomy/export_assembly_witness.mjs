// Reproduce the static anatomyScene.ts neutral preview at its exact rest coordinates.
// JSON lines: generated triangle geometry, not external meshes. No WebGL needed.
import { solveAnatomyRig,buildAnatomyHeadBones,extractAnatomyLayer } from '../../src/anatomy.ts';
import { longBoneMesh } from '../../src/postcranial.ts';
import { hemipelvisMesh,sacrumMesh } from '../../src/pelvis.ts';
import { coccyxGeometry } from '../../src/coccyx.ts';
import { sampleUpperCervical } from '../../src/upperCervical.ts';
import { sampleVertebra,vertebraWorld } from '../../src/spine.ts';
import { ribMesh } from '../../src/ribs.ts';
import { sternumMeshes } from '../../src/sternum.ts';
import { clavicleMesh,sampleScapula,scapulaWorld } from '../../src/shoulder.ts';
import { handBoneMesh } from '../../src/hand.ts';
import { footBoneMesh } from '../../src/foot.ts';
import { patellaMesh,hyoidMesh } from '../../src/kneeHyoid.ts';
const translate=(p,c)=>Array.from(p,(v,i)=>v+c[i%3]);
const scalar=s=>extractAnatomyLayer(s.volume,'bone','#ffffff',s.evaluate);
const args=process.argv.slice(2),sizeOnly=args.includes('--size-only'),profiles=args.filter(x=>x==='male'||x==='female');
for(const sexProfile of profiles.length?profiles:['male','female']){
 const r=solveAnatomyRig({sexProfile}),bones=[];
 let vertices=0,indices=0,headVertices=0,objects=0;
 const add=(id,b,offset=[0,0,0])=>{
  const n=b.positions.length/3;vertices+=n;indices+=b.indices.length;objects++;
  if(id==='cranium'||id==='mandible')headVertices+=n;
  if(!sizeOnly)bones.push({id,p:translate(b.positions,offset),i:Array.from(b.indices)});
 };
 const head=buildAnatomyHeadBones(r);
 add('cranium',head.cranium,r.body.headOrigin);
 add('mandible',head.mandible,r.body.headOrigin);
 for(const b of [...r.longBones,...r.pairedBones])add(b.id,longBoneMesh(b));
 for(const side of ['left','right']){
  add(r.patellae[side].id,patellaMesh(r.patellae[side]));
  for(const b of r.hands[side].bones)add(b.id,handBoneMesh(b));
  for(const b of r.feet[side].bones)add(b.id,footBoneMesh(b));
 }
 add('hyoid',hyoidMesh(r.hyoid));
 const pelvis=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]];
 add('left.osCoxae',hemipelvisMesh(r.pelvisAnatomy,1),pelvis);
 add('right.osCoxae',hemipelvisMesh(r.pelvisAnatomy,-1),pelvis);
 const sacrum=sacrumMesh(r);
 add('sacrum',sacrum,pelvis);
 for(const b of coccyxGeometry(r.pelvisAnatomy,sacrum.evaluate).meshes)add(b.id,b,pelvis);
 for(const b of r.vertebrae){const m=scalar(sampleVertebra(r,b));if(sizeOnly){add(b.id,m);continue;}const p=[];for(let i=0;i<m.positions.length;i+=3)p.push(...vertebraWorld(b,Array.from(m.positions.slice(i,i+3))));add(b.id,{positions:p,indices:m.indices});}
 for(const b of [r.craniovertebral.atlas,r.craniovertebral.axis])add(b.id,scalar(sampleUpperCervical(r,b)),b.center);
 for(const b of r.ribs)add(b.id,ribMesh(b));
 for(const b of sternumMeshes(r.sternum))add(b.id,b);
 const scapula=scalar(sampleScapula(r,r.shoulderGirdle.left.scapula));
 for(const side of ['left','right']){
  const g=r.shoulderGirdle[side];
  add(g.clavicle.id,clavicleMesh(g.clavicle));
  if(sizeOnly){add(g.scapula.id,scapula);continue;}
  const p=[],i=Array.from(scapula.indices);
  for(let j=0;j<scapula.positions.length;j+=3)p.push(...scapulaWorld(g.scapula,Array.from(scapula.positions.slice(j,j+3))));
  if(side==='right')for(let j=0;j<i.length;j+=3)[i[j+1],i[j+2]]=[i[j+2],i[j+1]];
  add(g.scapula.id,{positions:p,indices:i});
 }
 if(sizeOnly)console.log(JSON.stringify({case:sexProfile,objects,vertices,triangles:indices/3,positionsBytes:vertices*12,normalsBytes:vertices*12,indexBytes:indices*4,headColorBytes:headVertices*8,buffersBytes:vertices*24+indices*4+headVertices*8}));
 else console.log(JSON.stringify({case:sexProfile,bones}));
}
