// Physical posterior skin membrane on a fixed world-x chart. This
// regularizes long axial bands before final skin/fat extraction; it
// is not a deformation or smoothing of the completed exterior mesh.
import type {Vec3} from './anatomy.ts';
import type {SkinMembraneFrame} from './absoluteSkinMembrane.ts';
import type {RingConstraint} from './skinSurfaceFit.ts';
import {cross,difference,dot,move} from './postcranial.ts';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v)),mix=(a:number,b:number,t:number)=>a+(b-a)*t,smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const finite=Number.isFinite;
export interface PosteriorBandReceipt {activeNodes:number;axialConstraints:number;iterations:number;maxChangeMm:number;maxRemainingBandViolationMm:number;meanRemainingBandViolationMm:number;maxInwardMm:number;maxOutwardMm:number;clampedPhysicalRays:number;maxPhysicalClampMm:number;posteriorGeometryBridgeBeforeMl:number;posteriorGeometryBridgeAfterMl:number;sourceScaleMm:number[];worldXStepMm:number;anatomicalRangeMm:[number,number];waistNoOutwardRangeMm:[number,number];maxWaistOutwardMm:number;}
export type PosteriorInput=Pick<RingConstraint,'support'|'minimumSAT'|'nominalSAT'|'skinNormal'|'lower'>;
function dir(f:SkinMembraneFrame,j:number,N:number){const a=2*Math.PI*j/N;return move(move([0,0,0],f.u,Math.cos(a)),f.v,Math.sin(a));}
function at(frames:SkinMembraneFrame[],v:number[][],i:number,j:number){return move(frames[i].p,dir(frames[i],j,v[i].length),v[i][j]);}
export function posteriorNormalCosines(frames:SkinMembraneFrame[],skin:number[][]){const N=skin[0].length;return skin.map((row,i)=>row.map((_,j)=>{
 const a=difference(at(frames,skin,Math.min(skin.length-1,i+1),j),at(frames,skin,Math.max(0,i-1),j)),b=difference(at(frames,skin,i,(j+1)%N),at(frames,skin,i,(j+N-1)%N)),n=cross(a,b);return Math.max(.45,Math.abs(dot(n,dir(frames[i],j,N)))/Math.max(.001,Math.hypot(...n)));
}));}
export function posteriorPhysicalFloor(frames:SkinMembraneFrame[],q:PosteriorInput[],skin:number[][]){const c=posteriorNormalCosines(frames,skin);return q.map((row,i)=>row.support.map((x,j)=>Math.max(row.lower[j],x+.07+(row.skinNormal[j]+(row.minimumSAT?.[j]??Math.max(.12,row.nominalSAT[j]*.30)))/c[i][j])));}
function depthAt(f:SkinMembraneFrame,r:number[],x:number){let z=-Infinity;const N=r.length;for(let j=0;j<N;j++){
 const a=move(f.p,dir(f,j,N),r[j]),b=move(f.p,dir(f,(j+1)%N,N),r[(j+1)%N]);if(x<Math.min(a[0],b[0])-1e-7||x>Math.max(a[0],b[0])+1e-7)continue;
 const p=Math.abs(a[0]-b[0])<1e-8?Math.min(a[2],b[2]):mix(a[2],b[2],clamp((x-a[0])/(b[0]-a[0]),0,1));z=Math.max(z,-p);
 }return z;}
function depthFromTrace(points:Vec3[],x:number){let z=-Infinity;const N=points.length;for(let j=0;j<N;j++){
 const a=points[j],b=points[(j+1)%N];if(x<Math.min(a[0],b[0])-1e-7||x>Math.max(a[0],b[0])+1e-7)continue;
 const p=Math.abs(a[0]-b[0])<1e-8?Math.min(a[2],b[2]):mix(a[2],b[2],clamp((x-a[0])/(b[0]-a[0]),0,1));z=Math.max(z,-p);
 }return z;}
