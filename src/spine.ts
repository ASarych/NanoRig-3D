import { SPINE_A, SPINE_DELTA, SPINE_LEVELS } from './spineFit.ts';
import type { AnatomyRig, AnatomyVolume, GridSpec, TissueLayer, Vec3,SexProfile } from './anatomy.ts';

type Dim = keyof typeof SPINE_A;
export type VertebralLevel=(typeof SPINE_LEVELS)[number];
export type VertebralDimensions=Record<Dim,number>;
export interface VertebraSpec {
  id:VertebralLevel; dimensions:VertebralDimensions; center:Vec3;
  discBelowMm:number;pitchRad:number;
  discRegistration?:{below:Vec3;normal:Vec3;ap:Vec3;target:[number,number,number];chord:number};
}
const mean=(a:number,b:number)=>(a+b)/2;
const keys=Object.keys(SPINE_A) as Dim[];
/** Interpolation between two published cohort means, NOT individual covariance or ancestry prediction. */
export function spineTargets(q:number):Record<VertebralLevel,VertebralDimensions>{
  if(!Number.isFinite(q)||Math.abs(q)>1)throw new Error('Invalid spinal reference blend');
  return Object.fromEntries(SPINE_LEVELS.map((id,i)=>{
    const d=Object.fromEntries(keys.map(k=>{
      const a=SPINE_A[k][i];
      // Anterior height has no reported comparison: keep the observed wedge ratio.
      const pk=k==='VBHa'?'VBHp':k;
      const b=a/(1+SPINE_DELTA[pk][i]/100);
      return [k,a+(b-a)*(q+1)/2];
    })) as VertebralDimensions;
    return [id,d];
  })) as Record<VertebralLevel,VertebralDimensions>;
}
export const bodyHeight=(d:VertebralDimensions)=>mean(d.VBHa,d.VBHp);
// Relative thoracic disc height index from Kunkel et al. 2011, Table 3.
const thoracicRatios=[.32,.30,.22,.20,.19,.21,.24,.23,.29,.25,.33,.26];
// CT middle disc heights from 700 young adults (PMC11700277).
const lumbarGaps=[6.61,7.90,8.83,9.31,8.14];
export function gapBelow(id:VertebralLevel,d:VertebralDimensions):number{
  if(id==='C7')return thoracicRatios[0]*bodyHeight(d);
  if(id.startsWith('C'))return 4.94; // measured mean CT disc height C2-7 (PMC5334029)
  if(id==='T12')return 8.04; // mean CT T12/L1 (PMC11323600)
  if(id.startsWith('T'))return thoracicRatios[Number(id.slice(1))]*bodyHeight(d);
  return lumbarGaps[Number(id.slice(1))-1];
}
/** 700 pathology-free young adult CTs (PMC11700277) Table 4:
 * adjusted sex-specific anterior, middle, posterior disc spaces, mm.
 * The midpoint and edge contrast define a disc wedge, not a fitted
 * individual standing posture. */
export function lumbarDiscTargets(sex:SexProfile,id:number):[number,number,number]{
  return (sex==='male'?[[6.48,6.86,3.25],[7.23,8.19,4.21],[8.32,9.13,4.88],[9.82,9.62,5.04],[11.14,8.21,3.83]]:
    [[4.89,6.36,2.98],[5.83,7.61,3.82],[7.12,8.53,4.44],[8.69,8.99,4.73],[10.38,8.07,3.77]])[id-1] as [number,number,number];
}
/** Machino 2022, 627 recumbent neutral radiographs, Tables 4/5.
 * Three thoracolumbar disc edge/center dimensions bridge the lumbar
 * wedge chain without an abrupt horizontal T12 endplate. */
