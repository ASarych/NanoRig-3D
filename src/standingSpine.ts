// Standing sagittal articulation from actual bony dimensions and sacral
// base. Sources: Hasegawa et al. EOS + force plate 136 asymptomatic adults
// (doi:10.1111/joa.12586); Yukawa et al. standing 627 (doi:10.31616/asj.2018.0187);
// PI/age-conditioned L1-S1 target, doi:10.1007/s00586-016-4702-2.
import type {Vec3,SexProfile} from './anatomy.ts';
import type {VertebraSpec} from './spine.ts';
const rad=Math.PI/180,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1),sq=(x:number)=>x*x;
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],scale=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s],sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const ap=(a:number):Vec3=>[0,Math.sin(a),Math.cos(a)],normal=(a:number):Vec3=>[0,Math.cos(a),-Math.sin(a)];
// Yukawa Fig. 3 graph-read approximately to 0.5°; rows are age decades,
// columns S1/L5..L1/T12. Exact global LL values/SD from Table 3 below.
const LOCAL={female:[[18.5,16,11,7,1.5,-1],[18.5,15,11,7,2.5,-.5],[18.5,15.5,11,7.5,2,-.5],[18.5,14,11,7,3,-.5],[20.5,14,11,5.5,2,-1],[21.5,12.5,9.5,5,-.5,-2.5]],male:[[21,14.5,9,6.5,1,-1.5],[20.5,14.5,10,6,.5,-1],[19.5,14.5,10.5,5.5,.5,-1.5],[18.5,14,10,5.5,2,-1.5],[21,12.5,9.5,5,1,-2],[21.5,12,8,4,-.5,-2]]} as const;
const GLOBAL_LL={female:[[52.6,12.8],[52.7,10.3],[54.1,10.3],[51.5,10.2],[52.2,10.9],[46.8,13.1]],male:[[49.4,8.6],[48.6,11.2],[48.3,9.9],[50.5,9.1],[48.5,13.1],[42.2,14.8]]} as const;
function ageRow(rows:readonly (readonly number[])[],age:number){const q=clamp((age-25)/10,0,5),i=Math.min(4,Math.floor(q)),f=q-i;return rows[i].map((x,j)=>mix(x,rows[i+1][j],f));}
interface Aligned extends VertebraSpec {lowerAngle:number;upperAngle:number;upperPoint:Vec3;}
export interface StandingAlignmentReceipt {
 ageYears:number;pelvicIncidenceDeg:number;sacralSlopeDeg:number;pelvicTiltDeg:number;sourceL1S1TargetDeg:number;sourceT12S1MeanDeg:number;sourceT12S1SDDeg:number;sourceKyphosisDeg:number;sourceSVAmm:number;
 actualL1S1Deg:number;actualT12S1Deg:number;actualKyphosisDeg:number;actualSVAmm:number;actualT7RelativeHipMm:number;actualL4RelativeHipMm:number;actualC7SlopeDeg:number;actualC3PitchDeg:number;
 sourceT7RelativeHipMm:number;sourceL4RelativeHipMm:number;sourceC7SlopeDeg:number;minDiscEdgeGapMm:number;discAnglesDeg:number[];sourceLumbarDiscAnglesDeg:number[];numericallyBoundedDiscs:string[];
 optimizationLoss:number;}
