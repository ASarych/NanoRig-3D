// Quiet CPU witness exporter. Uses the exact production generated rest
// geometry; no imported human model or baked skin texture.
import {superiorIliacCrestY} from '../../src/bodyInverse.ts';
import {buildHeadCartilage} from '../../src/headCartilage.ts';
import {FEMALE_90_60_90_PARAMS,solveAnatomyRig,buildAnatomyHead,buildAnatomyHeadBones,extractAnatomyLayer,evaluateTissuesLocal} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
import {handSkinMeasurements} from '../../src/handSkin.ts';
import {buildBodyEnvelope,buildUnifiedBodyEnvelope} from '../../src/bodyEnvelope.ts';
import {buildModestyGarments,bodyColorMask} from '../../src/bodyGarment.ts';
import {sacrumMesh} from '../../src/pelvis.ts';
import {coccyxGeometry} from '../../src/coccyx.ts';
import {sampleUpperCervical} from '../../src/upperCervical.ts';
import {sampleVertebra,vertebraWorld} from '../../src/spine.ts';
import {hyoidMesh} from '../../src/kneeHyoid.ts';
const sexProfile=process.argv.includes('female')?'female':'male';
const femurLength=process.argv.includes('--longer-femur')?1:0;
const colorMask=process.argv.includes('--color-mask'),skinOnly=process.argv.includes('--skin-only'),metricsOnly=process.argv.includes('--metrics-only');
const envelopeOnly=skinOnly||metricsOnly||process.argv.includes('--envelope-only'),glutealWitness=process.argv.includes('--gluteal-witness');
const directArgs=process.argv.find(q=>q.startsWith('--girths='))?.split('=')[1]?.split(',').map(Number);
const directProfile=process.argv.includes('--906090')||!!directArgs;
const directParams=directArgs?{...FEMALE_90_60_90_PARAMS,chestCircumferenceMm:directArgs[0],waistCircumferenceMm:directArgs[1],hipCircumferenceMm:directArgs[2]}:directProfile?FEMALE_90_60_90_PARAMS:{};
const adiposity=process.argv.includes('--more-fat')?1:0;
const breastVolumeMl=Number(process.argv.find(q=>q.startsWith('--breast-volume='))?.split('=')[1]??0);
const r=solveAnatomyRig({...directParams,sexProfile,femurLength,adiposity,breastVolumeMl}),soft=buildBodySoftTissue(r),envelope=buildBodyEnvelope(r,soft);
const objects=[];
const add=(id,m,layer,offset=[0,0,0])=>{if(!metricsOnly)objects.push({id,layer,p:Array.from(m.positions,(v,i)=>v+offset[i%3]),i:Array.from(m.indices)});};
const head=buildAnatomyHead(r),origin=r.body.headOrigin;
add('head.skin',head.skinMesh,'skin',origin);
if(!envelopeOnly){const headBones=buildAnatomyHeadBones(r);add('cranium',headBones.cranium,'bone',origin);add('mandible',headBones.mandible,'bone',origin);
add('head.muscle',extractAnatomyLayer(head.volume,'muscle'),'muscle',origin);
add('head.fat',extractAnatomyLayer(head.volume,'fat'),'fat',origin);
for(const p of buildHeadCartilage(r))add('head.'+p.id,p.mesh,'cartilage',origin);}
if(!envelopeOnly)for(const m of soft.cartilageMeshes)add(m.id,m,'cartilage');
if(!envelopeOnly||process.argv.includes('--viscera-witness'))add(soft.viscera.id,soft.viscera,'viscera');
if(!envelopeOnly)for(const m of soft.wallMuscles)add(m.id,m,'muscle');
if(!envelopeOnly||process.argv.includes('--back-witness'))for(const m of soft.fasciaMeshes)add(m.id,m,'fascia');
if(!envelopeOnly||process.argv.includes('--hand-witness'))for(const m of soft.handIntrinsic)add(m.id,m,'muscle');
if(!envelopeOnly)for(const m of soft.muscles){add(m.id,m,'muscle');for(let i=0;i<m.tendonMeshes.length;i++)add(m.id+'.tendon'+i,m.tendonMeshes[i],'tendon');}
if(envelopeOnly&&glutealWitness){
 for(const [id,m] of soft.boneMeshes)if(id==='sacrum'||id.endsWith('.osCoxae')||id.endsWith('.femur'))add(id,m,'bone');
 for(const m of soft.muscles.filter(x=>['Gluteus maximus','Gluteus medius','Gluteus minimus','Tensor fasciae latae','Biceps femoris long head','Semimembranosus','Semitendinosus'].includes(x.name)))add(m.id,m,'muscle');
}
const unified=buildUnifiedBodyEnvelope(r,envelope);add('body.skin',unified.skin,'skin');if(!skinOnly)add('body.fat.outer',unified.fat,'fat');
const mask=colorMask?bodyColorMask(r,envelope,unified):undefined;if(mask&&!metricsOnly)objects.find(o=>o.id==='body.skin').colorMask=Array.from(mask);
const garments=colorMask?[]:buildModestyGarments(r,envelope,unified);for(const g of garments)add(g.id,g,'garment');
if(!envelopeOnly)for(const p of envelope.parts)for(const [i,m] of (p.mammaryMeshes??[]).entries())add('mammary.support.'+i,m,'fat');
if(!envelopeOnly){
for(const [id,m] of soft.boneMeshes)add(id,m,'bone');
const scalar=s=>extractAnatomyLayer(s.volume,'bone','#ffffff',s.evaluate);
for(const v of r.vertebrae)if(!soft.boneMeshes.has(v.id)){
 const m=scalar(sampleVertebra(r,v)),p=[];
 for(let i=0;i<m.positions.length;i+=3)p.push(...vertebraWorld(v,Array.from(m.positions.slice(i,i+3))));
 add(v.id,{positions:p,indices:m.indices},'bone');
}
for(const v of [r.craniovertebral.atlas,r.craniovertebral.axis])if(!soft.boneMeshes.has(v.id))add(v.id,scalar(sampleUpperCervical(r,v)),'bone',v.center);
add('hyoid',hyoidMesh(r.hyoid),'bone');
const pelvis=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]],sac=sacrumMesh(r);
if(!soft.boneMeshes.has('sacrum'))add('sacrum',sac,'bone',pelvis);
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
// Numerical witnesses from the exact same generated geometry used by the render.
const torso=envelope.parts.find(p=>p.id==='torso'),navelRing=torso.rings.reduce((a,b)=>a.navelTarget>b.navelTarget?a:b),nj=navelRing.skin.length/4;
const shoulderTendons=soft.muscles.filter(m=>['Latissimus dorsi','Teres major','Pectoralis major'].includes(m.name)).flatMap(m=>m.tendonMeshes.map((t,i)=>({...t,id:m.id+'.tendon'+i})));
const support=[...soft.muscles,...shoulderTendons,...soft.wallMuscles,...soft.fasciaMeshes,...soft.handIntrinsic,...soft.cartilageMeshes,...envelope.parts.flatMap(p=>p.mammaryMeshes??[])];
let samples=0,outside=0,maxOutside=0,bodyOnlyOutside=0;const outsideGroups={},outsideWorst={};
for(const m of support)for(let i=0;i<m.positions.length;i+=21){const p=Array.from(m.positions.slice(i,i+3));let d=unified.skinField(p);samples++;if(d>3){bodyOnlyOutside++;if(p[1]>r.body.headOrigin[1]-160*r.sy)d=Math.min(d,evaluateTissuesLocal(p[0]-origin[0],p[1]-origin[1],p[2]-origin[2],r).skin);}if(d>3){outside++;maxOutside=Math.max(maxOutside,d);const id=m.id??'mammary';outsideGroups[id]=(outsideGroups[id]??0)+1;if(!outsideWorst[id]||d>outsideWorst[id].mm)outsideWorst[id]={mm:d,p};}}
// Explicit actual body bone coverage is distinct from soft tissue
// and cartilage samples. Include the current head-skin overlap when
// relevant, never infer bone coverage from a low muscle residual.
let boneSamples=0,boneOutside=0,boneMax=0;const boneGroups={};
if(directProfile)for(const [id,m]of soft.boneMeshes)for(let i=0;i<m.positions.length;i+=21){
 const p=Array.from(m.positions.slice(i,i+3));let d=unified.skinField(p);boneSamples++;
 if(d>3&&p[1]>r.body.headOrigin[1]-160*r.sy)d=Math.min(d,evaluateTissuesLocal(p[0]-origin[0],p[1]-origin[1],p[2]-origin[2],r).skin);
 if(d>3){boneOutside++;boneMax=Math.max(boneMax,d);boneGroups[id]=(boneGroups[id]??0)+1;}
}
const topo=m=>{const n=m.positions.length/3,e=new Map(),pa=Int32Array.from({length:n},(_,i)=>i),root=i=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i];}return i};for(let i=0;i<m.indices.length;i+=3){const [a,b,c]=Array.from(m.indices.slice(i,i+3));pa[root(b)]=root(a);pa[root(c)]=root(a);for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=Math.min(x,y)*n+Math.max(x,y);e.set(k,(e.get(k)??0)+1)}}return {vertices:n,triangles:m.indices.length/3,components:new Set(Array.from(pa,(_,i)=>root(i))).size,nonManifold:[...e.values()].filter(q=>q!==2).length};};
const volume=m=>{let v=0;const p=i=>Array.from(m.positions.slice(i*3,i*3+3));for(let i=0;i<m.indices.length;i+=3){const a=p(m.indices[i]),b=p(m.indices[i+1]),c=p(m.indices[i+2]);v+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);}return Math.abs(v/6000);};
const b=r.body.left,midline={};
for(const [name,lo,hi] of [['calf',b.ankle[1]+20,b.knee[1]-20],['thigh',b.knee[1]+20,envelope.landmarks.crotchY-30]]){
 let probes=0,negative=0,min=Infinity;
 for(let y=lo;y<=hi;y+=10)for(let z=-130;z<=130;z+=5){const d=unified.skinField([0,y,z]);probes++;if(d<0)negative++;min=Math.min(min,d);}
 midline[name]={probes,negative,minFieldMm:min};
}
midline.maxRingConflictMm=Math.max(...envelope.parts.flatMap(p=>p.rings.map(q=>q.maxMidlineConflictMm)));
const axilla={...envelope.axilla,maxRingConflictMm:Math.max(...envelope.parts.flatMap(p=>p.rings.map(q=>q.maxAxillaConflictMm)))};
midline.minLowerMuscleHalfGapMm=Math.min(...soft.muscles.filter(m=>['thigh','calf'].includes(m.region)).map(m=>{let d=Infinity;for(let i=0;i<m.positions.length;i+=3)if(m.positions[i+1]<envelope.landmarks.crotchY-12)d=Math.min(d,m.positions[i]*(m.side==='left'?1:-1));return d;}));
const muscles={count:soft.muscles.length,maxVolumeRelativeError:Math.max(...soft.muscles.map(m=>Math.abs(m.actualVolumeMl/m.volumeTargetMl-1))),sourceTrunk:soft.muscles.filter(m=>m.side==='left'&&['Rectus abdominis','Supraspinatus','Latissimus dorsi','Serratus anterior','Infraspinatus','Teres minor','Pectoralis major','Trapezius','Multifidus','Erector spinae','Rhomboid','Levator scapulae'].includes(m.name)).map(m=>({name:m.name,targetMl:m.volumeTargetMl,actualMl:m.actualVolumeMl,maxSupportShiftMm:m.maxBellyShiftMm,topology:topo(m),origin:m.origin,insertion:m.insertion,reference:m.reference}))};
const gluteal=soft.muscles.filter(m=>['Gluteus maximus','Gluteus medius'].includes(m.name)).map(m=>({id:m.id,volumeMl:m.actualVolumeMl,targetMl:m.volumeTargetMl,reference:m.reference,topology:topo(m),origin:m.origin,insertion:m.insertion,maxBellyShiftMm:m.maxBellyShiftMm}));
// Independent actual triangle-ray clearance over each local anatomical
// skin region. This is a geometric cover witness, not a garment simulation.
const sub=(a,b)=>a.map((q,i)=>q-b[i]),dot=(a,b)=>a.reduce((n,q,i)=>n+q*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const top=garments.find(g=>g.id==='garment.neutralTop');
const detailWitness=unified.mammarySkin.map(d=>{
 const distance=(a,b)=>Math.hypot(...sub(a,b)),projected=(p,q,axis)=>Math.abs(dot(sub(p,q),axis)),a=d.areaRing.length/2,b=d.nippleRing.length/2,
  geometry={areolaProjectedWidthMm:projected(d.areaRing[0],d.areaRing[a],d.u),areolaProjectedHeightMm:projected(d.areaRing[a/2],d.areaRing[a+a/2],d.v),
   areolaChordWidthMm:distance(d.areaRing[0],d.areaRing[a]),nippleProjectedDiameterMm:projected(d.nippleRing[0],d.nippleRing[b],d.u),nippleProjectionMm:dot(sub(d.apex,d.center),d.normal)};
 const probes=[d.apex,...d.nippleRing.filter((_,i)=>i%4===0),...d.areaRing.filter((_,i)=>i%4===0)];
 let hits=0,minimum=Infinity;
 if(top){
  const point=i=>Array.from(top.positions.slice(i*3,i*3+3)),near=[];
  for(let i=0;i<top.indices.length;i+=3){const a=point(top.indices[i]),b=point(top.indices[i+1]),c=point(top.indices[i+2]);if([a,b,c].some(p=>distance(p,d.center)<d.areolaRadiusMm+45))near.push([a,b,c]);}
  for(const p of probes){
   let min=Infinity;
   for(const [a,b,c] of near){const e=sub(b,a),f=sub(c,a),h=cross(d.normal,f),det=dot(e,h);if(Math.abs(det)<1e-8)continue;const s=sub(p,a),u=dot(s,h)/det;if(u< -1e-7||u>1.0000001)continue;const q=cross(s,e),v=dot(d.normal,q)/det;if(v< -1e-7||u+v>1.0000001)continue;const t=dot(f,q)/det;if(t>0)min=Math.min(min,t);}
   if(Number.isFinite(min)){hits++;minimum=Math.min(minimum,min);}
  }
 }
 return {side:d.side,center:d.center,normal:d.normal,apex:d.apex,boundaryVertices:d.boundaryVertices,geometry,garment:top?{probes:probes.length,covered:hits,minPositiveRayClearanceMm:Number.isFinite(minimum)?minimum:null}:null};
});
let mammaryInterNipple;
if(envelope.mammary){
 const t=envelope.mammary,r=torso.rings.reduce((a,b)=>Math.abs(a.p[1]-t.y)<Math.abs(b.p[1]-t.y)?a:b),N=r.skin.length,front=Array.from({length:N/2+1},(_,i)=>{const a=2*Math.PI*i/N;return [r.skin[i]*Math.cos(a),r.p[2]+r.skin[i]*Math.sin(a)];});
 const z=x=>{let q=-Infinity;for(let i=0;i<front.length-1;i++){const a=front[i],b=front[i+1];if((a[0]-x)*(b[0]-x)<=0&&Math.abs(a[0]-b[0])>1e-8)q=Math.max(q,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));}return q;};
 let x=-t.x,w=z(x),arc=0;for(let i=1;i<=256;i++){const q=-t.x+2*t.x*i/256,v=z(q);arc+=Math.hypot(q-x,v-w);x=q;w=v;}
 mammaryInterNipple={sourceTargetMm:t.sourceInterNippleMm,sourceProtocol:t.sourceInterNippleProtocol,analyticFrontArcMm:t.analyticFrontArcMm,actualRegionalFrontArcMm:arc,actualBaseChordMm:unified.mammarySkin.length===2?Math.hypot(...sub(unified.mammarySkin[0].center,unified.mammarySkin[1].center)):null,actualApexChordMm:unified.mammarySkin.length===2?Math.hypot(...sub(unified.mammarySkin[0].apex,unified.mammarySkin[1].apex)):null};
}
let supportAtTarget;
if(directProfile){
 const relevant=[...soft.muscles.filter(m=>['torso','hip','shoulder'].includes(m.region)).map(m=>({id:m.id,...m})),...soft.wallMuscles,...soft.cartilageMeshes.filter(m=>m.kind==='costal'||m.kind==='disc'),...Array.from(soft.boneMeshes.entries()).filter(([id])=>id.includes('.rib')||id.startsWith('sternum')||/^[CTL]\d/.test(id)||id.endsWith('.osCoxae')||id.endsWith('.scapula')).map(([id,m])=>({id,...m})),...(torso.mammaryMeshes??[]).map((m,i)=>({id:'mammary.'+i,...m}))];
 const tagged=torso.rings.filter(q=>q.tag==='waistcircumference'||q.tag==='underbustcircumference').map(q=>({tag:q.tag+'.registered',yMm:q.p[1]})),waist=tagged.find(q=>q.tag==='waistcircumference.registered'),neighbors=waist?[-20,-10,10,20,30].map(d=>({tag:'naturalWaist'+(d<0?'':'+')+d,yMm:waist.yMm+d})):[];
 supportAtTarget=[...envelope.directGirthFit,...tagged,...neighbors].map(t=>{
  const rows=[];
  for(const m of relevant){
   let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,n=0;
   for(let i=0;i<m.indices.length;i+=3){const ids=Array.from(m.indices.slice(i,i+3));for(let k=0;k<3;k++){
    const a=ids[k]*3,b=ids[(k+1)%3]*3,ay=m.positions[a+1]-t.yMm,by=m.positions[b+1]-t.yMm;if((ay<0)===(by<0)||Math.abs(ay-by)<1e-8)continue;
    const f=ay/(ay-by),x=m.positions[a]+(m.positions[b]-m.positions[a])*f,z=m.positions[a+2]+(m.positions[b+2]-m.positions[a+2])*f;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);n++;
   }}
   if(n)rows.push({id:m.id,points:n,x:[minX,maxX],z:[minZ,maxZ]});
  }
  return {tag:t.tag,yMm:t.yMm,extents:rows};
 });
}
const visceralWitness=(()=>{
 const c=soft.viscera,groups=[...soft.muscles.filter(m=>['Rectus abdominis','External oblique','Quadratus lumborum','Psoas major','Iliacus'].includes(m.name)),...soft.wallMuscles.filter(m=>['Internal oblique','Transversus abdominis','Linea alba (connective fascia)'].includes(m.name)),...Array.from(soft.boneMeshes.entries()).filter(([id])=>id.endsWith('.osCoxae')||id==='sacrum'||/^[LT]\d/.test(id)||id.includes('.rib')).map(([id,m])=>({id,...m}))];
 const collisions=groups.map(m=>{let samples=0,intrusion=0,worst=0;for(let i=0;i<m.positions.length;i+=3){const p=Array.from(m.positions.slice(i,i+3));if(p[1]<c.rings[0].y||p[1]>c.rings.at(-1).y)continue;const d=c.field(p);samples++;if(d< -1){intrusion++;worst=Math.max(worst,-d);}}return {id:m.id,samples,intrusion,maxIntrusionMm:worst};});
 return {volumeMl:c.volumeMl,unconstrainedVolumeMl:c.unconstrainedVolumeMl,lengthMm:c.lengthMm,sourceVolume05_50_95Ml:c.sourceVolume05_50_95Ml,sourceLength05_50_95Mm:c.sourceLength05_50_95Mm,sourceOutOfRangeStations:c.sourceOutOfRangeStations,sourceDepthFloorStations:c.sourceDepthFloorStations,maxSourceDepthRaisedMm:c.maxSourceDepthRaisedMm,obstacleClippedRays:c.obstacleClippedRays,maximumClippingMm:c.maximumClippingMm,topology:topo(c),collisions};
})();
const wristSupport={};for(const side of ['left','right']){
 const h=r.hands[side],w=r.body[side].wrist,frame=h.frame,parts=[...Array.from(soft.boneMeshes.entries()).filter(([id])=>id.startsWith(side+'.hand.')||id===side+'.radius'||id===side+'.ulna').map(([id,m])=>({id,...m})),...soft.cartilageMeshes.filter(m=>m.side===side&&m.id.includes('.wrist.')),...soft.muscles.filter(m=>m.side===side&&m.region==='forearm').flatMap(m=>[{id:m.id,positions:m.positions,indices:m.indices},...m.tendonMeshes.map((q,i)=>({id:m.id+'.tendon'+i,...q}))])];
 wristSupport[side]=[-20,-10,0,10].map(y=>{
  const o=w.map((v,i)=>v+y*frame[1][i]),rows=[];
  for(const m of parts){let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,max=0,n=0;
   for(let i=0;i<m.indices.length;i+=3){const q=Array.from(m.indices.slice(i,i+3),j=>Array.from(m.positions.slice(j*3,j*3+3)).map((v,k)=>v-o[k]));
    for(let k=0;k<3;k++){const a=q[k],b=q[(k+1)%3],u=dot(a,frame[1]),v=dot(b,frame[1]);if((u<0)===(v<0)||Math.abs(u-v)<1e-8)continue;const t=u/(u-v),p=a.map((x,j)=>x+(b[j]-x)*t),x=dot(p,frame[0]),z=dot(p,frame[2]);x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);max=Math.max(max,Math.hypot(x,z));n++;}
   }
   if(n)rows.push({id:m.id,x:[x0,x1],z:[z0,z1],maxRadiusMm:max});
  }
  return {relativeWristMm:y,rows:rows.sort((a,b)=>b.maxRadiusMm-a.maxRadiusMm)};
 });
}
const handWitness={wristSupport,source:{left:handSkinMeasurements(r,'left'),right:handSkinMeasurements(r,'right')},patches:unified.handPatches,intrinsic:soft.handIntrinsic.map(m=>({id:m.id,targetVolumeMl:m.targetVolumeMl,actualVolumeMl:m.actualVolumeMl,topology:topo(m),origin:m.origin,insertion:m.insertion,attachmentBones:m.attachmentBones})),frames:r.hands,ringParts:envelope.parts.filter(p=>p.region==='hand').map(p=>({id:p.id,palmEnd:p.palmEnd,webBlendSpanMm:p.webBlendSpanMm,rings:p.rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,radial:q.skin,support:q.support,skinMm:q.skinMm,fatMm:q.fatMm}))}))};
const legWitness={heelCenterDistanceMm:Math.abs(r.feet.left.heel[0]-r.feet.right.heel[0]),frontMechanicalHkaDeviationDeg:(()=>{const q=r.body.left,a=Math.atan2(q.knee[0]-q.hip[0],q.hip[1]-q.knee[1]),b=Math.atan2(q.ankle[0]-q.knee[0],q.knee[1]-q.ankle[1]);return (a-b)*180/Math.PI;})(),sourceTargets:Object.fromEntries(['thighcircumference','lowerthighcircumference','calfcircumference','anklecircumference'].map(k=>[k,soft.externalTargets[k]])),tendons:soft.muscles.filter(m=>m.side==='left'&&(m.reference?.tendonRoute||m.reference?.patellarTendonLengthMm)).map(m=>({id:m.id,reference:m.reference,origin:m.origin,insertion:m.insertion,topology:m.tendonMeshes.map(topo)}))};
const footWitness={patches:unified.footPatches,sourceTargets:r.feet.left.targets.external,sourceSections:envelope.parts.filter(p=>p.id.endsWith('.foot')).map(p=>({id:p.id,count:p.rings.length,sagittalSections:p.sagittalSections}))};
const muscleContactMeshes=process.argv.includes('--muscle-contact-witness')?[
 ...['left.femur','left.tibia','left.fibula','left.osCoxae'].map(id=>({id,kind:'bone',p:Array.from(soft.boneMeshes.get(id).positions),i:Array.from(soft.boneMeshes.get(id).indices)})),
 ...soft.muscles.filter(m=>m.side==='left'&&['thigh','calf','hip'].includes(m.region)).map(m=>({id:m.id,kind:'muscle',region:m.region,p:Array.from(m.positions),i:Array.from(m.indices)}))]:undefined;
