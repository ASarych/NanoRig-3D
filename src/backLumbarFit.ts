// Healthy adult lumbar regional MRI is a different volume protocol
// from the whole-muscle Riem relation; both remain independent.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {vertebralEndplates} from './spine.ts';
import {regionalMuscularity} from './bodyComposition.ts';
import {developmentMultiplier} from './muscleDevelopment.ts';
export type LumbarGroup='Multifidus'|'Erector spinae';
const SOURCE={
 'Erector spinae':{intercept:5.697,age:-.001,mass:.010,female:-.240,sigma:.1451,r2:.768},
 'Multifidus':{intercept:4.757,age:.001,mass:.008,female:-.075,sigma:.2023,r2:.374}
}as const;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),smooth=(x:number)=>{const q=clamp(x,0,1);return q*q*(3-2*q);};
export function lumbarFit(r:AnatomyRig,totals:Record<LumbarGroup,number>){
 const sex=r.params.sexProfile,female=sex==='female',p=r.bodyInverse?.predicted,
  age=p?.ageYears||(r.params.bodyAgeYears>0?r.params.bodyAgeYears:female?36:38),
  mass=p?.weightkg||(r.params.bodyWeightKg>0?r.params.bodyWeightKg:female?63:87),
  L1=r.vertebrae.find(v=>v.id==='L1')!,L2=r.vertebrae.find(v=>v.id==='L2')!,L4=r.vertebrae.find(v=>v.id==='L4')!,L5=r.vertebrae.find(v=>v.id==='L5')!,
  lo=vertebralEndplates(L5).lower[1]-7.5,hi=vertebralEndplates(L1).upper[1]+2.5,
  padLo=(L4.center[1]-L5.center[1])*1.4,padHi=(L1.center[1]-L2.center[1])*1.4,
  q=regionalMuscularity(r,'trunk'),groups={} as Record<LumbarGroup,{medianMl:number;goalMl:number;low95Ml:number;high95Ml:number;r2:number;residualControl:number;developmentFactor:number;goalExceedsWhole:boolean}>;
 for(const name of Object.keys(SOURCE) as LumbarGroup[]){
  const a=SOURCE[name],medianMl=.5*Math.exp(a.intercept+a.age*age+a.mass*mass+a.female*(female?1:0)),
   local=r.params.backDevelopment,hasCohort=!female&&name==='Erector spinae',dev=hasCohort?developmentMultiplier(sex,clamp(r.params.muscleDevelopment+local,0,1),name).factor:1,regionalQ=hasCohort?q:clamp(q+local,-2,2),goal=medianMl*Math.exp(regionalQ*a.sigma)*dev;
  groups[name]={medianMl,goalMl:Math.min(totals[name]-.001,goal),low95Ml:medianMl*Math.exp(-1.96*a.sigma),high95Ml:medianMl*Math.exp(1.96*a.sigma),r2:a.r2,residualControl:regionalQ,developmentFactor:dev,goalExceedsWhole:goal>=totals[name]};
 }
 return {lo,hi,ageYears:age,weightKg:mass,weightIsCohortPrior:!r.params.bodyWeightKg,ageOutsideStudy:age<18||age>70,groups,
  // Smooth over one local vertebral span at both regional boundaries,
  // not a discontinuous multiplier at a named vertebral level.
  weight:(y:number)=>smooth((y-lo+padLo)/(2*padLo))*smooth((hi-y+padHi)/(2*padHi))};
}
export function linearSlabVolume(ys:number[],areas:number[],lo:number,hi:number){
 let v=0;
 for(let i=1;i<ys.length;i++){
  const a=Math.max(lo,ys[i-1]),b=Math.min(hi,ys[i]);if(b<=a)continue;
  const x=ys[i-1],d=ys[i]-x,u=areas[i-1],t=(areas[i]-u)/d;
  v+=(b-a)*(u+t*((a+b)*.5-x));
 }
 return v/1000;
}
// Actual emitted closed triangle flux of F=(x,0,0). Horizontal cut
// caps contribute zero, so clipping only the original triangles is exact.
function clip(points:Vec3[],y:number,above:boolean){
 const out:Vec3[]=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],u=above?a[1]>=y:a[1]<=y,v=above?b[1]>=y:b[1]<=y;
  if(u)out.push(a);if(u!==v){const t=(y-a[1])/(b[1]-a[1]);out.push([a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t]);}
 }
 return out;
}
const flux=(a:Vec3,b:Vec3,c:Vec3)=>(a[0]+b[0]+c[0])*((b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]))/6;
export function actualSlabVolume(m:TissueMesh,lo:number,hi:number){
 if(m.implicit)return m.implicit.slabVolume(lo,hi);
 let v=0;const p=m.positions,ix=m.indices,pt=(k:number):Vec3=>[p[k],p[k+1],p[k+2]];
 for(let i=0;i<ix.length;i+=3){
  const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,ys=[p[a+1],p[b+1],p[c+1]],min=Math.min(...ys),max=Math.max(...ys);
  if(max<=lo||min>=hi)continue;
  let poly=[pt(a),pt(b),pt(c)];if(min<lo)poly=clip(poly,lo,true);if(max>hi&&poly.length>=3)poly=clip(poly,hi,false);
  for(let k=1;k+1<poly.length;k++)v+=flux(poly[0],poly[k],poly[k+1]);
 }
 return Math.abs(v)/1000;
}
