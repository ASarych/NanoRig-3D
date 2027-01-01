// Direct physical exterior circumference constraints. These are
// independent targets, not transformations of skeletal dimensions.
import type {AnatomyRig} from './anatomy.ts';
import type {RingConstraint,SurfaceRingResult} from './skinSurfaceFit.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {solveAbsoluteSkinMembrane,type SkinMembraneFrame} from './absoluteSkinMembrane.ts';
export interface DirectGirthWitness {tag:string;targetMm:number;actualRegionalTapeMm:number;ringLowerBoundTapeMm:number;residualMm:number;yMm:number;globalActualTapeMm?:number;globalYmm?:number;}
type Pt=[number,number];
export function convexTape(radii:readonly number[]){
 const n=radii.length,points=radii.map((r,i)=>[r*Math.cos(2*Math.PI*i/n),r*Math.sin(2*Math.PI*i/n)] as Pt).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a:Pt,b:Pt,c:Pt)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),lo:Pt[]=[],hi:Pt[]=[];
 for(const p of points){while(lo.length>1&&cross(lo.at(-2)!,lo.at(-1)!,p)<=0)lo.pop();lo.push(p);}
 for(let i=points.length-1;i>=0;i--){const p=points[i];while(hi.length>1&&cross(hi.at(-2)!,hi.at(-1)!,p)<=0)hi.pop();hi.push(p);}
 const q=lo.slice(0,-1).concat(hi.slice(0,-1));return q.reduce((s,p,i)=>s+Math.hypot(p[0]-q[(i+1)%q.length][0],p[1]-q[(i+1)%q.length][1]),0);
}
export function directGirthTargets(r:AnatomyRig):Record<string,number>{
 // Optional properties allow this separate module to be used with
 // earlier saved rigs; the new typed rig always defines them.
 const p=r.params as typeof r.params&{chestCircumferenceMm?:number;waistCircumferenceMm?:number;hipCircumferenceMm?:number;};
 return {chestcircumference:p.chestCircumferenceMm??0,waistcircumference:p.waistCircumferenceMm??0,buttockcircumference:p.hipCircumferenceMm??0};
}
export function fitDirectGirths(r:AnatomyRig,constraints:RingConstraint[],frames:SkinMembraneFrame[],tags:(string|undefined)[],initial:SurfaceRingResult[],fast=false){
 const tapeCache=fast?new WeakMap<readonly number[],number>():undefined,tape=(a:readonly number[])=>{
  const cached=tapeCache?.get(a);if(cached!==undefined)return cached;const v=convexTape(a);tapeCache?.set(a,v);return v;
 };
 const targets=directGirthTargets(r),active=tags.flatMap((tag,i)=>tag&&targets[tag]>0?[{tag,i,target:targets[tag]}]:[]);
 if(!active.length)return {solved:initial,witness:[] as DirectGirthWitness[]};
 let solved=initial;
 const crest=r.bodyInverse?superiorIliacCrestY(r):(r.body.left.iliacCrest[1]+r.body.right.iliacCrest[1])/2;
 const globalWaist=frames.flatMap((f,i)=>f.p[1]>=crest+5&&f.p[1]<=r.body.thoraxLow[1]-15?[i]:[]);
 const range=active.map(a=>a.tag==='waistcircumference'?(r.bodyInverse?globalWaist.filter(i=>Math.abs(frames[i].p[1]-frames[a.i].p[1])<=r.bodyInverse!.surfaceProtocol.cvRMSE.naturalHeightAboveOmphalionMm):globalWaist):a.tag==='buttockcircumference'?frames.flatMap((f,i)=>f.p[1]>=frames[0].p[1]&&f.p[1]<=crest+5?[i]:[]):[a.i]);
 const select=(x:SurfaceRingResult[],k:number)=>{const a=active[k],idx=range[k];if(!idx.length)return a.i;
  return idx.reduce((best,i)=>{const p=tape(x[i].skin),q=tape(x[best].skin);return (a.tag==='waistcircumference'?p<q:p>q)?i:best;},a.i);};
 // Retain each independently accepted correction and use measured
 // natural waist minimum / hip maximum, rather than a convenient tag.
 const error=(x:SurfaceRingResult[],k:number)=>active[k].target-tape(x[select(x,k)].skin);
 const loss=(x:SurfaceRingResult[])=>active.reduce((n,_,k)=>n+Math.abs(error(x,k)),0);
 for(let pass=0;pass<3;pass++){
  let improved=false;
  for(let k=0;k<active.length;k++){
   const a=active[k],i=select(solved,k),y=frames[i].p[1],neighbor=active.filter(q=>q!==a).map(q=>Math.abs(frames[q.i].p[1]-y)),
    radius=Math.min(95,Math.max(45,neighbor.length?Math.min(...neighbor)*.72:75)),floor=tape(constraints[i].lower),
    desired=Math.max(a.target,floor),delta=Math.max(-15,Math.min(15,(desired-tape(solved[i].skin))/(2*Math.PI)*.85));
   if(Math.abs(delta)<.10)continue;
   const before=loss(solved),backup=constraints.map(q=>q.target.slice());
   for(let j=0;j<frames.length;j++){
    const z=Math.abs(frames[j].p[1]-y)/radius,w=z<1?(1-z*z)**2:0;if(w===0)continue;
    for(let h=0;h<constraints[j].target.length;h++)constraints[j].target[h]=Math.max(1,constraints[j].target[h]+delta*w);
   }
   const candidate=solveAbsoluteSkinMembrane(constraints,frames,solved,{direct:true,fast});
   if(loss(candidate)>=before-.15){for(let j=0;j<constraints.length;j++)constraints[j].target=backup[j];continue;}
   solved=candidate;improved=true;
  }
  if(!improved||loss(solved)<3)break;
 }
 const witness=active.map((a,k)=>{const i=select(solved,k),actual=tape(solved[i].skin);return {tag:a.tag,targetMm:a.target,actualRegionalTapeMm:actual,
  ringLowerBoundTapeMm:tape(constraints[i].lower),residualMm:actual-a.target,yMm:frames[i].p[1],...(a.tag==='waistcircumference'?(()=>{const j=globalWaist.reduce((best,j)=>tape(solved[j].skin)<tape(solved[best].skin)?j:best,i);return {globalActualTapeMm:tape(solved[j].skin),globalYmm:frames[j].p[1]};})():{})};});
 return {solved,witness};
}
