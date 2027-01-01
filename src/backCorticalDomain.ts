// Continuous sampled cortical domain for generated posterior muscles.
// Original anatomical measurements remain the source chart; numerical
// subcells independently evaluate the current actual obstacle geometry.
import type {BackRadialFrame,BackRadialIntervals} from './backRadialMesh.ts';
import {cortexSectionsAt,cortexProtectedIntervals,unionRadialIntervals,type corticalBins} from './abdominalWall.ts';
export type DomainBand={part:number;inner:number;outer:number;sourceLo:number;sourceHi:number};
type Range=[number,number];
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function between(a:DomainBand,b:DomainBand,t:number):DomainBand{return {part:a.part,inner:mix(a.inner,b.inner,t),outer:mix(a.outer,b.outer,t),sourceLo:mix(a.sourceLo,b.sourceLo,t),sourceHi:mix(a.sourceHi,b.sourceHi,t)};}
function taper(b:DomainBand,w:number):DomainBand{const q=(b.inner+b.outer)*.5,src=(b.sourceLo+b.sourceHi)*.5;return {...b,inner:mix(q,b.inner,w),outer:mix(q,b.outer,w),sourceLo:mix(src,b.sourceLo,w),sourceHi:mix(src,b.sourceHi,w)};}
// Monotone same-part correspondence by source radial centers, never
// by the potentially discontinuous *current* cortical displacement.
function match(a:DomainBand[],b:DomainBand[],fast=false){
 if(!a.length||!b.length)return [] as [number,number][];
 const invert=a.length>b.length,small=invert?b:a,big=invert?a:b;
 const cost=(u:DomainBand,v:DomainBand)=>Math.abs((u.sourceLo+u.sourceHi)-(v.sourceLo+v.sourceHi))/Math.max(.25,u.sourceHi-u.sourceLo+v.sourceHi-v.sourceLo);
 // A monotone full correspondence of equal size has only one
 // possibility. For a single small band the original DP selects
 // earliest minimum, including its original <= tie rule.
 if(fast&&a.length===b.length)return a.map((_,i)=>[i,i] as [number,number]);
 if(fast&&small.length===1){let at=0,best=Infinity;for(let j=0;j<big.length;j++){const q=cost(small[0],big[j]);if(q<best){best=q;at=j;}}return [invert?[at,0]:[0,at]] as [number,number][];}
 const memo=new Map<string,{score:number;pair:[number,number][]}>();
 function go(i:number,j:number):{score:number;pair:[number,number][]}{
  if(i===small.length)return {score:0,pair:[]};if(big.length-j<small.length-i)return {score:Infinity,pair:[]};
  const key=i+':'+j,c=memo.get(key);if(c)return c;
  const n=go(i+1,j+1),yes={score:cost(small[i],big[j])+n.score,pair:[[i,j] as [number,number],...n.pair]},no=go(i,j+1),out=yes.score<=no.score?yes:no;memo.set(key,out);return out;
 }
 return go(0,0).pair.map(([i,j])=>invert?[j,i] as [number,number]:[i,j] as [number,number]);
}
function interpolate(a:DomainBand[],b:DomainBand[],t:number,fast=false):DomainBand[]{
 if(t<1e-9)return a;if(t>1-1e-9)return b;
 const out:DomainBand[]=[],parts=new Set([...a,...b].map(q=>q.part)),am=fast?new Map<number,DomainBand[]>():undefined,bm=fast?new Map<number,DomainBand[]>():undefined;
 if(am&&bm){for(const q of a){const v=am.get(q.part)??[];v.push(q);am.set(q.part,v);}for(const q of b){const v=bm.get(q.part)??[];v.push(q);bm.set(q.part,v);}}
 for(const p of parts){
  const x=(am?(am.get(p)??[]):a.filter(q=>q.part===p)).sort((u,v)=>u.sourceLo-v.sourceLo),y=(bm?(bm.get(p)??[]):b.filter(q=>q.part===p)).sort((u,v)=>u.sourceLo-v.sourceLo),
   pairs=match(x,y,fast),usedX=new Set(pairs.map(q=>q[0])),usedY=new Set(pairs.map(q=>q[1]));
  for(const [i,j]of pairs)out.push(between(x[i],y[j],t));
  for(let i=0;i<x.length;i++)if(!usedX.has(i))out.push(taper(x[i],1-t));
  for(let i=0;i<y.length;i++)if(!usedY.has(i))out.push(taper(y[i],t));
 }
 return out.filter(q=>q.outer-q.inner>.012);
}
export function subtractProtectedBand(b:Range,blocked:readonly (readonly [number,number])[]):Range[]{
 let out:Range[]=[b];
 for(const [a,z]of blocked){const next:Range[]=[];for(const [lo,hi]of out){if(z<=lo||a>=hi){next.push([lo,hi]);continue;}if(a>lo+.012)next.push([lo,a]);if(z<hi-.012)next.push([z,hi]);}out=next;}
 return out;
}
export interface CorticalDomainReceipt {axialRows:number;angularRays:number;sourceRows:number;sourceRays:number;actualCortexRays:number;newCortexEvaluations:number;reusedCortexEvaluations:number;partClippedRays:number[];partRemovedQuadratureMl:number[];maxAxialStepMm:number;maxAngularStepTargetMm:number;maxAngularStepRealizedMm:number;}
export interface CorticalDomainCache {key:string;frames:BackRadialFrame[][];masks:(Range[]|undefined)[][];}
export function refineBackCorticalDomain(frames:BackRadialFrame[][],grid:DomainBand[][][],bins:ReturnType<typeof corticalBins>,partCount:number,previous?:CorticalDomainCache,fast=false){
 const R=frames.length,N=frames[0].length,maxY=2.2,maxArc=1.45;
 type Step={a:number;b:number;t:number};const Y:Step[]=[],A:Step[]=[],angles:number[]=[];let maxRealizedArc=0;
 for(let i=0;i<R-1;i++){const n=Math.max(1,Math.ceil((frames[i+1][0].y-frames[i][0].y)/maxY));for(let h=0;h<n;h++)Y.push({a:i,b:i+1,t:h/n});}Y.push({a:R-1,b:R-1,t:0});
 for(let j=0;j<N-1;j++){
  let arc=0;
  for(let i=0;i<R;i++){
   const a=frames[i][j],b=frames[i][j+1],r=Math.max(0,...grid[i][j].map(q=>q.outer),...grid[i][j+1].map(q=>q.outer));
   arc=Math.max(arc,r*Math.hypot(a.dx-b.dx,a.dz-b.dz));
  }
  const n=Math.max(1,Math.ceil(arc/maxArc));maxRealizedArc=Math.max(maxRealizedArc,arc/n);angles.push(n);for(let h=0;h<n;h++)A.push({a:j,b:j+1,t:h/n});
 }A.push({a:N-1,b:N-1,t:0});
 const key=Y.length+':'+angles.join(','),cached=previous?.key===key?previous:undefined,baseMasks:(Range[]|undefined)[][]=cached?.masks??[],dense:BackRadialFrame[][]=[],rays:BackRadialIntervals[][][]=Array.from({length:partCount},()=>[]),
  masks:BackRadialIntervals[][][]=Array.from({length:partCount},()=>[]),areas:number[][]=Array.from({length:partCount},()=>[]),clipped=Array(partCount).fill(0);
 const neighborCache=fast&&partCount<=31?new Map<number,number>():undefined;
 let actualCortexRays=0,newCortexEvaluations=0;
 for(let I=0;I<Y.length;I++){const s=Y[I];
  // First interpolate matched source branches axially, then angularly.
  const rowBands=frames[0].map((_,j)=>interpolate(grid[s.a][j],grid[s.b][j],s.t,fast)),rowFrames:BackRadialFrame[]=cached?.frames[I]??[],removed=Array(partCount).fill(0);
  for(let k=0;k<partCount;k++){rays[k].push([]);masks[k].push([]);}
  const physical=(j:number)=>{const a=frames[s.a][j],b=frames[s.b][j];return {y:mix(a.y,b.y,s.t),z:mix(a.z,b.z,s.t),dx:mix(a.dx,b.dx,s.t),dz:mix(a.dz,b.dz,s.t)};};
  const p=physical(0),physicalRow=fast&&!cached?frames[0].map((_,j)=>physical(j)):undefined;let sections:ReturnType<typeof cortexSectionsAt>|undefined;
  if(!cached)for(let j=0;j<A.length;j++){
   const t=A[j],a=physicalRow?.[t.a]??physical(t.a),b=physicalRow?.[t.b]??physical(t.b),dx=mix(a.dx,b.dx,t.t),dz=mix(a.dz,b.dz,t.t),l=Math.hypot(dx,dz)||1;
   rowFrames.push({y:p.y,z:p.z,dx:dx/l,dz:dz/l});
  }
  const saved=baseMasks[I]??(baseMasks[I]=Array(A.length)),theta=(q:BackRadialFrame)=>Math.atan2(q.dz,Math.abs(q.dx)),
   rowAngles=fast?rowFrames.map(theta):undefined;
  for(let j=0;j<A.length;j++){
   const t=A[j],f=rowFrames[j],active=interpolate(rowBands[t.a],rowBands[t.b],t.t,fast).sort((a,b)=>a.sourceLo-b.sourceLo);
   const byPart:Range[][]=Array.from({length:partCount},()=>[]),blockedByPart:Range[][]=Array.from({length:partCount},()=>[]),occ:{part:number;band:Range}[]=[];
   // A terminal/corner cell with no current tissue is still sampled
   // if a neighboring source interval can interpolate into it.
   // This keeps the hard mask present through occupied-to-empty caps.
   let mask=0,near:Set<number>|undefined;
   if(neighborCache){
    const key=(((s.a*R+s.b)*N+t.a)*N+t.b),old=neighborCache.get(key);
    if(old!==undefined)mask=old;else{
     for(let i=Math.max(0,s.a-1);i<=Math.min(R-1,s.b+1);i++)for(let k=Math.max(0,t.a-1);k<=Math.min(N-1,t.b+1);k++)for(const q of grid[i][k])mask|=1<<q.part;
     neighborCache.set(key,mask);
    }
    for(const q of active)mask|=1<<q.part;
   }else{
    near=new Set<number>(active.map(q=>q.part));
    for(let i=Math.max(0,s.a-1);i<=Math.min(R-1,s.b+1);i++)for(let k=Math.max(0,t.a-1);k<=Math.min(N-1,t.b+1);k++)for(const q of grid[i][k])near.add(q.part);
   }
   let cortex:Range[]=[];
   if(near?near.size:mask!==0){
    actualCortexRays++;
    if(saved[j]!==undefined)cortex=saved[j]!;
    else{sections??=cortexSectionsAt(bins,p.y,p.z,true);cortex=cortexProtectedIntervals(sections,f.dx,f.dz);saved[j]=cortex;newCortexEvaluations++;}
   }
   const da=rowAngles?(Math.abs(rowAngles[j]-rowAngles[Math.max(0,j-1)])+Math.abs(rowAngles[Math.min(A.length-1,j+1)]-rowAngles[j]))*.5:
    (Math.abs(theta(f)-theta(rowFrames[Math.max(0,j-1)]))+Math.abs(theta(rowFrames[Math.min(A.length-1,j+1)])-theta(f)))*.5;
   for(const q of active){
    const raw:[number,number]=[q.inner,q.outer],others=occ.filter(v=>v.part!==q.part),
     hard=fast&&!others.length?cortex:unionRadialIntervals([...cortex,...others.map(v=>[Math.max(0,v.band[0]-.22),v.band[1]+.22] as Range)]),
     feasible=subtractProtectedBand(raw,hard);
    byPart[q.part].push(raw);blockedByPart[q.part].push(...hard);
    const difference=Math.max(0,raw[1]**2-raw[0]**2-feasible.reduce((n,[a,b])=>n+b*b-a*a,0));
    if(difference>1e-5){clipped[q.part]++;removed[q.part]+=.5*da*difference;}
    for(const band of feasible)occ.push({part:q.part,band});
   }
   for(let n=0;n<partCount;n++){rays[n].at(-1)!.push(unionRadialIntervals(byPart[n]));masks[n].at(-1)!.push(unionRadialIntervals(blockedByPart[n].length?blockedByPart[n]:(near?near.has(n):(mask&(1<<n))!==0)?cortex:[]));}
  }
  dense.push(rowFrames);for(let i=0;i<partCount;i++)areas[i].push(removed[i]);
 }
 const removedMl=areas.map(a=>a.slice(1).reduce((n,v,i)=>n+(a[i]+v)*.5*(dense[i+1][0].y-dense[i][0].y),0)/1000);
 return {frames:dense,rays,masks,cache:{key,frames:dense,masks:baseMasks} as CorticalDomainCache,receipt:{axialRows:Y.length,angularRays:A.length,sourceRows:R,sourceRays:N,actualCortexRays,newCortexEvaluations,reusedCortexEvaluations:actualCortexRays-newCortexEvaluations,partClippedRays:clipped,partRemovedQuadratureMl:removedMl,maxAxialStepMm:maxY,maxAngularStepTargetMm:maxArc,maxAngularStepRealizedMm:maxRealizedArc} as CorticalDomainReceipt};
}
