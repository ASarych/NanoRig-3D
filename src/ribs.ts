import { RIB_COEFS,RIB_EXPONENTS,RIB_NAMES } from './ribFit.ts';
import type { SexProfile, Vec3 } from './anatomy.ts';
import type { VertebraSpec } from './spine.ts';

export type RibTargets=Record<(typeof RIB_NAMES)[number],number>;
type Vec2=[number,number];
export interface RibDemographics {
  ageYears:number;weightKg:number;heightM:number;unclampedHeightM:number;sexFemale01:0|1;
}
export interface RibSpec {
  id:string;level:number;side:-1|1;targets:RibTargets;centers:Vec3[];
  local:Vec2[];peakIndex:number;proximalAngleUsed:number;normal:Vec3;
  proximalTangentLengthMm:number;distalTurnDeg:number;
}
const rad=(deg:number)=>deg*Math.PI/180;
const deg=(r:number)=>r*180/Math.PI;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const fromControl=(q:number,[lo,med,hi]:readonly number[])=>med+q*(q<0?med-lo:hi-med);
export function ribDemographics(sex:SexProfile,age:number,weight:number,statureMm:number):RibDemographics{
  const female=sex==='female',unclampedHeightM=statureMm*.001;
  if(!Number.isFinite(age)||Math.abs(age)>1||!Number.isFinite(weight)||Math.abs(weight)>1||!(statureMm>0))
    throw new Error('Invalid rib demographics');
  const heightM=clamp(unclampedHeightM,female?1.52:1.65,female?1.778:1.892);
  return {ageYears:fromControl(age,[20,50,90]),weightKg:fromControl(weight,female?[52,72,123]:[63.3,86,132.2]),
    heightM,unclampedHeightM,sexFemale01:female?1:0};
}
export function ribTargets(level:number,d:RibDemographics):RibTargets{
  const v=[1,d.ageYears,d.sexFemale01,d.heightM,d.weightKg];
  const xs=RIB_COEFS[level-1];
  if(!xs)throw new Error('Invalid rib level');
  return Object.fromEntries(RIB_NAMES.map((k,i)=>[k,(xs[i] as readonly number[]).reduce(
    (s,c,j)=>s+c*10**RIB_EXPONENTS[i][j]*v[j],0)])) as RibTargets;
}
/** Integral of exp(B*t) * (cos(t),sin(t)), a logarithmic spiral parametrized by tangent angle. */
function spiralIntegral(b:number,t:number):Vec2{
  const c=Math.exp(b*t)*Math.cos(t)-1,s=Math.exp(b*t)*Math.sin(t),d=1+b*b;
  return [(b*c+s)/d,(b*s-c)/d];
}
function proxSolve(p:RibTargets,theta:number){
  const [x,y]=spiralIntegral(p.Bp,theta),c=Math.cos(theta),s=Math.sin(theta),
    denom=x*s-y*c;
  return {r:(p.Xp*s-p.Yp*c)/denom,straight:(x*p.Yp-y*p.Xp)/denom};
}
const length2=(v:Vec2)=>Math.hypot(...v);
/** Equivalent intrinsic representation of Holcombe 2016's two logarithmic spirals
 * and proximal tangent extension. Rotation/scale are solved in the rib's own plane.
 * The tangent-angle parameterization removes global-coordinate root ambiguities. */
