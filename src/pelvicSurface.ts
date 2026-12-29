// Shared actual pelvis surface: solve one horizontal cross-section
// chart across independent torso and upper legs, rather than unioning
// their competing exterior shells at the hip transition.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {BodySoftTissue} from './bodySoftTissue.ts';
import type {EnvelopePart,EnvelopeRing,BodyEnvelope} from './bodyEnvelope.ts';
import {FEMALE_SKIN_REFERENCE as F} from './femaleSkinFit.ts';
import {PELVIC_SECTION_SIZE as SIZE} from './pelvicEnvelopeFit.ts';
import {ringConstraint,solveSkinRings,surfaceLandmarks,buttockTapeLandmarkY} from './skinSurfaceFit.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {solveAbsoluteSkinMembrane} from './absoluteSkinMembrane.ts';
import {fitDirectGirths} from './bodyGirthFit.ts';
const N=64,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1),smooth=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t);};
type Pt=[number,number];
const dirs:Pt[]=Array.from({length:N},(_,i)=>[Math.cos(2*Math.PI*i/N),Math.sin(2*Math.PI*i/N)]);
function bracket<T>(rows:readonly T[],y:number,value:(q:T)=>number){
 let i=1;while(i<rows.length-1&&y>value(rows[i]))i++;const a=rows[i-1],b=rows[i];return {a,b,t:clamp((y-value(a))/Math.max(.001,value(b)-value(a)),0,1)};
}
function partSection(part:EnvelopePart,y:number,kind:'support'|'skin'|'fat'|'inner'){
 const rows=part.rings[0].p[1]<part.rings.at(-1)!.p[1]?part.rings:part.rings.slice().reverse();if(y<rows[0].p[1]||y>rows.at(-1)!.p[1])return;
 const {a,b,t}=bracket(rows,y,q=>q.p[1]);
 return dirs.map(([x,z],j)=>[mix(a.p[0],b.p[0],t)+x*mix(a[kind][j],b[kind][j],t),mix(a.p[2],b.p[2],t)+z*mix(a[kind][j],b[kind][j],t)] as Pt);
}
function outerRay(polys:Pt[][],cz:number,d:Pt){
 let far=0;for(const poly of polys)for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],x=p[0],z=p[1]-cz,ex=q[0]-x,ez=q[1]-p[1],det=d[0]*ez-d[1]*ex;if(Math.abs(det)<1e-9)continue;
  const r=(x*ez-z*ex)/det,t=(x*d[1]-z*d[0])/det;if(r>=0&&t>=-1e-7&&t<=1+1e-7)far=Math.max(far,r);
 }return far;
}
function sourceChart(y:number){const a=bracket(SIZE,y,q=>q[0]),q=bracket(F.shape,y,v=>v[0]);return {a:mix(a.a[1],a.b[1],a.t),b:mix(a.a[2],a.b[2],a.t),z:mix(a.a[3],a.b[3],a.t),shape:q.a[1].map((v,j)=>mix(v,q.b[1][j],q.t))};}
export interface PelvicSurfaceChart {rings:EnvelopeRing[];loY:number;hiY:number;fullLoY:number;fullHiY:number;receipt:{sourceStations:number;supportStations:number;maxSupportResidualMm:number;maxSourceDeviationMm:number;hipTargetMm:number;girthFit:BodyEnvelope['directGirthFit'];};}
export function pelvicChartWeight(q:PelvicSurfaceChart,y:number){return smooth((y-q.loY)/Math.max(1,q.fullLoY-q.loY))*smooth((q.hiY-y)/Math.max(1,q.hiY-q.fullHiY));}
export function buildPelvicSurface(r:AnatomyRig,soft:BodySoftTissue,parts:EnvelopePart[]):PelvicSurfaceChart|undefined{
 if(r.params.sexProfile!=='female'||!r.bodyInverse||!r.params.hipCircumferenceMm)return;
 const torso=parts.find(q=>q.id==='torso')!,legs=parts.filter(q=>q.id.endsWith('.leg')),e=soft.externalTargets,l=surfaceLandmarks(r,e.hipbreadth),hip=buttockTapeLandmarkY(r,e.hipbreadth),crest=superiorIliacCrestY(r),loY=l.crotchY+10,fullLoY=l.crotchY+34,fullHiY=crest-8,hiY=crest+20;
 const anchors=[loY,hip,hiY],count=Math.ceil((hiY-loY)/8),ys=[...anchors,...Array.from({length:count+1},(_,i)=>mix(loY,hiY,i/count)).filter(y=>anchors.every(a=>Math.abs(y-a)>=3))].sort((a,b)=>a-b);
 const sourceHip=sourceChart(F.hipReferenceY),sourceY=(y:number)=>y<=hip?mix(F.crotchY,F.hipReferenceY,(y-l.crotchY)/Math.max(1,hip-l.crotchY)):mix(F.hipReferenceY,F.crestY,(y-hip)/Math.max(1,crest-hip));
 const frames=ys.map(y=>{const {a,b,t}=bracket(torso.rings,y,q=>q.p[1]),cz=mix(a.p[2],b.p[2],t),s=sourceChart(sourceY(y)),p:Vec3=[0,y,cz],u:Vec3=[1,0,0],v:Vec3=[0,0,1],axis:Vec3=[0,1,0];
  const actual=[torso,...legs].map(part=>partSection(part,y,'support')).filter((p):p is Pt[]=>!!p),raw=dirs.map(d=>outerRay(actual,cz,d));
  const st={p,a:s.a/sourceHip.a*e.hipbreadth/2,b:s.b/sourceHip.b*e.buttockdepth/2,region:'hip' as const,radialShape:s.shape};
  const constraint=ringConstraint(r,st,'torso',undefined,raw,N);constraint.tensionScale=1;constraint.slopeLimit=.27;
  return {p,u,v,axis,constraint};});
 const constraints=frames.map(q=>q.constraint),initial=solveSkinRings(constraints,frames.map(q=>q.p),N),solved=solveAbsoluteSkinMembrane(constraints,frames,initial,{direct:true});
 const fit=fitDirectGirths(r,constraints,frames,ys.map(y=>y===hip?'buttockcircumference':undefined),solved);
 const rings:EnvelopeRing[]=frames.map((q,i)=>({...fit.solved[i],p:q.p,u:q.u,v:q.v,axis:q.axis,fatMm:fit.solved[i].fatMeanMm,skinMm:fit.solved[i].skinMeanMm,target:q.constraint.target,support:q.constraint.support,nominalSAT:q.constraint.nominalSAT,minimumSAT:q.constraint.minimumSAT,skinNormal:q.constraint.skinNormal,navelTarget:0,maxMidlineConflictMm:0,maxAxillaConflictMm:0,tag:q.p[1]===hip?'buttockcircumference':undefined}));
 return {rings,loY,hiY,fullLoY,fullHiY,receipt:{sourceStations:SIZE.length,supportStations:rings.length,maxSupportResidualMm:Math.max(...rings.map(q=>q.maxSupportResidualMm)),maxSourceDeviationMm:Math.max(...rings.flatMap(q=>q.skin.map((v,j)=>Math.abs(v-q.target[j])))),hipTargetMm:r.params.hipCircumferenceMm,girthFit:fit.witness}};
}


