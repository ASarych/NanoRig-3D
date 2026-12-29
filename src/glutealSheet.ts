// Posterior/lateral muscle sheets generated in the actual pelvis and
// proximal femur frame. Preserve the independently predicted volume
// without permitting unconstrained lateral section inflation.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {MuscleAttachment,MuscleGeometry,TissueMesh} from './bodySoftTissue.ts';
import {GLUTEAL_SHEET_FIT as FIT} from './glutealSheetFit.ts';
import {corticalBins,cortexAt,shell,point,volume,type RadialObstacle,type RadialSheetCell,type RadialSheetNode,type RadialInterval} from './abdominalWall.ts';
import {localSAT,localSkin} from './skinFit.ts';
import {sagittalProfile} from './skinSurfaceFit.ts';
type Side='left'|'right';
type Name='Gluteus medius'|'Gluteus maximus';
type SourceRow=readonly [number,number,number,readonly (readonly [number,number])[]];
type Target={volume:number;model:string;r2:number|null};
type Attachment={origin:MuscleAttachment;insertion:MuscleAttachment;target:Target};
const names:Name[]=['Gluteus medius','Gluteus maximus'],source=FIT.muscles as unknown as Record<Name,readonly SourceRow[]>,R=FIT.reference;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(x:number)=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const dist=(a:Vec3,b:Vec3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[3*i],m.positions[3*i+1],m.positions[3*i+2]];
function span(m:TissueMesh,k:number){let lo=Infinity,hi=-Infinity;for(let i=k;i<m.positions.length;i+=3){lo=Math.min(lo,m.positions[i]);hi=Math.max(hi,m.positions[i]);}return hi-lo;}
function maxAbs(m:TissueMesh,k:number){let v=0;for(let i=k;i<m.positions.length;i+=3)v=Math.max(v,Math.abs(m.positions[i]));return v;}
export function sampleLegacyGlutealSection(name:Name,y:number,a:number){
 const rows=source[name];if(y<rows[0][0]-1e-5||y>rows.at(-1)![0]+1e-5)return;
 let i=1;while(i<rows.length-1&&y>rows[i][0])i++;
 const u=rows[i-1],v=rows[i],t=clamp((y-u[0])/(v[0]-u[0]),0,1),lo=mix(u[1],v[1],t),hi=mix(u[2],v[2],t);
 if(a<lo-1e-8||a>hi+1e-8||hi-lo<1e-6)return;
 const f=clamp((a-lo)/(hi-lo),0,1),at=(row:SourceRow,k:0|1)=>{
  const n=row[3].length,q=f*(n-1),j=Math.min(n-2,Math.floor(q));return mix(row[3][j][k],row[3][j+1][k],q-j);
 };
 return [mix(at(u,0),at(v,0),t),mix(at(u,1),at(v,1),t)] as const;
}
type Cell=RadialSheetCell&{cap:number;};
type Node=RadialSheetNode&{cell:Cell;};
export function externalGlutealRadius(r:AnatomyRig,side:Side,y:number,cz:number,dx:number,dz:number,ext:Record<string,number>){
 const b=r.body[side],s=side==='left'?1:-1,f=clamp((b.hip[1]-y)/(b.hip[1]-b.knee[1]),0,.5),blend=smooth((b.hip[1]-y-24)/90);
 const axisX=mix(b.hip[0],b.knee[0],f),axisZ=mix(b.hip[2],b.knee[2],f),q=sagittalProfile(r,y);
 const X=axisX*blend,Z=mix(q.skeletalZ+q.offset*ext.buttockdepth,axisZ,blend),
  fat=mix(localSAT(r.params.sexProfile,'buttock',0),localSAT(r.params.sexProfile,'thighOuter',0),blend),
  cutis=mix(localSkin(r.params.sexProfile,'buttock'),localSkin(r.params.sexProfile,'thighOuter'),blend),reserve=cutis+.30*fat,
  a=Math.max(20,mix(ext.hipbreadth/2,ext.thighcircumference/(2*Math.PI),blend)-reserve),
  h=Math.max(20,mix(ext.buttockdepth/2,ext.thighcircumference/(2*Math.PI),blend)-reserve);
 const A=dx*dx/(a*a)+dz*dz/(h*h),B=2*(-X*dx/(a*a)+(cz-Z)*dz/(h*h)),C=X*X/(a*a)+(cz-Z)**2/(h*h)-1,D=B*B-4*A*C;
 if(D>=0){const rr=(-B+Math.sqrt(D))/(2*A);if(rr>0)return rr;}
 // A lateral ray missing a side-specific thigh ellipse is outside
 // its independent envelope. Retain a compact bound rather than
 // invent an unrestricted radius.
 return Math.max(5,Math.abs(X)+a)*Math.max(.25,Math.abs(dx));
}
export function buildGlutealLayers(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,ext:Record<string,number>,attachments:Record<Name,Attachment>,neighbors:MuscleGeometry[]){
 const sign=side==='left'?1:-1,b=r.body[side],p=bones.get(side+'.osCoxae')!,px=maxAbs(p,0)/R.sourcePelvisHalfBreadthMm,pz=span(p,2)/R.sourcePelvisAPSpanMm,
  hx=Math.abs(b.hip[0])/R.sourceHipX,hipY=b.hip[1],crestY=b.iliacCrest[1],l5=r.vertebrae.find(v=>v.id==='L5')!.center;
 const boneObstacles:RadialObstacle[]=[side+'.osCoxae','sacrum',side+'.femur'].flatMap(id=>bones.has(id)?[{mesh:bones.get(id)!,kind:'bone' as const}]:[]);
 const deep=neighbors.filter(m=>m.name==='Gluteus minimus').map(m=>({mesh:m,kind:'deep' as const}));
 const ham=neighbors.filter(m=>['Biceps femoris long head','Semimembranosus','Semitendinosus'].includes(m.name)).map(m=>({mesh:m,kind:'deep' as const}));
 const medBins=corticalBins([...boneObstacles,...deep]),maxBins=corticalBins([...boneObstacles,...deep,...ham]);
 const low=Math.min(...names.map(k=>source[k][0][0])),high=Math.max(...names.map(k=>source[k].at(-1)![0])),H=Math.ceil((high-low)/5)+1,N=72;
 const grid:Cell[][]=Array.from({length:H},(_,i)=>{
  const sy=mix(low,high,i/(H-1)),above=sy>=R.sourceHipY,
   fraction=above?(sy-R.sourceHipY)/(R.sourceIliacCrestY-R.sourceHipY):(R.sourceHipY-sy)/(R.sourceHipY-R.sourceKneeYProxy),
   y=above?mix(hipY,crestY,fraction):mix(hipY,b.knee[1],fraction),
   cz=above?mix(b.hip[2],l5[2],clamp((sy-R.sourceHipY)/(R.sourceL5BodyYZ[0]-R.sourceHipY),0,1)):mix(b.hip[2],b.knee[2],fraction),
   xScale=mix(px,hx,smooth((R.sourceHipY-sy)/(R.sourceHipY-R.sourceKneeYProxy)*3));
  return Array.from({length:N+1},(_,j)=>{
   const a=-Math.PI/2+j*Math.PI/N,x=Math.cos(a)*xScale,z=Math.sin(a)*pz,metric=Math.hypot(x,z),dx=sign*x/metric,dz=z/metric;
   return {y,z:cz,dx,dz,metric,sourceY:sy,sourceAngle:a,cortex:[],cap:externalGlutealRadius(r,side,y,cz,dx,dz,ext)};
  });
 });
 function getObstacles(bins:ReturnType<typeof corticalBins>){
  const all=grid.map(row=>row.map(c=>cortexAt(bins,c.y,c.z,c.dx,c.dz)));
  // local actual cortical samples across a single generated cell
  return all.map((row,i)=>row.map((v,j)=>{
   const out:RadialInterval[]=v.slice();
   for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)if(di||dj)for(const [a,b,k]of all[i+di]?.[j+dj]??[])if(k==='bone')out.push([Math.max(0,a-.5),b+.5,k]);
   return out;
  }));
 }
 const medObs=getObstacles(medBins),maxObs=getObstacles(maxBins);
 function build(name:Name,obs:RadialInterval[][][],previous:(Node|undefined)[][]|undefined,extra:number,factor:number){
  const nodes=grid.map((row,i)=>row.map((c,j)=>{
   const a=sampleLegacyGlutealSection(name,c.sourceY,c.sourceAngle);if(!a)return undefined;
   const prior=a[0]*c.metric,q=previous?.[i][j];
   let inner=Math.max(.3,prior,q?q.inner+q.thickness+.20:0);
   // The gluteal muscles are posterior/lateral to their named
   // current cortex and to the deep actual neighboring support.
   for(const [,outer]of obs[i][j])inner=Math.max(inner,outer+.35);
   const cap=Math.max(.15,c.cap+extra-inner),desired=Math.max(.15,a[1]*c.metric*factor),
    thickness=Math.min(cap,desired);
   return {cell:c,inner,thickness,prior};
  }));
  const mesh=shell(nodes),ml=Math.abs(volume(mesh));return {nodes,mesh,ml};
 }
 function fitted(name:Name,obs:RadialInterval[][][],previous:(Node|undefined)[][]|undefined){
  const target=attachments[name].target.volume;
  // A source external envelope is an independent packing reference,
  // not a license to violate muscle volume. Find its minimal radial
  // expansion needed to contain the target with current real cortex.
  // Independent target/source reconstructed volume ratio bounds the
  // thickness control: do not flatten the whole source sheet into
  // a saturated external envelope merely to force a small cap.
  const sourceVolume=build(name,obs,previous,Infinity,1).ml;
  let factorLimit=Math.max(1,target/Math.max(.001,sourceVolume));
  while(build(name,obs,previous,Infinity,factorLimit).ml<target)factorLimit*=2;
  function saturated(extra:number){return build(name,obs,previous,extra,factorLimit);}
  let extra=0;
  if(saturated(0).ml<target){
   let hi=5;while(saturated(hi).ml<target&&hi<200)hi*=2;let lo=0;
   for(let i=0;i<18;i++){const m=(lo+hi)/2;if(saturated(m).ml<target)lo=m;else hi=m;}extra=hi+.08;
  }
  let lo=.001,hi=factorLimit;
  for(let i=0;i<28;i++){const f=(lo+hi)/2;if(build(name,obs,previous,extra,f).ml<target)lo=f;else hi=f;}
  const q=build(name,obs,previous,extra,(lo+hi)/2),centerline:Vec3[]=[];
  for(const row of q.nodes){const a=row.filter((x):x is Node=>!!x);if(a.length){const b=a[a.length>>1],u=point(b,false),v=point(b,true);centerline.push(u.map((x,k)=>(x+v[k])/2) as Vec3);}}
  const a=attachments[name],m:MuscleGeometry={id:side+'.muscle.'+name.toLowerCase().replace(' ','_'),name,side,region:'hip',...q.mesh,volumeTargetMl:target,actualVolumeMl:q.ml,volumeModel:a.target.model+' + actual source posterior/lateral pelvic sheet; bounded independent external reference',sourceR2:a.target.r2,
   origin:a.origin,insertion:a.insertion,centerline,tendonMeshes:[],bellyLengthMm:centerline.slice(1).reduce((n,p,i)=>n+dist(centerline[i],p),0),
   maxBellyShiftMm:Math.max(...q.nodes.flatMap(row=>row.flatMap(x=>x?[Math.abs(x.inner-x.prior)]:[]))),
   reference:{externalReferenceExpansionMm:extra,maxActualLateralExtentMm:maxAbs(q.mesh,0),sourceExternalHipHalfBreadthMm:ext.hipbreadth/2,sourceThicknessFactor:(lo+hi)/2,sourceReconstructedVolumeMl:sourceVolume,sourceVolumeRatioThicknessLimit:factorLimit}};
  return {nodes:q.nodes,m};
 }
 const med=fitted('Gluteus medius',medObs,undefined),max=fitted('Gluteus maximus',maxObs,med.nodes);
 return [max.m,med.m];
}