export function ribCurve(p:RibTargets,steps=80){
  if(!(p.Sx>0&&p.Xp>0&&p.Xp<1&&p.Yp>0&&p.phi>0&&p.phi<180))throw new Error('Invalid rib targets');
  let theta=rad(p.phi),prox=proxSolve(p,theta);
  // Independently regressed mean parameters may just violate the straight-section
  // feasibility constraint. Project only phi, keep measured endpoint and peak.
  if(prox.straight<0){
    const rawTheta=theta;
    let best=Infinity,bestTheta=theta;
    for(const dir of [-1,1])for(let i=1;i<=180;i++){
      const candidate=rawTheta+dir*rad(i*.1);
      if(candidate<=0||candidate>=Math.PI)break;
      const s=proxSolve(p,candidate);
      if(s.straight>=0&&s.r>0){
        let a=rawTheta,b=candidate;
        for(let k=0;k<40;k++){const m=(a+b)/2;if(proxSolve(p,m).straight>=0)b=m;else a=m;}
        if(Math.abs(b-rawTheta)<best){best=Math.abs(b-rawTheta);bestTheta=b;}break;
      }
    }
    if(!Number.isFinite(best))throw new Error('No feasible proximal spiral');
    theta=bestTheta;prox=proxSolve(p,theta);
  }
  if(!(prox.r>0&&prox.straight>=-1e-8))throw new Error('Infeasible proximal geometry');
  // First distal angle for which the displacement aligns with peak-to-end vector.
  const cross=(t:number)=>{const [x,y]=spiralIntegral(p.Bd,t);return y*(1-p.Xp)-x*p.Yp;};
  let lo=1e-7,hi=.02;
  while(hi<Math.PI*1.999&&cross(hi)<0){lo=hi;hi+=.02;}
  if(cross(hi)<0)throw new Error('No distal spiral solution');
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(cross(m)<0)lo=m;else hi=m;}
  const t=(lo+hi)/2;
  const dInt=spiralIntegral(p.Bd,t),r2=length2([1-p.Xp,p.Yp])/length2(dInt);
  if(dInt[0]<=0||r2<=0)throw new Error('Invalid distal scale');
  const local:Vec2[]=[[0,0]];
  const straight=Math.max(0,prox.straight);
  const tangent:Vec2=[Math.cos(theta)*straight,Math.sin(theta)*straight];
  if(straight>1e-6)local.push([tangent[0]*p.Sx,tangent[1]*p.Sx]);
  const n=Math.max(8,Math.round(steps*.44)),m=Math.max(8,steps-n);
  for(let i=1;i<=n;i++){
    const [x,y]=spiralIntegral(p.Bp,theta*(1-i/n));
    local.push([(p.Xp-prox.r*x)*p.Sx,(p.Yp-prox.r*y)*p.Sx]);
  }
  const peakIndex=local.length-1;
  for(let i=1;i<=m;i++){
    const [x,y]=spiralIntegral(p.Bd,t*i/m);
    local.push([(p.Xp+r2*x)*p.Sx,(p.Yp-r2*y)*p.Sx]);
  }
  return {local,peakIndex,proximalAngleUsed:deg(theta),proximalTangentLengthMm:straight*p.Sx,distalTurnDeg:deg(t)};
}
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(a:Vec3)=>scale(a,1/Math.hypot(...a));
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function ribBasis(p:RibTargets,side:-1|1){
  const ph=rad(p.PH),ls=rad(p.LS),bh=rad(p.BH);
  const x:Vec3=[side*Math.sin(ls)*Math.sin(ph),-Math.cos(ph),Math.cos(ls)*Math.sin(ph)];
  const lateral:Vec3=[side*Math.cos(ls),0,-Math.sin(ls)];
  const vertical:Vec3=[side*Math.sin(ls)*Math.cos(ph),Math.sin(ph),Math.cos(ls)*Math.cos(ph)];
  const y=add(scale(lateral,Math.cos(bh)),scale(vertical,Math.sin(bh)));
  const normal=unit(cross(x,y));
  return {x,y,normal};
}
export function buildRibs(vertebrae:VertebraSpec[],demographics:RibDemographics):RibSpec[]{
  const ribs:RibSpec[]=[];
  for(let level=1;level<=12;level++){
    const v=vertebrae.find(v=>v.id==='T'+level);
    if(!v)throw new Error('No thoracic vertebral anchor');
    const targets=ribTargets(level,demographics);
    const curve=ribCurve(targets);
    for(const side of [-1,1] as const){
      const {x,y,normal}=ribBasis(targets,side),d=v.dimensions;
      // Rib head at a posterolateral body surface proxy. Costal facet landmarks
      // and intervertebral contact measured in same subject are not available.
      const origin:Vec3=add(v.center,[side*(d.EPWu+d.EPWl)*.22,0,-(d.EPDu+d.EPDl)*.20]);
      const centers=curve.local.map(([u,w])=>add(origin,add(scale(x,u),scale(y,w))));
      ribs.push({id:(side===1?'left':'right')+'.rib'+level,level,side,targets,centers,normal,...curve});
    }
  }
  return ribs;
}
/** Cross-sectional outer shape is an explicit rendering prior, independent of the fitted centerline.
 * The numeric corridor still needs the primary sectional spreadsheet; no cortical material model. */
export function ribSection(level:number,fraction:number):[number,number]{
  const heights=[6,6,6.6,7.2,7.5,8,8.3,7.8,7.6,6.7,5.3,4.3];
  const widths=[11,6.4,5.4,5.5,5.7,5.8,5.7,5.5,5.3,4.9,4.2,3.6];
  const t=clamp(fraction,0,1);
  const flare=1+.16*Math.exp(-Math.pow((t-.05)/.095,2));
  const distal=1-.27*Math.max(0,(t-.82)/.18);
  return [widths[level-1]*flare*distal,heights[level-1]*flare*distal];
}
export function ribMesh(b:RibSpec,sides=12){
  const points=b.centers,n=points.length,positions:number[]=[],indices:number[]=[];
  const distances=[0];for(let i=1;i<n;i++)distances.push(distances[i-1]+Math.hypot(...sub(points[i],points[i-1])));
  const total=distances[n-1];
  for(let i=0;i<n;i++){
    const tangent=unit(sub(points[Math.min(n-1,i+1)],points[Math.max(0,i-1)]));
    const lateral=unit(cross(b.normal,tangent));
    const [w,h]=ribSection(b.level,distances[i]/total);
    const vertical=unit(sub(b.normal,scale(tangent,dot(b.normal,tangent))));
    for(let j=0;j<sides;j++){
      const angle=2*Math.PI*j/sides;
      positions.push(...add(points[i],add(scale(lateral,w/2*Math.cos(angle)),scale(vertical,h/2*Math.sin(angle)))));
    }
  }
  const start=positions.length/3;positions.push(...points[0]);
  const end=positions.length/3;positions.push(...points[n-1]);
  for(let j=0;j<sides;j++){
    const k=(j+1)%sides;
    indices.push(start,k,j,end,(n-1)*sides+j,(n-1)*sides+k);
    for(let i=0;i<n-1;i++){const a=i*sides+j,c=i*sides+k,d=(i+1)*sides+j,e=(i+1)*sides+k;indices.push(a,c,d,c,e,d);}
  }
  return {positions:new Float32Array(positions),indices:new Uint32Array(indices),arcLengthMm:total};
}