const diagnostics={fascia:soft.fasciaMeshes.map(m=>({id:m.id,volumeMl:m.volumeMl,reference:m.reference,topology:topo(m)})),development:soft.development,muscleContactMeshes,footWitness,pelvicChart:envelope.pelvicChart?.receipt,pelvicLegBoundary:envelope.parts.filter(q=>q.pelvicBoundary).map(q=>({id:q.id,...q.pelvicBoundary})),legWitness,standingAlignment:r.standingAlignment,shoulderWidth:r.shoulderGirdle.left.widthCalibration,scapulaPacking:r.shoulderGirdle.left.scapulaPacking,skinBending:envelope.parts.filter(x=>x.bending).map(x=>({id:x.id,...x.bending})),posteriorBand:envelope.parts.filter(x=>x.posteriorBand).map(x=>({id:x.id,...x.posteriorBand})),handWitness,surfaceProtocol:r.bodyInverse?.surfaceProtocol,pelvisHeightMm:r.pelvisAnatomy.superiorHeightMm,midline,axilla,muscles,gluteal,mammaryInterNipple,visceralWitness,colorMask:mask?{triangles:mask.length,coloredTriangles:mask.reduce((a,b)=>a+b,0),additionalVertices:0,additionalThicknessMm:0}:null,supportAtTarget,directGirthFit:envelope.directGirthFit,boneCoverage:{samples:boneSamples,outside:boneOutside,maxOutsideMm:boneMax,groups:boneGroups},mammarySkinWitness:detailWitness,mammarySkin:unified.mammarySkin,mammarySkinFailures:unified.mammarySkinFailures,coverage:{samples,outside,bodyOnlyOutside,maxOutside,outsideGroups,outsideWorst},skin:{...topo(unified.skin),discardedInteriorCavities:unified.discardedInteriorCavities,unsupportedFootGridIslands:unified.unsupportedFootGridIslands},fat:topo(unified.fat),wallMuscles:soft.wallMuscles.map(m=>({id:m.id,volumeMl:m.volumeMl,thicknessMm:m.nominalThicknessMm,reference:m.reference,topology:topo(m)})),mammary:torso.mammaryMeshes?.map(m=>({volumeMl:volume(m),geometry:m.receipt,topology:topo(m)})),navel:{y:navelRing.p[1],targetDepressionMm:navelRing.navelTarget,actualLocalRadiusMm:navelRing.skin[nj],neighborRadiusMm:[navelRing.skin[nj-3],navelRing.skin[nj+3]],supportRadiusMm:navelRing.support[nj]},rings:[...envelope.parts.filter(p=>['torso','left.arm','left.leg','left.foot'].includes(p.id)),...(envelope.pelvicChart?[{id:'pelvic.chart',rings:envelope.pelvicChart.rings}]:[])].map(p=>({id:p.id,rings:p.rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,tag:q.tag,skinMm:q.skinMm,fatMm:q.fatMm,sourceSATMeanMm:q.nominalSAT.reduce((a,b)=>a+b,0)/q.nominalSAT.length,maxSupportResidualMm:q.maxSupportResidualMm,maxMidlineConflictMm:q.maxMidlineConflictMm,maxAxillaConflictMm:q.maxAxillaConflictMm,radial:q.skin,nominalSAT:q.nominalSAT,minimumSAT:q.minimumSAT,skinNormal:q.skinNormal,support:q.support}))})),garments:garments.map(g=>({id:g.id,frontEaseMm:g.frontEaseMm,sourceFrontArcMm:g.sourceFrontArcMm,uncoveredArcMm:g.uncoveredArcMm,vertices:g.positions.length/3}))};
console.log(JSON.stringify({sexProfile,femurLength,adiposity,breastVolumeMl,directProfile,params:r.params,statureMm:r.statureProxyMm,statureReferenceMm:r.statureReferenceMm,anthropometryStatureMm:r.anthropometryStatureMm,bodyInverse:r.bodyInverse,objects,girths:envelope.girths,body:r.body,superiorIliacCrestY:r.bodyInverse?superiorIliacCrestY(r):undefined,mammary:envelope.mammary,landmarks:envelope.landmarks,diagnostics}));