export function solveStandingSpine(template:VertebraSpec[],s1Anterior:Vec3,s1Posterior:Vec3,hip:Vec3,sex:SexProfile,age:number){
 const sac=scale(add(s1Anterior,s1Posterior),.5),initial=Math.atan2(s1Anterior[1]-s1Posterior[1],s1Anterior[2]-s1Posterior[2]),ss=-initial/rad,pt=Math.atan2(hip[2]-sac[2],sac[1]-hip[1])/rad,pi=ss+pt,
  lumbarPrior=ageRow(LOCAL[sex],age),[llMean,llSD]=ageRow(GLOBAL_LL[sex],age),llPrior=32.9+.60*pi-.23*clamp(age,20,69),
  kyph=(sex==='female'?41:43.7)+.1918*(clamp(age,20,69)-39.7),sva=(sex==='female'?3:-6)+.781*(clamp(age,20,69)-39.7),t7Target=-64,l4Target=-8,c7Slope=19.8;
 const N=template.length;
 const dims=template.map((b,i)=>{const d=b.dimensions,h=(d.VBHa+d.VBHp)/2,dep=(d.EPDu+d.EPDl)/2,slope=Math.atan2(d.VBHa-d.VBHp,2*dep),prevDepth=i?template[i-1].dimensions.EPDu:Math.hypot(...sub(s1Anterior,s1Posterior)),chord=(prevDepth+d.EPDl)/2,
  mid=b.discBelowMm,limit=Math.atan2(2*Math.max(.15,mid-.65),Math.max(prevDepth,d.EPDl))/rad;
  return {h,mid,slope,chord,limit};});
 const build=(angles:number[])=>{let below=sac,a=initial;const out:Aligned[]=[];
  for(let i=0;i<N;i++){const b=template[i],d=dims[i],p=a+angles[i]*rad,pitch=p+d.slope,up=pitch+d.slope,
   bottom=add(below,scale(normal(a),d.mid)),center=add(bottom,scale(normal(pitch),d.h/2)),upper=add(center,scale(normal(pitch),d.h/2)),contrast=Math.tan(angles[i]*rad)*d.chord;
   out.push({...b,center,pitchRad:pitch,discRegistration:{below,normal:normal(a),ap:ap(a),target:[d.mid+contrast/2,d.mid,d.mid-contrast/2],chord:d.chord},lowerAngle:p,upperAngle:up,upperPoint:upper});below=upper;a=up;}
  return out;};
 const receipt=(v:Aligned[])=>{const q=(id:string)=>v.find(b=>b.id===id)!;
  return {actualL1S1Deg:(q('L1').upperAngle-initial)/rad,actualT12S1Deg:(q('T12').upperAngle-initial)/rad,actualKyphosisDeg:(q('T12').lowerAngle-q('T1').upperAngle)/rad,
   actualSVAmm:q('C7').center[2]-s1Posterior[2],actualT7RelativeHipMm:q('T7').center[2]-hip[2],actualL4RelativeHipMm:q('L4').center[2]-hip[2],actualC7SlopeDeg:-q('C7').upperAngle/rad,actualC3PitchDeg:q('C3').pitchRad/rad};};
 const loss=(angles:number[])=>{const v=build(angles),s=receipt(v);let q=2*sq((s.actualL1S1Deg-llPrior)/11)+sq((s.actualT12S1Deg-llMean)/llSD)+2*sq((s.actualKyphosisDeg-kyph)/(sex==='female'?10.2:9))+
   6*sq((s.actualSVAmm-sva)/23)+5*sq((s.actualT7RelativeHipMm-t7Target)/23)+2*sq((s.actualL4RelativeHipMm-l4Target)/23)+sq((s.actualC7SlopeDeg-c7Slope)/8.6)+sq(s.actualC3PitchDeg/5);
  const t7=v.find(b=>b.id==='T7')!,thoracic=v.filter(b=>b.id.startsWith('T')),posterior=Math.min(...thoracic.map(b=>b.center[2]));
  // EOS pooled kyphotic apex is T7, not an arbitrary upper thoracic ridge.
  q+=2*sq((t7.center[2]-posterior)/10);
  // Source local lumbar angles are approximate graph measurements;
  // these are numerical regularization weights, not measured SDs.
  for(let i=0;i<6;i++)q+=.30*sq((angles[i]-lumbarPrior[i])/6);
  // Smooth distributed thoracic/cervical curvature without inventing
  // measured per-level angles. Avoid localized rotations at one disc.
  for(let i=7;i<N;i++){const a=v[i].pitchRad/rad-v[i-1].pitchRad/rad,b=v[i-1].pitchRad/rad-v[i-2].pitchRad/rad;q+=.10*sq((a-b)/3);}
  for(let i=6;i<N;i++)q+=.02*sq(angles[i]/6);
  return q;};
 const initialAngles=Array.from({length:N},(_,i)=>i<6?lumbarPrior[i]:0).map((x,i)=>clamp(x,-dims[i].limit,dims[i].limit));
 let v0=build(initialAngles),t12=v0[5],t1Index=template.findIndex(x=>x.id==='T1'),c7Index=t1Index+1;
 const desiredThoracicEnd=t12.lowerAngle-kyph*rad,currentEnd=v0[t1Index].upperAngle,change=(desiredThoracicEnd-currentEnd)/rad/Math.max(1,t1Index-5);
 for(let i=6;i<=t1Index;i++)initialAngles[i]=clamp(change,-dims[i].limit,dims[i].limit);
 v0=build(initialAngles);const changeC=-v0.at(-1)!.pitchRad/rad/Math.max(1,N-c7Index);
 for(let i=c7Index;i<N;i++)initialAngles[i]=clamp(changeC,-dims[i].limit,dims[i].limit);
 let angles=initialAngles,best=loss(angles);
 const tryDelta=(i:number,j:number|undefined,z:number)=>{const a=angles.slice();a[i]=clamp(a[i]+z,-dims[i].limit,dims[i].limit);if(j!==undefined)a[j]=clamp(a[j]-z,-dims[j].limit,dims[j].limit);const l=loss(a);if(l<best-1e-8){angles=a;best=l;return true;}return false;};
 for(const step of [4,2,1,.5,.25,.125])for(let pass=0;pass<18;pass++){
   let improved=false;
   for(let k=0;k<N;k++){const i=pass%2?N-1-k:k;improved=tryDelta(i,undefined,step)||improved;improved=tryDelta(i,undefined,-step)||improved;}
   // Compensating neighboring and distant joints allow global balance
   // to change without an unnecessary change of total curvature.
   if(pass%2===0)for(let i=0;i<N-1;i++)for(const j of [i+1,Math.min(N-1,i+4)]){improved=tryDelta(i,j,step)||improved;improved=tryDelta(i,j,-step)||improved;}
   if(!improved)break;
 }
 const v=build(angles),s=receipt(v),edge=Math.min(...v.flatMap(q=>q.discRegistration!.target));
 const alignment:StandingAlignmentReceipt={ageYears:age,pelvicIncidenceDeg:pi,sacralSlopeDeg:ss,pelvicTiltDeg:pt,sourceL1S1TargetDeg:llPrior,sourceT12S1MeanDeg:llMean,sourceT12S1SDDeg:llSD,sourceKyphosisDeg:kyph,sourceSVAmm:sva,...s,sourceT7RelativeHipMm:t7Target,sourceL4RelativeHipMm:l4Target,sourceC7SlopeDeg:c7Slope,minDiscEdgeGapMm:edge,discAnglesDeg:angles,sourceLumbarDiscAnglesDeg:lumbarPrior,numericallyBoundedDiscs:template.filter((_,i)=>Math.abs(angles[i])>dims[i].limit-.20).map(b=>b.id),optimizationLoss:best};
 const vertebrae:VertebraSpec[]=v.map(({lowerAngle,upperAngle,upperPoint,...b})=>b);return {vertebrae,alignment};
}
