import {forAngularBins} from './angularSupport.ts';
import type {PosteriorBandReceipt} from './posteriorSkinBand.ts';
// Neutral body envelopes from the actual independent muscle/bone surfaces.
// Source anthropometry is an external reference, not a mesh deformation.
import {extractAnatomyLayer,type AnatomyVolume,type AnatomyRig,type Vec3} from './anatomy.ts';
import {vectorUnit,difference,dot,cross,move} from './postcranial.ts';
import {measuredPalmStations,measuredFingerStations,measuredWristStation,thenarSkinStations,palmDistalProfile,type PalmDistalProfile} from './handSkin.ts';
import {hyoidMesh} from './kneeHyoid.ts';
import {ringConstraint,solveSkinRings,navelLandmark,axillaLandmark,axillaSeparationReference,mammaryTargets,mammarySkinTargets,surfaceLandmarks,sagittalProfile,limbCenterOffset,hipLateralReference,naturalWaistLandmarkY,buttockTapeLandmarkY,underbustDimensions,type RingConstraint} from './skinSurfaceFit.ts';
import {buildBodySoftTissue,type BodySoftTissue,type TissueMesh,type BodyRegion} from './bodySoftTissue.ts';
import {emptyMesh,forEachTissueVertex,subsetImplicit,indexedTissueSurface} from './implicitSurface.ts';
import {LIMB_CENTER_FIT} from './skinFit.ts';
import {solveAbsoluteSkinMembrane} from './absoluteSkinMembrane.ts';
import {buildMammarySkinDetails,mammaryLocalHeight,type MammarySkinDetail} from './mammarySkin.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {fitDirectGirths,type DirectGirthWitness} from './bodyGirthFit.ts';
import {replaceDistalHand,type HandPatchReceipt} from './handPatch.ts';
import {buildCurvedMammary,type MammaryGeometry} from './mammaryGeometry.ts';
import type {BendingReceipt} from './skinBending.ts';
import {femaleLegStations,femaleLegOffset} from './femaleLegProfile.ts';
import {buildPelvicSurface,pelvicChartWeight,pelvicLegBoundary,type PelvicSurfaceChart} from './pelvicSurface.ts';
import {measuredFemaleFootStations} from './femaleFootProfile.ts';

