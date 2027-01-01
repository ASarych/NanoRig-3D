// Explicit alternative entry. Do not run a full specimen without
// separate approval. Default detailed exporter remains untouched.
import {previewInput} from './preview-input.mjs';
import {previewFace, previewObject, writePreview} from './preview-output.mjs';
import {FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {superiorIliacCrestY} from '../../src/bodyInverse.ts';
import {buildAnatomyModel} from '../../src/anatomyBuild.ts';
const input = previewInput(process.argv.slice(2), FEMALE_90_60_90_PARAMS);
const x = buildAnatomyModel(input,{mode:'implicit-outer'}), objects = [];
const p = x.rig.requested;
const directProfile = Boolean(p.chestCircumferenceMm || p.waistCircumferenceMm || p.hipCircumferenceMm);
const add=(id,m,offset=[0,0,0],layer='skin')=>objects.push(previewObject(id,layer,m,offset));
add('head.skin',x.head.skinMesh,x.rig.body.headOrigin);add('body.skin',x.unified.skin);objects.at(-1).colorMask=x.mask;
// Exact same visible globe/iris tessellation as the detailed exporter.
for(const side of [-1,1]){
 const r=x.rig,o=[r.body.headOrigin[0]+side*r.orbit.separation/2,r.body.headOrigin[1]+r.orbit.y,r.body.headOrigin[2]+r.orbit.z],p=[],i=[],n=24,m=18,R=r.orbit.radius;
 for(let j=0;j<=m;j++){const th=Math.PI*j/m;for(let k=0;k<n;k++){const a=2*Math.PI*k/n;p.push(o[0]+R*Math.sin(th)*Math.cos(a),o[1]+R*Math.cos(th),o[2]+R*Math.sin(th)*Math.sin(a));}}
 for(let j=0;j<m;j++)for(let k=0;k<n;k++){const a=j*n+k,b=j*n+(k+1)%n,c=a+n,d=b+n;i.push(a,b,d,a,d,c);}add('eye.'+side,{positions:p,indices:i},[0,0,0],'eye');
 const ip=[o[0],o[1],o[2]+R+.05],ii=[],rad=R*.45;
 for(let k=0;k<32;k++){const a=2*Math.PI*k/32;ip.push(o[0]+rad*Math.cos(a),o[1]+rad*Math.sin(a),o[2]+Math.sqrt(R*R-rad*rad)+.05);ii.push(0,k+1,(k+1)%32+1);}
 add('iris.'+side,{positions:ip,indices:ii},[0,0,0],'iris');
}
const topology=m=>({vertices:m.positions.length/3,triangles:m.indices.length/3});
const faceRig=previewFace(objects,x.rig,x.face);
await writePreview({mode:x.mode,faceRig,model:x.receipt.mode,directProfile,params:p,state:x.rig.recipe,effectiveParams:x.rig.params,anatomy:x.anatomy,objects,girths:x.envelope.girths,body:x.rig.body,superiorIliacCrestY:x.rig.bodyInverse?superiorIliacCrestY(x.rig):undefined,mammary:x.envelope.mammary,landmarks:x.envelope.landmarks,statureMm:x.rig.statureProxyMm,statureReferenceMm:x.rig.statureReferenceMm,anthropometryStatureMm:x.rig.anthropometryStatureMm,receipt:x.receipt,diagnostics:{rings:[...x.envelope.parts.filter(p=>['torso','left.arm','left.leg','left.foot'].includes(p.id)),...(x.envelope.pelvicChart?[{id:'pelvic.chart',rings:x.envelope.pelvicChart.rings}]:[])].map(p=>({id:p.id,rings:p.rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,tag:q.tag,radial:q.skin,support:q.support}))})),surfaceProtocol:x.rig.bodyInverse?.surfaceProtocol,directGirthFit:x.envelope.directGirthFit,skin:{...topology(x.unified.skin),discardedInteriorCavities:x.unified.discardedInteriorCavities,unsupportedFootGridIslands:x.unified.unsupportedFootGridIslands},fat:null,mammarySkinFailures:x.unified.mammarySkinFailures,colorMask:{additionalVertices:0,additionalThicknessMm:0}}});
// Node process peak, including solver and JSON serialization; gzip
// child is external and is not part of this RSS measurement.
console.error(JSON.stringify({nodeMaxRssKiB:process.resourceUsage().maxRSS}));