export function thoracolumbarDiscTargets(sex:SexProfile,id:number):[number,number,number]{
  return (sex==='male'?[[6.6,6.9,4.5],[7.5,7.5,5.0],[8.8,8.3,4.9]]:
    [[5.8,6.1,4.5],[6.4,6.8,4.9],[7.2,7.4,4.9]])[id-10] as [number,number,number];
}
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
const unit=(a:Vec3)=>scale(a,1/Math.hypot(...a));
const up=(a:Vec3):Vec3=>[0,a[2],-a[1]];
const pitch=(p:Vec3,a:number):Vec3=>[p[0],p[1]*Math.cos(a)+p[2]*Math.sin(a),-p[1]*Math.sin(a)+p[2]*Math.cos(a)];
export function vertebraWorld(b:VertebraSpec,p:Vec3):Vec3{return add(b.center,pitch(p,b.pitchRad));}
export function vertebraLocal(b:VertebraSpec,p:Vec3):Vec3{return pitch(sub(p,b.center),-b.pitchRad);}
export function vertebralEndplates(b:VertebraSpec){
  const d=b.dimensions,h=bodyHeight(d),depth=mean(d.EPDu,d.EPDl),slope=(d.VBHa-d.VBHp)/(2*depth);
  const lowerAP=pitch(unit([0,-slope,1]),b.pitchRad),upperAP=pitch(unit([0,slope,1]),b.pitchRad);
  return {lower:vertebraWorld(b,[0,-h/2,0]),upper:vertebraWorld(b,[0,h/2,0]),lowerAP,upperAP,lowerNormal:up(lowerAP),upperNormal:up(upperAP)};
}
/** Build independent measured lumbar wedges from the actual oriented
 * superior S1 body, not vertical body-center offsets. Upper spine keeps
 * its earlier local AP curve as a translated frame after L1. */
export function vertebralChain(q:number,sacralSuperior:Vec3,sex:SexProfile='male',s1Anterior?:Vec3,s1Posterior?:Vec3,axialScale=1):VertebraSpec[]{
  const targets=spineTargets(q),out:VertebraSpec[]=[];
  if(!(axialScale>.7&&axialScale<1.3))throw new Error('Invalid anthropometric spine axial scale');
  for(const d of Object.values(targets))for(const k of ['VBHa','VBHp','PDHl','PDHr'] as const)d[k]*=axialScale;
  let y=sacralSuperior[1];
  const gap=(id:VertebralLevel,d:VertebralDimensions)=>id.startsWith('L')?lumbarDiscTargets(sex,Number(id.slice(1)))[1]*axialScale:id.startsWith('T')&&Number(id.slice(1))>=10?thoracolumbarDiscTargets(sex,Number(id.slice(1)))[1]*axialScale:gapBelow(id,d);
  const total=SPINE_LEVELS.reduce((s,id)=>s+bodyHeight(targets[id])+gap(id,targets[id]),0);
  const anchors=[[0,sacralSuperior[2]],[.28,8],[.58,-25],[.82,-18],[1,0]];
  const zAt=(t:number)=>{
    for(let i=1;i<anchors.length;i++)if(t<=anchors[i][0]){
      const a=anchors[i-1],b=anchors[i];return a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0]);
    }
    return anchors[anchors.length-1][1];
  };
  for(const id of [...SPINE_LEVELS].reverse()){
    const dimensions=targets[id],discBelowMm=gap(id,dimensions),h=bodyHeight(dimensions);
    y+=discBelowMm+h/2;
    const t=(y-sacralSuperior[1])/total;
    out.push({id,dimensions,discBelowMm,center:[sacralSuperior[0],y,zAt(t)],pitchRad:0});
    y+=h/2;
  }
  if(!s1Anterior||!s1Posterior)return out;
  let below=sacralSuperior,ap=unit(sub(s1Anterior,s1Posterior)),prevDepth=Math.hypot(...sub(s1Anterior,s1Posterior));
  for(let k=0;k<8;k++){
    const b=out[k],d=b.dimensions,h=bodyHeight(d),dep=mean(d.EPDu,d.EPDl),level=Number(b.id.slice(1)),target=(b.id.startsWith('L')?lumbarDiscTargets(sex,level):thoracolumbarDiscTargets(sex,level)).map(x=>x*axialScale) as [number,number,number];
    const chord=mean(prevDepth,d.EPDl),wedge=Math.atan2(target[0]-target[2],chord),normal=up(ap);
    const upperAP=add(scale(ap,Math.cos(wedge)),scale(normal,Math.sin(wedge)));
    const localInferiorSlope=-(d.VBHa-d.VBHp)/(2*dep);
    b.pitchRad=Math.atan2(upperAP[1],upperAP[2])-Math.atan(localInferiorSlope);
    const bottom=add(below,scale(normal,target[1]));
    b.center=add(bottom,pitch([0,h/2,0],b.pitchRad));
    b.discRegistration={below,normal,ap,target,chord};
    const p=vertebralEndplates(b);below=p.upper;ap=p.upperAP;prevDepth=d.EPDu;
  }
  // T10 is the last level with sex-specific measured disc wedge in
  // the selected data. Transition the posture (not bone dimensions)
  // gradually back to the existing thoracic reference. Preserve each
  // measured middle disc separation along the preceding endplate normal.
  // This gradual pitch is an explicit neutral-pose prior.
  const t10Pitch=out[7].pitchRad;
  for(let k=8;k<=11;k++){
    const b=out[k],old=b.center;
    b.pitchRad=t10Pitch*(11-k)/4;
    b.center=add(add(below,scale(up(ap),b.discBelowMm)),pitch([0,bodyHeight(b.dimensions)/2,0],b.pitchRad));
    const plates=vertebralEndplates(b);below=plates.upper;ap=plates.upperAP;
    if(k===11){
      const delta=sub(b.center,old);
      for(let j=k+1;j<out.length;j++)out[j].center=add(out[j].center,delta);
    }
  }
  return out;
}
type Field=(x:number,y:number,z:number)=>number;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
function ellipticLink(a:Vec3,b:Vec3,rx:number,ry:number,tip=1):Field{
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
  return (x,y,z)=>{
    const ax=x-a[0],ay=y-a[1],az=z-a[2],
      t=clamp((ax*dx+ay*dy+az*dz)/(len*len),0,1);
    const h=ax-t*dx,v=ay-t*dy,p=az-t*dz,r=1+(tip-1)*t;
    return (Math.hypot(h/(rx*r),v/(ry*r),p/(rx*r))-1)*Math.min(rx,ry)*r;
  };
}
function union(a:number,b:number,k=.35){
  const x=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-x*x*k/4;
}
/** Construct one bone from a wedge-ended body, pedicles, laminae, and posterior processes.
 * Exact named dimension targets drive fields, while unspecified facet/process surface radii are priors.
 * A persistent canal cut guarantees the central lumen is never replaced by a solid capsule. */
