import { RIB_COEFS,RIB_EXPONENTS,RIB_NAMES } from './ribFit.ts';
import type { SexProfile, Vec3 } from './anatomy.ts';
import { vertebraField,vertebraLocal,type VertebraSpec } from './spine.ts';

export type RibTargets=Record<(typeof RIB_NAMES)[number],number>;
type Vec2=[number,number];
export interface RibDemographics {
  ageYears:number;weightKg:number;heightM:number;unclampedHeightM:number;sexFemale01:0|1;
}
export interface RibSpec {
  id:string;level:number;side:-1|1;targets:RibTargets;centers:Vec3[];
  local:Vec2[];peakIndex:number;proximalAngleUsed:number;normal:Vec3;
  proximalTangentLengthMm:number;distalTurnDeg:number;registrationOffsetMm:number;registrationAPMm:number;headSupportFieldMm:number;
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
    const pair:RibSpec[]=[];
    for(const side of [-1,1] as const){
      const {x,y,normal}=ribBasis(targets,side),d=v.dimensions;
      // Initial posterolateral head anchor; register the complete
      // emitted proximal rib against actual adjacent vertebral fields.
      const origin:Vec3=add(v.center,[side*(d.EPWu+d.EPWl)*.22,0,-(d.EPDu+d.EPDl)*.20]);
      const centers=curve.local.map(([u,w])=>add(origin,add(scale(x,u),scale(y,w))));
      pair.push({id:(side===1?'left':'right')+'.rib'+level,level,side,targets,centers,normal,...curve,registrationOffsetMm:0,registrationAPMm:0,headSupportFieldMm:0});
    }
    const adjacent=vertebrae.filter(b=>b.id.startsWith('T')&&Math.abs(Number(b.id.slice(1))-level)<=1);
    const offset=registerRibPair(pair,adjacent,v);
    for(const b of pair){b.registrationOffsetMm=offset.ml;b.registrationAPMm=offset.ap;b.headSupportFieldMm=offset.head;b.centers=b.centers.map(p=>add(p,[b.side*offset.ml,0,offset.ap]));ribs.push(b);}
  }
  return ribs;
}
// Intrinsic rib parameters are held fixed. This is a minimal rigid
// lateral registration against the actual posterior rib/head/neck
// surfaces, not an artificial scaling of the fitted logarithmic arc.
// A 1.2 mm field margin is a geometric construction clearance, not
// a measured costal cartilage/facet spacing.
const registrationCache=new Map<string,{ml:number;ap:number;head:number}>();
function registerRibPair(pair:RibSpec[],bones:VertebraSpec[],center:VertebraSpec){
  const localGeometry=pair.map(b=>[b.targets,b.normal,b.centers[0].map((v,i)=>v-center.center[i])]);
  const key=JSON.stringify([localGeometry,bones.map(b=>[b.id,b.dimensions,b.pitchRad,sub(b.center,center.center)])],(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v);
  const old=registrationCache.get(key);if(old!==undefined){registrationCache.delete(key);registrationCache.set(key,old);return old;}
  const fields=bones.map(b=>({b,f:vertebraField(b.dimensions,b.id),limit:Math.max(b.dimensions.TPW,b.dimensions.EPWu,b.dimensions.EPWl)/2+8}));
  const pts=pair.map(b=>{
    const mesh=ribMesh(b),out:Vec3[]=[];
    for(let i=0;i<mesh.positions.length;i+=3){
      const p=Array.from(mesh.positions.slice(i,i+3)) as Vec3;
      if(Math.abs(p[0])<Math.max(...fields.map(f=>f.limit))+4)out.push(p);
    }
    // The measured proximal tangent may be long; checking only its
    // terminal vertices missed reverse vertebral penetrations through
    // the side of a triangle. Test all nearby face centroids as well.
    const lim=Math.max(...fields.map(f=>f.limit))+4;
    for(let i=0;i<mesh.indices.length;i+=3){
      const v=Array.from(mesh.indices.slice(i,i+3),j=>Array.from(mesh.positions.slice(j*3,j*3+3)) as Vec3);
      const p=scale(v.reduce(add,[0,0,0]),1/3);if(Math.abs(p[0])<lim)out.push(p);
    }
    const head=[b.centers[0],...Array.from({length:12},(_,i)=>Array.from(mesh.positions.slice(3*i,3*i+3)) as Vec3)];
    return {side:b.side,pts:out,head};
  });
  const queries=pts.flatMap(row=>fields.map(({b,f,limit})=>{
    const list=row.pts.filter(p=>Math.abs(p[1]-b.center[1])<Math.max(b.dimensions.VBHa,b.dimensions.VBHp,b.dimensions.PDHl,b.dimensions.PDHr)+18)
      .map(p=>vertebraLocal(b,p));
    return {side:row.side,b,f,limit,list};
  }));
  const feasible=(s:number,ap:number)=>{
    for(const q of queries){
      const dy=-ap*Math.sin(q.b.pitchRad),dz=ap*Math.cos(q.b.pitchRad);
      for(const p of q.list){
        const x=p[0]+q.side*s;
        if(Math.abs(x)>q.limit)continue;
        if(q.f(x,p[1]+dy,p[2]+dz)<1.2)return false;
      }
    }
    return true;
  };
  const headGap=(s:number,ap:number)=>{
    const q=fields.find(q=>q.b.id===center.id)!;
    let min=Infinity;
    for(const row of pts)for(const p of row.head)
      min=Math.min(min,q.f(...vertebraLocal(q.b,add(p,[row.side*s,0,ap]))));
    return min;
  };
  // A single lateral translation can move the articular head far
  // from its own vertebral surface just to clear the transverse
  // process. Search a bounded common sagittal placement too and
  // choose the near-head solution with minimum rigid displacement.
  let best:{ml:number;ap:number;head:number}|undefined,score=Infinity;
  for(const ap of [0,3,6,9,12,-3,-6]){
    if(Math.abs(ap)>=score)continue; // Lower bound on the unchanged objective.
    let hi=0,lo=0;
    while(hi<18&&!feasible(hi,ap))hi+=2;
    if(hi>=18&&!feasible(hi,ap))continue;
    if(hi>0){lo=hi-2;for(let i=0;i<10;i++){const m=(lo+hi)/2;if(!feasible(m,ap))lo=m;else hi=m;}}
    const head=headGap(hi,ap),cost=Math.hypot(hi,ap)+8*Math.max(0,head-2.0);
    if(cost<score){score=cost;best={ml:hi,ap,head};}
  }
  if(!best)throw new Error('Rib registration outside bounded articular neighborhood');
  registrationCache.set(key,best);if(registrationCache.size>512)registrationCache.delete(registrationCache.keys().next().value!);
  return best;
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
  // Resample the already solved intrinsic curve along long straight
  // sections. This never changes its endpoint or centerline geometry;
  // it allows true cross-sectional variation and robust contact samples.
  const points:Vec3[]=[b.centers[0]];
  for(let i=1;i<b.centers.length;i++){
    const a=b.centers[i-1],v=sub(b.centers[i],a),n=Math.max(1,Math.ceil(Math.hypot(...v)/3));
    for(let j=1;j<=n;j++)points.push(add(a,scale(v,j/n)));
  }
  const n=points.length,positions:number[]=[],indices:number[]=[];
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
