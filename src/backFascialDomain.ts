// Posterior paraspinal sheath over actual generated tissue, in a physical
// transverse Cartesian chart. No radial silhouette jumps between muscle
// components and no assumption that QL belongs inside the PRS.
import type {Vec3} from './anatomy.ts';
import type {RadialSection,RadialSheetNode} from './abdominalWall.ts';
import {cross,difference,dot} from './postcranial.ts';
const clamp=(x:number,l:number,h:number)=>Math.max(l,Math.min(h,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const finite=(v:number)=>Number.isFinite(v);
const isParaspinal=(s:RadialSection)=>s.id?.endsWith('.multifidus')||s.id?.endsWith('.erector_spinae');
// Actual posterior intersections along a world-x ray; positive depth is
// posterior. Normal-based geometric reserve as in P53, not tissue modulus.
function posterior(sections:RadialSection[],x:number){
 let depth=-Infinity;
 for(const s of sections)for(const [ax,az,bx,bz,,,nz]of s.segments){
  if(x<Math.min(ax,bx)-1e-6||x>Math.max(ax,bx)+1e-6)continue;
  const t=Math.abs(bx-ax)<1e-8?0:clamp((x-ax)/(bx-ax),0,1),z=Math.abs(bx-ax)<1e-8?Math.min(az,bz):mix(az,bz,t),reserve=(s.kind==='bone'?.32:.22)/Math.max(.2,Math.abs(nz??1));
  depth=Math.max(depth,-z+reserve);
 }return depth;
}
// Minimal concave posterior bridge over sectional supports. Only the
// anatomically bounded posterior paraspinal sheath is bridged; this is
// not a convex hull over the waist, pelvis or complete trunk.
export function posteriorFascialRoof(values:readonly number[]){
 const h:number[]=[];
 for(let i=0;i<values.length;i++)if(finite(values[i])){
  while(h.length>=2){const a=h[h.length-2],b=h[h.length-1];if((b-a)*(values[i]-values[b])<(i-b)*(values[b]-values[a]))break;h.pop();}
  h.push(i);
 }
 if(!h.length)throw Error('Fascial section has no anatomical support');
 let k=0;return Array.from({length:values.length},(_,i)=>{
  while(k<h.length-1&&i>h[k+1])k++;
  const a=h[k],b=h[Math.min(h.length-1,k+1)];if(i<=a||a===b)return values[a];return mix(values[a],values[b],clamp((i-a)/(b-a),0,1));
 });
}
export interface FascialPhysicalRow {y:number;sections:RadialSection[];anchorWidthMm?:number;medialAnchorDepthMm?:number;}
export function solvePosteriorFascialDomain(source:FascialPhysicalRow[],sign:number,thickness:number,axialLengthMm:number){
 const rows=source.length,step=(source.at(-1)!.y-source[0].y)/Math.max(1,rows-1),rawWidth=source.map(q=>{
  const points=q.sections.filter(isParaspinal).flatMap(s=>s.segments.flatMap(([a,,b])=>[sign*a,sign*b]));
  return Math.max(1,...points,q.anchorWidthMm??0)+thickness*.5;
 }),width=rawWidth.slice(),w=(axialLengthMm/Math.max(.1,step))**2;
 // Tension of the shared lateral attachment line. Actual paraspinal
 // width is a hard lower bound, so it cannot jump inward at a missing
 // segmentation component. Smoothing length is an anatomical spacing
 // based geometric prior; no measured stiffness is asserted.
 for(let pass=0;pass<160;pass++)for(let i=0;i<rows;i++){
  const a=width[Math.max(0,i-1)],b=width[Math.min(rows-1,i+1)],q=(rawWidth[i]+w*(a+b))/(1+2*w);width[i]=Math.max(rawWidth[i],mix(width[i],q,.82));
 }
 // Fixed physical world-x grid: normalized rays whose widths move at
 // every y are unsuitable for imposing hard Cartesian curvature.
 const dx=1.35,N=Math.max(5,Math.ceil(Math.max(...width)/dx)+1),count=width.map(w=>Math.min(N,Math.max(2,Math.ceil(w/dx)+1))),K=rows*N,
  hard=new Float64Array(K).fill(-Infinity),target=new Float64Array(K),state=new Float64Array(K),active=new Uint8Array(K),box=new Float64Array(K),id=(i:number,j:number)=>i*N+j;
 let missing=0,globalMin=Infinity,globalMax=-Infinity,maxSectionBridge=0;
 for(let i=0;i<rows;i++){
  const q=source[i],M=count[i],depth=Array.from({length:M},(_,j)=>posterior(q.sections,sign*dx*j));
  if(q.medialAnchorDepthMm!==undefined)depth[0]=Math.max(depth[0],q.medialAnchorDepthMm);
  const first=depth.findIndex(finite);let last=M-1;while(last>=0&&!finite(depth[last]))last--;
  if(first<0)throw Error('No posterior support in PRS row '+i);
  const prior=depth.slice();for(let j=0;j<first;j++)prior[j]=depth[first];for(let j=last+1;j<M;j++)prior[j]=depth[last];
  let prev=first;for(let j=first+1;j<=last;j++)if(finite(depth[j])){for(let k=prev+1;k<j;k++)prior[k]=mix(depth[prev],depth[j],(k-prev)/(j-prev));prev=j;}
  const roof=posteriorFascialRoof(prior);
  for(let j=0;j<M;j++){
   const k=id(i,j),v=depth[j];active[k]=1;hard[k]=v;target[k]=prior[j];state[k]=prior[j];
   if(finite(v)){globalMin=Math.min(globalMin,v);globalMax=Math.max(globalMax,v);maxSectionBridge=Math.max(maxSectionBridge,roof[j]-v);}else missing++;
  }
 }
 const floor=(k:number)=>finite(hard[k])?hard[k]:globalMin;
 const axialLimit=1.5*(step/3)**2,transverseLimit=2.0*(dx/3)**2;
 // Convex Euclidean projection of the local actual-section target
 // onto hard actual support and bounded Cartesian second differences.
 // Dykstra corrections preserve the closest feasible point instead
 // of repeatedly inflating a roof. Constant globalMax is a feasible
 // solution, so the constraints do not manufacture a false extremum.
 type Triple={a:number;b:number;c:number;limit:number;p:number;n:number;axis:'Y'|'X'};
 const triples:Triple[]=[];
 for(let i=0;i<rows;i++)for(let j=0;j<count[i];j++){
  if(i>0&&i<rows-1&&j<count[i-1]&&j<count[i+1])triples.push({a:id(i-1,j),b:id(i,j),c:id(i+1,j),limit:axialLimit,p:0,n:0,axis:'Y'});
  if(j>0&&j<count[i]-1)triples.push({a:id(i,j-1),b:id(i,j),c:id(i,j+1),limit:transverseLimit,p:0,n:0,axis:'X'});
 }
 const boxes=()=>{for(let k=0;k<K;k++)if(active[k]){const y=state[k]+box[k],v=clamp(y,floor(k),globalMax);box[k]=y-v;state[k]=v;}};
 function half(q:Triple,sign:1|-1){
  const old=sign===1?q.p:q.n,a=-.5*sign,b=sign,c=a,
   y0=state[q.a]+old*a,y1=state[q.b]+old*b,y2=state[q.c]+old*c,
   correction=Math.max(0,(a*y0+b*y1+c*y2-q.limit)/1.5);
  state[q.a]=y0-correction*a;state[q.b]=y1-correction*b;state[q.c]=y2-correction*c;
  if(sign===1)q.p=correction;else q.n=correction;
 }
 let iterations=0,maxY=Infinity,maxX=Infinity,maxSupport=Infinity;
 for(let pass=0;pass<1000;pass++){
  boxes();for(const q of triples){half(q,1);half(q,-1);}iterations++;
  if(pass%25===24||pass===999){maxY=0;maxX=0;maxSupport=0;
   for(let k=0;k<K;k++)if(active[k])maxSupport=Math.max(maxSupport,floor(k)-state[k],state[k]-globalMax);
   for(const q of triples){const d=Math.max(0,Math.abs(state[q.b]-(state[q.a]+state[q.c])*.5)-q.limit);if(q.axis==='Y')maxY=Math.max(maxY,d);else maxX=Math.max(maxX,d);}
   if(Math.max(maxY,maxX,maxSupport)<.005)break;
  }
 }
 // Actual support has priority even if the current finite iteration
 // budget leaves a residual curvature gap. Record, do not hide it.
 for(let k=0;k<K;k++)if(active[k]){state[k]=clamp(state[k],floor(k),globalMax);if(!finite(state[k]))throw Error('Nonfinite fixed-x fascial solution');}
 maxY=0;maxX=0;for(const q of triples){const d=Math.max(0,Math.abs(state[q.b]-(state[q.a]+state[q.c])*.5)-q.limit);if(q.axis==='Y')maxY=Math.max(maxY,d);else maxX=Math.max(maxX,d);}
 const at=(i:number,j:number)=>[sign*dx*Math.min(count[i]-1,Math.max(0,j)),source[i].y,-state[id(i,Math.min(count[i]-1,Math.max(0,j)))]] as Vec3;
 const nodes:(RadialSheetNode|undefined)[][]=[];let maxBridge=0,maxThickness=0,maxResidual=0,slackSum=0,slackN=0,gapVolume=0,maxSlack=0;
 for(let i=0;i<rows;i++){
  const row:(RadialSheetNode|undefined)[]=Array(N).fill(undefined);for(let j=0;j<count[i];j++){
   const k=id(i,j),p=at(i,j),A=difference(at(Math.min(rows-1,i+1),j),at(Math.max(0,i-1),j)),B=difference(at(i,Math.min(count[i]-1,j+1)),at(i,Math.max(0,j-1))),n=cross(A,B),cosine=Math.max(.25,Math.abs(dot(n,[0,0,-1]))/Math.max(.001,Math.hypot(...n))),t=thickness/cosine;
   const h=hard[k];if(finite(h)){maxResidual=Math.max(maxResidual,h-state[k]);const d=Math.max(0,state[k]-h);slackSum+=d;slackN++;maxSlack=Math.max(maxSlack,d);gapVolume+=d*step*dx/1000;}
   maxBridge=Math.max(maxBridge,state[k]-target[k]);maxThickness=Math.max(maxThickness,t);
   row[j]={inner:state[k],thickness:t,prior:target[k],cell:{x:p[0],y:p[1],z:0,dx:0,dz:-1,metric:1,sourceY:p[1],sourceAngle:j/Math.max(1,count[i]-1),cortex:[]}};
  }nodes.push(row);
 }
 return {nodes,reference:{stations:rows,rays:N,activeNodes:active.reduce((a,b)=>a+b,0),axialStepMm:step,maxTransverseStepMm:dx,minActualWidthMm:Math.min(...rawWidth),maxActualWidthMm:Math.max(...rawWidth),maxLateralBridgeMm:Math.max(...width.map((v,i)=>v-rawWidth[i])),maxSectionBridgeMm:maxSectionBridge,maxLongitudinalBridgeMm:maxBridge,missingSupportNodes:missing,maxNormalCorrectedDepthMm:maxThickness,maxNodeConstraintResidualMm:maxResidual,axialSagittaLimitAt3Mm:1.5,transverseSagittaLimitAt3Mm:2.0,actualSupportGlobalDepthMinMm:globalMin,actualSupportGlobalDepthMaxMm:globalMax,convexProjectionIterations:iterations,convexConstraints:2*triples.length,finalAxialBendingResidualMm:maxY,finalTransverseBendingResidualMm:maxX,maxSlackAboveMeasuredNodeMm:maxSlack,meanSlackAboveMeasuredNodeMm:slackSum/Math.max(1,slackN),nodeQuadratureFreeBridgeMl:gapVolume}};
}