export function vertebraField(d:VertebralDimensions,id:VertebralLevel):Field{
  const depth=mean(d.EPDu,d.EPDl),h=bodyHeight(d),canalZ=-depth/2-d.SCD/2;
  const body:Field=(x,y,z)=>{
    const wedge=h/2+(d.VBHa-d.VBHp)*clamp(z/depth,-.5,.5)/2;
    const t=clamp(y/(2*wedge)+.5,0,1);
    const w=d.EPWl+(d.EPWu-d.EPWl)*t,dep=d.EPDl+(d.EPDu-d.EPDl)*t;
    return Math.max((Math.hypot(x/(w/2),z/(dep/2))-1)*Math.min(w,dep)/2,Math.abs(y)-wedge);
  };
  const parts:Field[]=[body];
  const back=canalZ-d.SCD/2,half=d.SCW/2;
  for(const side of [-1,1]){
    const pw=side===1?d.PDWl:d.PDWr,ph=side===1?d.PDHl:d.PDHr;
    const x=half+pw*.48;
    const start:Vec3=[side*Math.min(x,mean(d.EPWu,d.EPWl)*.36),0,-depth*.28];
    const p:Vec3=[side*x,0,canalZ],q:Vec3=[side*x*.78,0,back-pw*.32];
    const hub:Vec3=[0,0,back-pw*.65];
    parts.push(ellipticLink(start,p,pw/2,ph/2),ellipticLink(p,q,pw/2,ph/2,.9),
      ellipticLink(q,hub,pw*.54,ph*.44,.9));
    const tip:Vec3=[side*(d.TPW/2-pw*.23),-ph*.12,canalZ-pw*.28];
    parts.push(ellipticLink(p,tip,pw*.44,ph*.33,.55));
    // Simplified separate superior/inferior articular process lobes fused to arch.
    parts.push(ellipticLink(q,[q[0],ph*.60,q[2]],pw*.48,ph*.25,.8),
      ellipticLink(q,[q[0],-ph*.55,q[2]],pw*.45,ph*.25,.8));
  }
  const pw=mean(d.PDWl,d.PDWr),ph=mean(d.PDHl,d.PDHr);
  const minPosteriorWall=2; // explicit geometric minimum, not an observed cortical thickness
  const backLimit=Math.min(depth/2-d.SPL,back-minPosteriorWall);
  const tipZ=backLimit+pw*.25;
  // Thoracic spines slant caudally; actual angle not calibrated in the selected table.
  const tipY=id.startsWith('T')?-h*.40:-h*.08;
  parts.push(ellipticLink([0,0,back-pw*.42],[0,tipY,Math.min(tipZ,back-pw*.65)],pw*.54,ph*.40,.48));
  return (x,y,z)=>{
    let value=Infinity;
    for(const f of parts)value=union(value,f(x,y,z));
    const lumen=(Math.hypot(x/half,(z-canalZ)/(d.SCD/2))-1)*Math.min(half,d.SCD/2);
    return Math.max(value,-lumen,backLimit-z);
  };
}
/** Separate actual reciprocal superior facet surface in the lower
 * vertebra. Thoracic values are asymptomatic level means (Tiwari
 * 2020, Table 5); lumbar values are the asymptomatic 3-D CT cohort.
 * The local field margin is not a Euclidean distance measurement. */
