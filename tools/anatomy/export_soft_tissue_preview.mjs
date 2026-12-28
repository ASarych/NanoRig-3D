// Quiet CPU witness exporter. Uses the exact production generated rest
// geometry; no imported human model or baked skin texture.
import {solveAnatomyRig,buildAnatomyHead,buildAnatomyHeadBones,extractAnatomyLayer} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
import {buildBodyEnvelope,buildUnifiedBodyEnvelope} from '../../src/bodyEnvelope.ts';
import {sacrumMesh} from '../../src/pelvis.ts';
import {coccyxGeometry} from '../../src/coccyx.ts';
import {sampleUpperCervical} from '../../src/upperCervical.ts';
import {sampleVertebra,vertebraWorld} from '../../src/spine.ts';
import {hyoidMesh} from '../../src/kneeHyoid.ts';
const sexProfile=process.argv.includes('female')?'female':'male';
const femurLength=process.argv.includes('--longer-femur')?1:0;
const envelopeOnly=process.argv.includes('--envelope-only');
const r=solveAnatomyRig({sexProfile,femurLength}),soft=buildBodySoftTissue(r),envelope=buildBodyEnvelope(r,soft);
const objects=[];
const add=(id,m,layer,offset=[0,0,0])=>objects.push({id,layer,p:Array.from(m.positions,(v,i)=>v+offset[i%3]),i:Array.from(m.indices)});
const head=buildAnatomyHead(r),headBones=buildAnatomyHeadBones(r),origin=r.body.headOrigin;
add('head.skin',head.skinMesh,'skin',origin);
add('cranium',headBones.cranium,'bone',origin);add('mandible',headBones.mandible,'bone',origin);
add('head.muscle',extractAnatomyLayer(head.volume,'muscle'),'muscle',origin);
add('head.fat',extractAnatomyLayer(head.volume,'fat'),'fat',origin);
add('head.cartilage',extractAnatomyLayer(head.volume,'cartilage'),'cartilage',origin);
if(!envelopeOnly)for(const m of soft.cartilageMeshes)add(m.id,m,'cartilage');
if(!envelopeOnly)for(const m of soft.muscles){add(m.id,m,'muscle');for(let i=0;i<m.tendonMeshes.length;i++)add(m.id+'.tendon'+i,m.tendonMeshes[i],'tendon');}
const unified=buildUnifiedBodyEnvelope(r,envelope);add('body.skin',unified.skin,'skin');add('body.fat.outer',unified.fat,'fat');
if(!envelopeOnly){
for(const [id,m] of soft.boneMeshes)add(id,m,'bone');
const scalar=s=>extractAnatomyLayer(s.volume,'bone','#ffffff',s.evaluate);
for(const v of r.vertebrae)if(!soft.boneMeshes.has(v.id)){
 const m=scalar(sampleVertebra(r,v)),p=[];
 for(let i=0;i<m.positions.length;i+=3)p.push(...vertebraWorld(v,Array.from(m.positions.slice(i,i+3))));
 add(v.id,{positions:p,indices:m.indices},'bone');
}
for(const v of [r.craniovertebral.atlas,r.craniovertebral.axis])add(v.id,scalar(sampleUpperCervical(r,v)),'bone',v.center);
add('hyoid',hyoidMesh(r.hyoid),'bone');
const pelvis=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]],sac=sacrumMesh(r);
add('sacrum',sac,'bone',pelvis);
for(const b of coccyxGeometry(r.pelvisAnatomy,sac.evaluate).meshes)add(b.id,b,'bone',pelvis);
}
// Actual globe radius/position, equivalent to the scene's eyeball geometry.
function globe(center,radius){
 const p=[],i=[],n=24,m=18;
 for(let j=0;j<=m;j++){const th=Math.PI*j/m;
  for(let k=0;k<n;k++){const a=2*Math.PI*k/n;p.push(center[0]+radius*Math.sin(th)*Math.cos(a),center[1]+radius*Math.cos(th),center[2]+radius*Math.sin(th)*Math.sin(a));}}
 for(let j=0;j<m;j++)for(let k=0;k<n;k++){const a=j*n+k,b=j*n+(k+1)%n,c=a+n,d=b+n;i.push(a,b,d,a,d,c);}
 return {positions:p,indices:i};
}
for(const s of [-1,1]){
 const o=[origin[0]+s*r.orbit.separation/2,origin[1]+r.orbit.y,origin[2]+r.orbit.z];
 add('eye.'+s,globe(o,r.orbit.radius),'eye');
 // Procedural iris/cornea placement based on the same globe radius.
 const p=[o[0],o[1],o[2]+r.orbit.radius+.05],i=[];
 const rad=r.orbit.radius*.45;
 for(let k=0;k<32;k++){const a=2*Math.PI*k/32;p.push(o[0]+rad*Math.cos(a),o[1]+rad*Math.sin(a),o[2]+Math.sqrt(r.orbit.radius**2-rad**2)+.05);}
 for(let k=0;k<32;k++)i.push(0,k+1,(k+1)%32+1);
 add('iris.'+s,{positions:p,indices:i},'iris');
}
console.log(JSON.stringify({sexProfile,femurLength,objects,girths:envelope.girths,body:r.body}));