function bridgeVolume(frames:SkinMembraneFrame[],q:PosteriorInput[],skin:number[][]){const N=skin[0].length,area=skin.map((row,i)=>row.reduce((v,r,j)=>{
 const theta=2*Math.PI*j/N;return Math.sin(theta)<-.20?v+.5*Math.max(0,r*r-q[i].support[j]**2)*2*Math.PI/N:v;
 },0));return area.slice(1).reduce((v,a,i)=>v+(area[i]+a)*.5*Math.abs(frames[i+1].p[1]-frames[i].p[1])/1000,0);}
export function solvePosteriorSkinBand(frames:SkinMembraneFrame[],q:PosteriorInput[],initial:number[][],physicalFloor=posteriorPhysicalFloor(frames,q,initial),options?:{range:[number,number];waist:[number,number];fast?:boolean}){
 const R=frames.length,N=initial[0].length,step=3,ys=frames.map(f=>f.p[1]),range=options?.range??[ys[0],ys.at(-1)!],waist=options?.waist??[Infinity,-Infinity],inWaist=(i:number)=>ys[i]>=waist[0]&&ys[i]<=waist[1],gate=ys.map(y=>smooth((y-range[0])/35)*smooth((range[1]-y)/35)),cosine=posteriorNormalCosines(frames,initial),nominal=q.map((a,i)=>a.support.map((r,j)=>r+.07+(a.skinNormal[j]+a.nominalSAT[j])/cosine[i][j]));
 const bounds=initial.map((row,i)=>{const v=row.flatMap((r,j)=>Math.sin(2*Math.PI*j/N)<-.30?[move(frames[i].p,dir(frames[i],j,N),r)[0]]:[]);return [Math.min(...v),Math.max(...v)] as [number,number];});
 const xmin=Math.floor(Math.min(...bounds.map(b=>b[0]))/step)*step,xmax=Math.ceil(Math.max(...bounds.map(b=>b[1]))/step)*step,C=Math.round((xmax-xmin)/step)+1,K=R*C,id=(i:number,j:number)=>i*C+j;
 const valid=new Uint8Array(K),state=new Float64Array(K),original=new Float64Array(K),target=new Float64Array(K),lo=new Float64Array(K),hi=new Float64Array(K),reference=new Float64Array(K);
 const traces=options?.fast?[initial,physicalFloor,nominal].map(layer=>layer.map((row,i)=>row.map((r,j)=>move(frames[i].p,dir(frames[i],j,N),r)))):undefined;
 const depth=(layer:number,i:number,x:number)=>traces?depthFromTrace(traces[layer][i],x):depthAt(frames[i],(layer===0?initial:layer===1?physicalFloor:nominal)[i],x);
 let active=0;
 for(let i=0;i<R;i++)for(let j=0;j<C;j++){
  const x=xmin+j*step,k=id(i,j);if(x<bounds[i][0]||x>bounds[i][1])continue;
  const current=depth(0,i,x);if(!finite(current))continue;
  const hard=depth(1,i,x),wanted=depth(2,i,x),r=q[i],allowance=Math.max(2,r.skinNormal[3*N/4|0]+r.nominalSAT[3*N/4|0]);
  // Local site means are soft occupancy targets, never hard universal
  // thickness. Keep the measured minimum support authoritative.
  const g=gate[i],low=Math.max(finite(hard)?hard:-Infinity,current-g*allowance),high=Math.max(low,current+(inWaist(i)?0:g*allowance));
  valid[k]=1;active++;original[k]=current;lo[k]=low;hi[k]=high;
  target[k]=clamp(current-g*.5*Math.max(0,current-(finite(wanted)?wanted:current)),low,high);state[k]=target[k];
 }
 // A physically weighted local linear reference preserves the broader
 // anatomical spinal slope while suppressing the observed 10–30 mm
 // source-station oscillations. This is a numerical reference, not
 // an asserted tissue stiffness or a flattened generic back.
 for(let i=0;i<R;i++)for(let j=0;j<C;j++){
  const k=id(i,j);if(!valid[k])continue;let w0=0,w1=0,w2=0,z0=0,z1=0;
  for(let t=0;t<R;t++){const h=ys[t]-ys[i],a=id(t,j);if(!valid[a]||Math.abs(h)>65)continue;const w=Math.exp(-.5*(h/24)**2);w0+=w;w1+=w*h;w2+=w*h*h;z0+=w*original[a];z1+=w*h*original[a];}
  const d=w0*w2-w1*w1;reference[k]=d>1e-8?(z0*w2-z1*w1)/d:original[k];
 }
 type Band={ids:[number,number,number];coef:[number,number,number];min:number;max:number;};
 const bands:Band[]=[],links:{band:Band;coef:number}[][]=Array.from({length:K},()=>[]),scales=[10,20,30];
 for(let i=1;i<R-1;i++){
  const used=new Set<string>();for(const scale of scales){let a=i-1,b=i+1;for(let t=i-1;t>=0;t--)if(Math.abs(ys[i]-ys[t]-scale)<Math.abs(ys[i]-ys[a]-scale))a=t;for(let t=i+1;t<R;t++)if(Math.abs(ys[t]-ys[i]-scale)<Math.abs(ys[b]-ys[i]-scale))b=t;
   const da=ys[i]-ys[a],db=ys[b]-ys[i],key=a+':'+b;if(used.has(key)||da<5||db<5||da>38||db>38)continue;used.add(key);
   const u=db/(da+db),v=da/(da+db),tol=.8+.05*Math.sqrt(da*db);
   for(let j=0;j<C;j++){
    const x=id(i,j),p=id(a,j),n=id(b,j);if(!valid[x]||!valid[p]||!valid[n]||gate[i]<.05)continue;
    const baseline=reference[x]-u*reference[p]-v*reference[n],band:Band={ids:[x,p,n],coef:[1,-u,-v],min:baseline-tol,max:baseline+tol};bands.push(band);for(let k=0;k<3;k++)links[band.ids[k]].push({band,coef:band.coef[k]});
   }
  }
 }
 // Bounded convex squared-hinge minimization. A finite residual is
 // retained if physical upper/lower support makes a curvature target
 // impossible. The numerical penalty is not a material modulus.
 const fast=!!options?.fast,values=fast?new Float64Array(Math.max(0,...links.map(t=>t.length))):undefined;
 const value=(b:Band)=>fast?((0+state[b.ids[0]]*b.coef[0])+state[b.ids[1]]*b.coef[1])+state[b.ids[2]]*b.coef[2]:b.ids.reduce((v,k,i)=>v+state[k]*b.coef[i],0),penalty=64;let iterations=0,maxChange=0;
 for(let pass=0;pass<120;pass++){
  maxChange=0;iterations=pass+1;for(let h=0;h<K;h++){
   const k=pass%2?h:K-1-h;if(!valid[k]||hi[k]-lo[k]<1e-6)continue;const old=state[k],row=links[k],terms=values?undefined:row.map(t=>({...t,v:value(t.band)}));
   if(values)for(let i=0;i<row.length;i++)values[i]=value(row[i].band);
   // Same per-coordinate immutable snapshots and summation order.
   // Keep them in reusable scalars rather than allocating objects.
   const derivative=(v:number)=>{let d=v-target[k];
    if(values)for(let i=0;i<row.length;i++){const t=row[i],q=values[i]+t.coef*(v-old),e=q>t.band.max?q-t.band.max:q<t.band.min?q-t.band.min:0;d+=penalty*t.coef*e;}
    else for(const t of terms!){const q=t.v+t.coef*(v-old),e=q>t.band.max?q-t.band.max:q<t.band.min?q-t.band.min:0;d+=penalty*t.coef*e;}return d;};
   let a=lo[k],b=hi[k],v=a;if(derivative(a)<0){if(derivative(b)<=0)v=b;else{for(let t=0;t<13;t++){const m=(a+b)*.5;if(derivative(m)<0)a=m;else b=m;}v=(a+b)*.5;}}
   state[k]=v;maxChange=Math.max(maxChange,Math.abs(v-old));
  }if(maxChange<.005)break;
 }
 let maxRemaining=0,sumRemaining=0;for(const b of bands){const q=value(b),e=Math.max(0,q-b.max,b.min-q);maxRemaining=Math.max(maxRemaining,e);sumRemaining+=e;}
 const skin=initial.map(row=>row.slice());let maxIn=0,maxOut=0,clamped=0,maxClamp=0,maxWaistOut=0;
 // The chart is an independent source field, converted back to the
 // existing torso section coordinates before any unified extraction.
 for(let i=0;i<R;i++)for(let j=0;j<N;j++){
  const angle=2*Math.PI*j/N,w=gate[i]*smooth((-Math.sin(angle)-.20)/.38);if(w<1e-6)continue;
  const f=frames[i],d=dir(f,j,N),dx=d[0],dz=-d[2],ox=f.p[0],oz=-f.p[2];let hit=-Infinity;
  for(let c=0;c<C-1;c++){
   const a=id(i,c),b=id(i,c+1);if(!valid[a]||!valid[b])continue;const ax=xmin+c*step-ox,az=state[a]-oz,ex=step,ez=state[b]-state[a],det=dx*ez-dz*ex;
   if(Math.abs(det)<1e-10)continue;const t=(ax*ez-az*ex)/det,u=(ax*dz-az*dx)/det;if(t>=0&&u>=-1e-6&&u<=1+1e-6)hit=Math.max(hit,t);
  }
  if(!finite(hit))continue;const blended=mix(initial[i][j],hit,w),desired=inWaist(i)?Math.min(initial[i][j],blended):blended,floor=physicalFloor[i][j],v=Math.max(floor,desired);
  if(v>desired+1e-6){clamped++;maxClamp=Math.max(maxClamp,v-desired);}skin[i][j]=v;maxIn=Math.max(maxIn,initial[i][j]-v);maxOut=Math.max(maxOut,v-initial[i][j]);
 }
 // Recheck normal thickness after the changed physical surface. This
 // is the same local geometric support rule used by the final layers.
 const finalFloor=posteriorPhysicalFloor(frames,q,skin);
 for(let i=0;i<R;i++)for(let j=0;j<N;j++)if(Math.sin(2*Math.PI*j/N)<-.20&&gate[i]>0){const old=skin[i][j],v=Math.max(old,finalFloor[i][j]);if(v>old+1e-6){clamped++;maxClamp=Math.max(maxClamp,v-old);}skin[i][j]=v;maxIn=Math.max(maxIn,initial[i][j]-v);maxOut=Math.max(maxOut,v-initial[i][j]);if(inWaist(i))maxWaistOut=Math.max(maxWaistOut,v-initial[i][j]);}
 return {skin,receipt:{activeNodes:active,axialConstraints:bands.length,iterations,maxChangeMm:maxChange,maxRemainingBandViolationMm:maxRemaining,meanRemainingBandViolationMm:sumRemaining/Math.max(1,bands.length),maxInwardMm:maxIn,maxOutwardMm:maxOut,clampedPhysicalRays:clamped,maxPhysicalClampMm:maxClamp,posteriorGeometryBridgeBeforeMl:bridgeVolume(frames,q,initial),posteriorGeometryBridgeAfterMl:bridgeVolume(frames,q,skin),sourceScaleMm:scales,worldXStepMm:step,anatomicalRangeMm:range,waistNoOutwardRangeMm:waist,maxWaistOutwardMm:maxWaistOut} satisfies PosteriorBandReceipt};
}