export function vertebralFacetGap(lower:VertebralLevel){
  const t=[1.183,1.265,1.187,1.011,1.239,1.364,1.404,1.411,1.398,1.470,1.306];
  if(lower.startsWith('T'))return Number(lower.slice(1))>1?t[Number(lower.slice(1))-2]:undefined;
  if(lower.startsWith('L'))return [1.311,1.58,1.84,1.88,1.95][Number(lower.slice(1))-1];
  return undefined;
}
export function sampleVertebra(rig:AnatomyRig,b:VertebraSpec,step=1.4):{volume:AnatomyVolume;evaluate:Field}{
  const d=b.dimensions,depth=mean(d.EPDu,d.EPDl);
  const base=vertebraField(d,b.id),gap=vertebralFacetGap(b.id),idx=rig.vertebrae.findIndex(v=>v.id===b.id),upper=rig.vertebrae[idx+1];
  const upperField=upper&&gap!==undefined?vertebraField(upper.dimensions,upper.id):undefined;
  const evaluate:Field=(x,y,z)=>{
    const f=base(x,y,z),window=Math.min(-depth*.5-z,y+2,Math.abs(x)-d.SCW*.20);
    if(!upperField||gap===undefined||window<=0||f>3)return f;
    const q=vertebraLocal(upper,vertebraWorld(b,[x,y,z]));
    return Math.max(f,Math.min(window,gap-upperField(...q)));
  };
  const maxX=Math.ceil((Math.max(d.TPW,d.EPWu,d.EPWl)/2+5)/step)*step;
  const maxY=Math.ceil((Math.max(d.VBHa,d.VBHp,d.PDHl,d.PDHr)+5)/step)*step;
  const minZ=Math.floor(-Math.max(d.SPL-depth/2,depth/2+d.SCD+Math.max(d.PDWl,d.PDWr)*2)-5);
  const maxZ=Math.ceil((Math.max(d.EPDu,d.EPDl)/2+5)/step)*step;
  const grid:GridSpec={minX:-maxX,maxX,minY:-maxY,maxY,minZ:Math.floor(minZ/step)*step,maxZ,step};
  const nx=Math.round((grid.maxX-grid.minX)/step)+1,ny=Math.round((grid.maxY-grid.minY)/step)+1,nz=Math.round((grid.maxZ-grid.minZ)/step)+1;
  const field=new Float32Array(nx*ny*nz);let n=0;
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)
    field[n++]=evaluate(grid.minX+x*step,grid.minY+y*step,grid.minZ+z*step);
  return {volume:{rig,grid,nx,ny,nz,fields:{bone:field} as Record<TissueLayer,Float32Array>},evaluate};
}