type Side='left'|'right';
export type EnvelopeRegion=BodyRegion|'hand'|'foot';
type Pt=[number,number];
export interface EnvelopeRing {p:Vec3;u:Vec3;v:Vec3;axis:Vec3;inner:number[];fat:number[];skin:number[];fatMm:number;skinMm:number;target:number[];support:number[];nominalSAT:number[];minimumSAT?:number[];skinNormal:number[];navelTarget:number;maxSupportResidualMm:number;maxMidlineConflictMm:number;maxAxillaConflictMm:number;tag?:string;}
export interface EnvelopePart {id:string;region:EnvelopeRegion;side?:Side;rings:EnvelopeRing[];skinMesh:TissueMesh;fatMesh:TissueMesh;mammaryMeshes?:MammaryGeometry[];girthFit?:DirectGirthWitness[];bending?:BendingReceipt;posteriorBand?:PosteriorBandReceipt;palmEnd?:PalmDistalProfile;webBlendSpanMm?:number;horizontalSections?:boolean;sagittalSections?:boolean;pelvicBoundary?:{affectedRings:number;affectedRays:number;maxTargetChangeMm:number};}
export interface BodyEnvelope {timingsMs?:Record<string,number>;parts:EnvelopePart[];girths:Record<string,number>;sourceTargets:BodySoftTissue['externalTargets'];landmarks:ReturnType<typeof surfaceLandmarks>;axilla:ReturnType<typeof axillaLandmark>;mammary:ReturnType<typeof mammaryTargets>;directGirthFit:DirectGirthWitness[];pelvicChart?:PelvicSurfaceChart;}
interface Station {p:Vec3;a:number;b:number;region:EnvelopeRegion;tag?:string;fatScale?:number;radialShape?:number[];axisFrame?:[Vec3,Vec3,Vec3];}
const N=64;
const mul=(a:Vec3,t:number)=>move([0,0,0],a,t),add=(a:Vec3,b:Vec3)=>move(a,b,1);
const lerp=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const dist=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
const qside=(s:Side)=>s==='left'?1:-1;
function point(m:TissueMesh,i:number):Vec3{return [m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];}
// Exact conservative plane rejection. All intersecting indexed
// triangles are still processed by the original section code. The
// projected AABB only skips meshes that cannot touch this plane.
const sectionBounds=new WeakMap<TissueMesh,{center:Vec3;extent:Vec3}>();
function possibleSection(m:TissueMesh,p:Vec3,axis:Vec3,slab:number){
 let b=sectionBounds.get(m);
 if(!b&&m.implicit){const {lo,hi}=m.implicit.bounds;b={center:lo.map((v,j)=>(v+hi[j])/2) as Vec3,extent:lo.map((v,j)=>(hi[j]-v)/2) as Vec3};sectionBounds.set(m,b);}
 if(!b){const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<m.positions.length;i+=3)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],m.positions[i+j]);hi[j]=Math.max(hi[j],m.positions[i+j]);}
  if(!m.positions.length)return false;
  b={center:lo.map((v,j)=>(v+hi[j])/2) as Vec3,extent:lo.map((v,j)=>(hi[j]-v)/2) as Vec3};sectionBounds.set(m,b);
 }
 const d=dot(difference(b.center,p),axis),w=axis.reduce((q,k,j)=>q+Math.abs(k)*b.extent[j],0),margin=m.indices.length||m.implicit?0:Math.min(8,slab);
 return Math.abs(d)<=w+margin+1e-5;
}
export function actualRingSupport(s:Station,axis:Vec3,u:Vec3,v:Vec3,meshes:TissueMesh[],slab:number,fastIndexed=false,angular=fastIndexed){
 const segments:[Pt,Pt][]=[],points:Pt[]=[],limit=Math.max(s.a,s.b)*2.1+24;
 for(const m of meshes){
  if(!possibleSection(m,s.p,axis,slab))continue;
  // Intersect actual triangles separately. Do not build a convex hull
  // spanning different tissue islands: it erases breast and abdominal
  // concavities and makes a rigid filling plane.
  if(m.implicit||fastIndexed&&m.indices.length){
   const surface=m.implicit??indexedTissueSurface(m),{lo,hi}=surface.bounds;let l=lo[1],h=hi[1];
   if(Math.abs(axis[1])>1e-8){const ys=[lo[0],hi[0]].flatMap(x=>[lo[2],hi[2]].map(z=>s.p[1]-(axis[0]*(x-s.p[0])+axis[2]*(z-s.p[2]))/axis[1]));l=Math.max(l,Math.min(...ys)-1e-4);h=Math.min(h,Math.max(...ys)+1e-4);}
   if(l>h)continue;
   const project=(p:Vec3):Vec3=>{const q0=p[0]-s.p[0],q1=p[1]-s.p[1],q2=p[2]-s.p[2];return [Math.fround(q0*u[0]+q1*u[1]+q2*u[2]),Math.fround(q0*v[0]+q1*v[1]+q2*v[2]),Math.fround(q0*axis[0]+q1*axis[1]+q2*axis[2])];};
   surface.visitTriangles((a,b,c)=>{const p=[project(a),project(b),project(c)],q:Pt[]=[];for(let k=0;k<3;k++){const A=p[k],B=p[(k+1)%3],aw=A[2],bw=B[2];if((aw<0)===(bw<0)||Math.abs(aw-bw)<1e-8)continue;const t=aw/(aw-bw),x=A[0]+(B[0]-A[0])*t,y=A[1]+(B[1]-A[1])*t;if(Math.hypot(x,y)<limit)q.push([x,y]);}if(q.length===2)segments.push([q[0],q[1]]);else if(q.length===1)points.push(q[0]);},l,h,false);
   continue;
  }
  const count=m.positions.length/3,xyz=new Float32Array(count*3);
  for(let i=0;i<count;i++){
   const q0=m.positions[i*3]-s.p[0],q1=m.positions[i*3+1]-s.p[1],q2=m.positions[i*3+2]-s.p[2],x=q0*u[0]+q1*u[1]+q2*u[2],y=q0*v[0]+q1*v[1]+q2*v[2],w=q0*axis[0]+q1*axis[1]+q2*axis[2];xyz[i*3]=x;xyz[i*3+1]=y;xyz[i*3+2]=w;
   if(!m.indices.length&&Math.abs(w)<=Math.min(8,slab)&&Math.hypot(x,y)<limit)points.push([x,y]);
  }
  if(!m.indices.length)continue;
  for(let i=0;i<m.indices.length;i+=3){
   const ids=[m.indices[i]*3,m.indices[i+1]*3,m.indices[i+2]*3],q:Pt[]=[];
   for(let k=0;k<3;k++){
    const a=ids[k],b=ids[(k+1)%3],aw=xyz[a+2],bw=xyz[b+2];if((aw<0)===(bw<0)||Math.abs(aw-bw)<1e-8)continue;
    const t=aw/(aw-bw),x=xyz[a]+(xyz[b]-xyz[a])*t,y=xyz[a+1]+(xyz[b+1]-xyz[a+1])*t;
    if(Math.hypot(x,y)<limit)q.push([x,y]);
   }
   if(q.length===2)segments.push([q[0],q[1]]);else if(q.length===1)points.push(q[0]);
  }
 }
 const radial=new Array<number>(N).fill(0);
 // Same intersection and Float32 projection as the detailed path.
 // Test only rays in a conservative angular span of each segment;
 // near-origin/antipodal spans fall back to every ray.
 if(angular){
  const dirs=Array.from({length:N},(_,j)=>{const a=2*Math.PI*j/N;return [Math.cos(a),Math.sin(a)] as Pt;});
  for(const [p,q]of segments){
   const e:Pt=[q[0]-p[0],q[1]-p[1]],numerator=p[0]*e[1]-p[1]*e[0];
   forAngularBins(p[0],p[1],q[0],q[1],N,1e-7,j=>{const d=dirs[j],det=d[0]*e[1]-d[1]*e[0];if(Math.abs(det)<1e-9)return;
    const t=numerator/det,h=(p[0]*d[1]-p[1]*d[0])/det;if(t>=0&&h>=-1e-7&&h<=1+1e-7)radial[j]=Math.max(radial[j],t);});
  }
 }else for(let j=0;j<N;j++){
  const a=2*Math.PI*j/N,d:Pt=[Math.cos(a),Math.sin(a)];let rr=0;
  for(const [p,q] of segments){const e:Pt=[q[0]-p[0],q[1]-p[1]],det=d[0]*e[1]-d[1]*e[0];if(Math.abs(det)<1e-9)continue;
   const t=(p[0]*e[1]-p[1]*e[0])/det,h=(p[0]*d[1]-p[1]*d[0])/det;if(t>=0&&h>=-1e-7&&h<=1+1e-7)rr=Math.max(rr,t);}
  radial[j]=rr;
 }
 // Conservative local angular support at source endpoints only; no
 // connection across separated anatomical structures. This bounds the
 // interpolation error for small thin surfaces between sampled rays.
 const endpoint=(p:Pt)=>{const a=((Math.atan2(p[1],p[0])/(2*Math.PI)*N)%N+N)%N,lo=Math.floor(a),hi=(lo+1)%N,r=Math.hypot(...p);radial[lo]=Math.max(radial[lo],r);radial[hi]=Math.max(radial[hi],r);};
 for(const p of points)endpoint(p);for(const [p,q]of segments){endpoint(p);endpoint(q);}
 return radial;
}
function surfaceVolume(m:TissueMesh){
 const o=point(m,0);let v=0;
 for(let i=0;i<m.indices.length;i+=3){
  const a=difference(point(m,m.indices[i]),o),b=difference(point(m,m.indices[i+1]),o),c=difference(point(m,m.indices[i+2]),o);
  v+=dot(a,cross(b,c));
 }return v;
}
function surfaceMesh(rings:EnvelopeRing[],layer:'skin'|'fat'):TissueMesh{
 const p:number[]=[],idx:number[]=[];
 const write=(key:'inner'|'fat'|'skin')=>{
  const off=p.length/3;
  for(const r of rings)for(let j=0;j<N;j++){
   const a=2*Math.PI*j/N,v=add(r.p,add(mul(r.u,r[key][j]*Math.cos(a)),mul(r.v,r[key][j]*Math.sin(a))));
   p.push(...v);
  }return off;
 };
 const outer=write(layer),n=rings.length;
 const connect=(offset:number,reverse:boolean)=>{
  for(let j=0;j<n-1;j++)for(let k=0;k<N;k++){
   const a=offset+j*N+k,b=offset+j*N+(k+1)%N,c=a+N,d=b+N;
   if(reverse)idx.push(a,d,b,a,c,d);else idx.push(a,b,d,a,d,c);
  }
 };
 connect(outer,false);
 {
  const inside=write(layer==='fat'?'inner':'fat');connect(inside,true);
  for(let j=0;j<N;j++){
   const a=j,b=(j+1)%N,c=inside+j,d=inside+(j+1)%N;
   idx.push(a,c,d,a,d,b);
   const e=(n-1)*N+j,f=(n-1)*N+(j+1)%N,g=inside+e,h=inside+f;
   idx.push(e,f,h,e,h,g);
  }
 }
 const m={positions:new Float32Array(p),indices:new Uint32Array(idx)};
 if(surfaceVolume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
 return m;
}
// Weighted harmonic PCHIP derivative at an actual physical knot.
// Equal-index tangents produce visible horizontal seams whenever
// anatomical stations are nonuniform (notably navel +/- height).
function physicalSlope(d0:number,h0:number,d1:number,h1:number){
 if(d0*d1<=0)return 0;const a=2*h1+h0,b=h1+2*h0;return (a+b)/(a/d0+b/d1);
}
function refine(stations:Station[],maximum=15,vertical=false){
 const out:Station[]=[stations[0]];
 for(let i=1;i<stations.length;i++){
  const a=stations[i-1],b=stations[i],pre=stations[Math.max(0,i-2)],post=stations[Math.min(stations.length-1,i+1)],n=Math.max(1,Math.ceil(dist(a.p,b.p)/maximum));
  const spacing=(p:Station,q:Station)=>Math.max(.001,vertical?Math.abs(p.p[1]-q.p[1]):dist(p.p,q.p)),h=spacing(a,b),h0=spacing(pre,a),h2=spacing(b,post);
  const cubic=(u:number,v:number,w:number,x:number,t:number)=>{
   const d=(w-v)/h,m0=(i>1?physicalSlope((v-u)/h0,h0,d,h):d)*h,m1=(i<stations.length-1?physicalSlope(d,h,(x-w)/h2,h2):d)*h;
   return (2*t**3-3*t*t+1)*v+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*w+(t**3-t*t)*m1;
  };
  for(let j=1;j<n;j++){const t=j/n;out.push({p:[a.p[0]+(b.p[0]-a.p[0])*t,a.p[1]+(b.p[1]-a.p[1])*t,cubic(pre.p[2],a.p[2],b.p[2],post.p[2],t)],a:cubic(pre.a,a.a,b.a,post.a,t),b:cubic(pre.b,a.b,b.b,post.b,t),
   region:t<.5?a.region:b.region,fatScale:(a.fatScale??1)+((b.fatScale??1)-(a.fatScale??1))*t,
   radialShape:a.radialShape&&b.radialShape?a.radialShape.map((v,j)=>v+(b.radialShape![j]-v)*t):undefined});}
  out.push(b);
 }return out;
}
function makePart(r:AnatomyRig,soft:BodySoftTissue,id:string,region:EnvelopeRegion,side:Side|undefined,stations:Station[],meshes:TissueMesh[],torso=false,featureMeshes:TissueMesh[]=[],precomputed?:EnvelopePart,pelvicChart?:PelvicSurfaceChart,timings?:Record<string,number>):EnvelopePart{
 const prefix=id+(featureMeshes.length?'.mammary':'.base');let phase=performance.now();const mark=(key:string)=>{if(timings){timings[prefix+'.'+key]=performance.now()-phase;phase=performance.now();}};
 const femaleLeg=id.endsWith('.leg')&&r.params.sexProfile==='female'&&!!r.bodyInverse,fixedFoot=id.endsWith('.foot')&&r.params.sexProfile==='female'&&!!r.bodyInverse;
 const s=region==='hand'||fixedFoot?stations:refine(stations,torso?11:15,torso||femaleLeg);
 if(torso)for(const st of s){const i=stations.findIndex(a=>a.p[1]>=st.p[1]);if(i<=0)continue;const a=stations[i-1],b=stations[i],t=clamp((st.p[1]-a.p[1])/Math.max(.1,b.p[1]-a.p[1]),0,1),q=sagittalProfile(r,st.p[1]),d0=sagittalProfile(r,a.p[1]).depth,d1=sagittalProfile(r,b.p[1]).depth;
  if(q.depth>1&&d0>1&&d1>1)st.b*=q.depth/(d0+(d1-d0)*t);
 }
 const boundary={affectedRings:0,affectedRays:0,maxTargetChangeMm:0},thighY=s.find(q=>q.tag==='thighcircumference')?.p[1];
 const preFrames=s.map((st,i)=>{
  const prev=s[Math.max(0,i-1)].p,next=s[Math.min(s.length-1,i+1)].p;
  const axis:Vec3=st.axisFrame?.[0]??(torso?[0,1,0]:femaleLeg?[0,-1,0]:vectorUnit(difference(next,prev)));
  const ref:Vec3=Math.abs(axis[2])>.92?[0,1,0]:[0,0,1];
  const u:Vec3=st.axisFrame?.[1]??(torso||femaleLeg?[1,0,0]:vectorUnit(cross(ref,axis))),v:Vec3=st.axisFrame?.[2]??(torso||femaleLeg?[0,0,1]:vectorUnit(cross(axis,u)));
  // Actual independent source skin centers are displaced from skeletal
  // limb axes. Register the section in its own physical plane.
  if(side){const [dx,dz]=femaleLeg?femaleLegOffset(r,side,st.p,st.a,st.b):limbCenterOffset(r,st,id,side);st={...st,p:add(st.p,add(mul(u,dx),mul(v,dz)))};}
  const raw=precomputed?precomputed.rings[i].support.slice():actualRingSupport(st,axis,u,v,meshes,12,soft.mode==='implicit-outer'),feature=featureMeshes.length?actualRingSupport(st,axis,u,v,featureMeshes,12,soft.mode==='implicit-outer'):undefined;
  return {st,axis,u,v,raw,feature};
 });
 // Superficial fascia continuity: damp multi-ring muscle-belly bricks
 // (lumbar erector spinae, deltoid/triceps bands, rectus slabs, calf ridges)
 // and bony edge spikes without eroding mammary contours or the navel.
 if((torso||id.endsWith('.arm')||id.endsWith('.leg'))&&!precomputed&&preFrames.length>=4){
  const isArm=id.endsWith('.arm'),isLeg=id.endsWith('.leg'),navelY=torso?navelLandmark(r).y:Infinity;
  const lumbarLo=torso?r.body.pelvis[1]+35:-Infinity,lumbarHi=torso?r.body.thoraxLow[1]+45:-Infinity;
  const passes=torso?6:isArm?6:5;
  for(let pass=0;pass<passes;pass++){
   const snap=preFrames.map(f=>f.raw.slice());
   for(let i=1;i<preFrames.length-1;i++){
    const f=preFrames[i],d0=Math.max(1,dist(f.st.p,preFrames[i-1].st.p)),d1=Math.max(1,dist(preFrames[i+1].st.p,f.st.p)),w0=d1/(d0+d1),w1=d0/(d0+d1);
    const inNavel=torso&&Math.abs(f.st.p[1]-navelY)<22;
    const inLumbar=torso&&f.st.p[1]>=lumbarLo&&f.st.p[1]<=lumbarHi;
    const isEnd=i<=1||i>=preFrames.length-2;
    for(let j=0;j<N;j++){
     if(f.feature&&f.feature[j]>0.5)continue;
     if(inNavel&&j>=10&&j<=22)continue;
     const cur=snap[i][j],avg=snap[i-1][j]*w0+snap[i+1][j]*w1;
     const angAvg=0.5*(snap[i][(j+N-1)%N]+snap[i][(j+1)%N]);
     const postLumbar=inLumbar&&Math.sin(2*Math.PI*j/N)<-0.2;
     const ref=postLumbar?(0.48*avg+0.52*angAvg):(0.62*avg+0.38*angAvg);
     if(cur<ref-(isArm?0.9:isLeg?1.1:1.2)){
      f.raw[j]=cur+(ref-cur)*(isArm?0.74:isLeg?0.72:0.70);
     }else if(!isEnd&&cur>ref+(isArm?1.8:isLeg?1.8:2.2)){
      const cap=ref+(isArm?1.1:isLeg?1.1:1.4);
      f.raw[j]=cur-(cur-cap)*(isArm?0.74:isLeg?0.74:0.72);
     }else{
      // Continuous multi-pass superficial fascia relaxation feathers broad
      // muscle-belly blocks (lumbar erectors, deltoid/triceps, rectus, calves).
      f.raw[j]=cur+(ref-cur)*(postLumbar?0.52:isArm?0.44:isLeg?0.40:0.42);
     }
    }
   }
  }
 }
 const frames=preFrames.map(({st,axis,u,v,raw,feature})=>{
  if(feature)for(let j=0;j<N;j++)raw[j]=Math.max(raw[j],feature[j]);
  const constraint:RingConstraint=ringConstraint(r,st,id,side,raw,N,feature);
  const axilla=id==='torso'||id.endsWith('.arm')?axillaSeparationReference(r,soft.externalTargets,st.p[1]):undefined;
  if(axilla){
   constraint.upper=Array.from({length:N},(_,j)=>{
    const a=2*Math.PI*j/N,c=u[0]*Math.cos(a)+v[0]*Math.sin(a);
    if(id==='torso')return Math.abs(c)>.00001?Math.max(1,(axilla.x+axilla.extraMm-axilla.clearanceMm)/Math.abs(c)):Infinity;
    const sign=qside(side!),d=sign*c;
    return d<-.00001?Math.max(1,(sign*st.p[0]-axilla.x+axilla.extraMm-axilla.clearanceMm)/(-d)):Infinity;
   });
  }
  if(side&&id.endsWith('.leg')){
   const crotch=surfaceLandmarks(r,soft.externalTargets.hipbreadth).crotchY,sign=qside(side);
   if(st.p[1]<crotch-12){
    // 2 mm half-gap is a numerical neutral-contact clearance (on a
    // 5 mm extraction grid), not a population anatomical dimension.
    constraint.upper=Array.from({length:N},(_,j)=>{const a=2*Math.PI*j/N,c=sign*(u[0]*Math.cos(a)+v[0]*Math.sin(a));return c<-.00001?Math.max(1,(sign*st.p[0]-2)/(-c)):Infinity;});
   }
  }
  if(torso||id.endsWith('.leg')){
   const reference=hipLateralReference(r,soft.externalTargets.hipbreadth,st.p[1]);
   if(reference&&reference.weight>.001){
    // A single atlas exterior silhouette is a soft target, NOT an
    // impenetrable geometric obstacle. If local real bone/muscle
    // exceeds it, surrounding skin must remain free to bridge that
    // support smoothly. Only the actual contralateral/axillary and
    // registered local pubic boundaries above remain hard.
    for(let j=0;j<N;j++){
     const angle=2*Math.PI*j/N,d=u[0]*Math.cos(angle)+v[0]*Math.sin(angle),sign=side?qside(side):Math.sign(d),outward=sign*d;
     if(outward<.001)continue;
     const ref=reference.halfBreadthMm,prior=sign*st.p[0]+constraint.target[j]*outward,
      cap=ref+(1-reference.weight)*Math.max(0,prior-ref),limit=Math.max(1,(cap-sign*st.p[0])/outward);
     constraint.target[j]=Math.min(constraint.target[j],limit);
    }
   }
  }
  if(pelvicChart&&side&&femaleLeg&&thighY!==undefined){
   const q=pelvicLegBoundary(pelvicChart,st.p,u,v,side,thighY);let count=0;
   if(q)for(let j=0;j<N;j++)if(q[j].weight>1e-6){
    const old=constraint.target[j],wanted=old+(q[j].radius-old)*q[j].weight;
    constraint.target[j]=wanted;count++;
    boundary.maxTargetChangeMm=Math.max(boundary.maxTargetChangeMm,Math.abs(wanted-old));
   }
   if(count){boundary.affectedRings++;boundary.affectedRays+=count;}
  }
  return {st,axis,u,v,constraint};
 });
 if(region==='hand')for(let i=0;i<frames.length;i++){
  const here=frames[i],neighbors=[frames[i-1],frames[i+1]].filter(Boolean);
  const slope=Math.max(.27,...neighbors.flatMap(q=>q.constraint.target.map((v,j)=>Math.abs(v-here.constraint.target[j])/Math.max(1,dist(q.st.p,here.st.p)))));
  here.constraint.slopeLimit=slope;here.constraint.tensionScale=.65;
 }
 mark('framesAndSupport');
 const constraints=frames.map(f=>f.constraint),physicalFrames=frames.map(f=>({p:f.st.p,u:f.u,v:f.v,axis:f.axis})),
  initial=solveSkinRings(constraints,physicalFrames.map(f=>f.p),N,{...(region==='hand'?{referencePasses:2}:{}),fast:soft.mode==='implicit-outer'});
 mark('initial');
 const rawSolved=torso||id.endsWith('.arm')||id.endsWith('.leg')||fixedFoot?solveAbsoluteSkinMembrane(constraints,physicalFrames,initial,{fast:soft.mode==='implicit-outer',direct:fixedFoot||femaleLeg&&!!pelvicChart||torso&&!!(r.params.waistCircumferenceMm||r.params.chestCircumferenceMm||r.params.hipCircumferenceMm)}):initial;
 mark('absolute');
 const fit=torso?fitDirectGirths(r,constraints,physicalFrames,frames.map(f=>r.params.sexProfile==='female'&&!featureMeshes.length&&f.st.tag==='chestcircumference'?undefined:f.st.tag),rawSolved,soft.mode==='implicit-outer'):{solved:rawSolved,witness:[]};
 mark('directGirthFit');
 const solved=fit.solved,rings:EnvelopeRing[]=frames.map((f,i)=>({...solved[i],p:f.st.p,u:f.u,v:f.v,axis:f.axis,fatMm:solved[i].fatMeanMm,skinMm:solved[i].skinMeanMm,
  target:f.constraint.target,support:f.constraint.support,nominalSAT:f.constraint.nominalSAT,minimumSAT:f.constraint.minimumSAT,skinNormal:f.constraint.skinNormal,navelTarget:f.constraint.navelTarget,maxMidlineConflictMm:id.endsWith('.leg')&&f.constraint.upper?Math.max(0,...solved[i].skin.map((z,j)=>z-f.constraint.upper![j])):0,maxAxillaConflictMm:(id==='torso'||id.endsWith('.arm'))&&f.constraint.upper?Math.max(0,...solved[i].skin.map((z,j)=>z-f.constraint.upper![j])):0,tag:f.st.tag}));
 return {id,region,side,rings,skinMesh:soft.mode==='implicit-outer'?emptyMesh():surfaceMesh(rings,'skin'),fatMesh:soft.mode==='implicit-outer'?emptyMesh():surfaceMesh(rings,'fat'),girthFit:fit.witness,bending:solved[0]?.bendingReceipt,posteriorBand:solved[0]?.posteriorBandReceipt,horizontalSections:femaleLeg,sagittalSections:fixedFoot,pelvicBoundary:pelvicChart?boundary:undefined};
}
function circumference(r:EnvelopeRing){
 let c=0;
 for(let j=0;j<N;j++){const a=2*Math.PI*j/N,b=2*Math.PI*(j+1)/N,ra=r.skin[j],rb=r.skin[(j+1)%N];
  c+=Math.hypot(ra*Math.cos(a)-rb*Math.cos(b),ra*Math.sin(a)-rb*Math.sin(b));
 }return c;
}
function subset(m:TissueMesh,predicate:(p:Vec3)=>boolean,queryOnly=false):TissueMesh{
 if(m.implicit)return {...emptyMesh(),implicit:subsetImplicit(m.implicit,predicate)};
 if(queryOnly&&m.indices.length)return {...emptyMesh(),implicit:indexedTissueSurface(m).subset(predicate)};
 const p:number[]=[],idx:number[]=[],map=new Map<number,number>();
 const vertex=(i:number)=>{let j=map.get(i);if(j===undefined){j=p.length/3;p.push(...point(m,i));map.set(i,j);}return j;};
 if(m.indices.length)for(let i=0;i<m.indices.length;i+=3){const ids=[m.indices[i],m.indices[i+1],m.indices[i+2]];if(ids.every(j=>predicate(point(m,j))))idx.push(...ids.map(vertex));}
 else for(let i=0;i<m.positions.length/3;i++)if(predicate(point(m,i)))vertex(i);
 return {positions:new Float32Array(p),indices:new Uint32Array(idx)};
}
function pointSegmentDistance(p:Vec3,a:Vec3,b:Vec3){const d=difference(b,a),t=clamp(dot(difference(p,a),d)/Math.max(1e-9,dot(d,d)),0,1);return dist(p,move(a,d,t));}
// Distinct mammary soft-tissue cap, separately generated under the
// skin from numeric source volume/projection and current chest wall.
// External high-resolution anatomical skin details are generated separately after the unified skin solve.
function mammaryMeshes(r:AnatomyRig,basePart:EnvelopePart):MammaryGeometry[]{
 const t=mammaryTargets(r);if(!t)return [];
 const lower=naturalWaistLandmarkY(r)+5,upper=r.body.thoraxTop[1]-15;
 return ([-1,1] as const).map(s=>buildCurvedMammary(basePart.rings,t,s,[Math.min(lower,t.y-10),Math.max(upper,t.y+10)]));
}
function torsoPart(r:AnatomyRig,soft:BodySoftTissue,timings?:Record<string,number>){
 let phase=performance.now();const mark=(key:string)=>{if(timings){timings['torso.'+key]=performance.now()-phase;phase=performance.now();}};
 const b=r.body,e=soft.externalTargets,l=surfaceLandmarks(r,e.hipbreadth),mammary=mammaryTargets(r),hipX=e.hipbreadth/2,hipZ=e.buttockdepth/2,waistX=e.naturalWaistBreadth/2,waistZ=e.naturalWaistDepth/2,
  chestX=e.chestbreadth/2,chestZ=(e.chestdepth-(mammary?mammary.projectionMm:0))/2,neck=e.neckcircumference/(2*Math.PI);
 const meshes=[...soft.boneMeshes.entries()].filter(([id])=>id.includes('.rib')||id.startsWith('sternum')||/^[CTL]\d/.test(id)).map(x=>x[1]);
 meshes.push(hyoidMesh(r.hyoid),...soft.wallMuscles,...soft.fasciaMeshes,soft.viscera);
 meshes.push(...soft.cartilageMeshes.filter(m=>m.kind==='costal'||m.kind==='disc'||m.kind==='laryngeal'||m.id.includes('.SI.')||m.id.startsWith('pubic.')||m.id.includes('.shoulder.scapula.cartilage.')));
 const muscles=soft.muscles.filter(m=>m.region==='torso'||m.region==='hip'||m.region==='shoulder');
 const pointsForCenter=[...meshes,...muscles.filter(m=>m.name!=='Deltoid')];
 function centerZ(y:number,depth:number,width:number,fallback:number){
  let lo=Infinity,hi=-Infinity;
  for(const m of pointsForCenter)forEachTissueVertex(m,p=>{if(Math.abs(p[1]-y)<16&&Math.abs(p[0])<width*1.05){lo=Math.min(lo,p[2]);hi=Math.max(hi,p[2]);}},y-16,y+16);
  const q=sagittalProfile(r,y),prior=q.skeletalZ+q.offset*depth*2;
  if(!Number.isFinite(lo))return Number.isFinite(prior)?prior:fallback;
  const min=hi-depth+5,max=lo+depth-5;
  // Sourced continuous sagittal center; actual bones and muscles
  // constrain it when the independent breadth/depth fit permits.
  return min<=max?clamp(prior,min,max):(lo+hi)/2;
 }
 const neckY=b.headOrigin[1]-122*r.sy,neckZ=b.headOrigin[2]-18*r.sz;
 const shoulderX=Math.abs(b.left.shoulder[0]);
 const crestY=r.bodyInverse?superiorIliacCrestY(r):(b.left.iliacCrest[1]+b.right.iliacCrest[1])/2,
  waistY=r.params.waistCircumferenceMm>0?naturalWaistLandmarkY(r):navelLandmark(r).y,hipY=buttockTapeLandmarkY(r,e.hipbreadth);
 const specs:[number,number,number,EnvelopeRegion,string?,number?][]=[
  [l.crotchY+8,hipX*.23,hipZ*.34,'hip',undefined,.65],
  [(l.crotchY+8+hipY)/2,hipX*.76,hipZ*.73,'hip',undefined,.85],
  [hipY,hipX,hipZ,'hip','buttockcircumference'],
  [r.bodyInverse?Math.min(crestY,hipY+(waistY-hipY)*.63):b.pelvis[1]+42,hipX*.93,hipZ*.86,'hip'],
  [waistY,waistX,waistZ,'torso','waistcircumference'],
  [b.thoraxLow[1],waistX*.7+chestX*.3,waistZ*.7+chestZ*.3,'torso'],
  [mammary?.y??b.thoraxMid[1]+5,chestX,chestZ,'torso','chestcircumference'],
  [b.thoraxTop[1]-22,Math.max(chestX*.93,shoulderX*.81),chestZ*.79,'shoulder'],
  [(b.thoraxTop[1]-22+b.neckBase[1]+10)/2,shoulderX*.66,chestZ*.72,'shoulder'],
  [b.neckBase[1]+10,neck*1.12,neck*1.02,'shoulder'],
  [neckY,neck,neck,'shoulder','neckcircumference',.55],
  [neckY+14*r.sy,neck*.90,neck*.90,'shoulder',undefined,.45],
 ];
 if(r.bodyInverse){
  const omph=navelLandmark(r).y;if(Math.abs(waistY-omph)>8)specs.push([omph,e.waistbreadth/2,e.waistdepth/2,'torso']);
  if(mammary){const y=mammary.y-mammary.rootLowerRadiusMm,q=underbustDimensions(r,e.chestbreadth,e.chestdepth-mammary.projectionMm);
   if(q.targetMm&&y>waistY+12&&y<mammary.y-12)specs.push([y,q.breadth/2,q.depth/2,'torso','underbustcircumference']);}
 }
 const stations=specs.map(([y,a,z,region,tag,fatScale]):Station=>({p:[0,y,y>=b.neckBase[1]+10?neckZ:centerZ(y,z,a,b.pelvis[2])],a,b:z,region,tag,fatScale}))
  .sort((a,b)=>a.p[1]-b.p[1]);
 for(let i=1;i<stations.length;i++)if(stations[i].p[1]-stations[i-1].p[1]<5&&!stations[i-1].tag){stations.splice(i-1,1);i--;}
 // Explicit landmark stations prevent a narrow navel from falling
 // between numerical slices. No additional imported geometry.
 const navel=navelLandmark(r);
 for(const y of [navel.y-navel.height/2,navel.y,navel.y+navel.height/2]){
  if(stations.some(q=>Math.abs(q.p[1]-y)<.01))continue;
  const i=stations.findIndex(p=>p.p[1]>y);if(i<=0)continue;const a=stations[i-1],b=stations[i],t=(y-a.p[1])/(b.p[1]-a.p[1]);
  stations.splice(i,0,{p:lerp(a.p,b.p,t),a:a.a+(b.a-a.a)*t,b:a.b+(b.b-a.b)*t,region:'torso'});
 }
 // Near neck, forearm/shoulder extremity vertices are not a torso
 // surface. Only torso/hip tissue points are used to avoid widening
 // the collar from the deltoid's arm cap.
 // Torso anatomy ends at the axilla, not at the distal insertion
 // on the arm. Assign lateral portions of crossing muscles to the
 // actual arm shell rather than inflating chest/neck girth.
 const torsoLimit=(y:number)=>{
  if(y>=b.neckBase[1]+8)return neck*1.18;
  if(y>=b.thoraxTop[1]-35){const t=clamp((y-b.thoraxTop[1]+35)/(b.neckBase[1]+8-b.thoraxTop[1]+35),0,1);return shoulderX*.95*(1-t*t*(3-2*t))+neck*1.18*t*t*(3-2*t);}
  const boundary=axillaSeparationReference(r,e,y);
  if(boundary&&y>=b.thoraxLow[1])return Math.min(chestX*1.13+15,boundary.x+boundary.extraMm);
  if(y>=b.thoraxLow[1])return chestX*1.13+15;
  if(y>=b.lumbar[1])return waistX*1.12+12;
  if(y<b.pelvis[1]-12){const t=clamp((y-l.crotchY)/(b.pelvis[1]-12-l.crotchY),0,1);return hipX*(.30+.76*t*t*(3-2*t))+8;}
  return hipX*1.12+12;
 };
 mark('centerAndSpecs');
 const foldY=axillaLandmark(r,e.chestbreadth).y;
 const torsoMuscles=muscles.filter(m=>m.name!=='Deltoid').flatMap(m=>[m,...(m.name==='Latissimus dorsi'?m.tendonMeshes:[])].map(mesh=>subset(mesh,p=>
  (m.region==='torso'&&m.name!=='Pectoralis major'&&m.name!=='Latissimus dorsi'&&p[1]<foldY-5)||Math.abs(p[0])<=torsoLimit(p[1]),soft.mode==='implicit-outer')));
 const girdle=[...soft.boneMeshes.entries()].filter(([id])=>id.endsWith('clavicle')||id.endsWith('scapula')||id.endsWith('osCoxae')||id==='sacrum').map(([id,m])=>id.endsWith('scapula')?m:subset(m,p=>Math.abs(p[0])<=torsoLimit(p[1]),soft.mode==='implicit-outer'));
 const support=[...meshes,...girdle,...torsoMuscles];mark('subsets');
 const basePart=makePart(r,soft,'torso','torso',undefined,stations,support,true,[],undefined,undefined,timings);phase=performance.now();
 if(!mammary){basePart.mammaryMeshes=[];return basePart;}
 const mammaryMesh=mammaryMeshes(r,basePart);mark('mammaryGeometry');
 const part=makePart(r,soft,'torso','torso',undefined,stations,support,true,mammaryMesh,basePart,undefined,timings);
 part.mammaryMeshes=mammaryMesh;return part;
}
function limbPart(r:AnatomyRig,soft:BodySoftTissue,s:Side,arm:boolean,previous?:EnvelopePart,pelvicChart?:PelvicSurfaceChart){
 const b=r.body[s],e=soft.externalTargets,side=qside(s);
 const circle=(c:number)=>c/(2*Math.PI);
 const row=(p:Vec3,a:number,b:number,region:EnvelopeRegion,tag?:string,fatScale?:number):Station=>({p,a,b,region,tag,fatScale});
 let stations:Station[],regions:BodyRegion[],ids:string[];
 if(arm){
  const u=circle(e.bicepscircumferenceflexed),f=circle(e.forearmcircumferenceflexed),w=circle(e.wristcircumference);
  const h=r.longBones.find(x=>x.id===s+'.humerus')!;
  const elbow=Math.max(h.distalDiameters[0]/2+5,u*.68);
  stations=[row(move(b.shoulder,vectorUnit(difference(b.shoulder,b.elbow)),r.postcranial.HHD*.44),u*.70,u*.72,'shoulder'),
   row(b.shoulder,u*1.04,u*.94,'shoulder'),row(lerp(b.shoulder,b.elbow,.35),u,u*1.04,'upperArm','bicepscircumferenceflexed'),
   row(lerp(b.shoulder,b.elbow,.72),u*.78,u*.86,'upperArm'),row(b.elbow,elbow,elbow*.9,'upperArm',undefined,.55),
   row(lerp(b.elbow,b.wrist,.27),f,f*.99,'forearm','forearmcircumferenceflexed'),
   row(lerp(b.elbow,b.wrist,.68),f*.76,f*.77,'forearm'),
   (()=>{const wSt=measuredWristStation(r,s,soft.boneMeshes);return {...wSt,region:'forearm' as const,tag:'wristcircumference',fatScale:.45};})(),
   (()=>{const wSt=measuredWristStation(r,s,soft.boneMeshes);return {...wSt,p:move(wSt.p,r.hands[s].frame[1],8),region:'forearm' as const,fatScale:.45};})()];
  regions=['shoulder','upperArm','forearm'];ids=[s+'.humerus',s+'.radius',s+'.ulna'];
 }else{
  const t=circle(e.thighcircumference),low=circle(e.lowerthighcircumference),calf=circle(e.calfcircumference),ank=circle(e.anklecircumference);
  const profile=LIMB_CENTER_FIT.calf,peak=profile[1][3],calf36=profile[2][3]/peak,calf73=profile[4][3]/peak;
  const femur=r.longBones.find(x=>x.id===s+'.femur')!,tibia=r.longBones.find(x=>x.id===s+'.tibia')!,pat=r.patellae[s];
  const top=lerp(b.hip,b.trochanter,.4),upper=lerp(top,b.knee,.15);
  const front=pat.center[2]+pat.thickness/2+5,back=b.knee[2]-femur.distalDiameters[1]/2-5;
  const knee:Vec3=[b.knee[0],b.knee[1]+4,(front+back)/2];
  stations=[row(add(top,[0,22,0]),t*.96,t*.98,'hip',undefined,.7),
   row(upper,t,t*1.02,'thigh','thighcircumference'),row(lerp(upper,b.knee,.46),t*.80,t*.82,'thigh'),
   row(lerp(upper,b.knee,.72),low,low*1.03,'thigh','lowerthighcircumference'),
   row(knee,Math.max(femur.distalDiameters[0]/2+7,low*.78),(front-back)/2,'thigh',undefined,.42),
   row(lerp(b.knee,b.ankle,.23),calf,calf,'calf','calfcircumference'),row(lerp(b.knee,b.ankle,.36),calf*calf36,calf*calf36,'calf'),
   row(lerp(b.knee,b.ankle,.73),calf*calf73,calf*calf73,'calf'),row(b.ankle,ank*1.08,ank*.92,'calf','anklecircumference',.55),row(add(b.ankle,[0,-19,5]),ank*1.06,ank*.92,'calf',undefined,.6)];
  if(r.params.sexProfile==='female'&&r.bodyInverse)stations=femaleLegStations(r,s,e);
  regions=['thigh','calf'];ids=[s+'.femur',s+'.tibia',s+'.fibula',pat.id];
 }
 // Include exact generated cortical support and named belly geometry.
 const meshes=ids.flatMap(id=>soft.boneMeshes.has(id)?[soft.boneMeshes.get(id)!]:[]);
 if(arm)for(const key of [s+'.clavicle',s+'.scapula']){const m=soft.boneMeshes.get(key);if(m)meshes.push(subset(m,p=>dist(p,b.shoulder)<Math.max(48,r.postcranial.HHD*1.4),soft.mode==='implicit-outer'));}
 else {const m=soft.boneMeshes.get(s+'.osCoxae');if(m)meshes.push(subset(m,p=>p[1]<r.body.pelvis[1]+32&&dist(p,b.hip)<e.hipbreadth*.43,soft.mode==='implicit-outer'));}
 meshes.push(...soft.cartilageMeshes.filter(m=>m.side===s&&(m.kind==='articular'||m.kind==='meniscus')&&m.boneIds.some(id=>ids.includes(id)||arm&&id===s+'.scapula')));
 for(const m of soft.muscles)if(m.side===s){
  if(arm){
   if(m.region==='upperArm'||m.region==='forearm'||m.name==='Deltoid'){
    const near=(p:Vec3)=>Math.min(pointSegmentDistance(p,b.shoulder,b.elbow),pointSegmentDistance(p,b.elbow,b.wrist))<circle(e.bicepscircumferenceflexed)*1.5+15;
    meshes.push(m,...m.tendonMeshes.map(q=>subset(q,near,soft.mode==='implicit-outer')));
   }
   else if(m.region==='shoulder'||m.region==='torso'){
    const near=(p:Vec3)=>pointSegmentDistance(p,b.shoulder,b.elbow)<=circle(e.bicepscircumferenceflexed)*1.18+8&&p[0]*side>=b.shoulder[0]*side-circle(e.bicepscircumferenceflexed)*.56;
    meshes.push(subset(m,near,soft.mode==='implicit-outer'),...m.tendonMeshes.map(q=>subset(q,near,soft.mode==='implicit-outer')));
   }
  }else if(regions.includes(m.region))meshes.push(m,...m.tendonMeshes.map(q=>subset(q,p=>p[1]>=b.ankle[1]-28,soft.mode==='implicit-outer')));
  else if(m.region==='hip'){const near=(p:Vec3)=>p[1]>=b.knee[1]&&pointSegmentDistance(p,b.hip,b.knee)<circle(e.thighcircumference)*1.12+18;meshes.push(subset(m,near,soft.mode==='implicit-outer'),...m.tendonMeshes.map(q=>subset(q,near,soft.mode==='implicit-outer')));}
 }
 return makePart(r,soft,s+(arm?'.arm':'.leg'),arm?'upperArm':'thigh',s,stations,meshes,false,[],previous,pelvicChart);
}
function extremityParts(r:AnatomyRig,soft:BodySoftTissue,s:Side){
 const h=r.hands[s],foot=r.feet[s],j=r.body[s],parts:EnvelopePart[]=[];
 const region='hand';
 const handBones=h.bones.filter(b=>b.kind==='carpal'||b.kind==='metacarpal'&&b.digit!==0),handMeshes=handBones.map(b=>soft.boneMeshes.get(b.id)!);
 handMeshes.push(...soft.cartilageMeshes.filter(q=>q.side===s&&q.boneIds.some(id=>handBones.some(b=>b.id===id))),...soft.handIntrinsic.filter(m=>m.side===s&&m.id.endsWith('.hypothenar')));
 const palm=measuredPalmStations(r,s,soft.boneMeshes),distal=palmDistalProfile(r,s),palmPart=makePart(r,soft,s+'.palm','hand',s,palm,handMeshes);
 palmPart.palmEnd=distal;parts.push(palmPart);
 const thenar=soft.handIntrinsic.find(m=>m.side===s&&m.id.endsWith('.thenar'))!;
 parts.push(makePart(r,soft,s+'.thenar','hand',s,thenarSkinStations(r,thenar),[thenar]));
 for(let d=0;d<5;d++){
  const bones=h.bones.filter(b=>b.digit===d&&(d===0||b.kind!=='metacarpal')),meshes=bones.map(b=>soft.boneMeshes.get(b.id)!);
  meshes.push(...soft.cartilageMeshes.filter(q=>q.side===s&&q.boneIds.some(id=>bones.some(b=>b.id===id))));
  const st=measuredFingerStations(r,s,d,bones);
  if(st.length>1){
   if(d>0&&bones[0]){
    const root=st[0];
    st.unshift({...root,p:move(root.p,bones[0].axis,-7),a:root.a*1.12,b:root.b*1.14});
   }
   const part=makePart(r,soft,s+'.finger'+d,'hand',s,st,meshes);
   if(d>0){const adjacent=distal.webSplits.filter(q=>q.pair===d||q.pair===d-1),start=dot(difference(st[1].p,distal.origin),distal.axis);
    part.webBlendSpanMm=Math.max(4,...adjacent.map(q=>q.targetAxialMm-start+7));}
   parts.push(part);
  }
 }
 const ext=foot.targets.external,heel=foot.heel,ball=foot.head[0][2],mid=foot.head[2][0];
 const heelY=foot.targets.heelPad+foot.targets.calcaneus[4]*.45,headY=Math.max(...foot.head.map(p=>p[1]));
 const fmesh=foot.bones.filter(x=>x.kind==='tarsal'||x.kind==='metatarsal').map(x=>soft.boneMeshes.get(x.id)!);
 fmesh.push(...soft.cartilageMeshes.filter(q=>q.side===s&&q.id.includes('.ankle.')));
 for(const m of soft.muscles)if(m.side===s&&m.region==='calf')for(const q of m.tendonMeshes)fmesh.push(subset(q,p=>p[1]<=j.ankle[1]+5,soft.mode==='implicit-outer'));
 const calc=soft.boneMeshes.get(s+'.foot.calcaneus'),rear=calc?Math.min(...Array.from(calc.positions).filter((_,i)=>i%3===2)):heel[2],
  rearZ=Math.min(heel[2]+ext.heelbreadth*.12,rear-2);
 const fs:Station[]=[
  {p:[heel[0],heelY*.86,rearZ],a:ext.heelbreadth*.38,b:heelY*.72,region:'foot'},
  {p:[heel[0],heelY,heel[2]+ext.heelbreadth*.28],a:ext.heelbreadth*.5,b:heelY,region:'foot'},
  {p:[j.ankle[0],Math.max(heelY,j.ankle[1]*.53),j.ankle[2]],a:Math.max(ext.heelbreadth*.49,ext.footbreadthhorizontal*.34),b:Math.max(heelY,j.ankle[1]*.53),region:'foot'},
  {p:[(heel[0]+mid)/2,heelY*.9,heel[2]+ext.footlength*.49],a:ext.footbreadthhorizontal*.36,b:heelY*.9,region:'foot'},
  {p:[mid,headY,ball-ext.footbreadthhorizontal*.11],a:ext.footbreadthhorizontal*.5,b:headY,region:'foot'},
  {p:[mid,headY*.82,ball+ext.footbreadthhorizontal*.04],a:ext.footbreadthhorizontal*.47,b:headY*.82,region:'foot'},
 ];
 parts.push(makePart(r,soft,s+'.foot','foot',s,r.params.sexProfile==='female'&&r.bodyInverse?measuredFemaleFootStations(r,s,rearZ):fs,fmesh));
 for(let d=0;d<5;d++){
  const bones=foot.bones.filter(b=>b.digit===d&&b.kind!=='metatarsal'),meshes=bones.map(b=>soft.boneMeshes.get(b.id)!);
  meshes.push(...soft.cartilageMeshes.filter(q=>q.side===s&&q.boneIds.some(id=>bones.some(b=>b.id===id))));
  const st:Station[]=[];
  for(const b of bones){
   const rad=d===0?9.2:6.4;
   if(!st.length){
    const root=lerp(foot.head[d],b.start,.32);
    st.push({p:root,a:rad*1.08,b:rad*.88,region:'foot'});
    st.push({p:b.start,a:rad,b:rad*.78,region:'foot'});
   }
   st.push({p:lerp(b.start,b.end,.55),a:rad*.9,b:rad*.68,region:'foot'});
   st.push({p:b.end,a:rad*.75,b:rad*.56,region:'foot'});
  }
  if(st.length>1)parts.push(makePart(r,soft,s+'.toe'+d,'foot',s,st,meshes));
 }
 return parts;
}
export function buildBodyEnvelope(r:AnatomyRig,soft=buildBodySoftTissue(r),_options?:{skinOnly?:boolean}):BodyEnvelope{
 const timing=soft.mode==='implicit-outer',timingsMs:Record<string,number>={},mark=(key:string)=>{if(timing){timingsMs[key]=performance.now()-phase;phase=performance.now();}};let phase=performance.now();
 const parts=[torsoPart(r,soft,timing?timingsMs:undefined)];mark('torso');
 for(const s of ['left','right'] as const){parts.push(limbPart(r,soft,s,true));mark(s+'Arm');parts.push(limbPart(r,soft,s,false));mark(s+'Leg');parts.push(...extremityParts(r,soft,s));mark(s+'Extremities');}
 const pelvicChart=buildPelvicSurface(r,soft,parts);mark('pelvicChart');
 if(pelvicChart)for(const s of ['left','right'] as const){const i=parts.findIndex(p=>p.id===s+'.leg');parts[i]=limbPart(r,soft,s,false,parts[i],pelvicChart);mark(s+'PelvicLeg');}
 const girths:Record<string,number>={};
 for(const p of parts)for(const q of p.rings)if(q.tag&&(!p.side||p.side==='left'))girths[q.tag]=circumference(q);
 const chartHip=pelvicChart?.rings.find(q=>q.tag==='buttockcircumference'),baseFit=parts[0].girthFit??[];
 if(chartHip)girths.buttockcircumference=circumference(chartHip);
 const directGirthFit=pelvicChart?.receipt.girthFit.length?[...baseFit.filter(q=>q.tag!=='buttockcircumference'),...pelvicChart.receipt.girthFit]:baseFit;
 return {timingsMs:timing?timingsMs:undefined,parts,girths,sourceTargets:soft.externalTargets,landmarks:surfaceLandmarks(r,soft.externalTargets.hipbreadth),axilla:axillaLandmark(r,soft.externalTargets.chestbreadth),mammary:mammaryTargets(r),directGirthFit,pelvicChart};
}

/** Rest-coordinate bindings to the existing 18-bone animation hierarchy.
 * This is a neutral soft-tissue preview, not a muscle dynamics solver. */
export function bodyBindingWeights(r:AnatomyRig,p:Vec3,region:EnvelopeRegion,side?:Side):[string,number][]{
 const b=r.body;
 const blend=(a:string,c:string,t:number):[string,number][]=>[[a,1-clamp(t,0,1)],[c,clamp(t,0,1)]];
 if(side){
  const s=side==='left'?'L':'R',j=b[side],y=p[1];
  if(region==='hand')return [['hand'+s,1]];
  if(region==='foot')return [['foot'+s,1]];
  if(region==='upperArm'||region==='forearm'||region==='shoulder'){
   if(y>j.shoulder[1]-35)return blend('upperArm'+s,'shoulder'+s,(y-j.shoulder[1]+35)/70);
   if(y>j.elbow[1]+28)return [['upperArm'+s,1]];
   if(y>j.elbow[1]-28)return blend('forearm'+s,'upperArm'+s,(y-j.elbow[1]+28)/56);
   if(y>j.wrist[1]+18)return [['forearm'+s,1]];
   return blend('hand'+s,'forearm'+s,(y-j.wrist[1]+18)/36);
  }
  if(region==='thigh'||region==='calf'||region==='hip'){
   if(y>j.hip[1]-65)return blend('thigh'+s,'root',(y-j.hip[1]+65)/105);
   if(y>j.knee[1]+35)return [['thigh'+s,1]];
   if(y>j.knee[1]-35)return blend('calf'+s,'thigh'+s,(y-j.knee[1]+35)/70);
   if(y>j.ankle[1]+24)return [['calf'+s,1]];
   return blend('foot'+s,'calf'+s,(y-j.ankle[1]+24)/48);
  }
 }
 const anchors:[string,number][]=[['root',b.pelvis[1]],['spine1',b.lumbar[1]],['spine2',b.thoraxLow[1]],
  ['chest',b.thoraxTop[1]],['neck',b.neckBase[1]],['head',b.headOrigin[1]-90*r.sy]];
 if(p[1]<=anchors[0][1])return [['root',1]];
 for(let i=1;i<anchors.length;i++)if(p[1]<=anchors[i][1]){
  const a=anchors[i-1],c=anchors[i];return blend(a[0],c[0],(p[1]-a[1])/Math.max(1,c[1]-a[1]));
 }
 return [['head',1]];
}

type Layer='skin'|'fat'|'inner';
interface Segment {a:EnvelopeRing;b:EnvelopeRing;dx:number;dy:number;dz:number;inv:number;length:number;index:number;}
interface PlaneState {seg:Segment;t:number;raw:number;cx:number;cy:number;cz:number;basis?:number[];}
interface PartField {part:EnvelopePart;segments:Segment[];fast:boolean;planeCache?:Map<number,PlaneState>;radialTangents?:WeakMap<EnvelopeRing,Partial<Record<Layer,Float64Array>>>;tipPad?:WeakMap<EnvelopeRing,number>;lo:Vec3;hi:Vec3;blend:number;proxBlend:number;proxSpan:number;}
function partField(part:EnvelopePart,fast=false):PartField{
 const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(const r of part.rings){
  const max=Math.max(...r.skin)+15;
  for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],r.p[j]-max);hi[j]=Math.max(hi[j],r.p[j]+max);}
 }
 const segments=part.rings.slice(1).map((b,i)=>{
  const a=part.rings[i],dx=b.p[0]-a.p[0],dy=b.p[1]-a.p[1],dz=b.p[2]-a.p[2];
  const chord=Math.max(.001,Math.hypot(dx,dy,dz)),length=part.id==='torso'||part.horizontalSections?Math.max(.001,Math.abs(dy)):part.sagittalSections?Math.max(.001,Math.abs(dz)):chord;return {a,b,dx,dy,dz,inv:1/(chord*chord),length,index:i};
 });
 return {part,segments,fast,planeCache:fast?new Map():undefined,radialTangents:fast?new WeakMap():undefined,tipPad:fast?new WeakMap():undefined,lo,hi,blend:part.id.endsWith('.palm')?5.2:part.id.endsWith('.thenar')?5.5:part.id.includes('.finger')?1.5:part.id.endsWith('.foot')?20:part.id.includes('.toe')?4.5:part.region==='foot'?7:16,proxBlend:Math.min(...part.rings[0].skin),proxSpan:part.webBlendSpanMm??Math.max(1,dist(part.rings[0].p,part.rings[Math.min(3,part.rings.length-1)].p))};
}
function fieldsAt(f:PartField,x:number,y:number,z:number,skinOnly=false):[number,number,number]{
 let best=Infinity,t=0,seg=f.segments[0],qx=0,qy=0,qz=0,raw=0,plane:PlaneState|undefined;
 const torso=f.part.id==='torso',horizontal=torso||f.part.horizontalSections,sagittal=f.part.sagittalSections;
 if(horizontal||sagittal){
  // Torso stations are horizontal anatomical slices, not planes
  // orthogonal to the zigzagging center-Z path. Nearest-axis selection
  // can lift the chest field through the neck when Z changes sharply.
  const coord=sagittal?2:1,query=sagittal?z:y,descending=f.part.rings[0].p[coord]>f.part.rings.at(-1)!.p[coord];
  plane=f.planeCache?.get(query);
  if(plane){({seg,t,raw}=plane);qx=x-plane.cx;qy=sagittal?y-plane.cy:y-seg.a.p[1]-seg.dy*t;qz=sagittal?z-seg.a.p[2]-seg.dz*t:z-plane.cz;}
  else {
  seg=f.segments.find(s=>descending?query>=s.b.p[coord]:query<=s.b.p[coord])??f.segments.at(-1)!;
  const dcoord=seg.b.p[coord]-seg.a.p[coord];raw=(query-seg.a.p[coord])/(Math.abs(dcoord)>.001?dcoord:descending?-.001:.001);t=clamp(raw,0,1);
  // The ring's Cartesian sagittal chart must have the same physical
  // C1 interpolation as its radius. A piecewise-linear center path
  // otherwise prints horizontal normal seams even with smooth radii.
  const i=seg.index,h=seg.length,prev=i>0?f.segments[i-1]:undefined,next=i+1<f.segments.length?f.segments[i+1]:undefined,
   center=(component:0|1|2)=>{const z0=seg.a.p[component],z1=seg.b.p[component],dz=(z1-z0)/h,
   m0=(prev?physicalSlope((z0-prev.a.p[component])/prev.length,prev.length,dz,h):dz)*h,
   m1=(next?physicalSlope(dz,h,(next.b.p[component]-z1)/next.length,next.length):dz)*h;
   return (2*t**3-3*t*t+1)*z0+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*z1+(t**3-t*t)*m1;};
  const cx=center(0),cy=sagittal?center(1):0,cz=sagittal?0:center(2);
  qx=x-cx;qy=sagittal?y-cy:y-seg.a.p[1]-seg.dy*t;qz=sagittal?z-seg.a.p[2]-seg.dz*t:z-cz;
  if(f.planeCache){plane={seg,t,raw,cx,cy,cz};f.planeCache.set(query,plane);if(f.planeCache.size>512)f.planeCache.delete(f.planeCache.keys().next().value!);}
  }
 }else if(f.part.id.endsWith('.leg')||f.part.id.endsWith('.arm')||f.part.region==='hand'){
  // Source skin-section centers are offset from the bone axis. Their
  // measured plane orientation stays attached to the skeleton, not the
  // potentially curved path between soft-tissue centroids.
  let bestPenalty=Infinity,previousDb:number|undefined;
  for(const s of f.segments){
   const da=f.fast&&previousDb!==undefined?previousDb:(x-s.a.p[0])*s.a.axis[0]+(y-s.a.p[1])*s.a.axis[1]+(z-s.a.p[2])*s.a.axis[2],db=(x-s.b.p[0])*s.b.axis[0]+(y-s.b.p[1])*s.b.axis[1]+(z-s.b.p[2])*s.b.axis[2];
   const penalty=Math.max(0,-da,db);previousDb=db;
   // Reject only a candidate that cannot satisfy the exact existing
   // penalty/tie predicate, before evaluating secondary projection.
   if(f.fast&&!(penalty<bestPenalty-1e-5||Math.abs(penalty-bestPenalty)<=1e-5))continue;
   const tt=Math.abs(da-db)>1e-6?da/(da-db):Math.abs(da)<Math.abs(db)?0:1,k=da<0&&db<0?0:da>0&&db>0?1:clamp(tt,0,1);
   const ax=x-s.a.p[0]-s.dx*k,ay=y-s.a.p[1]-s.dy*k,az=z-s.a.p[2]-s.dz*k,d=ax*ax+ay*ay+az*az;
   if(penalty<bestPenalty-1e-5||Math.abs(penalty-bestPenalty)<=1e-5&&d<best){bestPenalty=penalty;best=d;t=k;raw=tt;seg=s;qx=ax;qy=ay;qz=az;}
  }
 }else for(const s of f.segments){
  const xx=x-s.a.p[0],yy=y-s.a.p[1],zz=z-s.a.p[2];
  const tt=(xx*s.dx+yy*s.dy+zz*s.dz)*s.inv,k=clamp(tt,0,1);
  const ax=xx-s.dx*k,ay=yy-s.dy*k,az=zz-s.dz*k,d=ax*ax+ay*ay+az*az;
  if(d<best){best=d;t=k;raw=tt;seg=s;qx=ax;qy=ay;qz=az;}
 }
 const {a,b}=seg;
 let u0:number,u1:number,u2:number,v0:number,v1:number,v2:number,un:number,vn:number;
 if(plane?.basis){[u0,u1,u2,v0,v1,v2,un,vn]=plane.basis;}
 else{u0=a.u[0]+(b.u[0]-a.u[0])*t;u1=a.u[1]+(b.u[1]-a.u[1])*t;u2=a.u[2]+(b.u[2]-a.u[2])*t;
  v0=a.v[0]+(b.v[0]-a.v[0])*t;v1=a.v[1]+(b.v[1]-a.v[1])*t;v2=a.v[2]+(b.v[2]-a.v[2])*t;
  un=Math.hypot(u0,u1,u2);vn=Math.hypot(v0,v1,v2);if(plane)plane.basis=[u0,u1,u2,v0,v1,v2,un,vn];}
 const u=(qx*u0+qy*u1+qz*u2)/un,v=(qx*v0+qy*v1+qz*v2)/vn;
 const radius=Math.hypot(u,v),angle=(Math.atan2(v,u)+2*Math.PI)%(2*Math.PI)*N/(2*Math.PI),j=Math.floor(angle),k=(j+1)%N,h=angle-j;
 const first=f.part.rings[0],last=f.part.rings.at(-1)!;
 // Enforce both global anatomical end planes regardless of which
 // bent centerline segment supplied the radial interpolation.
 let distal=dot(difference([x,y,z],last.p),last.axis);
 if(f.part.palmEnd){
  const p=f.part.palmEnd,q=difference([x,y,z],p.origin),xx=dot(q,p.transverse),yy=dot(q,p.axis),rows=p.knots;
  let j=1;while(j<rows.length-1&&xx>rows[j][0])j++;
  const a=rows[j-1],b=rows[j],t=clamp((xx-a[0])/Math.max(.001,b[0]-a[0]),0,1),end=a[1]+(b[1]-a[1])*t;
  // Actual MCP arc drops toward little finger. A single end plane
  // across all four bases generated the old rectangular palm shelf.
  distal=yy-end;
 }
 const axial=Math.max(-dot(difference([x,y,z],first.p),first.axis),distal);
 // Extend endcaps modestly at anatomical joins. At distal tips a
 // rounded cap follows the section instead of a planar exposed disk.
 const terminal=f.part.id.includes('.finger')||f.part.id.includes('.toe');
 let pad=terminal?f.tipPad?.get(a):undefined;
 if(pad===undefined){pad=terminal?Math.min(6,Math.max(...a.skin)*.52):f.part.palmEnd?11:f.part.region==='hand'||f.part.region==='foot'?8:12;if(terminal)f.tipPad?.set(a,pad);}
 const H00=2*h**3-3*h*h+1,H10=h**3-2*h*h+h,H01=-2*h**3+3*h*h,H11=h**3-h*h,monotone=(x:number,y:number)=>x*y<=0?0:2*x*y/(x+y);
 const calc=(layer:Layer)=>{
  const radial=(r:EnvelopeRing)=>{
   const a=r[layer][j],b=r[layer][k];let m0:number,m1:number;
   if(f.radialTangents){let cached=f.radialTangents.get(r);if(!cached){cached={};f.radialTangents.set(r,cached);}
    let row=cached[layer];if(!row){row=new Float64Array(N);for(let i=0;i<N;i++){const a=r[layer][i],p=r[layer][(i+N-1)%N],b=r[layer][(i+1)%N];row[i]=monotone(a-p,b-a);}cached[layer]=row;}
    m0=row[j];m1=row[k];
   }else {const p=r[layer][(j+N-1)%N],q=r[layer][(k+1)%N],d=b-a;m0=monotone(a-p,d);m1=monotone(d,q-b);}
   return H00*a+H10*m0+H01*b+H11*m1;
  };
  const r0=radial(a),r1=radial(b),span=seg.length,delta=(r1-r0)/span;
  const i=seg.index,prior=i>0?f.segments[i-1]:undefined,following=i+1<f.segments.length?f.segments[i+1]:undefined,pre=prior?radial(prior.a):r0,next=following?radial(following.b):r1;
  const m0=(prior?physicalSlope((r0-pre)/prior.length,prior.length,delta,span):delta)*span,
   m1=(following?physicalSlope(delta,span,(next-r1)/following.length,following.length):delta)*span;
  const rr=(2*t**3-3*t*t+1)*r0+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*r1+(t**3-t*t)*m1;
  if(axial<=0)return radius-rr;
  return Math.hypot(radius/Math.max(.1,rr),axial/pad!)*rr-rr;
 };
 return skinOnly?[calc('skin'),Infinity,Infinity]:[calc('skin'),calc('fat'),calc('inner')];
}
/** Exact physical field probe for saved ring witnesses; no new meshes. */
export function prepareEnvelopeFieldProbe(part:EnvelopePart,fast=false){
 const f=partField(part,fast);return (p:Vec3,skinOnly=true)=>fieldsAt(f,...p,skinOnly);
}
function localBlend(f:PartField,p:Vec3){
 const isFinger=f.part.id.includes('.finger'),isToe=f.part.id.includes('.toe');
 if(!isFinger&&!isToe)return f.blend;
 const first=f.part.rings[0],
  // The source 4-finger/toe web splits above the MCPs/MTPs by about one
  // proximal phalanx third. Blend smoothly at the root web, never at tips.
  x=dot(difference(p,first.p),first.axis),
  span=isToe?Math.max(12,f.proxSpan):f.proxSpan,
  baseBlend=isToe?Math.max(11.5,f.proxBlend*1.35):Math.max(f.proxBlend,7.8),
  fade=clamp(1-x/span,0,1);
 return f.blend+Math.max(0,baseBlend-f.blend)*fade*fade;
}
const smin=(a:number,b:number,k:number)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k*.25;};
export interface UnifiedBodyEnvelope {footPatches:Partial<Record<Side,{skin:HandPatchReceipt;fat?:HandPatchReceipt;stepMm:number}>>;handPatches:Record<Side,{skin:HandPatchReceipt;fat?:HandPatchReceipt;stepMm:number}>;skin:TissueMesh;fat:TissueMesh;skinRegions:Uint8Array;mammarySkin:MammarySkinDetail[];mammarySkinFailures:string[];baseSkinField:(p:Vec3)=>number;stepMm:number;discardedInteriorCavities:{count:number;volumeMm3:number};unsupportedFootGridIslands:{count:number;centers:Vec3[]};skinField:(p:Vec3)=>number;binding:(p:Vec3)=>[string,number][];}
// Volume-preserving Taubin fairing removes Marching-Tetrahedra voxel stair-steps
// and coarse-to-fine seam kinks while pinning mammary detail and distal digits.
function fairOuterSkin(mesh:TissueMesh,regions:Uint8Array,r:AnatomyRig,passes=6):void{
 const pos=mesh.positions,idx=mesh.indices,vCount=pos.length/3;
 if(vCount<4||idx.length<3)return;
 // Pin fingers/palm and toes/midfoot, while allowing the wrist and ankle
 // seam bands themselves to fair smoothly into the forearm and calf.
 const wristY=Math.max(r.body.left.wrist[1],r.body.right.wrist[1])-18;
 const wristX=Math.min(Math.abs(r.body.left.wrist[0]),Math.abs(r.body.right.wrist[0]))-26;
 const ankleY=Math.max(r.body.left.ankle[1],r.body.right.ankle[1])-6;
 const pinned=new Uint8Array(vCount);
 for(let i=0;i<vCount;i++){
  const x=Math.abs(pos[i*3]),y=pos[i*3+1];
  if(regions[i]>0||y<ankleY||(y<wristY&&x>wristX))pinned[i]=1;
 }
 const sumX=new Float64Array(vCount),sumY=new Float64Array(vCount),sumZ=new Float64Array(vCount),deg=new Uint32Array(vCount),tmp=new Float32Array(pos.length);
 const stepPass=(factor:number)=>{
  sumX.fill(0);sumY.fill(0);sumZ.fill(0);deg.fill(0);
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2];
   const ax=pos[a*3],ay=pos[a*3+1],az=pos[a*3+2],bx=pos[b*3],by=pos[b*3+1],bz=pos[b*3+2],cx=pos[c*3],cy=pos[c*3+1],cz=pos[c*3+2];
   sumX[a]+=bx+cx;sumY[a]+=by+cy;sumZ[a]+=bz+cz;deg[a]+=2;
   sumX[b]+=ax+cx;sumY[b]+=ay+cy;sumZ[b]+=az+cz;deg[b]+=2;
   sumX[c]+=ax+bx;sumY[c]+=ay+by;sumZ[c]+=az+bz;deg[c]+=2;
  }
  for(let i=0;i<vCount;i++){
   const d=deg[i];
   if(!d||pinned[i]){tmp[i*3]=pos[i*3];tmp[i*3+1]=pos[i*3+1];tmp[i*3+2]=pos[i*3+2];continue;}
   const inv=1/d;
   tmp[i*3]=pos[i*3]+factor*(sumX[i]*inv-pos[i*3]);
   tmp[i*3+1]=pos[i*3+1]+factor*(sumY[i]*inv-pos[i*3+1]);
   tmp[i*3+2]=pos[i*3+2]+factor*(sumZ[i]*inv-pos[i*3+2]);
  }
  pos.set(tmp);
 };
 for(let p=0;p<passes;p++){stepPass(0.34);stepPass(-0.35);}
}
/** Join the actual radial sections in rest space using a local smooth
 * union. The extracted fat view is its outer interface; the individual
 * closed fat shells remain available in the part records. */
