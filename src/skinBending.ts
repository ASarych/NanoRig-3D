// Conservative curvature-constrained physical outer envelope. The
// underlying skeleton, visceral occupancy and tissue meshes are never
// moved by this operation; adipose/skin can bridge local protrusions
// by solving measured physical lower support and normal thickness before mesh extraction.
import type {SkinMembraneFrame} from './absoluteSkinMembrane.ts';
import type {Vec3} from './anatomy.ts';
import {difference,dot,move} from './postcranial.ts';
import {SKIN_CURVATURE} from './skinBendingFit.ts';
import {FEMALE_LEG_REFERENCE} from './femaleLegFit.ts';
export type BendingRegion=keyof typeof SKIN_CURVATURE.angular|'femaleLeg';
interface Constraint {indices:[number,number,number];weights:[number,number];origin:number;min:number;max:number;}
export interface BendingReceipt {maxAddedMm:number;meanAddedMm:number;maxRemovedMm?:number;meanSignedChangeMm?:number;projectedConstraints:number;remainingViolationMm:number;iterations:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const norm=(x:Vec3)=>Math.hypot(...x);
/** A unilateral projection of curvature in physical coordinates.
 * The second-difference baseline is the independently solved exterior
 * target, preserving real source concavities and landmark features.
 * K99/01 are geometric priors, not tissue-material parameters. */
export function projectSkinBending(values:number[][],reference:number[][],upper:number[][],frames:SkinMembraneFrame[],region:BendingRegion,physicalLower?:number[][],fast=false):BendingReceipt {
 const m=values.length,N=values[0].length,prior=region==='femaleLeg'?FEMALE_LEG_REFERENCE.curvature.angular:SKIN_CURVATURE.angular[region],axial=region==='femaleLeg'?FEMALE_LEG_REFERENCE.curvature.axial:SKIN_CURVATURE.femaleAxial,
  dir=frames.flatMap(f=>Array.from({length:N},(_,j)=>move(move([0,0,0],f.u,Math.cos(2*Math.PI*j/N)),f.v,Math.sin(2*Math.PI*j/N))));
 const original=values.flat(),ref=reference.flat(),hi=upper.flat(),floorArray=physicalLower?.flat()??original,
  floorValues=floorArray.map((v,k)=>Math.max(.2,v)),x=original.map((v,k)=>clamp(v,floorValues[k],Math.max(floorValues[k],hi[k]))),
  fidelity=original.slice(),cs:Constraint[]=[];
 const at=(i:number,j:number)=>i*N+(j+N)%N,P=(v:number[],k:number)=>move(frames[Math.floor(k/N)].p,dir[k],v[k]);
 function add(i:number,j:number,a:number,b:number,prevDist:number,nextDist:number,kind:'angular'|'axial'){
  const k=at(i,j),wa=nextDist/(prevDist+nextDist),wb=1-wa,normal=dir[k],center=frames[i].p;
  const c0=frames[Math.floor(a/N)].p,c1=frames[Math.floor(b/N)].p,w0=wa*dot(dir[a],normal),w1=wb*dot(dir[b],normal),
    origin=wa*dot(difference(c0,center),normal)+wb*dot(difference(c1,center),normal);
  if(w0<.05||w1<.05)return; // singular frame transition, not an obstacle
  const source=ref[k]-w0*ref[a]-w1*ref[b]-origin,radius=Math.max(8,Math.sqrt(Math.max(1,reference[i][0]*reference[i][N/4|0]))),
    model=kind==='angular'?prior:axial,scale=prevDist*nextDist/radius;
  // Preserve more extreme real source reference curvature (e.g. gluteal
  // cleft, axillary fold); only outlying unsupported sharpness is bounded.
  const max=Math.max(source,model.positive99*scale)+.15,min=Math.min(source,model.negative01*scale)-.15;
  cs.push({indices:[k,a,b],weights:[w0,w1],origin,min,max});
 }
 for(let i=0;i<m;i++)for(let j=0;j<N;j++){
  const k=at(i,j),p=at(i,j-1),n=at(i,j+1),a=P(ref,k),b=P(ref,p),c=P(ref,n);
  add(i,j,p,n,Math.max(1,norm(difference(a,b))),Math.max(1,norm(difference(a,c))),'angular');
  if(i>0&&i<m-1){const p=at(i-1,j),n=at(i+1,j),h=Math.abs(dot(difference(frames[i].p,frames[i-1].p),frames[i].axis)),g=Math.abs(dot(difference(frames[i+1].p,frames[i].p),frames[i].axis));
   // Physical axial station span, not the length of a sharp source kink.
   add(i,j,p,n,Math.max(1,h),Math.max(1,g),'axial');}
 }
 // Convex squared-hinge bending energy with a fidelity term. A
 // raise-only greedy alternate projection can amplify neighboring
 // corrections indefinitely when upper constraints conflict. Solve
 // the bounded quadratic piecewise energy by coordinate minimization
 // instead; previously generated skin may relax inward only down to the
 // actual measured support/normal-layer minimum. The old raise-only
 // API remains for sections that have no independent physical floor.
 const link:{c:Constraint;coef:number}[][]=x.map(()=>[]);
 for(const c of cs){const [k,a,b]=c.indices,[u,v]=c.weights;link[k].push({c,coef:1});link[a].push({c,coef:-u});link[b].push({c,coef:-v});}
 let iterations=0,projectedConstraints=0;
 const value=(c:Constraint)=>{const [k,a,b]=c.indices,[u,v]=c.weights;return x[k]-u*x[a]-v*x[b]-c.origin;};
 // Pure numerical penalty weight; not a material stiffness. Finite
 // soft violation is reported if anatomical upper/lower bounds prevent
 // reaching a source curvature shape constraint exactly.
 const penalty=36,valuesScratch=fast?new Float64Array(Math.max(0,...link.map(row=>row.length))):undefined;
 for(let pass=0;pass<100;pass++){
  let change=0;iterations=pass+1;
  for(let h=0;h<x.length;h++){
   const k=pass%2?h:x.length-1-h,old=x[k],floor=floorValues[k],cap=Math.max(floor,hi[k]),row=link[k];
   if(cap-floor<1e-5)continue;
   const terms=valuesScratch?undefined:row.map(({c,coef})=>({c,coef,q:value(c)}));
   if(valuesScratch)for(let i=0;i<row.length;i++)valuesScratch[i]=value(row[i].c);
   const derivative=(v:number)=>{let g=v-fidelity[k];
    if(valuesScratch)for(let i=0;i<row.length;i++){const t=row[i],q=valuesScratch[i]+t.coef*(v-old),d=q>t.c.max?q-t.c.max:q<t.c.min?q-t.c.min:0;g+=penalty*t.coef*d;}
    else for(const t of terms!){const q=t.q+t.coef*(v-old),d=q>t.c.max?q-t.c.max:q<t.c.min?q-t.c.min:0;g+=penalty*t.coef*d;}return g;};
   if(Math.abs(derivative(old))<1e-5)continue;
   let v=floor;
   if(derivative(floor)<-1e-6){
    let lo=floor,upper=Math.min(cap,Math.max(floor+1,old+1));
    while(upper<cap&&derivative(upper)<0)upper=Math.min(cap,floor+2*(upper-floor));
    if(derivative(upper)<=0)v=upper;
    else {for(let it=0;it<13;it++){const m=(lo+upper)/2;if(derivative(m)<0)lo=m;else upper=m;}v=(lo+upper)/2;}
   }
   x[k]=v;const d=Math.abs(v-old);if(d>.001){change=Math.max(change,d);projectedConstraints++;}
  }
  if(change<.006)break;
 }
 let maxAdded=0,maxRemoved=0,sum=0,added=0;for(let k=0;k<x.length;k++){const v=x[k]-original[k];maxAdded=Math.max(maxAdded,v);maxRemoved=Math.max(maxRemoved,-v);sum+=v;added+=Math.max(0,v);values[Math.floor(k/N)][k%N]=x[k];}
 const remaining=cs.reduce((n,c)=>Math.max(n,value(c)-c.max,c.min-value(c)),0);
 return {maxAddedMm:maxAdded,meanAddedMm:added/x.length,maxRemovedMm:maxRemoved,meanSignedChangeMm:sum/x.length,projectedConstraints,remainingViolationMm:remaining,iterations};
}
