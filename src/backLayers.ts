// Source-measured posterior axial muscle compartments.
// Individual donor intervals are registered to actual current cortical
// coordinates, layered and solved jointly to independent group volumes.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh,MuscleGeometry,MuscleAttachment} from './bodySoftTissue.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import {corticalBins,cortexAt,cortexSectionsAt,cortexFromSections,shell,type RadialObstacle,type RadialSheetCell,type RadialSheetNode} from './abdominalWall.ts';
import {BACK_MUSCLE_SOURCE as SRC} from './backMuscleSource.ts';
import {multiIntervalBackMesh,multiIntervalBackImplicit,type BackRadialFrame,type BackRadialIntervals} from './backRadialMesh.ts';
import {combinedImplicit,emptyMesh} from './implicitSurface.ts';
import {UPPER_MUSCLE_PROFILES} from './upperMuscleProfiles.ts';
import {lumbarFit,linearSlabVolume,actualSlabVolume,type LumbarGroup} from './backLumbarFit.ts';
import {refineBackCorticalDomain,type CorticalDomainReceipt,type CorticalDomainCache} from './backCorticalDomain.ts';
type Side='left'|'right';
export type BackGroup='Multifidus'|'Erector spinae'|'Rhomboid'|'Levator scapulae';
type Target={volume:number;model:string;r2:number|null};
type Bounds={lo:Vec3;hi:Vec3;extent:Vec3};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(x:number)=>{const q=clamp(x,0,1);return q*q*(3-2*q);};
function bbox(m:TissueMesh):Bounds{
 const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<m.positions.length;i+=3)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],m.positions[i+j]);hi[j]=Math.max(hi[j],m.positions[i+j]);}
 return {lo,hi,extent:lo.map((x,j)=>hi[j]-x) as Vec3};
}
function currentSacrum(m:TissueMesh,b:Bounds,fraction:number){
 const y=b.lo[1]+fraction*b.extent[1],p:number[]=[];
 for(let i=0;i<m.positions.length;i+=3)if(Math.abs(m.positions[i+1]-y)<6&&Math.abs(m.positions[i])<b.extent[0]*.2)p.push(m.positions[i+2]);
 const z=p.length?(Math.max(...p)+Math.min(...p))/2:(b.lo[2]+b.hi[2])/2;
 return {y,z};
}
function exactVolume(m:TissueMesh){
 if(m.implicit)return m.implicit.signedVolumeMl;
 if(!m.positions.length)return 0;const o=m.positions.slice(0,3);let s=0;
 for(let i=0;i<m.indices.length;i+=3){
  const a=m.indices[i]*3,b=m.indices[i+1]*3,c=m.indices[i+2]*3,p=[m.positions[a]-o[0],m.positions[a+1]-o[1],m.positions[a+2]-o[2]],q=[m.positions[b]-o[0],m.positions[b+1]-o[1],m.positions[b+2]-o[2]],r=[m.positions[c]-o[0],m.positions[c+1]-o[1],m.positions[c+2]-o[2]];
  s+=p[0]*(q[1]*r[2]-q[2]*r[1])+p[1]*(q[2]*r[0]-q[0]*r[2])+p[2]*(q[0]*r[1]-q[1]*r[0]);
 }
 return s/6000;
}
function join(meshes:TissueMesh[]):TissueMesh{
 if(meshes.every(m=>m.implicit||!m.positions.length)){const parts=meshes.filter(m=>m.implicit);return parts.length?{...emptyMesh(),implicit:combinedImplicit(parts)}:emptyMesh();}
 const p=new Float32Array(meshes.reduce((n,m)=>n+m.positions.length,0)),i=new Uint32Array(meshes.reduce((n,m)=>n+m.indices.length,0));let po=0,io=0;
 for(const m of meshes){const flip=exactVolume(m)<0;p.set(m.positions,po);for(let j=0;j<m.indices.length;j+=3){i[io+j]=m.indices[j]+po/3;i[io+j+1]=m.indices[j+(flip?2:1)]+po/3;i[io+j+2]=m.indices[j+(flip?1:2)]+po/3;}po+=m.positions.length;io+=m.indices.length;}
 return {positions:p,indices:i};
}
export function buildBackLayers(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,cartilage:CartilageSolid[],otherDeep:MuscleGeometry[],targets:Record<BackGroup,Target>,
 origins:Record<BackGroup,MuscleAttachment>,insertions:Record<BackGroup,MuscleAttachment>,implicitBack=false,timings?:Record<string,number>):MuscleGeometry[]{
 let phase=performance.now();const mark=(key:string)=>{if(timings){timings[side+'.back.'+key]=performance.now()-phase;phase=performance.now();}};
 const sign=side==='left'?1:-1,source=SRC,groups=['Multifidus','Erector spinae','Rhomboid','Levator scapulae'] as const;
 const bounds=new Map<string,Bounds>();
 for(const [id,m]of bones)if(/^[CTL]\d+$/.test(id)||id==='sacrum'||id===side+'.rib6'||id===side+'.scapula')bounds.set(id,bbox(m));
 const anch=source.anchors.map(q=>{
  const id=q.bone==='sacrumLower'?'sacrum':q.bone,b=bounds.get(id)!,m=bones.get(id)!;
  const a=id==='sacrum'?currentSacrum(m,b,q.bone==='sacrumLower'?.25:.75):id==='C1'||id==='C2'?{y:r.craniovertebral[id==='C1'?'atlas':'axis'].center[1],z:r.craniovertebral[id==='C1'?'atlas':'axis'].center[2]}:{y:r.vertebrae.find(x=>x.id===id)!.center[1],z:r.vertebrae.find(x=>x.id===id)!.center[2]};
  return {source:q.yMm,y:a.y,z:a.z,xScale:b.extent[0]/q.lateralWidthMm,zScale:b.extent[2]/q.apDepthMm};
 });
 const interpolate=(y:number,key:'y'|'z'|'xScale'|'zScale')=>{
  let i=1;while(i<anch.length-1&&y>anch[i].source)i++;const a=anch[i-1],b=anch[i],t=(y-a.source)/Math.max(.001,b.source-a.source);
  return mix(a[key],b[key],t);
 };
 const rib=bounds.get(side+'.rib6')!,ribX=Math.max(Math.abs(rib.lo[0]),Math.abs(rib.hi[0]))/UPPER_MUSCLE_PROFILES.sourceRib6LateralExtentMm,ribZ=rib.extent[2]/UPPER_MUSCLE_PROFILES.sourceRib6APExtentMm;
 const obstacles:RadialObstacle[]=[...[...bones.entries()].filter(([id])=>/^[CTL]\d+$/.test(id)||id==='sacrum'||id.startsWith(side+'.rib')||id===side+'.scapula'||id===side+'.clavicle'||id===side+'.osCoxae').map(([id,mesh])=>({id,mesh,kind:'bone' as const})),...cartilage.filter(q=>q.kind==='disc'||q.side===side&&(q.kind==='costal'||q.boneIds.includes(side+'.scapula'))).map(mesh=>({id:mesh.id,mesh,kind:'bone' as const})),...otherDeep.map(mesh=>({id:mesh.id,mesh,kind:'deep' as const}))];
 const bins=corticalBins(obstacles),partTargets=source.parts.map(p=>targets[p.group as BackGroup].volume*p.sourceVolumeMl/source.parts.filter(q=>q.group===p.group).reduce((n,q)=>n+q.sourceVolumeMl,0));
 type Input={part:number;lo:number;hi:number;metric:number;prior:number;supportSeed:number;originalSeed:number;anchored:boolean;nominal:number;};
 type Frame=BackRadialFrame&{metric:number;angle:number;cortex:ReturnType<typeof cortexAt>;cortexComputed:boolean;input:Input[]};
 const frames:Frame[][]=source.rows.map(row=>{
  const y=interpolate(row.sourceY,'y'),z=interpolate(row.sourceY,'z'),sx=interpolate(row.sourceY,'xScale'),sz=interpolate(row.sourceY,'zScale');
  return source.anglesRad.map(angle=>{
   // Local posterior cortical size controls medial muscles. Lateral
   // components transition to independent current thoracic width/depth.
   const lateral=smooth(Math.abs(Math.cos(angle))),x=Math.cos(angle)*mix(sx,ribX,lateral),zz=Math.sin(angle)*mix(sz,ribZ,lateral),metric=Math.hypot(x,zz),dx=sign*x/metric,dz=zz/metric;
   return {y,z,dx,dz,metric,angle,cortex:[],cortexComputed:false,input:[]};
  });
 });
 const sections=frames.map(row=>cortexSectionsAt(bins,row[0].y,row[0].z));
 for(let i=0;i<source.rows.length;i++)for(const row of source.rows[i].parts)for(const [j,rays]of row.rays){
  const f=frames[i][j];if(!f.cortexComputed){f.cortex=cortexFromSections(sections[i],f.dx,f.dz);f.cortexComputed=true;}
  for(const [lo,hi,ref,rr]of rays){
   const prior=lo*f.metric,id=ref?.startsWith('left.')?side+ref.slice(4):ref,c=f.cortex.filter(q=>q[3]===id&&q[2]==='bone');
   let supportSeed=prior,anchored=false;
   if(ref&&rr!==null&&c.length){
    const q=c.reduce((a,b)=>Math.abs(b[1]-rr*f.metric)<Math.abs(a[1]-rr*f.metric)?b:a);
    supportSeed=q[1]+Math.max(.32,(lo-rr)*f.metric);anchored=true;
   }
   f.input.push({part:row.part,lo,hi,metric:f.metric,prior,supportSeed,originalSeed:supportSeed,anchored,nominal:Math.max(.02,(hi-lo)*f.metric)});
  }
 }
 for(const row of frames)for(const f of row)f.input.sort((a,b)=>a.lo-b.lo);
 // Registered cortical displacement is a soft spatial observation;
 // actual cortex still remains the hard obstacle below. A named
 // nearest cortical ray can vanish abruptly at a disc. Carry the
 // shared fascicle displacement continuously to adjacent overlapping
 // source branches, not an unrelated second radial interval.
 const inputNodes=frames.flatMap((row,i)=>row.flatMap((f,j)=>f.input.map(q=>({q,i,j,f}))));
 const links=inputNodes.map(({q,i,j,f})=>{
  const out:{q:Input;weight:number}[]=[];
  for(const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]){
   const g=frames[i+di]?.[j+dj];if(!g)continue;
   const match=g.input.filter(v=>v.part===q.part&&Math.min(v.hi,q.hi)>=Math.max(v.lo,q.lo)-.5*Math.min(v.hi-v.lo,q.hi-q.lo)).sort((a,b)=>Math.abs(a.lo+a.hi-q.lo-q.hi)-Math.abs(b.lo+b.hi-q.lo-q.hi))[0];
   if(!match)continue;
   const d=di?Math.abs(g.y-f.y):Math.max(.5,q.prior*Math.hypot(g.dx-f.dx,g.dz-f.dz)),L=Math.sqrt(Math.max(.2,q.nominal)*Math.max(1,q.prior));
   out.push({q:match,weight:clamp((L/Math.max(.5,d))**2,.1,6)});
  }
  return out;
 });
 for(let pass=0;pass<10;pass++){
  const next=inputNodes.map(({q},i)=>{
   const fidelity=q.anchored?2:.55,raw=q.originalSeed-q.prior;let n=fidelity*raw,w=fidelity;
   for(const v of links[i]){n+=v.weight*(v.q.supportSeed-v.q.prior);w+=v.weight;}
   return q.prior+n/w;
  });
  for(let i=0;i<inputNodes.length;i++)inputNodes[i].q.supportSeed=Math.max(.12,mix(inputNodes[i].q.supportSeed,next[i],.7));
 }
 const lumbar=lumbarFit(r,{'Multifidus':targets.Multifidus.volume,'Erector spinae':targets['Erector spinae'].volume}),
  regional=['Multifidus','Erector spinae'] as const,ys=frames.map(row=>row[0].y),
  regionalParts=Object.fromEntries(regional.map(name=>[name,source.parts.map((q,i)=>q.group===name?i:-1).filter(i=>i>=0)])) as Record<LumbarGroup,number[]>,
  regionalGoal=Object.fromEntries(regional.map(name=>[name,lumbar.groups[name].goalMl])) as Record<LumbarGroup,number>,
  tilt:Record<LumbarGroup,number>={'Multifidus':0,'Erector spinae':0};
 const nameOf=(i:number)=>source.parts[i].group as BackGroup;
 type Placement={part:number;inner:number;outer:number;sourceLo:number;sourceHi:number;prior:number;capLimited:boolean;anchored:boolean};
 type Grid=Placement[][][];
 const rowWeight=implicitBack?frames.map(row=>lumbar.weight(row[0].y)):undefined;
 const angleWeights=frames.map(row=>row.map((f,j)=>{const a=Math.atan2(f.dz,sign*f.dx),b=Math.atan2(row[Math.max(0,j-1)].dz,sign*row[Math.max(0,j-1)].dx),c=Math.atan2(row[Math.min(row.length-1,j+1)].dz,sign*row[Math.min(row.length-1,j+1)].dx);return (Math.abs(a-b)+Math.abs(c-a))*.5;}));
 function placed(factors:number[]){
  const grid:Grid=[],area=source.parts.map(()=>Array(frames.length).fill(0) as number[]);
  for(let i=0;i<frames.length;i++){const rr:Placement[][]=[];grid.push(rr);
   const scaleRow=rowWeight?source.parts.map((p,k)=>{const g=p.group,t=g==='Multifidus'||g==='Erector spinae'?tilt[g]:0;return clamp(factors[k]*Math.exp(t*rowWeight[i]),.015,18);}):undefined;
   for(let j=0;j<frames[i].length;j++){const f=frames[i][j],out:Placement[]=[];rr.push(out);let last:Placement|undefined,lastSource:Input|undefined;
    for(const q of f.input){
     let inner=q.supportSeed;
     if(last&&lastSource){const related=last.outer+Math.max(.22,(q.lo-lastSource.hi)*q.metric);inner=q.anchored?Math.max(inner,related):related;}
     // Source cortex identity sets the preferred attachment. The
     // actual local obstacle union remains hard when it intersects.
     const clearance=(k:string)=>k==='bone'?.32:.22;
     for(const [a,b,k]of f.cortex)if(a<=inner+clearance(k)&&b>=inner-clearance(k))inner=Math.max(inner,b+clearance(k));
     let cap=Infinity;
     for(const [a,,k]of f.cortex)if(a>inner+clearance(k))cap=Math.min(cap,a-clearance(k));
     const g=nameOf(q.part),t=g==='Multifidus'||g==='Erector spinae'?tilt[g]:0,scale=scaleRow?.[q.part]??clamp(factors[q.part]*Math.exp(t*lumbar.weight(f.y)),.015,18),nominal=q.nominal*scale,th=Math.max(.012,Math.min(nominal,cap-inner)),outer=inner+th,v={part:q.part,inner,outer,sourceLo:q.lo,sourceHi:q.hi,prior:q.prior,capLimited:th+1e-6<nominal,anchored:q.anchored};
     out.push(v);last=v;lastSource=q;
     area[q.part][i]+=.5*angleWeights[i][j]*(outer*outer-inner*inner);
    }
   }
  }
  const approx=area.map(a=>a.slice(1).reduce((n,v,i)=>n+(a[i]+v)*.5*(frames[i+1][0].y-frames[i][0].y),0)/1000);
  return {grid,approx,lumbarApprox:area.map(a=>linearSlabVolume(ys,a,lumbar.lo,lumbar.hi))};
 }
 mark('sourceRegistration');
 const factors=source.parts.map(()=>1),adjust=partTargets.slice();let estimate=placed(factors);
 const relax=(count:number)=>{
  for(let k=0;k<count;k++){
   const errors=estimate.approx.map((v,i)=>Math.abs(v/adjust[i]-1)),regionalErrors=regional.map(name=>Math.abs(regionalParts[name].reduce((n,i)=>n+estimate.lumbarApprox[i],0)/regionalGoal[name]-1));
   if(Math.max(...errors,...regionalErrors)<.007)break;
   for(const name of regional){
    const idx=regionalParts[name],full=idx.reduce((n,i)=>n+estimate.approx[i],0),vol=idx.reduce((n,i)=>n+estimate.lumbarApprox[i],0),dest=idx.reduce((n,i)=>n+adjust[i],0),
     odds=(a:number,b:number)=>Math.max(.001,a)/Math.max(.001,b-a);
    tilt[name]=clamp(tilt[name]+.48*Math.log(odds(regionalGoal[name],dest)/odds(vol,full)),-3.5,3.5);
   }
   for(let i=0;i<factors.length;i++)factors[i]=clamp(factors[i]*Math.pow(adjust[i]/Math.max(.001,estimate.approx[i]),.58),.025,18);
   estimate=placed(factors);
  }
 };
 relax(30);mark('approxVolumeRelax');
 let domainReceipt:CorticalDomainReceipt|undefined,domainCache:CorticalDomainCache|undefined,meshPass=0;
 function meshes(grid:Grid):TissueMesh[]{
  // Both MF and all ES constituents share an actual hard cortical
  // domain between original source sections and angular rays.
  // Source mesh volume correction below operates on this emitted field.
  const domain=refineBackCorticalDomain(frames,grid,bins,source.parts.length,domainCache,implicitBack);domainReceipt=domain.receipt;domainCache=domain.cache;mark('domain'+meshPass);
  const result=source.parts.map((p,index)=>{
   if(p.group==='Multifidus'||p.group==='Erector spinae')return implicitBack?multiIntervalBackImplicit(domain.frames,domain.rays[index],sign,.9,domain.masks[index],[lumbar.lo,lumbar.hi]):multiIntervalBackMesh(domain.frames,domain.rays[index],sign,.9,domain.masks[index]);
   const nodes:(RadialSheetNode|undefined)[][]=grid.map((row,i)=>row.map((v,j)=>{
    const q=v.find(x=>x.part===index);if(!q)return;const f=frames[i][j],cell:RadialSheetCell={y:f.y,z:f.z,dx:f.dx,dz:f.dz,metric:f.metric,sourceY:source.rows[i].sourceY,sourceAngle:f.angle,cortex:f.cortex};
    return {inner:q.inner,thickness:q.outer-q.inner,prior:q.prior,cell};
   }));const m=shell(nodes,true);
   // Keep source side distinction at the spinous midline.
   for(let i=0;i<m.positions.length;i+=3)m.positions[i]=sign*Math.max(.12,sign*m.positions[i]);
   return m;
  });mark('virtualFields'+meshPass);meshPass++;return result;
 }
 let actual=meshes(estimate.grid),volumes=actual.map(m=>Math.abs(exactVolume(m)));
 const actualRegional=()=>Object.fromEntries(regional.map(name=>[name,regionalParts[name].reduce((n,i)=>n+actualSlabVolume(actual[i],lumbar.lo,lumbar.hi),0)])) as Record<LumbarGroup,number>;
 let regionalVolumes=actualRegional();
 // Correct actual emitted total AND lumbar slab volumes, not a
 // transformed final mesh. Cohort measurement protocol remains explicit.
 if(volumes.some((v,i)=>Math.abs(v/partTargets[i]-1)>.02)||regional.some(name=>Math.abs(regionalVolumes[name]/lumbar.groups[name].goalMl-1)>.025)){
  for(let i=0;i<adjust.length;i++)adjust[i]*=partTargets[i]/Math.max(.001,volumes[i]);
  for(const name of regional)regionalGoal[name]*=lumbar.groups[name].goalMl/Math.max(.001,regionalVolumes[name]);
  relax(24);mark('correctedVolumeRelax');actual=meshes(estimate.grid);volumes=actual.map(m=>Math.abs(exactVolume(m)));regionalVolumes=actualRegional();
 }
 return groups.map(name=>{
  const parts=source.parts.map((q,i)=>q.group===name?i:-1).filter(i=>i>=0),m=join(parts.map(i=>actual[i])),target=targets[name],actualMl=Math.abs(exactVolume(m)),centerline:Vec3[]=[];
  let shift=0,caps=0,anchored=0,nodes=0;
  for(let i=0;i<estimate.grid.length;i++){
   let x=0,z=0,total=0;
   for(let j=0;j<estimate.grid[i].length;j++)for(const q of estimate.grid[i][j])if(parts.includes(q.part)){
    const f=frames[i][j],rr=(q.inner+q.outer)/2,w=(q.outer*q.outer-q.inner*q.inner)*angleWeights[i][j];
    x+=w*rr*f.dx;z+=w*(f.z+rr*f.dz);total+=w;shift=Math.max(shift,Math.abs(q.inner-q.prior));caps+=q.capLimited?1:0;anchored+=q.anchored?1:0;nodes++;
   }
   if(total>1e-9)centerline.push([x/total,frames[i][0].y,z/total]);
  }
  const details=parts.map(i=>({part:source.parts[i].part,sourceId:source.parts[i].sourceID,sourceMl:source.parts[i].sourceVolumeMl,targetMl:partTargets[i],actualMl:volumes[i],sourceRows:source.parts[i].acceptedRows,multi:source.parts[i].multi,factor:factors[i],vertices:actual[i].positions.length/3,triangles:actual[i].implicit?.virtualTriangles??actual[i].indices.length/3,implicitBytes:actual[i].implicit?.storedBytes??0}));
  return {id:side+'.muscle.'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),name,side,region:name==='Levator scapulae'?'shoulder':'torso',...m,volumeTargetMl:target.volume,actualVolumeMl:actualMl,volumeModel:target.model+' + primary spine-registered measured multi-interval back layers',sourceR2:target.r2,bellyLengthMm:centerline.slice(1).reduce((n,p,i)=>n+Math.hypot(...p.map((v,j)=>v-centerline[i][j])),0),origin:origins[name],insertion:insertions[name],centerline,tendonMeshes:[],maxBellyShiftMm:shift,reference:{sourceParts:JSON.stringify(details),...(name==='Multifidus'||name==='Erector spinae'?{lumbarMRI:JSON.stringify({actualMl:regionalVolumes[name],goal:lumbar.groups[name],lo:lumbar.lo,hi:lumbar.hi,ageYears:lumbar.ageYears,weightKg:lumbar.weightKg,weightIsCohortPrior:lumbar.weightIsCohortPrior,ageOutsideStudy:lumbar.ageOutsideStudy,tilt:tilt[name]})}:{}),...(domainReceipt&&(name==='Multifidus'||name==='Erector spinae')?{continuousCorticalDomain:JSON.stringify({...domainReceipt,partClippedRays:parts.map(i=>domainReceipt!.partClippedRays[i]),partRemovedQuadratureMl:parts.map(i=>domainReceipt!.partRemovedQuadratureMl[i])})}:{}),sourceCortexDisplacementMaxSmoothingMm:Math.max(0,...inputNodes.filter(v=>parts.includes(v.q.part)).map(v=>Math.abs(v.q.originalSeed-v.q.supportSeed))),sourceModel:'BodyParts3D v3 direct cortical registrations, no atlas mesh transfer',sourceLayerNodes:nodes,actualNamedCortexObserved:anchored,cappedNodes:caps,volumeRelativeError:Math.abs(actualMl/target.volume-1),attachmentModel:'broad actual source/cortical sheet, no fictitious isolated tendon'}};
 });
}
