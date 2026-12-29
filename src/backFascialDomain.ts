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
 const N=Math.max(5,Math.ceil(Math.max(...width)/1.35)+1),hard:number[][]=[],roof:number[][]=[],state:number[][]=[];
 let missing=0;
 for(let i=0;i<rows;i++){
  const q=source[i],depth=Array.from({length:N},(_,j)=>posterior(q.sections,sign*width[i]*j/(N-1)));
  // A lateral chart limit may lie just beyond the last tissue sample;
  // extend the nearest actual support into this narrow normal sheath.
  // Across genuine internal gaps the shared concave sheet bridges.
  if(q.medialAnchorDepthMm!==undefined)depth[0]=Math.max(depth[0],q.medialAnchorDepthMm);
  const first=depth.findIndex(finite);let last=depth.length-1;while(last>=0&&!finite(depth[last]))last--;
  if(first<0)throw Error('No posterior support in PRS row '+i);
  const prior=depth.slice();for(let j=0;j<first;j++)prior[j]=depth[first];for(let j=last+1;j<N;j++)prior[j]=depth[last];
  missing+=depth.filter(v=>!finite(v)).length;hard.push(depth);const r=posteriorFascialRoof(prior);roof.push(r);state.push(r.slice());
 }
 const at=(i:number,j:number)=>[sign*width[i]*j/(N-1),source[i].y,-state[i][j]] as Vec3;
 const atX=(i:number,x:number)=>{const t=clamp(x/width[i]*(N-1),0,N-1),j=Math.min(N-2,Math.floor(t));return mix(state[i][j],state[i][j+1],t-j);};
 // Geometric membrane energy with a physical-coordinate neighbor
 // stencil. Smooth only posteriorly from the hard sectional roof.
 // The medial bony anchor remains fixed; other directions may bridge
 // a true anatomical gap rather than copying every individual bulge.
 const ay=(axialLengthMm/Math.max(.1,step))**2;
 for(let pass=0;pass<200;pass++)for(let i=0;i<rows;i++)for(let j=1;j<N;j++){
  const x=width[i]*j/(N-1),dx=width[i]/(N-1),ax=(axialLengthMm*.5/Math.max(.1,dx))**2,
   a=atX(Math.max(0,i-1),x),b=atX(Math.min(rows-1,i+1),x),c=state[i][j-1],d=state[i][Math.min(N-1,j+1)],
   desired=(roof[i][j]+ay*(a+b)+ax*(c+d))/(1+2*ay+2*ax);
  state[i][j]=Math.max(roof[i][j],mix(state[i][j],desired,.75));
 }
 const nodes:RadialSheetNode[][]=[];let maxBridge=0,maxSectionBridge=0,maxThickness=0,maxResidual=0;
 for(let i=0;i<rows;i++){
  const row:RadialSheetNode[]=[];for(let j=0;j<N;j++){
   const p=at(i,j),A=difference(at(Math.min(rows-1,i+1),j),at(Math.max(0,i-1),j)),B=difference(at(i,Math.min(N-1,j+1)),at(i,Math.max(0,j-1))),n=cross(A,B),cosine=Math.max(.25,Math.abs(dot(n,[0,0,-1]))/Math.max(.001,Math.hypot(...n))),t=thickness/cosine;
   const h=hard[i][j];if(finite(h)){maxSectionBridge=Math.max(maxSectionBridge,roof[i][j]-h);maxResidual=Math.max(maxResidual,h-state[i][j]);}
   maxBridge=Math.max(maxBridge,state[i][j]-roof[i][j]);maxThickness=Math.max(maxThickness,t);
   row.push({inner:state[i][j],thickness:t,prior:roof[i][j],cell:{x:p[0],y:p[1],z:0,dx:0,dz:-1,metric:1,sourceY:p[1],sourceAngle:j/(N-1),cortex:[]}});
  }nodes.push(row);
 }
 return {nodes,reference:{stations:rows,rays:N,axialStepMm:step,maxTransverseStepMm:Math.max(...width)/(N-1),minActualWidthMm:Math.min(...rawWidth),maxActualWidthMm:Math.max(...rawWidth),maxLateralBridgeMm:Math.max(...width.map((v,i)=>v-rawWidth[i])),maxSectionBridgeMm:maxSectionBridge,maxLongitudinalBridgeMm:maxBridge,missingSupportNodes:missing,maxNormalCorrectedDepthMm:maxThickness,maxNodeConstraintResidualMm:maxResidual,geometricRelaxationLengthMm:axialLengthMm}};
}
