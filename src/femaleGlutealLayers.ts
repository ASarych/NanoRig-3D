// Female hip muscle compartments generated from numeric measured
// native MRI label sections, current pelvic/femoral landmarks and
// hard actual neighboring surfaces. No donor mesh imported.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {MuscleAttachment,MuscleGeometry,TissueMesh} from './bodySoftTissue.ts';
import type {RegionalVolumeReceipt} from './muscleDevelopment.ts';
import {FEMALE_GLUTEAL_ATLAS as ATLAS} from './femaleGlutealAtlasFit.ts';
import {GLUTEAL_SHEET_FIT as LEGACY} from './glutealSheetFit.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {PELVIC_REFERENCE} from './pelvisFit.ts';
import {sampleLegacyGlutealSection,externalGlutealRadius} from './glutealSheet.ts';
import {corticalBins,cortexSectionsAt,cortexProtectedIntervals,unionRadialIntervals,shell,shellVolume,point,volume,type RadialObstacle,type RadialSheetNode,type RadialSheetCell} from './abdominalWall.ts';
type Side='left'|'right';type Name='Gluteus minimus'|'Gluteus medius'|'Gluteus maximus';type Band=[number,number];
type Target={volume:number;model:string;r2:number|null;development:RegionalVolumeReceipt};
type Attachment={origin:MuscleAttachment;insertion:MuscleAttachment;target:Target};
const order:Name[]=['Gluteus minimus','Gluteus medius','Gluteus maximus'],A=ATLAS.reference,L=LEGACY.reference;
const atlas=ATLAS.rows as unknown as Record<Side,Record<string,readonly (readonly [number,readonly (readonly [number,number]|null)[]])[]>>;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v)),mix=(a:number,b:number,t:number)=>a+(b-a)*t,smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t);},dist=(a:Vec3,b:Vec3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function blendBand(a:Band|undefined,b:Band|undefined,t:number):Band|undefined{
 if(a&&b)return [mix(a[0],b[0],t),mix(a[1],b[1],t)];if(a&&t<1)return [a[0],a[1]*(1-t)];if(b&&t>0)return[b[0],b[1]*t];return undefined;
}
function fromAtlas(side:Side,name:string,z:number,a:number):Band|undefined{
 const rows=atlas[side][name];if(z<0||z>A.sourceAxialTopMm+3)return;const zz=clamp(z,0,A.sourceAxialTopMm),q=clamp((a+Math.PI/2)/Math.PI,0,1)*(ATLAS.angleCount-1),j=Math.min(ATLAS.angleCount-2,Math.floor(q)),t=q-j;
 const at=(row:typeof rows[number])=>blendBand(row[1][j]?[...row[1][j]!] as Band:undefined,row[1][j+1]?[...row[1][j+1]!] as Band:undefined,t);
 let i=1;while(i<rows.length-1&&zz>rows[i][0])i++;const b=blendBand(at(rows[i-1]),at(rows[i]),clamp((zz-rows[i-1][0])/Math.max(.001,rows[i][0]-rows[i-1][0]),0,1));
 if(b&&z>A.sourceAxialTopMm)b[1]*=1-(z-A.sourceAxialTopMm)/3;return b&&b[1]>.04?b:undefined;
}
function span(m:TissueMesh,k:number){let lo=Infinity,hi=-Infinity;for(let i=k;i<m.positions.length;i+=3){lo=Math.min(lo,m.positions[i]);hi=Math.max(hi,m.positions[i]);}return hi-lo;}
function halfBreadth(m:TissueMesh){let x=0;for(let i=0;i<m.positions.length;i+=3)x=Math.max(x,Math.abs(m.positions[i]));return x;}
type Cell=RadialSheetCell&{cap:number;bands:Partial<Record<Name,Band>>;bone:Band[];blocked:Band[];guard:Band[]};type Node=RadialSheetNode&{cell:Cell};
function freeRanges(lo:number,hi:number,blocked:Band[]){let out:Band[]=[[lo,hi]];for(const [a,b]of unionRadialIntervals(blocked)){const next:Band[]=[];for(const [u,v]of out){if(b<=u||a>=v){next.push([u,v]);continue;}if(a>u+.04)next.push([u,a]);if(b<v-.04)next.push([b,v]);}out=next;}return out;}
export function buildFemaleGlutealLayers(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,ext:Record<string,number>,attachments:Record<Name,Attachment>,lesserTrochanter:MuscleAttachment,neighbors:MuscleGeometry[]){
 const sign=side==='left'?1:-1,body=r.body[side],pelvis=bones.get(side+'.osCoxae')!,gt=attachments['Gluteus medius'].insertion.point,lt=lesserTrochanter.point,crest=attachments['Gluteus medius'].origin.point,l5=r.vertebrae.find(v=>v.id==='L5')!.center;
 const ltY=Math.min(lt[1],gt[1]-1),gtY=gt[1],crestY=Math.max(gtY+1,superiorIliacCrestY(r)),sourceToY=(z:number)=>z<=A.sourceGtAxialProxyMm?mix(ltY,gtY,z/A.sourceGtAxialProxyMm):mix(gtY,crestY,(z-A.sourceGtAxialProxyMm)/(A.sourceCrestAxialProxyMm-A.sourceGtAxialProxyMm)),
  yToSource=(y:number)=>y<=gtY?A.sourceGtAxialProxyMm*(y-ltY)/Math.max(1,gtY-ltY):A.sourceGtAxialProxyMm+(A.sourceCrestAxialProxyMm-A.sourceGtAxialProxyMm)*(y-gtY)/Math.max(1,crestY-gtY);
 // Transverse registration uses actual greater-trochanter anchor and
 // the MRI distal-GMed-region proxy; AP uses independently measured
 // female pelvic ASIS/PSIS span ratio, not assertion of a paired atlas bone.
 const fx=Math.abs(gt[0])/A.sourceGtTransverseProxyMm,ref=PELVIC_REFERENCE.smallFemale,
  fz=Math.abs(r.pelvisAnatomy.asis[2]-r.pelvisAnatomy.psis[2])/Math.max(1,Math.abs(ref.asis[2]-ref.psis[2])),lx=halfBreadth(pelvis)/L.sourcePelvisHalfBreadthMm,lz=span(pelvis,2)/L.sourcePelvisAPSpanMm;
 const oldY=(sy:number)=>sy>=L.sourceHipY?mix(body.hip[1],crestY,(sy-L.sourceHipY)/(L.sourceIliacCrestY-L.sourceHipY)):mix(body.hip[1],body.knee[1],(L.sourceHipY-sy)/(L.sourceHipY-L.sourceKneeYProxy));
 const oldSource=(y:number)=>y>=body.hip[1]?L.sourceHipY+(L.sourceIliacCrestY-L.sourceHipY)*(y-body.hip[1])/Math.max(1,crestY-body.hip[1]):L.sourceHipY-(L.sourceHipY-L.sourceKneeYProxy)*(body.hip[1]-y)/Math.max(1,body.hip[1]-body.knee[1]);
 const legacyMax=LEGACY.muscles['Gluteus maximus'],loY=Math.min(oldY(legacyMax[0][0]),ltY),hiY=sourceToY(A.sourceAxialTopMm+3),H=Math.max(3,Math.ceil((hiY-loY)/3.1)+1),N=96;
 // Distal continuation is a chart transport, not a blend of
 // unrelated per-ray silhouettes. The female MRI contains significant
 // GMax area at its inferior FOV; continue the female angular support
 // to the independent distal BP3D endpoint using aligned normalized
 // section coordinates and a C2 transition over the entire span.
 const project=(theta:number,a:number,b:number)=>({angle:Math.atan2(Math.sin(theta)/b,Math.cos(theta)/a),scale:1/Math.hypot(Math.cos(theta)/a,Math.sin(theta)/b)}),
  femaleBand=(name:Name,z:number,theta:number):Band|undefined=>{const p=project(theta,fx,fz),q=fromAtlas(side,name,z,p.angle);return q?[q[0]*p.scale,q[1]*p.scale]:undefined;},
  legacyBand=(y:number,theta:number):Band|undefined=>{const p=project(theta,lx,lz),q=sampleLegacyGlutealSection('Gluteus maximus',oldSource(y),p.angle);return q?[q[0]*p.scale,q[1]*p.scale]:undefined;},
  range=(fn:(a:number)=>Band|undefined)=>{let lo=Infinity,hi=-Infinity;for(let k=0;k<=360;k++){const a=-Math.PI/2+k*Math.PI/360;if(fn(a)){lo=Math.min(lo,a);hi=Math.max(hi,a);}}return Number.isFinite(lo)?[lo,hi] as Band:undefined;},
  femaleEdge=range(a=>femaleBand('Gluteus maximus',0,a))!,
  oldRanges=new Map<number,Band|undefined>(),smoother=(x:number)=>{const q=clamp(x,0,1);return q*q*q*(q*(q*6-15)+10);};
 const sourceBand=(name:Name,y:number,theta:number):Band|undefined=>{
  const z=yToSource(y);
  if(y>=ltY)return femaleBand(name,z,theta);
  if(name!=='Gluteus maximus')return;
  let old=oldRanges.get(y);if(!oldRanges.has(y)){old=range(a=>legacyBand(y,a));oldRanges.set(y,old);}
  if(!old)return;
  const t=smoother((ltY-y)/Math.max(1,ltY-loY)),lo=mix(femaleEdge[0],old[0],t),hi=mix(femaleEdge[1],old[1],t);
  if(theta<lo||theta>hi||hi-lo<1e-6)return;
  const u=clamp((theta-lo)/(hi-lo),0,1),fa=mix(femaleEdge[0],femaleEdge[1],u),la=mix(old[0],old[1],u),
   f0=femaleBand(name,0,fa),f1=femaleBand(name,ATLAS.rows[side][name][1][0] as number,fa),l=legacyBand(y,la);
  // Short derivative continuation at FOV edge; fade to the real
  // distal chart. Prevent negative radial thickness outside FOV.
  let f=f0;
  if(f0&&f1){const axialStep=sourceToY(ATLAS.rows[side][name][1][0] as number)-ltY,d=(y-ltY)*Math.exp((y-ltY)/Math.max(1,ltY-loY)*4)/Math.max(1,axialStep);
   f=[Math.max(.3,f0[0]+d*(f1[0]-f0[0])),Math.max(.04,f0[1]+d*(f1[1]-f0[1]))];}
  return blendBand(f,l,t);
 };
 const boneObs:RadialObstacle[]=[side+'.osCoxae','sacrum',side+'.femur'].flatMap(id=>bones.has(id)?[{id,mesh:bones.get(id)!,kind:'bone' as const}]:[]),
  adjacent=neighbors.filter(m=>/Tensor fasciae latae|Adductor|Gracilis|Biceps femoris|Semimembranosus|Semitendinosus|Piriformis|Obturator|Quadratus femoris|Iliacus|Psoas/.test(m.name)).map(mesh=>({id:mesh.id,mesh,kind:'deep' as const})),bins=corticalBins([...boneObs,...adjacent]),guardBins=corticalBins([...boneObs,...adjacent.filter(q=>q.id.endsWith('.iliacus'))]),dy=(hiY-loY)/(H-1),da=Math.PI/N;
 const centerZ=(y:number)=>y>=gtY?mix(gt[2],l5[2],clamp((y-gtY)/Math.max(1,l5[1]-gtY),0,1)):y>=ltY?mix(lt[2],gt[2],clamp((y-ltY)/Math.max(1,gtY-ltY),0,1)):mix(body.knee[2],lt[2],clamp((y-body.knee[1])/Math.max(1,ltY-body.knee[1]),0,1));
 const guardRows=Array.from({length:H*2-1},(_,i)=>{const y=loY+i*dy*.5;return cortexSectionsAt(guardBins,y,centerZ(y),true);});
 const grid:Cell[][]=Array.from({length:H},(_,i)=>{
  const y=mix(loY,hiY,i/(H-1)),cz=centerZ(y),sections=cortexSectionsAt(bins,y,cz,true),boneSections=sections.filter(q=>q.kind==='bone');
  return Array.from({length:N+1},(_,j)=>{const theta=-Math.PI/2+j*Math.PI/N,dx=sign*Math.cos(theta),dz=Math.sin(theta),bands:Partial<Record<Name,Band>>={};
   for(const name of order){const q=sourceBand(name,y,theta);if(q&&q[1]>.08)bands[name]=q;}
   return {y,z:cz,dx,dz,metric:1,sourceY:yToSource(y),sourceAngle:theta,cortex:[],cap:externalGlutealRadius(r,side,y,cz,dx,dz,ext),bands,bone:cortexProtectedIntervals(boneSections,dx,dz),blocked:cortexProtectedIntervals(sections,dx,dz),
    guard:unionRadialIntervals([-1,0,1].flatMap(di=>{const q=guardRows[i*2+di];if(!q)return [];return [-.5,0,.5].flatMap(dj=>{const a=theta+dj*da;if(a<-Math.PI/2||a>Math.PI/2)return [];return cortexProtectedIntervals(q,sign*Math.cos(a),Math.sin(a));});}))};
  });
 });
 // Kassiano 2024 female training ultrasound measured +9.3%
 // thickness at the midpoint sacral/GT line. It is one focal
 // thickness datum, not a 3D volumetric hypertrophy law. Use a
 // normalized local shape emphasis; independent total-volume cap
 // below prevents counting the same growth twice.
 const sac=r.body.sacrum,siteY=(sac[1]+gtY)/2,siteX=(Math.abs(sac[0])+Math.abs(gt[0]))/2,
  measuredSpan=Math.max(1,dist(sac,gt)),shapeWeight=(c:Cell,q:Band,name:Name)=>{if(name!=='Gluteus maximus')return 1;const level=Math.max(0,r.params.glutealDevelopment),x=Math.abs(c.dx)*(q[0]+q[1]*.5),rho=((c.y-siteY)/(measuredSpan*.5))**2+((x-siteX)/(measuredSpan*.5))**2;return 1+.093*level*Math.max(0,1-rho)**2*Math.max(0,-c.dz);};
 const previous:{name:Name;nodes:(Node|undefined)[][]}[]=[],muscles:MuscleGeometry[]=[];
 for(const name of order){
  // Analytic raw-section volume A*f+B*f² bounds the source thickness
  // factor by the independent measured upper volume. A contact failure
  // cannot inflate this cap (unlike a feasible-volume denominator).
  let Aml=0,Bml=0;
  for(let i=0;i<H;i++)for(let j=0;j<=N;j++){const q=grid[i][j].bands[name];if(!q)continue;const w=(i===0||i===H-1?.5:1)*(j===0||j===N?.5:1)*da*dy/1000;const t=q[1]*shapeWeight(grid[i][j],q,name);Aml+=q[0]*t*w;Bml+=.5*t*t*w;}
  const a=attachments[name],target=a.target.volume,upper=a.target.development.upperMl,raw=Aml+Bml,limit=Bml>1e-8?(-Aml+Math.sqrt(Aml*Aml+4*Bml*Math.max(.01,upper)))/(2*Bml):upper/Math.max(.001,Aml);
  let hardUnavailable=0;
  function build(factor:number,withMesh=false){let unavailable=0,maxOverrun=0,maxShift=0;
   const nodes=grid.map((row,i)=>row.map((c,j)=>{
    const band=c.bands[name];if(!band)return;const prior=band[0],baseTh=band[1]*shapeWeight(c,band,name),wanted=baseTh*factor,thMax=baseTh*limit,registrationLimit=band[1];if(wanted<.04||thMax<.04)return;
    // Registration may move the local actual cortical boundary. A
    // corresponding outward displacement is admitted only within one
    // measured local maximum source thickness; otherwise this cell is
    // infeasible, not moved outside the anatomical compartment.
    const boneOverlap=c.bone.filter(([x,y])=>y>prior&&x<prior+thMax),required=Math.max(0,...boneOverlap.map(v=>v[1]-prior));
    if(required>registrationLimit+1e-6){unavailable++;return;}
    const lower=Math.max(.3,prior-registrationLimit),outer=prior+thMax+required,guardPad=name==='Gluteus medius'?dy*.35*smooth(1-Math.abs(c.y-gtY)/(2*dy)):0,blocked=name==='Gluteus maximus'?c.blocked.slice():unionRadialIntervals([...c.blocked,...c.guard.map(([u,v])=>[Math.max(0,u-guardPad),v+guardPad] as Band)]);let orderFloor=lower;
    for(const p of previous){const n=p.nodes[i][j],source=c.bands[p.name];if(!n)continue;blocked.push([Math.max(0,n.inner-.23),n.inner+n.thickness+.23]);if(source&&source[0]<prior)orderFloor=Math.max(orderFloor,n.inner+n.thickness+.23);}
    let best:{inner:number;thickness:number;score:number}|undefined;
    for(const [u,v]of freeRanges(orderFloor,outer,blocked)){const th=Math.min(wanted,v-u);if(th<.08)continue;const inner=clamp(prior,u,v-th),miss=(wanted-th)/Math.max(.1,wanted),shift=(inner-prior)/Math.max(1,thMax),score=10*miss*miss+shift*shift;
     if(!best||score<best.score)best={inner,thickness:th,score};}
    if(!best){unavailable++;return;}
    maxOverrun=Math.max(maxOverrun,best.inner+best.thickness-c.cap);maxShift=Math.max(maxShift,Math.abs(best.inner-prior));return {cell:c,inner:best.inner,thickness:best.thickness,prior} as Node;
   }));
   // A continuous muscle belly cannot contain detached tiny patches
   // created by an unavailable cell. Retain the largest edge-connected
   // anatomical region before triangulation; report omitted cells.
   const W=N+1,seen=new Uint8Array(H*W);let dominant:number[]=[];
   for(let i=0;i<H;i++)for(let j=0;j<=N;j++){const id=i*W+j;if(!nodes[i][j]||seen[id])continue;const component=[id];seen[id]=1;
    for(let k=0;k<component.length;k++){const a=component[k],u=Math.floor(a/W),v=a%W;
     if(u>0&&nodes[u-1][v]&&!seen[a-W]){seen[a-W]=1;component.push(a-W);}
     if(u+1<H&&nodes[u+1][v]&&!seen[a+W]){seen[a+W]=1;component.push(a+W);}
     if(v>0&&nodes[u][v-1]&&!seen[a-1]){seen[a-1]=1;component.push(a-1);}
     if(v<N&&nodes[u][v+1]&&!seen[a+1]){seen[a+1]=1;component.push(a+1);}
    }
    if(component.length>dominant.length)dominant=component;
   }
   const keep=new Uint8Array(H*W);for(let k=0;k<dominant.length;k++)keep[dominant[k]]=1;
   let detached=0;
   for(let i=0;i<H;i++)for(let j=0;j<=N;j++)if(nodes[i][j]&&!keep[i*W+j]){nodes[i][j]=undefined;detached++;}
   if(!withMesh)return {nodes,m:{positions:new Float32Array(0),indices:new Uint32Array(0)},ml:shellVolume(nodes),unavailable,maxOverrun,maxShift,detached};
   const m=shell(nodes,true);return {nodes,m,ml:m.positions.length?Math.abs(volume(m)):0,unavailable,maxOverrun,maxShift,detached};
  }
  const capacity=build(limit,false);hardUnavailable=capacity.unavailable;let lo=0,hi=limit;
  if(capacity.ml>=target)for(let i=0;i<24;i++){const mid=(lo+hi)*.5;if(build(mid,false).ml<target)lo=mid;else hi=mid;}
  const fitted=build(capacity.ml<target?limit:(lo+hi)*.5,true),centerline:Vec3[]=[];for(const row of fitted.nodes){const q=row.filter((v):v is Node=>!!v);if(!q.length)continue;const c=q[q.length>>1],p=point(c,false),o=point(c,true);centerline.push(p.map((v,i)=>(v+o[i])*.5) as Vec3);}
  if(!fitted.m.positions.length)throw Error('Female gluteal anatomical compartment has no feasible source geometry: '+name);
  previous.push({name,nodes:fitted.nodes});muscles.push({id:side+'.muscle.'+name.toLowerCase().replaceAll(' ','_'),name,side,region:'hip',...fitted.m,volumeTargetMl:target,actualVolumeMl:fitted.ml,volumeModel:a.target.model+' + female MRI actual radial compartment, bounded source upper volume and actual cortical/neighborhood packing',sourceR2:a.target.r2,origin:a.origin,insertion:a.insertion,centerline,tendonMeshes:[],bellyLengthMm:centerline.slice(1).reduce((v,p,i)=>v+dist(p,centerline[i]),0),maxBellyShiftMm:fitted.maxShift,
   reference:{source:'Belzunce female CC BY4.0 voting label atlas; native common axial radial sections; GMax distal LT C2 transported female/BP3D chart',atlasGtProxyMm:A.sourceGtAxialProxyMm,mappedLtYmm:ltY,mappedGtYmm:gtY,mappedCrestYmm:crestY,transverseRegistrationScale:fx,APRegistrationScale:fz,rawSourceGeometricMl:raw,statisticalUpperTargetMl:upper,sourceThicknessFactorLimit:limit,sourceThicknessFactor:capacity.ml<target?limit:(lo+hi)*.5,actualPhysicalCapacityMl:capacity.ml,requestedVolumeResidualMl:Math.max(0,target-fitted.ml),infeasibleVolume:capacity.ml<target?1:0,unavailableCells:fitted.unavailable,detachedCellsRemoved:fitted.detached,localTrainingThicknessSiteYmm:siteY,localTrainingThicknessSiteXmm:siteX,localTrainingThicknessShapeWeight:name==='Gluteus maximus'?.093:0,capacityUnavailableCells:hardUnavailable,maxExternalReferenceOverrunMm:fitted.maxOverrun,maxActualLateralExtentMm:halfBreadth(fitted.m.positions.length?fitted.m:pelvis),actualPosteriorMinZmm:Math.min(...Array.from(fitted.m.positions).filter((_,i)=>i%3===2)),actualSourceDevelopment:JSON.stringify(a.target.development),topologyPrior:'source layer ordering + actual hard cortical/adjacent ray intervals; sampled contacts still required'}});
 }
 return muscles.reverse();
}
