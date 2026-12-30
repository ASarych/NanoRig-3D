// Absolute-rest-coordinate skin membrane. The solved skin is not a
// uniform offset of muscle surfaces and does not inherit radial station
// discontinuities. Source layer thickness, actual obstacles and local
// exterior reference remain separate constraints.
import type {Vec3} from './anatomy.ts';
import type {RingConstraint,SurfaceRingResult} from './skinSurfaceFit.ts';
import {difference,dot,cross,move} from './postcranial.ts';
import {projectSkinBending,type BendingReceipt} from './skinBending.ts';
import {solvePosteriorSkinBand,type PosteriorBandReceipt} from './posteriorSkinBand.ts';
export interface SkinMembraneFrame {p:Vec3;u:Vec3;v:Vec3;axis:Vec3;}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const norm=(x:Vec3)=>Math.hypot(...x);
const add=(a:Vec3,b:Vec3)=>move(a,b,1);
const mul=(a:Vec3,t:number)=>move([0,0,0],a,t);
export function solveAbsoluteSkinMembrane(constraints:RingConstraint[],frames:SkinMembraneFrame[],initial:SurfaceRingResult[],options:{direct?:boolean}={}):SurfaceRingResult[]{
 const count=frames.length,N=constraints[0].target.length;if(count<3)return initial;
 const radial=frames.map(f=>Array.from({length:N},(_,j)=>{const a=2*Math.PI*j/N;return add(mul(f.u,Math.cos(a)),mul(f.v,Math.sin(a)));}));
 const feat=constraints.map(q=>q.anatomicalFeature??Array(N).fill(0)),
  target=constraints.map((q,i)=>q.target.map((r,j)=>r-feat[i][j])),
  lo=constraints.map((q,i)=>q.lower.map((v,j)=>Math.max(.2,v-feat[i][j]))),
  hi=constraints.map((q,i)=>q.lower.map((v,j)=>Math.max(v,q.upper?.[j]??Infinity)-feat[i][j])),
  radii=initial.map((q,i)=>q.skin.map((r,j)=>clamp(r-feat[i][j],lo[i][j],hi[i][j])));
 const at=(values:number[][],i:number,j:number)=>move(frames[i].p,radial[i][j],values[i][j]);
 const spacing=(a:number,b:number)=>{const d=difference(frames[a].p,frames[b].p);return Math.max(.5,(Math.abs(dot(d,frames[a].axis))+Math.abs(dot(d,frames[b].axis)))/2);};
 // A numerical physical length-scale from current radius and independent
 // tissue depths. This is NOT an inferred Young's modulus. It keeps
 // smoothing approximately independent of arbitrary ring density.
 const relax=(passes:number)=>{for(let pass=0;pass<passes;pass++){
  let delta=0;
  for(const parity of [pass%2,1-pass%2])for(let i=1;i<count-1;i++){
   if(i%2!==parity)continue;
   const a=spacing(i,i-1),b=spacing(i+1,i),t=a/(a+b),f=frames[i],q=constraints[i];
   for(let j=0;j<N;j++){
    const d=radial[i][j],prev=at(radii,i-1,j),next=at(radii,i+1,j),
     world=add(mul(prev,1-t),mul(next,t)),axial=dot(difference(world,f.p),d),
     around=(radii[i][(j+N-1)%N]+radii[i][(j+1)%N])/2,
     L=clamp(Math.sqrt(Math.max(1,target[i][j])*(q.nominalSAT[j]+q.skinNormal[j])),12,62)*(q.tensionScale??1),
     axialWeight=clamp((L/Math.sqrt(a*b))**2,.7,32),
     angularStep=Math.max(2,2*Math.PI*target[i][j]/N),
     angularWeight=.16*clamp((L/angularStep)**2,.4,18)*(q.angularTension?.[j]??1),
     old=radii[i][j],want=(target[i][j]+axialWeight*axial+angularWeight*around)/(1+axialWeight+angularWeight),
     value=clamp(lerp(old,want,.65),lo[i][j],hi[i][j]);
    radii[i][j]=value;delta=Math.max(delta,Math.abs(old-value));
   }
  }
  if(delta<.002)break;
 }};
 // Compute an independent physically smooth reference before spreading
 // the *positive* local tissue residual. Bounds remain authoritative.
 const originalLower=lo.map(q=>q.slice()),originalUpper=hi.map(q=>q.slice());
 for(let i=0;i<count;i++)for(let j=0;j<N;j++){lo[i][j]=.2;hi[i][j]=originalUpper[i][j];radii[i][j]=clamp(target[i][j],.2,hi[i][j]);}
 relax(95);
 const reference=radii.map(q=>q.slice());
 for(let i=0;i<count;i++)for(let j=0;j<N;j++){lo[i][j]=originalLower[i][j];hi[i][j]=originalUpper[i][j];}
 const spreadSupport=()=>{
  if(options.direct){
   // A strongly undersized requested circumference must not create
   // a larger membrane merely by enlarging residuals relative to an
   // impossible source reference. In direct mode propagate the real
   // Cartesian lower support itself, with source intended slopes.
   const support=lo.map(q=>q.slice());
   const apply=(i:number,j:number,k:number)=>{
    const length=spacing(i,k),d=radial[i][j],project=(values:number[][])=>dot(difference(at(values,k,j),frames[i].p),d),
     sourceSlope=Math.abs(project(reference)-reference[i][j])/length,
     slope=Math.max(constraints[i].slopeLimit??.27,constraints[k].slopeLimit??.27,sourceSlope+.10);
    lo[i][j]=Math.max(lo[i][j],Math.min(hi[i][j],project(support)-slope*length));
   };
   // Only adjacent measured physical support can become a hard bound.
   // A distant rigid rib or iliac crest must not propagate as a chain
   // of artificial hard obstacles through a freely curving abdomen.
   // Longer distance transitions arise from the membrane energy below.
   for(let j=0;j<N;j++){
    for(let i=1;i<count;i++)apply(i,j,i-1);
    for(let i=count-2;i>=0;i--)apply(i,j,i+1);
   }
   for(let i=0;i<count;i++)for(let j=0;j<N;j++)radii[i][j]=clamp(radii[i][j],lo[i][j],hi[i][j]);
   return;
  }
  const residual=lo.map((q,i)=>q.map((x,j)=>Math.max(0,x-reference[i][j])));
  const limit=(i:number,j:number,x:number)=>Math.min(Math.max(0,hi[i][j]-reference[i][j]),x);
  for(let pass=0;pass<3;pass++){
   for(let j=0;j<N;j++){
    for(let i=1;i<count;i++)residual[i][j]=Math.max(residual[i][j],limit(i,j,residual[i-1][j]-Math.max(constraints[i].slopeLimit??.27,constraints[i-1].slopeLimit??.27)*spacing(i,i-1)));
    for(let i=count-2;i>=0;i--)residual[i][j]=Math.max(residual[i][j],limit(i,j,residual[i+1][j]-Math.max(constraints[i].slopeLimit??.27,constraints[i+1].slopeLimit??.27)*spacing(i,i+1)));
   }
   for(let i=1;i<count-1;i++)for(let j=0;j<N;j++){
    const a=(j+N-1)%N,b=(j+1)%N,L=Math.max(2,2*Math.PI*reference[i][j]/N),m=Math.max(.40,constraints[i].slopeLimit??.27);
    residual[i][j]=Math.max(residual[i][j],limit(i,j,Math.max(residual[i][a],residual[i][b])-L*m));
   }
  }
  for(let i=0;i<count;i++)for(let j=0;j<N;j++){
   lo[i][j]=Math.max(lo[i][j],Math.min(hi[i][j],reference[i][j]+residual[i][j]));
   radii[i][j]=clamp(radii[i][j],lo[i][j],hi[i][j]);
  }
 };
 spreadSupport();
 relax(150);
 const skin=radii.map((q,i)=>q.map((r,j)=>Math.max(constraints[i].lower[j],r+feat[i][j])));
 function cosine(i:number,j:number){
  const ip=Math.max(0,i-1),inext=Math.min(count-1,i+1),l=(j+N-1)%N,k=(j+1)%N,
   axial=difference(at(skin,inext,j),at(skin,ip,j)),angular=difference(at(skin,i,k),at(skin,i,l)),normal=cross(axial,angular),len=norm(normal);
  return Math.max(.45,len>1e-8?Math.abs(dot(normal,radial[i][j]))/len:1);
 }
 // Promote the true normal-thickness obstacle into the membrane solve,
 // rather than imposing a sharp late offset on an already smooth skin.
 for(let pass=0;pass<2;pass++){
  for(let i=0;i<count;i++)for(let j=0;j<N;j++){
   const q=constraints[i],c=cosine(i,j),allowance=(q.minimumSAT?.[j]??Math.max(.12,q.nominalSAT[j]*.30)),
    required=q.support[j]+.07+(q.skinNormal[j]+allowance)/c-feat[i][j];
   lo[i][j]=Math.max(lo[i][j],required);hi[i][j]=Math.max(hi[i][j],lo[i][j]);radii[i][j]=clamp(radii[i][j],lo[i][j],hi[i][j]);
  }
  spreadSupport();
  relax(55);
  for(let i=0;i<count;i++)for(let j=0;j<N;j++)skin[i][j]=radii[i][j]+feat[i][j];
 }
 // The physical surface must bridge a sharp obstacle without printing
 // every attached muscle and cortical ridge. Constrain absolute
 // curvature before the normal-thickness fat/cutis interfaces are made.
 // This can raise neighboring skin or lower artificial excess to
 // actual support plus minimum normal tissue thickness.
 let bendingReceipt:BendingReceipt|undefined;
 const originalSurface=skin.map(q=>q.slice()),region=constraints[0].curvatureRegion;
 for(let pass=0;pass<(region?2:1);pass++){
  // Closure after updated surface normal; every actual support is
  // authoritative over a requested external tape.
  const physicalFloor=constraints.map((q,i)=>q.support.map((s,j)=>{
   const c=cosine(i,j),allowance=q.minimumSAT?.[j]??Math.max(.12,q.nominalSAT[j]*.30);
   return Math.max(q.lower[j],s+.07+(q.skinNormal[j]+allowance)/c)-feat[i][j];
  }));
  for(let i=0;i<count;i++)for(let j=0;j<N;j++)skin[i][j]=Math.max(skin[i][j],physicalFloor[i][j]+feat[i][j]);
  if(region){
   const v=skin.map((q,i)=>q.map((r,j)=>r-feat[i][j])),ceiling=hi.map((q,i)=>q.map((z,j)=>Math.max(z,physicalFloor[i][j]))),
    receipt=projectSkinBending(v,reference,ceiling,frames,region,physicalFloor);
   for(let i=0;i<count;i++)for(let j=0;j<N;j++)skin[i][j]=v[i][j]+feat[i][j];
   bendingReceipt={...receipt,projectedConstraints:(bendingReceipt?.projectedConstraints??0)+receipt.projectedConstraints,
    iterations:(bendingReceipt?.iterations??0)+receipt.iterations};
  }
 }
 if(bendingReceipt){const delta=skin.flatMap((q,i)=>q.map((v,j)=>v-originalSurface[i][j]));bendingReceipt.maxAddedMm=Math.max(0,...delta);bendingReceipt.maxRemovedMm=Math.max(0,...delta.map(v=>-v));bendingReceipt.meanAddedMm=delta.reduce((a,b)=>a+Math.max(0,b),0)/delta.length;bendingReceipt.meanSignedChangeMm=delta.reduce((a,b)=>a+b,0)/delta.length;}
 let posteriorBandReceipt:PosteriorBandReceipt|undefined;
 // Female torso posterior-only wide-band physical membrane. It runs
 // before the final independent skin/fat layers and is included in
 // every direct-girth candidate, never post-edits the unified mesh.
 if(region==='femaleTorso'&&constraints[0].posteriorBandRange&&constraints[0].posteriorWaistRange){
  const range=constraints[0].posteriorBandRange,waist=constraints[0].posteriorWaistRange;
  const result=solvePosteriorSkinBand(frames,constraints,skin,undefined,range&&waist?{range,waist}:undefined);posteriorBandReceipt=result.receipt;
  for(let i=0;i<count;i++)for(let j=0;j<N;j++)skin[i][j]=result.skin[i][j];
 }
 // Propagate any remaining post-bending normal-thickness raise smoothly into
 // neighboring rays/rings before final layer emission so isolated single-ray
 // cosine tilts never create sharp pointy protrusions on the outer skin.
 const finalFloor=constraints.map((q,i)=>q.support.map((s,j)=>{
  const c=cosine(i,j),cutis=q.skinNormal[j]/c,minimum=(q.minimumSAT?.[j]??Math.max(.12,q.nominalSAT[j]*.30))/c;
  return Math.max(q.lower[j],s+.07+minimum+cutis);
 }));
 const bump=skin.map((row,i)=>row.map((v,j)=>Math.max(0,finalFloor[i][j]-v)));
 if(bump.some(row=>row.some(x=>x>0.05))){
  for(let pass=0;pass<2;pass++){
   for(let j=0;j<N;j++){
    for(let i=1;i<count;i++)bump[i][j]=Math.max(bump[i][j],bump[i-1][j]-Math.max(constraints[i].slopeLimit??.27,constraints[i-1].slopeLimit??.27)*spacing(i,i-1));
    for(let i=count-2;i>=0;i--)bump[i][j]=Math.max(bump[i][j],bump[i+1][j]-Math.max(constraints[i].slopeLimit??.27,constraints[i+1].slopeLimit??.27)*spacing(i,i+1));
   }
   for(let i=1;i<count-1;i++)for(let j=0;j<N;j++){
    const a=(j+N-1)%N,b=(j+1)%N,L=Math.max(2,2*Math.PI*skin[i][j]/N),m=Math.max(.35,constraints[i].slopeLimit??.27);
    bump[i][j]=Math.max(bump[i][j],Math.max(bump[i][a],bump[i][b])-L*m);
   }
  }
  for(let i=0;i<count;i++)for(let j=0;j<N;j++){
   const cap=Math.max(finalFloor[i][j],hi[i][j]+feat[i][j]);
   skin[i][j]=Math.min(cap,skin[i][j]+bump[i][j]);
  }
  // Gentle 2-pass relaxation strictly above finalFloor to blend the raised patch smoothly.
  for(let pass=0;pass<2;pass++){
   const prev=skin.map(row=>row.slice());
   for(let i=1;i<count-1;i++)for(let j=0;j<N;j++){
    if(bump[i][j]<0.02&&bump[i-1][j]<0.02&&bump[i+1][j]<0.02)continue;
    const avg=.5*prev[i][j]+.125*(prev[i-1][j]+prev[i+1][j]+prev[i][(j+N-1)%N]+prev[i][(j+1)%N]);
    const cap=Math.max(finalFloor[i][j],hi[i][j]+feat[i][j]);
    skin[i][j]=clamp(avg,finalFloor[i][j],cap);
   }
  }
 }
 return constraints.map((q,i)=>{
  const fat:number[]=[],inner:number[]=[],st:number[]=[],sat:number[]=[];let residual=0;
  for(let j=0;j<N;j++){
   const c=cosine(i,j),cutis=q.skinNormal[j]/c,minimum=(q.minimumSAT?.[j]??Math.max(.12,q.nominalSAT[j]*.30))/c;
   skin[i][j]=Math.max(skin[i][j],q.lower[j],q.support[j]+.07+minimum+cutis);
   const deep=Math.max(q.support[j]+.07,skin[i][j]-cutis);
   skin[i][j]=Math.max(skin[i][j],deep+cutis);const fascia=Math.min(deep-.03,Math.max(.25,q.support[j],deep-q.nominalSAT[j]/c));
   fat.push(deep);inner.push(fascia);st.push((skin[i][j]-deep)*c);sat.push((deep-fascia)*c);residual=Math.max(residual,q.support[j]-fascia);
  }
  return {skin:skin[i],fat,inner,fatMeanMm:sat.reduce((a,b)=>a+b,0)/N,skinMeanMm:st.reduce((a,b)=>a+b,0)/N,maxSupportResidualMm:Math.max(0,residual),bendingReceipt:i===0?bendingReceipt:undefined,posteriorBandReceipt:i===0?posteriorBandReceipt:undefined};
 });
}