// A physical chart boundary for the two independently generated thigh
// membranes. The emitted shared skin is a *target*, never an obstacle.
// Each limb retains its own actual cortical/muscle and layer lower bounds.
export function pelvicLegBoundary(chart:PelvicSurfaceChart,p:Vec3,u:Vec3,v:Vec3,side:'left'|'right',thighY:number){
 const sign=side==='left'?1:-1,y=p[1];
 if(y<=thighY||y>=chart.hiY)return;
 const w=smooth((y-thighY)/Math.max(1,chart.loY-thighY)),sy=clamp(y,chart.loY,chart.hiY),
  {a,b,t}=bracket(chart.rings,sy,q=>q.p[1]),cz=mix(a.p[2],b.p[2],t),
  poly=dirs.map(([x,z],j)=>[x*mix(a.skin[j],b.skin[j],t),cz+z*mix(a.skin[j],b.skin[j],t)] as Pt);
 return dirs.map(([x,z])=>{
  const d:Pt=[u[0]*x+v[0]*z,u[2]*x+v[2]*z],norm=Math.hypot(...d);
  if(norm<.999)return {radius:0,weight:0};
  // Never pull the medial thigh into a shared central shell. The
  // angular feather supplies a smooth join for AP and lateral rays.
  const weight=w*smooth((sign*d[0]+.35)/.45);
  let far=0;
  for(let j=0;j<poly.length;j++){
   const a=poly[j],b=poly[(j+1)%poly.length],x=a[0]-p[0],z=a[1]-p[2],ex=b[0]-a[0],ez=b[1]-a[1],
    det=d[0]*ez-d[1]*ex;
   if(Math.abs(det)<1e-9)continue;
   const rr=(x*ez-z*ex)/det,h=(x*d[1]-z*d[0])/det;
   if(rr>0&&h>=-1e-7&&h<=1+1e-7)far=Math.max(far,rr);
  }
  return {radius:far,weight:far>1?weight:0};
 });
}