export function buildUnifiedBodyEnvelope(r:AnatomyRig,e:BodyEnvelope,step=5,options:{outerOnly?:boolean;skinOnly?:boolean;fair?:boolean}={}):UnifiedBodyEnvelope{
 const outerOnly=!!(options.outerOnly||options.skinOnly);
 const fs=e.parts.map(p=>partField(p,outerOnly)),lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(const f of fs)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],f.lo[j]);hi[j]=Math.max(hi[j],f.hi[j]);}
 for(let j=0;j<3;j++){lo[j]=Math.floor(lo[j]/step)*step;hi[j]=Math.ceil(hi[j]/step)*step;}
 const nx=Math.round((hi[0]-lo[0])/step)+1,ny=Math.round((hi[1]-lo[1])/step)+1,nz=Math.round((hi[2]-lo[2])/step)+1;
 const n=nx*ny*nz,skin=new Float32Array(n).fill(1e3),fat=outerOnly?new Float32Array(0):new Float32Array(n).fill(1e3),sx=ny*nz,axillaByY=Array.from({length:ny},(_,j)=>axillaSeparationReference(r,e.sourceTargets,lo[1]+j*step));
 const index=(i:number,j:number,k:number)=>i*sx+j*nz+k;
 for(const f of fs){
  const a=f.lo.map((v,j)=>Math.max(0,Math.floor((v-lo[j])/step))),b=f.hi.map((v,j)=>Math.min([nx,ny,nz][j]-1,Math.ceil((v-lo[j])/step)));
  for(let i=a[0];i<=b[0];i++)for(let j=a[1];j<=b[1];j++)for(let k=a[2];k<=b[2];k++){
   const x=lo[0]+i*step,y=lo[1]+j*step,z=lo[2]+k*step,v=fieldsAt(f,x,y,z,outerOnly),ix=index(i,j,k);
   // Contralateral legs must not be bridged by a soft-union kernel.
   // Same-side limb/foot/torso blends remain in place.
   const a=f.part.id.endsWith('.arm')?axillaByY[j]:undefined;
   const separateLeg=f.part.side&&y<e.landmarks.crotchY-12&&Math.abs(x)<f.blend+step&&(f.part.id.endsWith('.leg')||f.part.region==='foot');
   const separateArm=!!a&&y<a.landmarkY-5&&Math.abs(Math.abs(x)-a.x)<f.blend+step;
   const separate=separateLeg||separateArm;
   const blend=localBlend(f,[x,y,z]);
   skin[ix]=separate?Math.min(skin[ix],v[0]):smin(skin[ix],v[0],blend);
   if(!outerOnly)fat[ix]=separate?Math.min(fat[ix],v[1]):smin(fat[ix],v[1],blend);
  }
 }
 // One actual shared pelvic field resolves the conflicting outer
 // torso/leg shells only where their anatomical cross-sections join.
 // Original fields remain at both ends; other limbs are independent.
 if(e.pelvicChart){
  const c=e.pelvicChart,empty={positions:new Float32Array(0),indices:new Uint32Array(0)},
   chart=partField({id:'pelvic.chart',region:'hip',rings:c.rings,skinMesh:empty,fatMesh:empty,horizontalSections:true},outerOnly),
   central=fs.filter(f=>f.part.id==='torso'||f.part.id.endsWith('.leg')),other=fs.filter(f=>!central.includes(f));
  const x0=Math.max(0,Math.floor((chart.lo[0]-lo[0])/step)),x1=Math.min(nx-1,Math.ceil((chart.hi[0]-lo[0])/step)),
   y0=Math.max(0,Math.floor((c.loY-lo[1])/step)),y1=Math.min(ny-1,Math.ceil((c.hiY-lo[1])/step)),
   z0=Math.max(0,Math.floor((chart.lo[2]-lo[2])/step)),z1=Math.min(nz-1,Math.ceil((chart.hi[2]-lo[2])/step));
  for(let j=y0;j<=y1;j++){
   const y=lo[1]+j*step,w=pelvicChartWeight(c,y);if(w<=0)continue;
   for(let i=x0;i<=x1;i++)for(let k=z0;k<=z1;k++){
    const p:Vec3=[lo[0]+i*step,y,lo[2]+k*step],ix=index(i,j,k),q=fieldsAt(chart,...p,outerOnly);
    let a=1e3,b=1e3,os=1e3,of=1e3;
    for(const f of central){if(!p.every((v,j)=>v>=f.lo[j]&&v<=f.hi[j]))continue;const v=fieldsAt(f,...p,outerOnly);a=smin(a,v[0],f.blend);if(!outerOnly)b=smin(b,v[1],f.blend);}
    for(const f of other){if(!p.every((v,j)=>v>=f.lo[j]&&v<=f.hi[j]))continue;const v=fieldsAt(f,...p,outerOnly);os=smin(os,v[0],localBlend(f,p));if(!outerOnly)of=smin(of,v[1],localBlend(f,p));}
    if(a===1e3)continue;
    // Both fields are generated from the actual common lower support.
    // Convex blend is only the anatomical transition in rest space.
    skin[ix]=Math.min(a+(q[0]-a)*w,os);if(!outerOnly)fat[ix]=Math.min(b+(q[1]-b)*w,of);
   }
  }
 }
 // A single negative grid node disconnected in all 26 directions
 // cannot represent continuous foot anatomy; retain it if any actual
 // inner/fascial field supports it. Only repair exterior numerical
 // islands below the ankle, before extraction, and record each one.
 const unsupportedFootGridIslands={count:0,centers:[] as Vec3[]},repair:number[]=[];
 const footY=Math.max(r.body.left.ankle[1],r.body.right.ankle[1]);
 for(let i=1;i<nx-1;i++)for(let j=1;j<ny-1&&lo[1]+j*step<footY;j++)for(let k=1;k<nz-1;k++){
  const ix=index(i,j,k);if(skin[ix]>=0)continue;
  let neighbor=false;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)if((a||b||c)&&skin[index(i+a,j+b,k+c)]<0)neighbor=true;
  if(neighbor)continue;
  const p:Vec3=[lo[0]+i*step,lo[1]+j*step,lo[2]+k*step];
  const supported=fs.some(f=>p.every((v,j)=>v>=f.lo[j]&&v<=f.hi[j])&&fieldsAt(f,...p)[2]<=.5);
  if(!supported){repair.push(ix);unsupportedFootGridIslands.centers.push(p);}
 }
 for(const i of repair){skin[i]=Math.max(.01,-skin[i]);if(!outerOnly)fat[i]=Math.max(.01,fat[i]);}
 unsupportedFootGridIslands.count=repair.length;
 const sample=(arr:Float32Array,p:Vec3)=>{
  const x=clamp((p[0]-lo[0])/step,0,nx-1.0001),y=clamp((p[1]-lo[1])/step,0,ny-1.0001),z=clamp((p[2]-lo[2])/step,0,nz-1.0001);
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k;
  let v=0;for(let u=0;u<2;u++)for(let h=0;h<2;h++)for(let w=0;w<2;w++)v+=arr[index(i+u,j+h,k+w)]*(u?a:1-a)*(h?b:1-b)*(w?c:1-c);
  return v;
 };
 const grid={minX:lo[0],maxX:hi[0],minY:lo[1],maxY:hi[1],minZ:lo[2],maxZ:hi[2],step};
 const empty=new Float32Array(0);
 const discardedInteriorCavities={count:0,volumeMm3:0};
 const extract=(arr:Float32Array,filterSmall:false|'all'|'cavity'=false)=>{
  const v:AnatomyVolume={rig:r,grid,nx,ny,nz,fields:{bone:arr,cranium:empty,mandible:empty,muscle:empty,cartilage:empty,fat:empty,skin:empty}};
  const m=extractAnatomyLayer(v,'bone','#ffffff',(x,y,z)=>sample(arr,[x,y,z]),{geometryOnly:outerOnly});
  if(!filterSmall)return {positions:m.positions,indices:m.indices};
  const n=m.positions.length/3,pa=Int32Array.from({length:n},(_,i)=>i),root=(i:number)=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i];}return i;};
  for(let i=0;i<m.indices.length;i+=3){const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];pa[root(b)]=root(a);pa[root(c)]=root(a);}
  const sizes=new Map<number,number>();for(let i=0;i<n;i++){const k=root(i);sizes.set(k,(sizes.get(k)??0)+1);}
  const max=Math.max(...sizes.values()),limit=Math.min(120,max*.0005),vertices:number[]=[],indices:number[]=[],map=new Map<number,number>(),signed=new Map<number,number>();
  if(filterSmall==='cavity')for(let i=0;i<m.indices.length;i+=3){const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2],k=root(a);if((sizes.get(k)??0)>=limit)continue;const A=point(m,a),B=point(m,b),C=point(m,c);signed.set(k,(signed.get(k)??0)+dot(A,cross(B,C))/6);}
  // A sub-grid enclosed air pocket has inward-facing (negative signed)
  // volume. It is not an additional part of the exterior skin surface.
  // Never discard positive-volume detached tissue by this rule.
  const excluded=new Set<number>();
  for(const [k,v] of signed)if(v<0){excluded.add(k);discardedInteriorCavities.count++;discardedInteriorCavities.volumeMm3-=v;}
  const vertex=(i:number)=>{let j=map.get(i);if(j===undefined){j=vertices.length/3;vertices.push(...point(m,i));map.set(i,j);}return j;};
  for(let i=0;i<m.indices.length;i+=3){const a=m.indices[i];if(filterSmall==='all'?(sizes.get(root(a))??0)>=limit:!excluded.has(root(a)))indices.push(vertex(a),vertex(m.indices[i+1]),vertex(m.indices[i+2]));}
  return {positions:new Float32Array(vertices),indices:new Uint32Array(indices)};
 };
 const binding=(p:Vec3):[string,number][]=>{
  const candidates=fs.filter(f=>p.every((v,j)=>v>=f.lo[j]&&v<=f.hi[j])).map(f=>({f,d:Math.abs(fieldsAt(f,...p)[0])})).sort((a,b)=>a.d-b.d);
  if(!candidates.length)return bodyBindingWeights(r,p,'torso');
  const first=candidates[0],second=candidates.find(c=>c.f.part.region!==first.f.part.region||c.f.part.side!==first.f.part.side);
  const w=bodyBindingWeights(r,p,first.f.part.region,first.f.part.side);
  if(!second||second.d-first.d>10)return w;
  const t=.5*(1-clamp((second.d-first.d)/10,0,1)),out=new Map<string,number>();
  for(const [id,v] of w)out.set(id,v*(1-t));
  for(const [id,v] of bodyBindingWeights(r,p,second.f.part.region,second.f.part.side))out.set(id,(out.get(id)??0)+v*t);
  const best=[...out.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=best.reduce((n,x)=>n+x[1],0);
  return best.map(([id,v])=>[id,v/sum]);
 };
 // Fine independent fields only around distal extremities; preserve
 // the original body extraction geometry and resolution elsewhere.
 let skinMesh=extract(skin,'cavity'),fatMesh=outerOnly?emptyMesh():extract(fat,'all');
 const handPatches={} as UnifiedBodyEnvelope['handPatches'],footPatches={} as UnifiedBodyEnvelope['footPatches'],
  localFields:{side:Side;gate:(p:Vec3)=>boolean;origin:Vec3;axis:Vec3;sample:(p:Vec3)=>number;applied:boolean}[]=[];
 const distalPairs=(['left','right'] as const).flatMap(side=>r.params.sexProfile==='female'&&r.bodyInverse?[{side,hand:true},{side,hand:false}]:[{side,hand:true}]);
 for(const {side,hand} of distalPairs){
  const limb=fs.find(f=>f.part.id===side+(hand?'.arm':'.leg'))!,distal=fs.filter(f=>f.part.side===side&&f.part.region===(hand?'hand':'foot')),
   local=[limb,...distal],h=r.hands[side],ankle=r.body[side].ankle,
   origin:Vec3=hand?move(r.body[side].wrist,h.frame[1],-9.37):[ankle[0],ankle[1]+18,ankle[2]],axis:Vec3=hand?h.frame[1]:[0,-1,0],
   gate=(p:Vec3)=>p[0]*qside(side)>(hand?Math.abs(r.body[side].wrist[0])*.72:0)&&p.every((x,j)=>x>=localLo[j]+.1&&x<=localHi[j]-.1),ds=hand?1.75:2,
   localLo:Vec3=[Infinity,Infinity,Infinity],localHi:Vec3=[-Infinity,-Infinity,-Infinity];
  for(const f of distal)for(let j=0;j<3;j++){localLo[j]=Math.min(localLo[j],f.lo[j],origin[j]-42);localHi[j]=Math.max(localHi[j],f.hi[j],origin[j]+42);}
  for(let j=0;j<3;j++){localLo[j]=Math.floor(localLo[j]/ds)*ds;localHi[j]=Math.ceil(localHi[j]/ds)*ds;}
  const dims=localHi.map((x,j)=>Math.round((x-localLo[j])/ds)+1),[a,b,c]=dims,nn=a*b*c,sk=new Float32Array(nn).fill(1e3),fa=outerOnly?new Float32Array(0):new Float32Array(nn).fill(1e3),
   ix=(i:number,j:number,k:number)=>(i*b+j)*c+k;
  const palmField=hand?distal.find(f=>f.part.id.endsWith('.palm')):undefined;
  const wristOrigin=r.body[side].wrist;
  const smoothstep=(u:number)=>{const t=clamp(u,0,1);return t*t*(3-2*t);};
  if(hand&&palmField){
   // Cross-fade forearm (.arm) smoothly into .palm across wrist +/- 7 mm so
   // smin never creates a circumferential ridge/crease around the wrist.
   const rest=distal.filter(f=>f!==palmField);
   for(let i=0;i<a;i++)for(let j=0;j<b;j++)for(let k=0;k<c;k++){
    const p:Vec3=[localLo[0]+ds*i,localLo[1]+ds*j,localLo[2]+ds*k],n=ix(i,j,k);
    const inLimb=p.every((x,d)=>x>=limb.lo[d]&&x<=limb.hi[d]),inPalm=p.every((x,d)=>x>=palmField.lo[d]&&x<=palmField.hi[d]);
    const ql=inLimb?fieldsAt(limb,...p,outerOnly):[1e3,1e3,1e3] as [number,number,number];
    const qp=inPalm?fieldsAt(palmField,...p,outerOnly):[1e3,1e3,1e3] as [number,number,number];
    const dAxis=dot(difference(p,wristOrigin),axis),w=smoothstep((dAxis+7)/14);
    sk[n]=inLimb&&inPalm?ql[0]*(1-w)+qp[0]*w:inLimb?ql[0]:inPalm?qp[0]:1e3;
    if(!outerOnly)fa[n]=inLimb&&inPalm?ql[1]*(1-w)+qp[1]*w:inLimb?ql[1]:inPalm?qp[1]:1e3;
   }
   for(const f of rest){
    const v=f.lo.map((x,j)=>Math.max(0,Math.floor((x-localLo[j])/ds))),w=f.hi.map((x,j)=>Math.min(dims[j]-1,Math.ceil((x-localLo[j])/ds)));
    for(let i=v[0];i<=w[0];i++)for(let j=v[1];j<=w[1];j++)for(let k=v[2];k<=w[2];k++){
     const p:Vec3=[localLo[0]+ds*i,localLo[1]+ds*j,localLo[2]+ds*k],q=fieldsAt(f,...p,outerOnly),n=ix(i,j,k);
     const blend=localBlend(f,p);sk[n]=smin(sk[n],q[0],blend);if(!outerOnly)fa[n]=smin(fa[n],q[1],blend);
    }
   }
  }else for(const f of local){
   const v=f.lo.map((x,j)=>Math.max(0,Math.floor((x-localLo[j])/ds))),w=f.hi.map((x,j)=>Math.min(dims[j]-1,Math.ceil((x-localLo[j])/ds)));
   for(let i=v[0];i<=w[0];i++)for(let j=v[1];j<=w[1];j++)for(let k=v[2];k<=w[2];k++){
    const p:Vec3=[localLo[0]+ds*i,localLo[1]+ds*j,localLo[2]+ds*k],q=fieldsAt(f,...p,outerOnly),n=ix(i,j,k);
    const blend=localBlend(f,p);sk[n]=smin(sk[n],q[0],blend);if(!outerOnly)fa[n]=smin(fa[n],q[1],blend);
   }
  }
  const ls=(arr:Float32Array,p:Vec3)=>{
   const q=p.map((x,j)=>clamp((x-localLo[j])/ds,0,dims[j]-1.00001)),[i,j,k]=q.map(Math.floor),t=q.map((x,i)=>x-Math.floor(x));let v=0;
   for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++)v+=arr[ix(i+x,j+y,k+z)]*(x?t[0]:1-t[0])*(y?t[1]:1-t[1])*(z?t[2]:1-t[2]);return v;
  };
  const lg={minX:localLo[0],maxX:localHi[0],minY:localLo[1],maxY:localHi[1],minZ:localLo[2],maxZ:localHi[2],step:ds},
   localMesh=(arr:Float32Array)=>{const v:AnatomyVolume={rig:r,grid:lg,nx:a,ny:b,nz:c,fields:{bone:arr,cranium:empty,mandible:empty,muscle:empty,cartilage:empty,fat:empty,skin:empty}},m=extractAnatomyLayer(v,'bone','#ffffff',(x,y,z)=>ls(arr,[x,y,z]),{geometryOnly:outerOnly});return {positions:m.positions,indices:m.indices};},
   skPatch=replaceDistalHand(skinMesh,localMesh(sk),origin,axis,gate),faPatch=outerOnly?undefined:replaceDistalHand(fatMesh,localMesh(fa),origin,axis,gate);
  skinMesh=skPatch.mesh;if(faPatch)fatMesh=faPatch.mesh;(hand?handPatches:footPatches)[side]={skin:skPatch.receipt,fat:faPatch?.receipt,stepMm:ds};
  localFields.push({side,gate,origin,axis,sample:p=>ls(sk,p),applied:skPatch.receipt.applied});
 }
 const detail=buildMammarySkinDetails(skinMesh,mammarySkinTargets(r,e.sourceTargets));
 if(options.fair)fairOuterSkin(detail.mesh,detail.regions,r,6);
 const baseSkinField=(p:Vec3)=>{
  for(const f of localFields)if(f.applied&&f.gate(p)){const d=dot(difference(p,f.origin),f.axis);if(d>=5)return f.sample(p);if(d>0){const t=d/5;return sample(skin,p)*(1-t)+f.sample(p)*t;}}
  return sample(skin,p);
 };
 const skinField=(p:Vec3)=>{
  let d=baseSkinField(p);
  // Local physical projection is evaluated against the original
  // continuous skin field; the high-res stitched mesh is authoritative.
  for(const q of detail.details){
   const v=difference(p,q.center),h=mammaryLocalHeight(q,Math.hypot(dot(v,q.u),dot(v,q.v)));
   if(h>0&&Math.abs(dot(v,q.normal))<q.projectionMm+14)d=Math.min(d,baseSkinField(move(p,q.normal,-h)));
  }
  return d;
 };
 return {handPatches,footPatches,skin:detail.mesh,skinRegions:detail.regions,mammarySkin:detail.details,mammarySkinFailures:detail.failed,baseSkinField,fat:fatMesh,stepMm:step,discardedInteriorCavities,unsupportedFootGridIslands,skinField,binding};
}
