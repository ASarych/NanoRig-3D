import {corticalFrameIndex} from './frameSupportIndex.ts';
// Parameter-derived body muscle/fat/skin support. Numeric source data:
// docs/anatomy/SOFT_TISSUE.md. No ready human mesh is imported or warped.
import {extractAnatomyLayer,type AnatomyRig,type Vec3} from './anatomy.ts';
import {longBoneMesh,vectorUnit,difference,dot,cross,move,femurHipWorld,type LongBoneSpec} from './postcranial.ts';
import {hemipelvisMesh,sacrumMesh} from './pelvis.ts';
import {ribMesh} from './ribs.ts';
import {patellaMesh} from './kneeHyoid.ts';
import {footBoneMesh} from './foot.ts';
import {handBoneMesh} from './hand.ts';
import {clavicleMesh,sampleScapula,scapulaWorld} from './shoulder.ts';
import {sampleVertebra,vertebraWorld} from './spine.ts';
import {sternumMeshes} from './sternum.ts';
import {buildBodyCartilage,type CartilageSolid} from './bodyCartilage.ts';
import {buildBodyWalls,buildLineaAlba,rectusGapMm,type WallMuscle} from './bodyWall.ts';
import {buildAbdominalLayers,corticalBins,cortexAt,cortexSectionsAt,cortexFromSections,shell,type RadialObstacle,type RadialSheetCell,type RadialSheetNode} from './abdominalWall.ts';
import {UPPER_MUSCLE_PROFILES} from './upperMuscleProfiles.ts';
import {VASTI_CORTICAL_BANDS} from './vastiCorticalBands.ts';
import {forEachTissueVertex,mirrorImplicitX} from './implicitSurface.ts';
import {buildBackLayers} from './backLayers.ts';
import {buildPosteriorLumbarFascia,type BackFascia} from './backFascia.ts';
import {shoulderMuscleFootprints,type HumeralSurface,type ShoulderFootprint} from './shoulderFootprints.ts';
import {routeLatissimusTendon} from './latissimusRoute.ts';
import {SHOULDER_TERMINAL_SOURCE} from './shoulderTerminalSource.ts';
import {sampleUpperCervical} from './upperCervical.ts';
import {buildVisceralCavity,type VisceralVolume} from './visceralCavity.ts';
import {buildIntrinsicHandTissues,type HandIntrinsic} from './handSkin.ts';
import {buildGlutealLayers} from './glutealSheet.ts';
import {buildFemaleGlutealLayers} from './femaleGlutealLayers.ts';
import {routeLegTendons} from './legTendonRoutes.ts';
import {localSAT,localSkin} from './skinFit.ts';
import {siteFatMm, regionalMuscularity} from './bodyComposition.ts';
import {LOWER_EXACT_SHAPES} from './lowerMuscleShape.ts';
import {muscleSectionPoint,measuredMuscleSectionAxes} from './muscleSection.ts';
import {packRadialCompartments} from './muscleCompartment.ts';
import {developmentMultiplier,regionalMuscleGroup,regionalVolumeTarget,type RegionalVolumeReceipt} from './muscleDevelopment.ts';
import {registerHeadNeckSupport} from './headSkin.ts';
import {TRUNK_MUSCLE_FIT,TRUNK_SHEET_FIT,CUFF_SOURCE_VOLUME_SPLIT} from './trunkMuscleFit.ts';
import {prepareSagittalProfile,prepareExternalTorsoDepthAt,sagittalProfile,axillaSeparationReference,naturalWaistDimensions,externalTorsoDepthAt,navelLandmark} from './skinSurfaceFit.ts';
import {MUSCLE_BONE_REFERENCE,MUSCLE_VOLUME_FIT,LOWER_SHAPE_FIT,LOWER_DTI_FIT,BODY_EXTERNAL_FIT} from './bodySoftFit.ts';

type Side='left'|'right';
type BoneName=keyof typeof MUSCLE_BONE_REFERENCE;
type RiemName=keyof typeof MUSCLE_VOLUME_FIT;
type LowerName=keyof typeof LOWER_SHAPE_FIT.muscles;
type DtiName=keyof typeof LOWER_DTI_FIT.muscles;
export type BodyRegion='torso'|'upperArm'|'forearm'|'thigh'|'calf'|'hip'|'shoulder';
export interface TissueMesh {positions:Float32Array;indices:Uint32Array;implicit?:import('./implicitSurface.ts').ImplicitSurface;queryIndexed?:boolean;}
export interface MuscleAttachment {bone:string;point:Vec3;}
export interface MuscleGeometry extends TissueMesh{
  id:string;side:Side;name:string;region:BodyRegion;volumeTargetMl:number;actualVolumeMl:number;
  volumeModel:string;sourceR2:number|null;bellyLengthMm:number;
  origin:MuscleAttachment;insertion:MuscleAttachment;centerline:Vec3[];
  tendonMeshes:TissueMesh[];maxBellyShiftMm:number;reference?:Record<string,number|string>;
}
export interface BoneVolumeReceipt {rawMl:number;sourceReferenceMl:number;predictorMl:number;relativeRatio:number;normalization:string;}
export type BodyExternalTargets=Record<keyof typeof BODY_EXTERNAL_FIT.male.targets,number>&{naturalWaistBreadth:number;naturalWaistDepth:number;underbustCircumference:number};
export interface BodySoftTissue {
 mode?:'detailed'|'implicit-outer';timingsMs?:Record<string,number>;
  muscles:MuscleGeometry[];boneVolumes:Record<Side,Record<BoneName,BoneVolumeReceipt>>;
  externalTargets:BodyExternalTargets;
  fatThicknessMm:{upperArm:number;forearm:number;thigh:number;calf:number;torso:number;hip:number;shoulder:number};
  boneMeshes:Map<string,TissueMesh>;
  cartilageMeshes:CartilageSolid[];wallMuscles:WallMuscle[];fasciaMeshes:BackFascia[];viscera:VisceralVolume;handIntrinsic:HandIntrinsic[];
 development:{level:number;supported:boolean;modeledAdditionalVolumeMl:number;modeledAdditionalMassKg:number;actualMinusNeutralTargetVolumeMl:number;actualMinusNeutralTargetMassKg:number;unfilledRequestedVolumeMl:number;groups:Record<string,{baseMl:number;targetMl:number}>;regionalGroups:Record<string,{baseMl:number;targetMl:number}>;regional:Record<string,RegionalVolumeReceipt>;massProtocol:string;};
}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const add=(a:Vec3,b:Vec3)=>move(a,b,1),mul=(a:Vec3,t:number)=>move([0,0,0],a,t);
const lerp=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t);
const norm=(v:Vec3)=>Math.hypot(...v);
const dist=(a:Vec3,b:Vec3)=>norm(difference(a,b));
const sideSign=(s:Side)=>s==='left'?1:-1;
const origin=[0,0,0] as Vec3;
function point(m:TissueMesh,i:number):Vec3{return [m.positions[3*i],m.positions[3*i+1],m.positions[3*i+2]];}
function volume(m:TissueMesh){
 const o=point(m,0);let sum=0;
 for(let i=0;i<m.indices.length;i+=3){
  const a=difference(point(m,m.indices[i]),o),b=difference(point(m,m.indices[i+1]),o),c=difference(point(m,m.indices[i+2]),o);
  sum+=dot(a,cross(b,c));
 }
 return sum/6000; // six times mm³ / 1000
}
function movedMesh(m:TissueMesh,o:Vec3):TissueMesh{
 return {positions:m.positions.map((v,i)=>v+o[i%3]),indices:m.indices};
}
export function frame(a:Vec3,b:Vec3,side:Side){
 const axis=vectorUnit(difference(b,a)),ref:Vec3=[sideSign(side),0,0];
 const lat=vectorUnit(difference(ref,mul(axis,dot(ref,axis))));
 let ap=vectorUnit(cross(axis,lat));if(ap[2]<0)ap=mul(ap,-1);
 return {a,b,axis,lat,ap,length:dist(a,b)};
}
type Frame=ReturnType<typeof frame>;
function at(f:Frame,t:number,ml=0,ap=0){return add(lerp(f.a,f.b,t),add(mul(f.lat,ml),mul(f.ap,ap)));}
function nearest(m:TissueMesh,p:Vec3){
 let best=Infinity,out:Vec3=p;
 for(let i=0;i<m.positions.length/3;i++){
  const q=point(m,i),d=dist(p,q);if(d<best){best=d;out=q;}
 }
 return out;
}
function surface(map:Map<string,TissueMesh>,id:string,p:Vec3):MuscleAttachment{
 const m=map.get(id);return {bone:id,point:m?nearest(m,p):p};
}
function swapSideId(id:string,from:Side,to:Side){return id.replace(from,to);}
function mirrorMeshX(m:TissueMesh):TissueMesh{
 const positions=new Float32Array(m.positions.length);
 for(let i=0;i<m.positions.length;i+=3){positions[i]=-m.positions[i];positions[i+1]=m.positions[i+1];positions[i+2]=m.positions[i+2];}
 const indices=new Uint32Array(m.indices.length);
 for(let i=0;i<m.indices.length;i+=3){indices[i]=m.indices[i];indices[i+1]=m.indices[i+2];indices[i+2]=m.indices[i+1];}
 return {positions,indices,implicit:m.implicit?mirrorImplicitX(m.implicit):undefined,queryIndexed:m.queryIndexed};
}
function mirrorMuscleX(m:MuscleGeometry,from:Side,to:Side):MuscleGeometry{
 return {
  ...m,
  ...mirrorMeshX(m),
  id:swapSideId(m.id,from,to),
  side:to,
  origin:{bone:swapSideId(m.origin.bone,from,to),point:[-m.origin.point[0],m.origin.point[1],m.origin.point[2]]},
  insertion:{bone:swapSideId(m.insertion.bone,from,to),point:[-m.insertion.point[0],m.insertion.point[1],m.insertion.point[2]]},
  centerline:m.centerline.map(p=>[-p[0],p[1],p[2]] as Vec3),
  tendonMeshes:m.tendonMeshes.map(mirrorMeshX),
 };
}
export function skeletonMeshes(r:AnatomyRig,geometryOnly=false,supportOnly=false){
 const map=new Map<string,TissueMesh>();
 if(supportOnly){
  for(const b of [...r.longBones,...r.pairedBones]){
   if(b.id.startsWith('left.')){const lm=longBoneMesh(b);map.set(b.id,lm);map.set('right.'+b.id.slice(5),mirrorMeshX(lm));}
   else if(!b.id.startsWith('right.'))map.set(b.id,longBoneMesh(b));
  }
  const pelvOrigin:Vec3=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]];
  map.set('sacrum',movedMesh(sacrumMesh(r,3.8,true),pelvOrigin));
  const leftPelvis=movedMesh(hemipelvisMesh(r.pelvisAnatomy,1,3.6),pelvOrigin);
  map.set('left.osCoxae',leftPelvis);map.set('right.osCoxae',mirrorMeshX(leftPelvis));
  const leftPat=patellaMesh(r.patellae.left);map.set(r.patellae.left.id,leftPat);map.set(r.patellae.right.id,mirrorMeshX(leftPat));
  for(const b of r.feet.left.bones){const fm=footBoneMesh(b);map.set(b.id,fm);map.set(swapSideId(b.id,'left','right'),mirrorMeshX(fm));}
  for(const b of r.hands.left.bones){const hm=handBoneMesh(b);map.set(b.id,hm);map.set(swapSideId(b.id,'left','right'),mirrorMeshX(hm));}
  const leftClav=clavicleMesh(r.shoulderGirdle.left.clavicle);map.set(r.shoulderGirdle.left.clavicle.id,leftClav);map.set(r.shoulderGirdle.right.clavicle.id,mirrorMeshX(leftClav));
  const sc=r.shoulderGirdle.left.scapula,{volume,evaluate}=sampleScapula(r,sc,4.2);
  const sm=extractAnatomyLayer(volume,'bone','#ffffff',evaluate,{geometryOnly:true}),positions=new Float32Array(sm.positions.length);
  for(let i=0;i<sm.positions.length;i+=3)positions.set(scapulaWorld(sc,point(sm,i/3)),i);
  const leftScapula={positions,indices:sm.indices};map.set(sc.id,leftScapula);map.set(r.shoulderGirdle.right.scapula.id,mirrorMeshX(leftScapula));
  for(const b of r.ribs){
   if(b.side===1){const rm=ribMesh(b);map.set(b.id,rm);const mate=r.ribs.find(q=>q.side===-1&&q.level===b.level);if(mate)map.set(mate.id,mirrorMeshX(rm));}
  }
  for(const m of sternumMeshes(r.sternum))map.set(m.id,m);
  for(const b of r.vertebrae.filter(q=>['C3','C4','C5','C6','C7','T1','T2','T3','T4','T5','T6','T7','T8','T9','T10','T11','T12','L1','L2','L3','L4','L5'].includes(q.id))){
   const {volume,evaluate}=sampleVertebra(r,b,3.2),m=extractAnatomyLayer(volume,'bone','#ffffff',evaluate,{geometryOnly:true}),positions=new Float32Array(m.positions.length);
   for(let i=0;i<m.positions.length;i+=3)positions.set(vertebraWorld(b,point(m,i/3)),i);
   map.set(b.id,{positions,indices:m.indices});
  }
  if(geometryOnly)for(const m of map.values())m.queryIndexed=true;
  return map;
 }
 for(const b of [...r.longBones,...r.pairedBones])map.set(b.id,longBoneMesh(b));
 const pelvOrigin:Vec3=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]];
 map.set('sacrum',movedMesh(sacrumMesh(r,1.05,geometryOnly),pelvOrigin));
 for(const s of ['left','right'] as const){
  map.set(s+'.osCoxae',movedMesh(hemipelvisMesh(r.pelvisAnatomy,sideSign(s)),pelvOrigin));
  map.set(r.patellae[s].id,patellaMesh(r.patellae[s]));
  for(const b of r.feet[s].bones)map.set(b.id,footBoneMesh(b));
  for(const b of r.hands[s].bones)map.set(b.id,handBoneMesh(b));
  const c=r.shoulderGirdle[s].clavicle;map.set(c.id,clavicleMesh(c));
  const sc=r.shoulderGirdle[s].scapula,{volume,evaluate}=sampleScapula(r,sc);
  const sm=extractAnatomyLayer(volume,'bone','#ffffff',evaluate,{geometryOnly}),positions=new Float32Array(sm.positions.length);
  for(let i=0;i<sm.positions.length;i+=3)positions.set(scapulaWorld(sc,point(sm,i/3)),i);
  map.set(sc.id,{positions,indices:sm.indices});

 }
 for(const b of r.ribs)map.set(b.id,ribMesh(b));
 for(const m of sternumMeshes(r.sternum))map.set(m.id,m);
 for(const b of r.vertebrae.filter(q=>['C3','C4','C5','C6','C7','T1','T2','T3','T4','T5','T6','T7','T8','T9','T10','T11','T12','L1','L2','L3','L4','L5'].includes(q.id))){
  const {volume,evaluate}=sampleVertebra(r,b),m=extractAnatomyLayer(volume,'bone','#ffffff',evaluate,{geometryOnly}),positions=new Float32Array(m.positions.length);
  for(let i=0;i<m.positions.length;i+=3)positions.set(vertebraWorld(b,point(m,i/3)),i);
  map.set(b.id,{positions,indices:m.indices});
 }

 if(geometryOnly)for(const m of map.values())m.queryIndexed=true;
 return map;
}
function addUpperCervicalBackSupport(r:AnatomyRig,map:Map<string,TissueMesh>,geometryOnly=false,supportOnly=false){
 for(const v of [r.craniovertebral.atlas,r.craniovertebral.axis]){
  const {volume,evaluate}=sampleUpperCervical(r,v,supportOnly?2.6:.95);
  const m=movedMesh(extractAnatomyLayer(volume,'bone','#ffffff',evaluate,{geometryOnly}),v.center);map.set(v.id,geometryOnly?{...m,queryIndexed:true}:m);
 }
}
function boneVolumes(r:AnatomyRig,map:Map<string,TissueMesh>){
 const k=r.params.sexProfile==='male'?0:1;
 const out={} as Record<Side,Record<BoneName,BoneVolumeReceipt>>;
 for(const s of ['left','right'] as const){
  const ids:Record<BoneName,string[]>={Humerus:[s+'.humerus'],Ulna:[s+'.ulna'],Femur:[s+'.femur'],Tibia:[s+'.tibia'],Pelvis:[s+'.osCoxae'],
   Ribs:r.ribs.map(b=>b.id)}; // Riem's unilateral ribcage ROI, both sides.
  out[s]={} as Record<BoneName,BoneVolumeReceipt>;
  for(const name of Object.keys(ids) as BoneName[]){
   const raw=ids[name].reduce((sum,id)=>sum+Math.abs(volume(map.get(id)!)),0),ref=MUSCLE_BONE_REFERENCE[name][k];
   // Pelvic plate/rib tube thickness is not yet calibrated to MRI
   // bone volume. Preserve the actual relative morph response, but
   // explicitly normalize these two incompatible protocols at neutral.
   const baseline=name==='Pelvis'?[162.644583770104,138.112852603840][k]:
     name==='Ribs'?[171.082874710820,157.243383478484][k]:undefined;
   out[s][name]={rawMl:raw,sourceReferenceMl:ref,predictorMl:baseline?ref*raw/baseline:raw,
    relativeRatio:raw/ref,normalization:baseline?'source reference × current/neutral generated volume (protocol mismatch)':'raw outer mesh volume'};
  }
 }
 return out;
}
const dtiNames:Partial<Record<RiemName,DtiName>>={
 'Adductor magnus':'Adductor magnus','Adductor longus':'Adductor longus','Adductor brevis':'Adductor brevis','Gracilis':'Gracilis',
 'Semimembranosus':'Semimembranosus','Semitendinosus':'Semitendinosus','Biceps femoris long head':'Biceps femoris- long head',
 'Biceps femoris short head':'Biceps femoris- short head','Popliteus':'Popliteus','Sartorius':'Sartorius',
 'Rectus femoris':'Rectus femoris','Vastus lateralis':'Vastus lateralis','Vastus medialis':'Vastus medialis','Vastus intermedius':'Vastus intermedius',
 'Tibialis anterior':'Tibialis anterior','Gastrocnemius medial head':'Medial gastrocnemius','Gastrocnemius lateral head':'Lateral gastrocnemius','Soleus':'Soleus'
};
function dtiVolume(name:DtiName,k:0|1,length:number){
 const d=LOWER_DTI_FIT.muscles[name],l=clamp(length,...LOWER_DTI_FIT.limbRange);
 return d[0]==='mean'?d[1]:d[0]==='sexmean'?d[2][k]:d[3][k]*l**3;
}
function dtiLength(name:DtiName,k:0|1,length:number){
 const d=LOWER_DTI_FIT.muscles[name],l=clamp(length,...LOWER_DTI_FIT.limbRange);
 return d[4]==='mean'?d[5]:d[4]==='sexmean'?d[6][k]:d[7][k]*l;
}
export function targetVolume(r:AnatomyRig,name:RiemName,bones:Record<BoneName,BoneVolumeReceipt>,length:number){
 const k=r.params.sexProfile==='male'?0:1;
 const [bone,mean,sd,slope,intercept,r2,accepted]=MUSCLE_VOLUME_FIT[name],b=bones[bone];
 let v:number,model:string;
 if(accepted){v=slope[k]*b.predictorMl+intercept[k];model='Riem Table 5 local bone relation';}
 else if(dtiNames[name]){v=dtiVolume(dtiNames[name]!,k,length);model='Charles DTI subject-held-out volume; rejected Riem row';}
 else{v=mean[k]*b.predictorMl/b.sourceReferenceMl;model='Riem Table 3 mean × local bone-volume ratio; geometric prior';}
 const delta=accepted?sd[k]*Math.sqrt(Math.max(0,1-r2)):sd[k];
 const area = regionalMuscleGroup(name);
 const region = area === 'arms' || area === 'shoulders' ? 'arm'
   : area === 'thighs' || area === 'calves' ? 'leg' : area === 'gluteal' ? 'hip' : 'trunk';
 const q = regionalMuscularity(r, region);
 const base=Math.max(mean[k]*.25,v+q*delta),reference=accepted?slope[k]*b.sourceReferenceMl+intercept[k]:mean[k],skeletalFactor=Math.max(.01,v/Math.max(1,reference)),stature=r.anthropometryStatureMm,mass=r.bodyInverse?.predicted.weightkg??(r.params.bodyWeightKg||22.2*(stature/1000)**2),
  development=regionalVolumeTarget({sex:r.params.sexProfile,params:r.params,name,baseMl:base,conditionalSDMl:delta,minimumMl:mean[k]*.25,normalResidual:q,skeletonFactor:skeletalFactor,massKg:mass,statureMm:stature,massIsPrior:!r.params.bodyWeightKg});
 return {volume:development.targetMl,model:model+' + '+development.source,r2:accepted?r2:null,development};
}
type Ring={p:Vec3;a:number;b:number;u:Vec3;v:Vec3;outline?:readonly number[];sourceAreaMm2?:number};
function sectionPoint(r:Ring,t:number):Vec3{
 const [x,y]=muscleSectionPoint(r.a,r.b,t,r.outline);
 return add(mul(r.u,x),mul(r.v,y));
}
function sectionSupport(r:Ring,n:Vec3){
 if(!r.outline)return Math.hypot(r.a*dot(n,r.u),r.b*dot(n,r.v));
 let value=-Infinity;for(let j=0;j<r.outline.length;j++)value=Math.max(value,dot(sectionPoint(r,2*Math.PI*j/r.outline.length),n));
 return value;
}
function ringMesh(rings:Ring[],sides=rings.some(q=>q.outline)?32:20):TissueMesh{
 const p:number[]=[],idx:number[]=[];
 for(const r of rings)for(let j=0;j<sides;j++){
  const t=2*Math.PI*j/sides,q=add(r.p,sectionPoint(r,t));
  p.push(...q);
 }
 for(let j=0;j<rings.length-1;j++)for(let k=0;k<sides;k++){
  const a=j*sides+k,b=j*sides+(k+1)%sides,c=a+sides,d=b+sides;idx.push(a,b,d,a,d,c);
 }
 const lo=p.length/3;p.push(...rings[0].p);const hi=p.length/3;p.push(...rings.at(-1)!.p);
 for(let k=0;k<sides;k++){idx.push(lo,(k+1)%sides,k);const a=(rings.length-1)*sides+k,b=(rings.length-1)*sides+(k+1)%sides;idx.push(hi,a,b);}
 const m={positions:new Float32Array(p),indices:new Uint32Array(idx)};
 if(volume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
 return m;
}
function tendon(a:Vec3,b:Vec3,rad:number):TissueMesh|undefined{
 if(dist(a,b)<1)return undefined;
 const d=vectorUnit(difference(b,a)),ref:Vec3=Math.abs(d[0])<.85?[1,0,0]:[0,0,1];
 const u=vectorUnit(difference(ref,mul(d,dot(ref,d)))),v=vectorUnit(cross(d,u));
 return ringMesh([{p:a,a:rad*.65,b:rad*.65,u,v},{p:lerp(a,b,.5),a:rad,b:rad,u,v},{p:b,a:rad*.75,b:rad*.75,u,v}],12);
}
function combinedSupport(...meshes:TissueMesh[]):TissueMesh{
 const positions=new Float32Array(meshes.reduce((n,m)=>n+m.positions.length,0));let offset=0;
 for(const m of meshes){positions.set(m.positions,offset);offset+=m.positions.length;}
 return {positions,indices:new Uint32Array(0),queryIndexed:meshes.some(m=>m.queryIndexed)||undefined};
}
export function ringClearance(ring:Ring,boneMesh:TissueMesh,f:Frame,margin=.8){
 const t=dot(difference(ring.p,f.a),f.axis),c=move(f.a,f.axis,t);
 const radial=difference(ring.p,c),d=norm(radial);
 if(d<.01)return 0;
 const n=mul(radial,1/d);
 let support=-Infinity;
 const consider=(i:number)=>{const p=point(boneMesh,i),q=difference(p,c);if(Math.abs(dot(q,f.axis))<=8)support=Math.max(support,dot(q,n));};
 if(boneMesh.queryIndexed){for(const i of corticalFrameIndex(boneMesh,f).vertices(c,8))consider(i);}
 else for(let i=0;i<boneMesh.positions.length/3;i++)consider(i);
 if(!Number.isFinite(support))return 0;
 const radius=sectionSupport(ring,mul(n,-1));
 const shift=Math.max(0,support+radius+margin-d);
 ring.p=move(ring.p,n,shift);return shift;
}

type Pt2=[number,number];
function cross2(a:Pt2,b:Pt2,c:Pt2){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
function hull2(points:Pt2[]){
 const s=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),h:Pt2[]=[],l:Pt2[]=[];
 for(const p of s){while(h.length>=2&&cross2(h.at(-2)!,h.at(-1)!,p)<=1e-9)h.pop();h.push(p);}
 for(let i=s.length-1;i>=0;i--){const p=s[i];while(l.length>=2&&cross2(l.at(-2)!,l.at(-1)!,p)<=1e-9)l.pop();l.push(p);}
 return [...h.slice(0,-1),...l.slice(0,-1)];
}
export function boneSection(m:TissueMesh,origin:Vec3,f:Frame):Pt2[]{
 const indexed=m.queryIndexed&&m.indices.length?corticalFrameIndex(m,f):undefined,candidates=indexed?.triangles(origin),
  coords=indexed&&candidates?indexed.project(origin,candidates):new Float64Array(m.positions.length),pts:Pt2[]=[];
 if(!indexed)for(let i=0;i<m.positions.length;i+=3){const q:Vec3=[m.positions[i]-origin[0],m.positions[i+1]-origin[1],m.positions[i+2]-origin[2]];coords[i]=dot(q,f.lat);coords[i+1]=dot(q,f.ap);coords[i+2]=dot(q,f.axis);}
 const face=(i:number)=>{for(let k=0;k<3;k++){
  const a=m.indices[i+k]*3,b=m.indices[i+(k+1)%3]*3,aw=coords[a+2],bw=coords[b+2];if((aw<0)===(bw<0)||Math.abs(aw-bw)<1e-9)continue;
  const t=aw/(aw-bw);pts.push([coords[a]+(coords[b]-coords[a])*t,coords[a+1]+(coords[b+1]-coords[a+1])*t]);
 }};
 if(candidates)for(const i of candidates)face(i);else for(let i=0;i<m.indices.length;i+=3)face(i);
 return hull2(pts);
}
/** Exact individual cortical plane sections, not the convex envelope of
 * two separated bones. Compute minimum translation to a separating
 * plane in section coordinates. The per-bone hull is conservative
 * around concave condyles; source muscle outline stays nonelliptical. */
function ringClearanceExact(ring:Ring,meshes:TissueMesh[],f:Frame,margin=.8){
 const origin=ring.p,polys=meshes.map(m=>boneSection(m,origin,f)).filter(p=>p.length>=3),muscle=hull2(Array.from({length:32},(_,i)=>{const q=sectionPoint(ring,2*Math.PI*i/32);return [dot(q,f.lat),dot(q,f.ap)] as Pt2;}));
 let dx=0,dz=0;
 const ext=(p:Pt2[],x:number,y:number)=>{let lo=Infinity,hi=-Infinity;for(const q of p){const t=q[0]*x+q[1]*y;lo=Math.min(lo,t);hi=Math.max(hi,t);}return [lo,hi];};
 for(let pass=0;pass<4;pass++){
  let moved=false;
  for(const poly of polys){
   let best=Infinity,bx=0,bz=0,separated=false;
   for(const shape of [poly,muscle])for(let i=0;i<shape.length;i++){
    const a=shape[i],b=shape[(i+1)%shape.length],nx=b[1]-a[1],ny=a[0]-b[0],n=Math.hypot(nx,ny);if(n<1e-7)continue;
    const x=nx/n,y=ny/n,[lo,hi]=ext(poly,x,y),[m0,m1]=ext(muscle,x,y),shift=dx*x+dz*y,ml=m0+shift,mh=m1+shift;
    if(ml>=hi+margin||mh<=lo-margin){separated=true;break;}
    const forward=hi+margin-ml,backward=mh-lo+margin;
    if(Math.min(forward,backward)<best){best=Math.min(forward,backward);const sign=forward<backward?1:-1;bx=sign*x;bz=sign*y;}
   }
   if(!separated&&Number.isFinite(best)&&best>1e-6){dx+=bx*best;dz+=bz*best;moved=true;}
  }
  if(!moved)break;
 }
 ring.p=add(origin,add(mul(f.lat,dx),mul(f.ap,dz)));return Math.hypot(dx,dz);
}
function makeMuscle(name:RiemName,side:Side,region:BodyRegion,rings:Ring[],origin:MuscleAttachment,insertion:MuscleAttachment,
 volumeTarget:number,model:string,r2:number|null,clear?:{mesh:TissueMesh;frame:Frame;individual?:TissueMesh[];midlineMarginMm?:number},fixedWidth=false,viscera?:VisceralVolume,midlineProfile?:(y:number)=>number):MuscleGeometry {
 // Smooth generated section center/radius changes; ends stay fixed.
 for(let pass=0;pass<2;pass++){
  const copy=rings.map(q=>({...q}));
  for(let i=1;i<rings.length-1;i++){
   const a=copy[i-1],b=copy[i],c=copy[i+1];
   rings[i].p=add(mul(b.p,.6),mul(add(a.p,c.p),.2));
   // Accepted source sections retain their measured area prior.
   // Smooth only generic/fallback radii, not independent measured
   // transverse station areas before the common volume solve.
   if(!b.outline){rings[i].a=b.a*.6+(a.a+c.a)*.2;rings[i].b=b.b*.6+(a.b+c.b)*.2;}
  }
 }
 // Exact integrated volume of the emitted closed surface, not volume
 // inferred from a single width. Independent uniform radial solve.
 let m=ringMesh(rings);
 const ratio=volumeTarget/Math.max(.001,Math.abs(volume(m))),factor=fixedWidth?ratio:Math.sqrt(ratio);
 for(const q of rings){if(!fixedWidth)q.a*=factor;q.b*=factor;}
 let shift=0;
 const sign=sideSign(side),midline=(q:Ring)=>{
  const support=sectionSupport(q,[-sign,0,0]),delta=Math.max(0,support+(midlineProfile?midlineProfile(q.p[1]):clear?.midlineMarginMm??.3)-sign*q.p[0]);
  if(delta){q.p=[q.p[0]+sign*delta,q.p[1],q.p[2]];shift=Math.max(shift,delta);}
 };
 const clearRing=(q:Ring)=>{if(clear)shift=Math.max(shift,clear.individual?ringClearanceExact(q,clear.individual,clear.frame):ringClearance(q,clear.mesh,clear.frame));midline(q);
  if(viscera){let delta=0;for(let j=0;j<48;j++){const p=add(q.p,sectionPoint(q,2*Math.PI*j/48)),front=viscera.frontZAt(p[0],p[1]);if(Number.isFinite(front))delta=Math.max(delta,front+.55-p[2]);}
   if(delta>0){q.p=[q.p[0],q.p[1],q.p[2]+delta];shift=Math.max(shift,delta);}}
 };
 const original=rings.map(q=>q.p);
 for(const q of rings)clearRing(q);
 // A separate source section displacement is not allowed to kink the
 // belly axis. Smooth its geometry-dependent displacement along the
 // longitudinal source coordinate, then re-impose real cortex and
 // contralateral tissue separation. No volume is reduced.
 if(clear?.individual||viscera){
  const d=rings.map((q,i)=>difference(q.p,original[i]));
  for(let i=1;i<rings.length-1;i++)rings[i].p=add(original[i],add(mul(d[i],.6),mul(add(d[i-1],d[i+1]),.2)));
  for(const q of rings)clearRing(q);
 }
 m=ringMesh(rings);
 // Curved section frames can induce a small nonquadratic volume term.
 const ratio2=volumeTarget/Math.max(.001,Math.abs(volume(m))),f2=fixedWidth?ratio2:Math.sqrt(ratio2);
 for(const q of rings){if(!fixedWidth)q.a*=f2;q.b*=f2;}
 if(clear?.individual||viscera)for(const q of rings)clearRing(q);
 m=ringMesh(rings);
 const t0=tendon(origin.point,rings[0].p,Math.max(1.5,Math.min(rings[1].a,rings[1].b)*.22));
 const t1=tendon(rings.at(-1)!.p,insertion.point,Math.max(1.5,Math.min(rings.at(-2)!.a,rings.at(-2)!.b)*.22));
 const out:MuscleGeometry={id:side+'.muscle.'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),name,side,region,...m,
  volumeTargetMl:volumeTarget,actualVolumeMl:Math.abs(volume(m)),volumeModel:model,sourceR2:r2,
  origin,insertion,centerline:rings.map(x=>x.p),bellyLengthMm:rings.slice(1).reduce((sum,q,i)=>sum+dist(rings[i].p,q.p),0),
  tendonMeshes:[t0,t1].filter((v):v is TissueMesh=>!!v),maxBellyShiftMm:shift};
 muscleRings.set(out,rings);return out;
}

// Physical shared cortical plane, before skin and before distal tendon
// routing. Every muscle continues to be generated from its measured
// cross-section/target volume rather than scaling a finished body.
type LimbSample={m:MuscleGeometry;t:number;center:Pt2;radii:number[];sourceArea:number;targetArea:number;peakArea:number;};
const muscleRings=new WeakMap<MuscleGeometry,Ring[]>();
const polarAngles=Array.from({length:32},(_,i)=>2*Math.PI*i/32);
const polarArea=(r:number[])=>.5*Math.sin(2*Math.PI/r.length)*r.reduce((n,x,j)=>n+x*r[(j+1)%r.length],0);
function ringRadii(q:Ring){return polarAngles.map(t=>q.outline?Math.hypot(...muscleSectionPoint(q.a,q.b,t,q.outline)):1/Math.hypot(Math.cos(t)/q.a,Math.sin(t)/q.b));}
function ringForSection(f:Frame,t:number,c:Pt2,rad:number[]):Ring{
 const a=(rad[0]+rad[16])*.5,b=(rad[8]+rad[24])*.5,outline=rad.map((v,j)=>v*Math.hypot(Math.cos(polarAngles[j])/a,Math.sin(polarAngles[j])/b));
 return {p:add(move(f.a,f.axis,t),add(mul(f.lat,c[0]),mul(f.ap,c[1]))),a,b,outline,u:f.lat,v:f.ap};
}
function polygonCenterArea(poly:Pt2[]){
 let sa=0,cx=0,cz=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],d=a[0]*b[1]-a[1]*b[0];sa+=d;cx+=(a[0]+b[0])*d;cz+=(a[1]+b[1])*d;}
 return {area:Math.abs(sa)/2,center:[cx/Math.max(.001,3*sa),cz/Math.max(.001,3*sa)] as Pt2};
}
function polygonRay(center:Pt2,d:Pt2,poly:Pt2[],first=false){
 let result=first?Infinity:0;
 for(let i=0;i<poly.length;i++){
  const [a,b]=[poly[i],poly[(i+1)%poly.length]],x=a[0]-center[0],z=a[1]-center[1],ex=b[0]-a[0],ez=b[1]-a[1],det=d[0]*ez-d[1]*ex;
  if(Math.abs(det)<1e-10)continue;const t=(x*ez-z*ex)/det,h=(x*d[1]-z*d[0])/det;
  if(t>=0&&h>=-1e-7&&h<=1+1e-7)result=first?Math.min(result,t):Math.max(result,t);
 }
 return result;
}
function inPolygon(p:Pt2,q:Pt2[]){
 let hit=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;
}
/** Actual triangle section loops, retaining nonconvex tissue bands.
 * Unlike the cortical hull this must not fill the empty space inside
 * a crescent-shaped vastus intermedius. */
export function tissueSectionLoops(m:TissueMesh,origin:Vec3,f:Frame){
 const p=new Float64Array(m.positions.length);for(let i=0;i<m.positions.length;i+=3){const q=difference(point(m,i/3),origin);p.set([dot(q,f.lat),dot(q,f.ap),dot(q,f.axis)],i);}
 const vertices:Pt2[]=[],ids=new Map<string,number>(),adj=new Map<number,Set<number>>(),edge=(u:number,v:number)=>Math.min(u,v)+':'+Math.max(u,v),edges=new Set<string>();
 const vertex=(q:Pt2)=>{const k=Math.round(q[0]*10000)+':'+Math.round(q[1]*10000),id=ids.get(k);if(id!==undefined)return id;const i=vertices.length;vertices.push(q);ids.set(k,i);return i;};
 for(let i=0;i<m.indices.length;i+=3){
  const cut:Pt2[]=[];for(let j=0;j<3;j++){
   const a=m.indices[i+j]*3,b=m.indices[i+(j+1)%3]*3,aw=p[a+2],bw=p[b+2];if((aw<0)===(bw<0)||Math.abs(aw-bw)<1e-10)continue;
   const t=aw/(aw-bw);cut.push([p[a]+(p[b]-p[a])*t,p[a+1]+(p[b+1]-p[a+1])*t]);
  }
  if(cut.length!==2)continue;const a=vertex(cut[0]),b=vertex(cut[1]);if(a===b)continue;
  edges.add(edge(a,b));for(const [u,v] of [[a,b],[b,a]]){const q=adj.get(u)??new Set<number>();q.add(v);adj.set(u,q);}
 }
 const loops:Pt2[][]=[];
 while(edges.size){
  const k=edges.values().next().value!,[start,next]=k.split(':').map(Number),ids=[start];let last=start,cur=next;edges.delete(k);
  for(let n=0;n<vertices.length+2&&cur!==start;n++){
   ids.push(cur);const v=[...(adj.get(cur)??[])].find(v=>v!==last&&edges.has(edge(cur,v)));
   if(v===undefined)break;edges.delete(edge(cur,v));last=cur;cur=v;
  }
  if(cur===start&&ids.length>=3)loops.push(ids.map(i=>vertices[i]));
 }
 return loops;
}
/** Source VI is not a star about its own centroid, but the actual
 * radial bands about the source femoral cortical center are valid.
 * Preserve that anatomical relation to each generated cortical slice.
 * Lateralis is the real outer layer where their angular bands meet.
 */
function corticalVasti(r:AnatomyRig,s:Side,f:Frame,bone:TissueMesh,origins:Record<'Vastus intermedius'|'Vastus lateralis',MuscleAttachment>,insertion:MuscleAttachment,
 targets:Record<'Vastus intermedius'|'Vastus lateralis',ReturnType<typeof targetVolume>>):MuscleGeometry[]{
 const source=VASTI_CORTICAL_BANDS,dirs=source.anglesRad.map(a=>[Math.cos(a),Math.sin(a)] as Pt2);
 type Cell=RadialSheetCell&{gap:number;sourceThickness:number;nominal:number;boneRadius:number;};
 type Band=RadialSheetNode&{cell:Cell;};
 const data=source.rows.map(([fraction,area,vi,vl])=>{
  const t=fraction*f.length,p=move(f.a,f.axis,t),poly=boneSection(bone,p,f),q=polygonCenterArea(poly);
  if(poly.length<3||q.area<.01)throw new Error('No generated femoral cortex for direct muscle band');
  const k=Math.sqrt(q.area/area),radii=dirs.map(d=>polygonRay(q.center,d,poly));
  const create=(row:typeof vi|typeof vl)=>dirs.map((d,j):Band|undefined=>{
   const b=row?.[j];if(!b)return;const [gap,thk]=b,inner=radii[j]+Math.max(.45,gap*k),thickness=Math.max(.025,thk*k);
   return {inner,thickness,prior:inner,cell:{x:q.center[0],z:q.center[1],y:t,dx:d[0],dz:d[1],metric:k,sourceY:fraction,sourceAngle:source.anglesRad[j],cortex:[],gap,sourceThickness:thk,nominal:thickness,boneRadius:radii[j]}};
  });
  return {vi:create(vi),vl:create(vl),t,k};
 });
 const names=['Vastus intermedius','Vastus lateralis'] as const;
 const world=(m:TissueMesh):TissueMesh=>{
  const positions=new Float32Array(m.positions.length);for(let i=0;i<m.positions.length;i+=3)positions.set(add(move(f.a,f.axis,m.positions[i+1]),add(mul(f.lat,m.positions[i]),mul(f.ap,m.positions[i+2]))),i);
  const result={positions,indices:m.indices};if(volume(result)<0)for(let i=0;i<result.indices.length;i+=3)[result.indices[i+1],result.indices[i+2]]=[result.indices[i+2],result.indices[i+1]];
  return result;
 };
 const band=(name:typeof names[number],base:(Band|undefined)[][])=>{
  const target=targets[name],mesh=(k:number)=>shell(base.map(row=>row.map(n=>n?{...n,thickness:n.thickness*k}:undefined))),
    v1=Math.abs(volume(mesh(1))),v2=Math.abs(volume(mesh(2))),a=(v2-2*v1)/2,b=v1-a,
    root=a>1e-8?2*target.volume/(b+Math.sqrt(Math.max(0,b*b+4*a*target.volume))):target.volume/Math.max(.001,b);
  let factor=root,m=world(mesh(factor));
  // Analytic volume from linear radial thickness and fixed axial
  // stations is quadratic. Guard finite precision with one bounded
  // fallback if a nonstandard terminal topology violates it.
  if(!Number.isFinite(factor)||factor<=0||Math.abs(volume(m))/target.volume<.995||Math.abs(volume(m))/target.volume>1.005){
   let lo=.001,hi=1;while(Math.abs(volume(mesh(hi)))<target.volume&&hi<64)hi*=2;
   for(let i=0;i<24;i++){const k=(lo+hi)/2;if(Math.abs(volume(mesh(k)))<target.volume)lo=k;else hi=k;}factor=(lo+hi)/2;m=world(mesh(factor));
  }
  const centerline:Vec3[]=[];for(const row of base){
   const valid=row.filter((q):q is Band=>!!q);if(!valid.length)continue;
   let x=0,z=0,total=0;for(const n of valid){const rr=n.inner+n.thickness*factor/2,weight=Math.max(.0001,(n.inner+n.thickness*factor)**2-n.inner**2);x+=(n.cell.x!+n.cell.dx*rr)*weight;z+=(n.cell.z+n.cell.dz*rr)*weight;total+=weight;}
   centerline.push(add(move(f.a,f.axis,valid[0].cell.y),add(mul(f.lat,x/total),mul(f.ap,z/total))));
  }
  const origin=origins[name],t0=tendon(origin.point,nearest(m,origin.point),1.7),t1=tendon(nearest(m,insertion.point),insertion.point,2.0),actual=Math.abs(volume(m)),
   reference={sourceRows:base.filter(q=>q.some(Boolean)).length,sourceActiveNodes:base.flat().filter(Boolean).length,thicknessFactor:factor,volumeRelativeError:Math.abs(actual/target.volume-1),sourceModel:'UM actual femoral cortical-centric radial bands, dominant contiguous interval, actual VI/VL order',minNumericalCortexClearanceMm:.45};
  const g:MuscleGeometry={id:s+'.muscle.'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),name,side:s,region:'thigh',...m,volumeTargetMl:target.volume,actualVolumeMl:actual,volumeModel:target.model+' + measured cortical-centric tissue band',sourceR2:target.r2,bellyLengthMm:centerline.slice(1).reduce((sum,p,i)=>sum+dist(p,centerline[i]),0),origin,insertion,centerline,tendonMeshes:[t0,t1].filter((x):x is TissueMesh=>!!x),maxBellyShiftMm:0,reference};
  return {g,factor};
 };
 const vi=band(names[0],data.map(q=>q.vi));
 // Where the donor has both layers, preserve the measured local
 // intermuscular gap from the actual newly solved VI outer boundary.
 // A segmentation overlap <0.5 mm is not an acceptable physical gap.
 let paired=0,maxShift=0;
 for(const q of data)for(let j=0;j<dirs.length;j++){
  const a=q.vi[j],b=q.vl[j];if(!a||!b)continue;const gap=(b.cell.gap-a.cell.gap-a.cell.sourceThickness)*q.k,old=b.inner;
  b.inner=a.inner+a.thickness*vi.factor+Math.max(.25,gap);maxShift=Math.max(maxShift,Math.abs(b.inner-old));paired++;
 }
 const vl=band(names[1],data.map(q=>q.vl));
 vl.g.reference={...vl.g.reference,pairedSourceNodes:paired,actualMaxRelativeBandShiftMm:maxShift,minimumIntermuscularNumericalGapMm:.25};
 vl.g.maxBellyShiftMm=maxShift;
 return [vi.g,vl.g];
}

function closestCortex(c:Pt2,polys:Pt2[][]){
 let best=Infinity,at:Pt2|undefined,out:Pt2|undefined,inside=false;
 for(const p of polys)for(let j=0;j<p.length;j++){
  const a=p[j],b=p[(j+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],h=clamp(((c[0]-a[0])*dx+(c[1]-a[1])*dy)/Math.max(.0001,dx*dx+dy*dy),0,1),
   z:Pt2=[a[0]+h*dx,a[1]+h*dy],d=Math.hypot(c[0]-z[0],c[1]-z[1]);
  if(d<best){best=d;at=z;out=[dy/Math.hypot(dx,dy),-dx/Math.hypot(dx,dy)];inside=p.every((a,k)=>cross2(a,p[(k+1)%p.length],c)>=-1e-7);}
 }
 return {point:at,normal:out,distance:best,inside};
}
function packLowerGroup(r:AnatomyRig,f:Frame,group:MuscleGeometry[],bones:{id:string;mesh:TissueMesh}[],tissues:MuscleGeometry[]=[]){
 if(group.length<2)return;
 const charts=group.map(m=>{const rings=muscleRings.get(m)!;const rows=rings.map(q=>{const t=dot(difference(q.p,f.a),f.axis),c=difference(q.p,move(f.a,f.axis,t)),rad=ringRadii(q);return {t,center:[dot(c,f.lat),dot(c,f.ap)] as Pt2,radii:rad,sourceArea:q.sourceAreaMm2??polarArea(rad)};}).sort((a,b)=>a.t-b.t);return {m,rows,peakArea:Math.max(...rows.map(q=>polarArea(q.radii)))};});
 const endpoints=charts.flatMap(q=>[q.rows[0].t,q.rows.at(-1)!.t]),lo=Math.min(...endpoints),hi=Math.max(...endpoints),knots=[...endpoints];
 // Common physical axial planes are a numerical sampling decision.
 // Include the real source-muscle end planes; sample interior every
 // 12 mm. Bone sections are calculated once per shared plane.
 for(let t=Math.ceil(lo/12)*12;t<hi;t+=12)if(endpoints.every(q=>Math.abs(q-t)>1))knots.push(t);
 const stations=[...new Set(knots)].sort((a,b)=>a-b).map(t=>{
  const samples:LimbSample[]=[];for(const {m,rows,peakArea} of charts){
   if(t<rows[0].t-1e-7||t>rows.at(-1)!.t+1e-7)continue;
   let j=1;while(j<rows.length-1&&t>rows[j].t)j++;
   const a=rows[j-1],b=rows[j],q=clamp((t-a.t)/Math.max(.00001,b.t-a.t),0,1),mix=(x:number,y:number)=>x+(y-x)*q,
    rad=a.radii.map((v,k)=>mix(v,b.radii[k])),center:Pt2=[mix(a.center[0],b.center[0]),mix(a.center[1],b.center[1])];
   samples.push({m,t,center,radii:rad,sourceArea:mix(a.sourceArea,b.sourceArea),targetArea:polarArea(rad),peakArea});
  }
  const origin=move(f.a,f.axis,t),co=bones.map(x=>({id:x.id,polygon:boneSection(x.mesh,origin,f),clearanceMm:.8,kind:undefined})).filter(q=>q.polygon.length>=3),
   tissue=tissues.flatMap(m=>tissueSectionLoops(m,origin,f).map((polygon,i)=>({id:m.id+':'+i,polygon,clearanceMm:.25,kind:'tissue' as const}))),obstacles=[...co,...tissue];
  return {t,samples,obstacles};
 });
 const scale=new Map<string,number>();
 for(const m of group){const rings=stations.flatMap(q=>q.samples.filter(s=>s.m===m).map(s=>ringForSection(f,s.t,s.center,s.radii))),v=Math.abs(volume(ringMesh(rings)));scale.set(m.id,Math.sqrt(m.volumeTargetMl/Math.max(.001,v)));}
 // Larger/smaller total sectional muscle area changes actual centroid
 // offset from real cortical support, not skeleton position. This
 // preserves the measured taper: shift approaches zero in small
 // source terminal sections.
 type Generated={ring:Ring;accepted:boolean;shapeChange:number;centerShift:number;areaResidual:number;station:number;reason:string};
 const output=new Map<string,Generated[]>();
 const build=()=>{
  output.clear();for(const m of group)output.set(m.id,[]);
  for(const {samples,obstacles} of stations){
   if(!samples.length)continue;
   const g=Math.sqrt(samples.reduce((n,s)=>n+s.targetArea*scale.get(s.m.id)!**2,0)/Math.max(.001,samples.reduce((n,s)=>n+s.sourceArea,0)));
   const original=samples.map(s=>{const k=scale.get(s.m.id)!,rad=s.radii.map(x=>x*k);return {id:s.m.id,center:s.center,radii:rad,targetAreaMm2:polarArea(rad)};});
   const candidate=original.map((q,i)=>{
    const s=samples[i],w=Math.sqrt(clamp(s.targetArea/Math.max(.001,s.peakArea),0,1)),k=1+(g-1)*w,near=closestCortex(q.center,obstacles.filter(x=>x.kind!=='tissue').map(x=>x.polygon));let c:Pt2;
    if(near.point&&near.normal){const z=near.point,dx=q.center[0]-z[0],dy=q.center[1]-z[1],len=Math.hypot(dx,dy);
     c=near.inside||len<.001?[z[0]+near.normal[0]*.85,z[1]+near.normal[1]*.85]:
      [z[0]+dx*Math.max(.85/len,k),z[1]+dy*Math.max(.85/len,k)];}
    else c=[q.center[0]*k,q.center[1]*k];
    // If another actual generated tissue band now occupies the
    // source center, move outward from the femoral cortical center,
    // not across the concave band's empty interior.
    const cortical=obstacles.find(x=>x.kind!=='tissue'),bc=cortical?polygonCenterArea(cortical.polygon).center:[0,0] as Pt2;
    for(let pass=0;pass<2;pass++)for(const obstacle of obstacles.filter(x=>x.kind==='tissue'))if(inPolygon(c,obstacle.polygon)){
     const n:[number,number]=[c[0]-bc[0],c[1]-bc[1]],len=Math.hypot(...n),dir:Pt2=len>1e-6?[n[0]/len,n[1]/len]:[0,1],exit=polygonRay(c,dir,obstacle.polygon,true);
     if(Number.isFinite(exit))c=[c[0]+dir[0]*(exit+obstacle.clearanceMm+.25),c[1]+dir[1]*(exit+obstacle.clearanceMm+.25)];
    }
    return {...q,center:c};
   });
   const packed=packRadialCompartments(candidate,obstacles,{fast:bones.some(b=>b.mesh.queryIndexed)}),valid=!packed.obstacleCenterConflicts.length&&!packed.finalCenterConflicts.length&&packed.maxAreaRelativeResidual<=.005&&packed.sections.every((q,i)=>Math.max(...q.radii.map((v,j)=>Math.abs(v-original[i].radii[j])))<=Math.sqrt(original[i].targetAreaMm2/Math.PI));
   for(let i=0;i<samples.length;i++){
    const s=samples[i],q=valid?packed.sections[i]:original[i],a=original[i];
    output.get(s.m.id)!.push({ring:ringForSection(f,s.t,q.center,q.radii),accepted:valid,shapeChange:Math.max(...q.radii.map((v,j)=>Math.abs(v-a.radii[j]))),centerShift:Math.hypot(q.center[0]-a.center[0],q.center[1]-a.center[1]),areaResidual:Math.abs(polarArea(q.radii)/a.targetAreaMm2-1),station:s.t,reason:valid?'accepted':packed.obstacleCenterConflicts.length?'obstacle-center':packed.finalCenterConflicts.length?'neighbor-center':packed.maxAreaRelativeResidual>.005?'area':'source-shape-change'});
   }
  }
 };
 // Achieve the integrated target on the generated rings. One internal
 // correction of the common area demand, not a final mesh scale or
 // another full-body render; retain the measured final residual.
 build();let maximum=0;
 for(const m of group){const v=Math.abs(volume(ringMesh(output.get(m.id)!.map(q=>q.ring)))),error=Math.abs(v/m.volumeTargetMl-1);maximum=Math.max(maximum,error);scale.set(m.id,scale.get(m.id)!*Math.sqrt(m.volumeTargetMl/Math.max(.001,v)));}
 if(maximum>.005)build();
 for(const m of group){
  const q=output.get(m.id)!,rings=q.map(x=>x.ring),geometry=ringMesh(rings);
  m.positions=geometry.positions;m.indices=geometry.indices;m.actualVolumeMl=Math.abs(volume(geometry));m.centerline=rings.map(x=>x.p);m.bellyLengthMm=rings.slice(1).reduce((n,x,i)=>n+dist(x.p,rings[i].p),0);
  const t0=tendon(m.origin.point,rings[0].p,Math.max(1.5,Math.min(rings[Math.min(1,rings.length-1)].a,rings[Math.min(1,rings.length-1)].b)*.22)),t1=tendon(rings.at(-1)!.p,m.insertion.point,Math.max(1.5,Math.min(rings[Math.max(0,rings.length-2)].a,rings[Math.max(0,rings.length-2)].b)*.22));
  m.tendonMeshes=[t0,t1].filter((x):x is TissueMesh=>!!x);
  m.reference={...m.reference,compartmentStations:q.length,compartmentAccepted:q.filter(x=>x.accepted).length,compartmentRejected:q.filter(x=>!x.accepted).length,compartmentMaxShapeChangeMm:Math.max(...q.map(x=>x.shapeChange)),compartmentMaxCenterShiftMm:Math.max(...q.map(x=>x.centerShift)),compartmentMaxAreaResidual:Math.max(...q.map(x=>x.areaResidual)),compartmentFinalVolumeRelativeError:Math.abs(m.actualVolumeMl/m.volumeTargetMl-1),compartmentStationTags:JSON.stringify(q.map(x=>[Math.round(x.station*1000)/1000,x.reason]))};
  m.maxBellyShiftMm=Math.max(m.maxBellyShiftMm,...q.map(x=>x.centerShift));
  m.volumeModel+=' + source-conditioned shared cortical-plane packing';
 }
}


type LowerDef={shape:LowerName;name:RiemName;region:BodyRegion;start:string;end:string};
const lowerDefs:LowerDef[]=[
 {shape:'Gluteus Maximus',name:'Gluteus maximus',region:'hip',start:'posteriorIlium',end:'glutealTuberosity'},
 {shape:'Gluteus Medius',name:'Gluteus medius',region:'hip',start:'iliacCrest',end:'greaterTrochanter'},
 {shape:'Gluteus Minimus',name:'Gluteus minimus',region:'hip',start:'lateralIlium',end:'greaterTrochanter'},
 {shape:'Tensor Fasciae Latae',name:'Tensor fasciae latae',region:'hip',start:'asis',end:'lateralTibia'},
 {shape:'Illiacus',name:'Iliacus',region:'hip',start:'iliacFossa',end:'lesserTrochanter'},
 {shape:'Psoas Major',name:'Psoas major',region:'hip',start:'lumbar',end:'lesserTrochanter'},
 {shape:'Rectus Femoris',name:'Rectus femoris',region:'thigh',start:'aiis',end:'patella'},
 {shape:'Vastus Lateralis',name:'Vastus lateralis',region:'thigh',start:'femurLateral',end:'patella'},
 {shape:'Vastus Intermedius',name:'Vastus intermedius',region:'thigh',start:'femurAnterior',end:'patella'},
 {shape:'Vastus Medialis',name:'Vastus medialis',region:'thigh',start:'femurMedial',end:'patella'},
 {shape:'Sartorius',name:'Sartorius',region:'thigh',start:'asis',end:'medialTibia'},
 {shape:'Adductor Magnus',name:'Adductor magnus',region:'thigh',start:'ischium',end:'femurPosteriorDistal'},
 {shape:'Adductor Longus',name:'Adductor longus',region:'thigh',start:'pubis',end:'femurPosteriorMid'},
 {shape:'Adductor Brevis',name:'Adductor brevis',region:'thigh',start:'pubis',end:'femurPosteriorProximal'},
 {shape:'Gracilis',name:'Gracilis',region:'thigh',start:'pubis',end:'medialTibia'},
 {shape:'Pectineus',name:'Pectineus',region:'thigh',start:'pubis',end:'femurPosteriorProximal'},
 {shape:'Bicep Femoris Longhead',name:'Biceps femoris long head',region:'thigh',start:'ischium',end:'fibularHead'},
 {shape:'Bicep Femoris Shorthead',name:'Biceps femoris short head',region:'thigh',start:'femurPosteriorMid',end:'fibularHead'},
 {shape:'Semimembranosus',name:'Semimembranosus',region:'thigh',start:'ischium',end:'medialTibia'},
 {shape:'Semitendinosus',name:'Semitendinosus',region:'thigh',start:'ischium',end:'medialTibia'},
 {shape:'Gastrocnemius Medial',name:'Gastrocnemius medial head',region:'calf',start:'medialCondyle',end:'calcaneus'},
 {shape:'Gastrocnemius Lateral',name:'Gastrocnemius lateral head',region:'calf',start:'lateralCondyle',end:'calcaneus'},
 {shape:'Soleus',name:'Soleus',region:'calf',start:'posteriorTibia',end:'calcaneus'},
 {shape:'Tibialis Anterior',name:'Tibialis anterior',region:'calf',start:'anteriorTibia',end:'medialFoot'},
 {shape:'Tibialis Posterior',name:'Tibialis posterior',region:'calf',start:'posteriorTibia',end:'navicular'},
 {shape:'Peroneus Longus',name:'Fibularis',region:'calf',start:'fibulaProximal',end:'medialFoot'},
 {shape:'Extensor Digitorum Longus',name:'Phalangeal extensors',region:'calf',start:'anteriorTibia',end:'toe2'},
 {shape:'Flexor Digitorum Longus',name:'Flexor digitorum longus',region:'calf',start:'posteriorTibia',end:'toe2'},
 {shape:'Flexor Hallucis Longus',name:'Flexor hallucis longus',region:'calf',start:'fibulaProximal',end:'toe1'},
 {shape:'Popliteus',name:'Popliteus',region:'calf',start:'lateralCondyle',end:'posteriorTibia'},
];
function lowerAnchors(r:AnatomyRig,s:Side,map:Map<string,TissueMesh>,thigh:Frame,calf:Frame){
 const q=sideSign(s),j=r.body[s],p=r.pelvisAnatomy;
 const world=(x:Vec3):Vec3=>[q*x[0]+r.body.pelvis[0],x[1]+r.body.pelvis[1],x[2]+r.body.left.hip[2]];
 const pelvis=s+'.osCoxae',femur=s+'.femur',tibia=s+'.tibia',fibula=s+'.fibula';
 const bone=(id:string,pt:Vec3)=>surface(map,id,pt);
 const bF=r.longBones.find(b=>b.id===femur)!,bT=r.longBones.find(b=>b.id===tibia)!;
 const width=bF.distalDiameters[0]/2,depth=bF.distalDiameters[1]/2;
 const hip=j.hip,gt=j.trochanter;
 const lowerPoints=Object.values(p.points).filter(a=>a[0]>0);
 const posteriorInferior=lowerPoints.reduce((a,b)=>b[1]+.32*b[2]<a[1]+.32*a[2]?b:a);
 const pubic=lowerPoints.filter(a=>a[1]<p.hip[1]-10).reduce((a,b)=>b[0]-.4*b[2]<a[0]-.4*a[2]?b:a);
 const asis=world(p.asis),psis=world(p.psis),crest=world(p.crest);
 const lt=femurHipWorld(bF,r.hips[s].lt);
 const foot=r.feet[s],footId=(id:string)=>foot.bones.find(b=>b.id.endsWith('.'+id))?.id??s+'.foot.'+id;
 const knee=j.knee,ank=j.ankle;
 const pat=r.patellae[s];
 const toe=(digit:number)=>foot.bones.filter(b=>b.digit===digit).at(-1);
 const entries:Record<string,MuscleAttachment>={
  posteriorIlium:bone(pelvis,lerp(psis,crest,.55)),iliacCrest:bone(pelvis,crest),
  lateralIlium:bone(pelvis,lerp(crest,gt,.33)),asis:bone(pelvis,asis),aiis:bone(pelvis,add(asis,[0,-22,-4])),
  iliacFossa:bone(pelvis,lerp(asis,hip,.48)),ischium:bone(pelvis,world(posteriorInferior)),pubis:bone(pelvis,world(pubic)),
  greaterTrochanter:bone(femur,gt),lesserTrochanter:bone(femur,lt),
  glutealTuberosity:bone(femur,at(thigh,.19,12,-18)),
  femurLateral:bone(femur,at(thigh,.18,24,0)),femurAnterior:bone(femur,at(thigh,.20,0,25)),femurMedial:bone(femur,at(thigh,.24,-19,0)),
  femurPosteriorProximal:bone(femur,at(thigh,.27,0,-26)),femurPosteriorMid:bone(femur,at(thigh,.49,0,-26)),
  femurPosteriorDistal:bone(femur,at(thigh,.74,0,-25)),
  patella:bone(pat.id,add(pat.center,[0,pat.height*.5,0])),
  lateralTibia:bone(tibia,at(calf,.06,bT.proximalDiameters[0]*.5,8)),medialTibia:bone(tibia,at(calf,.12,-bT.proximalDiameters[0]*.5,8)),
  fibularHead:bone(fibula,at(calf,.06,bT.proximalDiameters[0]*.5,0)),fibulaProximal:bone(fibula,at(calf,.24,bT.proximalDiameters[0]*.45,-4)),
  medialCondyle:bone(femur,at(thigh,.96,-width*.55,-depth)),lateralCondyle:bone(femur,at(thigh,.96,width*.55,-depth)),
  posteriorTibia:bone(tibia,at(calf,.18,0,-bT.proximalDiameters[1]*.45)),anteriorTibia:bone(tibia,at(calf,.22,9,bT.proximalDiameters[1]*.45)),
  calcaneus:bone(footId('calcaneus'),add(foot.heel,[0,25,0])),
  medialFoot:bone(footId('medialCuneiform'),add(ank,[-q*24,-22,52])),
  navicular:bone(footId('navicular'),add(ank,[-q*20,-10,44])),
  toe1:toe(0)?bone(toe(0)!.id,toe(0)!.end):{bone:footId('navicular'),point:foot.tip[0]},
  toe2:toe(1)?bone(toe(1)!.id,toe(1)!.end):{bone:footId('navicular'),point:foot.tip[1]},
 };
 const lumbar=r.vertebrae.find(b=>b.id==='L1')!;
 entries.lumbar=bone('L1',add(lumbar.center,[q*(lumbar.dimensions.EPWu*.35),0,lumbar.dimensions.EPDu*.45]));
 return entries;
}
function sourceLower(r:AnatomyRig,s:Side,map:Map<string,TissueMesh>,volumes:Record<BoneName,BoneVolumeReceipt>,ext:Record<string,number>,timings?:Record<string,number>){
 let phase=performance.now();const mark=(key:string)=>{if(timings){timings[s+'.lower.'+key]=performance.now()-phase;phase=performance.now();}};
 const j=r.body[s],thigh=frame(j.hip,j.knee,s),calf=frame(j.knee,j.ankle,s),length=thigh.length+calf.length;
 const anchors=lowerAnchors(r,s,map,thigh,calf),k=r.params.sexProfile==='male'?0:1;
 const direct=corticalVasti(r,s,thigh,map.get(s+'.femur')!,{'Vastus intermedius':anchors.femurAnterior,'Vastus lateralis':anchors.femurLateral},anchors.patella,
  {'Vastus intermedius':targetVolume(r,'Vastus intermedius',volumes,length),'Vastus lateralis':targetVolume(r,'Vastus lateralis',volumes,length)});mark('anchorsAndVasti');
 const old=lowerDefs.filter(def=>def.name!=='Gluteus maximus'&&def.name!=='Gluteus medius'&&!(r.params.sexProfile==='female'&&def.name==='Gluteus minimus')&&!direct.some(m=>m.name===def.name)).map(def=>{
  const [region,srcVolume,srcLength,stations]=LOWER_SHAPE_FIT.muscles[def.shape];
  const f=region==='thigh'?thigh:calf,baseline=region==='thigh'?LOWER_SHAPE_FIT.femurMm:LOWER_SHAPE_FIT.tibiaMm;
  const scale=f.length/baseline,target=targetVolume(r,def.name,volumes,length);
  const bellyStations=def.region==='calf'&&['Tibialis anterior','Tibialis posterior','Fibularis','Phalangeal extensors','Flexor digitorum longus','Flexor hallucis longus'].includes(def.name)?stations.filter(q=>q[0]<1):stations;
  const exact=LOWER_EXACT_SHAPES[def.shape as keyof typeof LOWER_EXACT_SHAPES];
  const rings:Ring[]=bellyStations.map(([t,lat,ap,aspect,area]:readonly [number,number,number,number,number],i)=>{
    const src=exact?.[i];
    let outline:readonly number[]|undefined;
    if(src){lat=src[1];ap=src[2];aspect=src[3];area=src[4];outline=src[5];}
    const [a,b]=measuredMuscleSectionAxes(area,Math.max(.1,aspect),outline);
    return {p:at(f,t,lat*scale,ap*scale),a,b,u:f.lat,v:f.ap,outline,sourceAreaMm2:area*scale*scale};
  });
  // A shape reference's hollow concavities are not preserved by the
  // convex-section reduction. Avoid bony intrusion in the long limb
  // belly by registering each section against its actual bone support.
  const site=def.region==='calf'?'calfMedial':'thighOuter',midlineMarginMm=2+localSkin(r.params.sexProfile,site)+.30*localSAT(r.params.sexProfile,site,0);
  const kneeCrossing=['Gastrocnemius medial head','Gastrocnemius lateral head','Popliteus'].includes(def.name),
   calfCortices=[map.get(s+'.tibia')!,map.get(s+'.fibula')!,...(kneeCrossing?[map.get(s+'.femur')!]:[])];
  // The actual femoral condyles are independent proximal calf
  // obstacles for these knee-crossing bellies, not just tendon endpoints.
  const clear=def.region==='thigh'?{mesh:map.get(s+'.femur')!,frame:f,individual:[map.get(s+'.femur')!],midlineMarginMm}:def.region==='calf'?
    {mesh:combinedSupport(...calfCortices),frame:f,individual:calfCortices,midlineMarginMm}:undefined;
  return makeMuscle(def.name,s,def.region,rings,anchors[def.start],anchors[def.end],target.volume,target.model,target.r2,clear);
 });mark('individualClearance');
 const both = r.bodyInverse || r.params.muscleDevelopment > 0 && r.params.sexProfile === 'male';
 if (both || r.params.thighDevelopment !== 0) {
  packLowerGroup(r, thigh, old.filter(m=>m.region==='thigh'), [{id:s+'.femur',mesh:map.get(s+'.femur')!}], direct);
 }
 if (both || r.params.calfDevelopment !== 0) {
  packLowerGroup(r, calf, old.filter(m=>m.region==='calf'),
    ['tibia','fibula','femur'].map(id=>({id:s+'.'+id,mesh:map.get(s+'.'+id)!})));
 }mark('groupPacking');
 const gluteal=sourceGluteal(r,s,map,volumes,ext,[...old,...direct],anchors,length);mark('glutealLayers');
 const all=[...gluteal,...old,...direct];routeLegTendons(r,s,map,all);mark('legTendons');return lowerDefs.map(def=>all.find(m=>m.name===def.name)!);
}

function sourceGluteal(r:AnatomyRig,s:Side,map:Map<string,TissueMesh>,volumes:Record<BoneName,BoneVolumeReceipt>,ext:Record<string,number>,neighbors:MuscleGeometry[],anchors:ReturnType<typeof lowerAnchors>,length:number){
 const attachments={
  'Gluteus maximus':{origin:anchors.posteriorIlium,insertion:anchors.glutealTuberosity,target:targetVolume(r,'Gluteus maximus',volumes,length)},
  'Gluteus medius':{origin:anchors.iliacCrest,insertion:anchors.greaterTrochanter,target:targetVolume(r,'Gluteus medius',volumes,length)}
 };
 const gluteal=r.params.sexProfile==='female'?buildFemaleGlutealLayers(r,s,map,ext,{...attachments,
  'Gluteus minimus':{origin:anchors.lateralIlium,insertion:anchors.greaterTrochanter,target:targetVolume(r,'Gluteus minimus',volumes,length)}
 },anchors.lesserTrochanter,neighbors):buildGlutealLayers(r,s,map,ext,attachments,neighbors);
 for(const m of gluteal){const a=tendon(m.origin.point,nearest(m,m.origin.point),2.2),b=tendon(nearest(m,m.insertion.point),m.insertion.point,2.2);m.tendonMeshes=[a,b].filter((x):x is TissueMesh=>!!x);}
 return gluteal;
}
/** Single-side differential with fixed actual skeleton, regional fat,
 * and actual non-gluteal neighboring muscle geometry. */
export function buildGlutealDevelopmentWitness(r:AnatomyRig,s:Side){
 if(r.params.sexProfile!=='female')throw Error('Female atlas witness requires female profile');
 const boneMeshes=skeletonMeshes(r),volumes=boneVolumes(r,boneMeshes),ext=externalTargets(r),
  baselineRig={...r,params:{...r.params,glutealDevelopment:0}},developedRig={...r,params:{...r.params,glutealDevelopment:1}},
  j=r.body[s],thigh=frame(j.hip,j.knee,s),calf=frame(j.knee,j.ankle,s),length=thigh.length+calf.length,
  anchors=lowerAnchors(r,s,boneMeshes,thigh,calf),baseline=sourceLower(baselineRig,s,boneMeshes,volumes[s],ext),
  neighbors=baseline.filter(m=>!m.name.startsWith('Gluteus'));
 const developed=sourceGluteal(developedRig,s,boneMeshes,volumes[s],ext,neighbors,anchors,length);
 const fixedTargets=(Object.keys(MUSCLE_VOLUME_FIT) as RiemName[]).filter(n=>!n.startsWith('Gluteus')).map(name=>({name,neutralMl:targetVolume(baselineRig,name,volumes[s],length).volume,developedMl:targetVolume(developedRig,name,volumes[s],length).volume}));
 return {boneMeshes,neighbors,baseline:baseline.filter(m=>m.name.startsWith('Gluteus')),developed,fixedTargets,external:ext};
}

/** The same production lower geometry, only the requested side.
 * A contact witness need not rebuild skin, head, abdomen or both sides. */
export function buildLowerMuscleContactWitness(r:AnatomyRig,s:Side){
 const boneMeshes=skeletonMeshes(r),volumes=boneVolumes(r,boneMeshes),external=externalTargets(r);
 return {boneMeshes,muscles:sourceLower(r,s,boneMeshes,volumes[s],external)};
}
/** Differential developed muscle witness: exactly the same rig, actual
 * bone meshes, body composition and external dimensions at each level.
 * Only the measured development coordinate changes. */
export function buildLowerMuscleDevelopmentWitness(r:AnatomyRig,s:Side,levels:readonly number[]){
 if(r.params.sexProfile!=='male')throw new Error('Natural developed athlete volume source is adult male only');
 const boneMeshes=skeletonMeshes(r),volumes=boneVolumes(r,boneMeshes),external=externalTargets(r);
 return {boneMeshes,levels:levels.map(level=>{const rr={...r,params:{...r.params,muscleDevelopment:level}};return {level,muscles:sourceLower(rr,s,boneMeshes,volumes[s],external)};})};
}

export function measureBodyBoneVolumes(r: AnatomyRig) {
 // Only the predictors used by boneVolumes. Avoid the spine and scapula isosurfaces for agent queries.
 const map = new Map<string, TissueMesh>();
 for (const b of [...r.longBones,...r.pairedBones]) map.set(b.id, longBoneMesh(b));
 const origin: Vec3 = [r.body.pelvis[0], r.body.pelvis[1], r.body.left.hip[2]];
 for (const s of ['left','right'] as const) {
  map.set(s+'.osCoxae', movedMesh(hemipelvisMesh(r.pelvisAnatomy, sideSign(s)), origin));
 }
 for (const b of r.ribs) map.set(b.id, ribMesh(b));
 return boneVolumes(r, map);
}

/** Deltoid is a wrapping shoulder cap, not a large displaced
 * ellipsoid. Each section follows the actual humeral cortical support
 * over the lateral/anterior/posterior angular sector. Volumetric MRI
 * constrains thickness; angular span/taper are anatomical priors. */
function deltoidSector(r:AnatomyRig,s:Side,f:Frame,boneMesh:TissueMesh,a:MuscleAttachment,b:MuscleAttachment,
 target:{volume:number;model:string;r2:number|null},terminalSupports:TissueMesh[]=[]):MuscleGeometry {
 const nArc=terminalSupports.length?49:25,nRing=terminalSupports.length?Math.ceil(f.length*.55/2.5)+1:13,S=2*nArc,sections:{p:Vec3;directions:Vec3[];inner:number[];shape:number}[]=[];
 const terminalBins=terminalSupports.length?corticalBins(terminalSupports.map((mesh,i)=>{
  const p=new Float32Array(mesh.positions.length);for(let k=0;k<mesh.positions.length;k+=3){const v=difference(point(mesh,k/3),f.a);p.set([dot(v,f.lat),dot(v,f.axis),dot(v,f.ap)],k);}return {id:'actual.terminal.'+i,kind:'deep' as const,mesh:{positions:p,indices:mesh.indices}};
 })):undefined;
 for(let i=0;i<nRing;i++){
  const t=i/(nRing-1),along=-.04+.55*t,p=at(f,along),terminal=terminalBins?cortexSectionsAt(terminalBins,along*f.length,0):undefined;
  const half=(108-66*t)*Math.PI/180;
  const directions=Array.from({length:nArc},(_,k)=>{
   const angle=-half+2*half*k/(nArc-1);return add(mul(f.lat,Math.cos(angle)),mul(f.ap,Math.sin(angle)));
  });
  const inner=directions.map(n=>{
   let support=-Infinity;
   for(let k=0;k<boneMesh.positions.length/3;k++){
    const q=difference(point(boneMesh,k),p);if(Math.abs(dot(q,f.axis))<=9)support=Math.max(support,dot(q,n));
   }
   const bone=Math.max(4,Number.isFinite(support)?support:8)+1;
   const interval=terminal?cortexFromSections(terminal,dot(n,f.lat),dot(n,f.ap)):[];
   return Math.max(bone,...interval.map(q=>q[1]+.35));
  });
  sections.push({p,directions,inner,shape:.02+.98*Math.pow(Math.sin(Math.PI*t),1.15)});
 }
 for(let pass=0;pass<4;pass++){
  const prev=sections.map(q=>q.inner.slice());
  for(let i=1;i<nRing-1;i++)for(let k=0;k<nArc;k++)sections[i].inner[k]=.25*prev[i-1][k]+.5*prev[i][k]+.25*prev[i+1][k];
 }
 const build=(thickness:number):TissueMesh=>{
  const pos:number[]=[],indices:number[]=[];
  for(const q of sections){
   for(let k=0;k<nArc;k++)pos.push(...move(q.p,q.directions[k],q.inner[k]+thickness*q.shape));
   for(let k=nArc-1;k>=0;k--)pos.push(...move(q.p,q.directions[k],q.inner[k]));
  }
  for(let i=0;i<nRing-1;i++)for(let k=0;k<S;k++){
   const a=i*S+k,b=i*S+(k+1)%S,c=a+S,d=b+S;indices.push(a,b,d,a,d,c);
  }
  for(let k=0;k<nArc-1;k++){
   const a=k,b=k+1,c=S-1-k,d=S-2-k;
   indices.push(a,c,d,a,d,b);
   const off=(nRing-1)*S;indices.push(off+a,off+b,off+d,off+a,off+d,off+c);
  }
  const m={positions:new Float32Array(pos),indices:new Uint32Array(indices)};
  if(volume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
  return m;
 };
 let lo=0,hi=80;
 while(Math.abs(volume(build(hi)))<target.volume)hi*=1.5;
 for(let k=0;k<28;k++){const m=(lo+hi)/2;if(Math.abs(volume(build(m)))<target.volume)lo=m;else hi=m;}
 const t=(lo+hi)/2,m=build(t),centers=sections.map(q=>move(q.p,f.lat,q.inner[(nArc-1)/2]+t*q.shape*.5));
 const t0=tendon(a.point,centers[0],4),t1=tendon(centers.at(-1)!,b.point,3.2);
 return {id:s+'.muscle.deltoid',name:'Deltoid',side:s,region:'shoulder',...m,
  volumeTargetMl:target.volume,actualVolumeMl:Math.abs(volume(m)),volumeModel:target.model,sourceR2:target.r2,
  origin:a,insertion:b,centerline:centers,bellyLengthMm:centers.slice(1).reduce((n,p,i)=>n+dist(p,centers[i]),0),
  tendonMeshes:[t0,t1].filter((v):v is TissueMesh=>!!v),maxBellyShiftMm:0};
}

export function buildDeltoidTerminalWitness(r:AnatomyRig,s:Side,bone:TissueMesh,origin:MuscleAttachment,insertion:MuscleAttachment,target:{volume:number;model:string;r2:number|null},support:TissueMesh[]){return deltoidSector(r,s,frame(r.body[s].shoulder,r.body[s].elbow,s),bone,origin,insertion,target,support);}

function samplePath(path:Vec3[],t:number):Vec3{
 const i=Math.min(path.length-2,Math.floor(t*(path.length-1))),u=t*(path.length-1)-i;
 // Catmull-Rom interpolates named centerline guides, never scales
 // any reference mesh. Endpoints are exactly the given belly guides.
 const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
 return [0,1,2].map(k=>.5*((2*b[k])+(-a[k]+c[k])*u+(2*a[k]-5*b[k]+4*c[k]-d[k])*u*u+(-a[k]+3*b[k]-3*c[k]+d[k])*u*u*u)) as Vec3;
}
function genericRings(path:Vec3[],ref:Vec3,aspect:number,wide?:number[]){
 const rings:Ring[]=[];
 for(let i=0;i<=12;i++){
  const t=i/12,p=samplePath(path,t),prev=samplePath(path,Math.max(0,t-.04)),next=samplePath(path,Math.min(1,t+.04));
  const axis=vectorUnit(difference(next,prev));let projected=difference(ref,mul(axis,dot(ref,axis)));
  if(norm(projected)<.1)projected=cross(axis,Math.abs(axis[2])<.8?[0,0,1]:[1,0,0]);
  const u=vectorUnit(projected);
  const v=vectorUnit(cross(axis,u));
  const shape=.08+.92*Math.pow(Math.sin(Math.PI*t),.65);
  let a=10*shape*aspect,b=10*shape;
  if(wide){const q=t*(wide.length-1),j=Math.min(wide.length-2,Math.floor(q));a=wide[j]+(wide[j+1]-wide[j])*(q-j);b=4+4*shape;}
  rings.push({p,a,b,u,v});
 }
 return rings;
}
export function externalTargets(r:AnatomyRig){
 const f=BODY_EXTERNAL_FIT[r.params.sexProfile],h=clamp(r.statureReferenceMm,f.heightRange[0],f.heightRange[1]);
 const result={} as BodyExternalTargets;
 if(r.bodyInverse){for(const key of Object.keys(f.targets) as (keyof typeof f.targets)[])result[key]=r.bodyInverse.predicted[key];
  const n=naturalWaistDimensions(r,result.waistbreadth,result.waistdepth);result.naturalWaistBreadth=n.breadth;result.naturalWaistDepth=n.depth;result.underbustCircumference=r.bodyInverse.surfaceProtocol.predicted.underbustCircumferenceMm;return result;}
 for(const key of Object.keys(f.targets) as (keyof typeof f.targets)[]){
  const [model,center,slope,proportional,residual,range]=f.targets[key];
  const modelName:string=model;
  const base=modelName==='mean'?center:modelName==='proportional'?h*proportional:center+slope*(h-f.heightMean);
  // External population regression is an independent size witness.
  // Soft-tissue controls determine separate fat/muscle fields below.
  result[key]=clamp(base,range[0],range[1]);
 }
 // Direct measured external girths are independent of skeleton.
 // Preserve the source cross-sectional aspect ratio as a numerical
 // prior; actual muscle volumes and cortical surfaces remain hard
 // constraints and may make a target infeasible.
 for(const [value,girth,breadth,depth] of [
  [r.params.chestCircumferenceMm,'chestcircumference','chestbreadth','chestdepth'],
  [r.params.waistCircumferenceMm,'waistcircumference','waistbreadth','waistdepth'],
  [r.params.hipCircumferenceMm,'buttockcircumference','hipbreadth','buttockdepth'],
 ] as const)if(value>0){const ratio=value/result[girth];result[girth]=value;result[breadth]*=ratio;result[depth]*=ratio;}
 result.naturalWaistBreadth=result.waistbreadth;result.naturalWaistDepth=result.waistdepth;result.underbustCircumference=0;
 return result;
}
function fatThickness(r:AnatomyRig){
 const s = (k: Parameters<typeof localSAT>[1]) => siteFatMm(r, k);
 const upper=(s('upperArmFront')+s('upperArmBack'))/2,thigh=(s('thighFront')+s('thighOuter'))/2;
 return {upperArm:upper,forearm:(s('forearmFront')+s('forearmBack'))/2,thigh,calf:(s('calfMedial')+s('calfLateral'))/2,torso:(s('abdomen')+s('back'))/2,hip:(s('hip')+s('buttock'))/2,shoulder:upper};
}
/** Regenerate numerical atlas sections between actual registered
 * generated entheses. Single donor section shape, independently
 * predicted population volume; no atlas polyhedron or warp. */
type SourceMuscleRow=readonly [number,number,number,number,number,readonly number[]];
function measuredAtlasRings(sourceLength:number,sourceRef:readonly number[],rows:readonly SourceMuscleRow[],s:Side,origin:MuscleAttachment,insertion:MuscleAttachment):Ring[]{
 const axis=vectorUnit(difference(insertion.point,origin.point)),q=sideSign(s),length=dist(origin.point,insertion.point),scale=length/sourceLength;
 const ref:Vec3=[sourceRef[0]*q,sourceRef[1],sourceRef[2]],u=vectorUnit(difference(ref,mul(axis,dot(axis,ref)))),v=mul(vectorUnit(cross(axis,u)),q);
 return rows.map(([t,lat,ap,aspect,area,outline])=>{
  const p=add(lerp(origin.point,insertion.point,t),add(mul(u,lat*scale),mul(v,ap*scale)));
  const [a,b]=measuredMuscleSectionAxes(area,aspect,outline);return {p,u,v,a,b,outline};
 });
}
function atlasUpperRings(name:keyof typeof TRUNK_MUSCLE_FIT,s:Side,origin:MuscleAttachment,insertion:MuscleAttachment):Ring[]{
 const [sourceLength,sourceRef,rows]=TRUNK_MUSCLE_FIT[name];return measuredAtlasRings(sourceLength,sourceRef,rows,s,origin,insertion);
}
function piecewise(x:number,a:readonly (readonly [number,number])[]){
 for(let i=1;i<a.length;i++)if(x<=a[i][0]||i===a.length-1){
  const p=a[i-1],q=a[i],t=(x-p[0])/Math.max(.001,q[0]-p[0]);return p[1]+(q[1]-p[1])*t;
 }
 return a[0][1];
}
/** The latissimus and serratus are curved anatomical sheets. Source
 * intersections provide 22 actual angular bands and independent thicknesses, not
 * filled ellipses. Underlying actual cortical sections constrain its
 * inner attachment surface; the target volume solves outer thickness. */
function trunkSheet(r:AnatomyRig,s:Side,name:keyof typeof TRUNK_SHEET_FIT,origin:MuscleAttachment,insertion:MuscleAttachment,bones:Map<string,TissueMesh>,
 ext:Record<string,number>,target:ReturnType<typeof targetVolume>,extra:TissueMesh[]=[],lat?:{surface:HumeralSurface;footprint:ShoulderFootprint;deltoid:TissueMesh;obstacles:RadialObstacle[];axialScale:number;widthScale:number}):MuscleGeometry{
 const sagittal=prepareSagittalProfile(r),torsoDepth=prepareExternalTorsoDepthAt(r,ext);
 const lerpScalar=(a:number,b:number,t:number)=>a+(b-a)*t,fit=TRUNK_SHEET_FIT[name],sign=sideSign(s),ids=['L5','L3','T12','T6','T1','C7'],anchors=fit.sourceBodyAnchors.map((q,i)=>[q[1],r.vertebrae.find(v=>v.id===ids[i])!.center[1]] as const);
 // A direct source-to-actual insertion registration at the superior
 // terminal level, while the broad spinal origin retains spine anchor.
 const anchor=anchors.filter(a=>a[0]<fit.sourceInsertionY).at(-1)??anchors[0],insertY=insertion.point[1];
 const yAt=(source:number)=>source>anchor[0]&&fit.sourceInsertionY>anchor[0]?
  anchor[1]+(insertY-anchor[1])*(source-anchor[0])/(fit.sourceInsertionY-anchor[0]):piecewise(source,anchors);
 const rib=bones.get(s+'.rib6')!,p=Array.from(rib.positions),xs=p.filter((_,j)=>j%3===0),zs=p.filter((_,j)=>j%3===2);
 const xScale=Math.max(...xs.map(Math.abs))/fit.sourceRib6LateralExtentMm,zScale=(Math.max(...zs)-Math.min(...zs))/fit.sourceRib6APExtentMm;
 const cortex=corticalBins([...([...bones.entries()].filter(([id])=>id.startsWith(s+'.rib')||/^[CTL]\d/.test(id)||id==='sacrum'||id===s+'.scapula'||name==='Latissimus dorsi'&&id===s+'.osCoxae').map(([id,mesh])=>({id,mesh,kind:'bone' as const}))),...extra.map(mesh=>({mesh,kind:'deep' as const})),...(lat?[{mesh:lat.deltoid,kind:'overlying' as const}]:[])]);
 type SourceSheetRow=readonly [number,number,number,readonly (readonly [number,number])[]];
 let sourceRows:SourceSheetRow[]=Array.from(fit.rows as readonly SourceSheetRow[]);
 if(lat){
  const cut=SHOULDER_TERMINAL_SOURCE.latissimus.sourceCutYmm,next=sourceRows.findIndex(q=>q[0]>cut);
  if(next>0){const a=sourceRows[next-1],b=sourceRows[next],t=(cut-a[0])/(b[0]-a[0]);sourceRows=sourceRows.slice(0,next).concat([[cut,lerpScalar(a[1],b[1],t),lerpScalar(a[2],b[2],t),a[3].map((q,i)=>[lerpScalar(q[0],b[3][i][0],t),lerpScalar(q[1],b[3][i][1],t)] as const)]]);}
 }
 const rows=sourceRows.map(([sourceY,theta0,theta1,radii])=>{
  const y=yAt(sourceY),q=sagittal(y),depth=torsoDepth(y),
   z=q.skeletalZ+q.offset*depth,origin:Vec3=[0,y,z],f:Frame={a:origin,b:[0,y+1,z],axis:[0,1,0],lat:[sign,0,0],ap:[0,0,1],length:1};
  const sections=cortexSectionsAt(cortex,y,z),scye=axillaSeparationReference(r,ext,y),skinAllowance=localSkin(r.params.sexProfile,'chest')+.30*localSAT(r.params.sexProfile,'chest',0);
  const section=radii.map(([inner,thickness],j)=>{
   const th=theta0+(theta1-theta0)*j/(radii.length-1),x=Math.cos(th)*xScale,z=Math.sin(th)*zScale,scale=Math.hypot(x,z),angle=Math.atan2(z,x),prior=inner*scale;
   const cos=Math.cos(angle);
   const cap=scye&&cos>.001?(scye.x+scye.extraMm-scye.clearanceMm-skinAllowance)/cos:Infinity;
   // Preserve measured tissue volume while packing the sheet inside
   // the measured axillary region. The actual bone/underlying sheet
   // support has priority over the lateral cap; excess is not hidden.
   const intervals=cortexFromSections(sections,sign*Math.cos(angle),Math.sin(angle)),
    lower=Math.max(0,...intervals.filter(q=>q[2]!=='overlying').map(q=>q[1]))+.8,
    upper=lat?Math.min(Infinity,...intervals.filter(q=>q[2]==='overlying').map(q=>q[0]-.22)):Infinity,
    actual=Math.max(lower,Math.min(prior,Math.min(cap,upper)-.1)),bounded=Math.min(Math.max(actual+.08,cap),upper);
   return {angle,inner:actual,thickness:Math.max(.1,thickness*scale),cap:bounded,valid:!lat||bounded>actual+.025,shift:Math.abs(actual-prior)};
  });
  return {p:origin,section};
 });
 const n=rows[0].section.length,L=rows.length,N=n*L;
 const latNodes=(factor:number)=>(rows.map(row=>row.section.map(a=>{
  if(!a.valid)return undefined;const cell:RadialSheetCell={y:row.p[1],z:row.p[2],dx:sign*Math.cos(a.angle),dz:Math.sin(a.angle),metric:1,sourceY:row.p[1],sourceAngle:a.angle,cortex:[]};
  return {inner:a.inner,thickness:Math.min(a.thickness*factor,a.cap-a.inner),prior:a.inner,cell} as RadialSheetNode;
 })));
 const mesh=(factor:number):TissueMesh=>{
  if(lat){const m=shell(latNodes(factor),true);for(let i=0;i<m.positions.length;i+=3)m.positions[i]=sign*Math.max(.3,sign*m.positions[i]);return m;}

  const p:number[]=[],ix:number[]=[];
  for(const layer of [0,1])for(const row of rows)for(const a of row.section){const radius=layer===0?a.inner:Math.min(a.inner+a.thickness*factor,a.cap);p.push(sign*Math.max(.3,radius*Math.cos(a.angle)),row.p[1],row.p[2]+radius*Math.sin(a.angle));}
  const at=(k:number,i:number,j:number)=>k*N+i*n+j;
  const quad=(a:number,b:number,c:number,d:number,rev=false)=>{if(rev)ix.push(a,d,c,a,c,b);else ix.push(a,b,c,a,c,d);};
  for(const layer of [0,1])for(let i=0;i<L-1;i++)for(let j=0;j<n-1;j++)quad(at(layer,i,j),at(layer,i+1,j),at(layer,i+1,j+1),at(layer,i,j+1),layer===0);
  for(let i=0;i<L-1;i++)for(const j of [0,n-1])quad(at(0,i,j),at(0,i+1,j),at(1,i+1,j),at(1,i,j),j!==0);
  for(let j=0;j<n-1;j++)for(const i of [0,L-1])quad(at(0,i,j),at(0,i,j+1),at(1,i,j+1),at(1,i,j),i===0);
  const m={positions:new Float32Array(p),indices:new Uint32Array(ix)};
  if(volume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
  return m;
 };
 let lo=.001,hi=1;while(Math.abs(volume(mesh(hi)))<target.volume&&hi<64)hi*=2;
 for(let i=0;i<29;i++){const f=(lo+hi)/2;if(Math.abs(volume(mesh(f)))<target.volume)lo=f;else hi=f;}
 const factor=(lo+hi)/2,m=mesh(factor),centerline:Vec3[]=[],terminal:Vec3[][]=[];
 for(const row of rows){
  const ok=lat?row.section.filter(a=>a.valid):[row.section[Math.floor(n/2)]];
  if(!ok.length)continue;const points:Vec3[]=[];
  for(const a of ok)for(const rad of [a.inner,Math.min(a.inner+a.thickness*factor,a.cap)])points.push([sign*rad*Math.cos(a.angle),row.p[1],row.p[2]+rad*Math.sin(a.angle)]);
  centerline.push(points.reduce((p,q)=>add(p,mul(q,1/points.length)),[0,0,0] as Vec3));terminal.push(points);
 }
 const actual=Math.abs(volume(m));
 if(lat&&!centerline.length)return {id:s+'.muscle.latissimus_dorsi',name,side:s,region:'torso',...m,volumeTargetMl:target.volume,actualVolumeMl:0,volumeModel:target.model+' + infeasible actual axillary domain',sourceR2:target.r2,origin,insertion,centerline,bellyLengthMm:0,tendonMeshes:[],maxBellyShiftMm:0,reference:{failure:'source sheet has no physically available local cells'}};
 if(lat&&centerline.length&&terminal.at(-1)!.length>=2){
  // Attach the new ribbon to vertices of the actual emitted belly cap,
  // not a valid but unused isolated source grid cell.
  let terminalY=-Infinity;for(let i=1;i<m.positions.length;i+=3)terminalY=Math.max(terminalY,m.positions[i]);
  const points:Vec3[]=[];for(let i=0;i<m.positions.length;i+=3)if(Math.abs(m.positions[i+1]-terminalY)<.02)points.push([m.positions[i],m.positions[i+1],m.positions[i+2]]);
  const end=points.length?points.reduce((p,q)=>add(p,mul(q,1/points.length)),[0,0,0] as Vec3):centerline.at(-1)!;
  while(centerline.length>1&&centerline.at(-1)![1]>=terminalY-.02)centerline.pop();centerline.push(end);
  const route=routeLatissimusTendon(lat.surface,lat.footprint,end,points.length>1?points:terminal.at(-1)!,lat.obstacles,lat.axialScale,lat.widthScale);
  return {id:s+'.muscle.latissimus_dorsi',name,side:s,region:'torso',...m,volumeTargetMl:target.volume,actualVolumeMl:actual,volumeModel:target.model+' + measured contractile atlas sheet, independent routed terminal tendon',sourceR2:target.r2,origin,insertion,centerline,bellyLengthMm:centerline.slice(1).reduce((n,p,i)=>n+dist(p,centerline[i]),0),tendonMeshes:[route.mesh],maxBellyShiftMm:Math.max(...rows.flatMap(row=>row.section.map(a=>a.shift))),reference:{...route.reference,sourceCutYmm:SHOULDER_TERMINAL_SOURCE.latissimus.sourceCutYmm,sourceBellyRows:L,actualBellyTerminalYmm:terminalY,physicalUnavailableNodes:rows.flatMap(row=>row.section).filter(a=>!a.valid).length,volumeRelativeError:Math.abs(actual/target.volume-1),broadOrigin:'actual lumbar fascia/representative L5 anchor; no isolated origin rod'}};
 }
 const t0=tendon(origin.point,centerline[0],1.7),t1=tendon(centerline.at(-1)!,insertion.point,2.0);
 return {id:s+'.muscle.'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),name,side:s,region:'torso',...m,volumeTargetMl:target.volume,actualVolumeMl:actual,volumeModel:target.model+' + direct atlas radial sheet',sourceR2:target.r2,origin,insertion,centerline,bellyLengthMm:centerline.slice(1).reduce((n,p,i)=>n+dist(p,centerline[i]),0),tendonMeshes:[t0,t1].filter((x):x is TissueMesh=>!!x),maxBellyShiftMm:Math.max(...rows.flatMap(row=>row.section.map(a=>a.shift)))};
}

/** Numeric source bands combine measured constituent anatomical parts.
 * The current spine/shoulder registrations supply the geometry; the
 * source mesh itself is never imported. Actual cortical and adjacent
 * triangle interval contacts constrain inner and outer sheet surfaces.
 */
function upperTorsoSheet(r:AnatomyRig,s:Side,name:keyof typeof UPPER_MUSCLE_PROFILES.torso,origin:MuscleAttachment,insertion:MuscleAttachment,bones:Map<string,TissueMesh>,
 ext:Record<string,number>,target:ReturnType<typeof targetVolume>,cartilage:CartilageSolid[],underlying:TissueMesh[]):MuscleGeometry{
 const sagittal=prepareSagittalProfile(r),torsoDepth=prepareExternalTorsoDepthAt(r,ext);
 const f=UPPER_MUSCLE_PROFILES,fit=f.torso[name],sign=sideSign(s),ids=['L5','L3','T12','T6','T1','C7','C6','C3'],anchors=f.sourceBodyAnchors.map((q,i)=>[q[1],r.vertebrae.find(v=>v.id===ids[i])!.center[1]] as const);
 const sourceInsert=fit.parts.reduce((a,q)=>a+q.sourceInsertionY*q.sourceVolumeMl,0)/fit.parts.reduce((a,q)=>a+q.sourceVolumeMl,0),
  deltaY=insertion.point[1]-piecewise(sourceInsert,anchors),rib=bones.get(s+'.rib6')!,xs:number[]=[],zs:number[]=[];
 for(let i=0;i<rib.positions.length;i+=3){xs.push(Math.abs(rib.positions[i]));zs.push(rib.positions[i+2]);}
 const chestX=Math.max(...xs)/f.sourceRib6LateralExtentMm,chestZ=(Math.max(...zs)-Math.min(...zs))/f.sourceRib6APExtentMm,
  shoulderX=Math.abs(r.shoulderGirdle[s].clavicle.ac[0])/f.sourceShoulderLateralExtentMm,neck=ext.neckcircumference/f.sourceNeckGirthMm,
  mix=(a:number,b:number,t:number)=>a+(b-a)*t,smooth=(t:number)=>{const u=clamp(t,0,1);return u*u*(3-2*u);};
 const cortical:RadialObstacle[]=[...[...bones.entries()].filter(([id])=>id.startsWith(s+'.rib')||id.startsWith('sternum')||/^[CT]\d+$/.test(id)||id===s+'.scapula'||id===s+'.clavicle'||id===s+'.humerus').map(([,mesh])=>({mesh,kind:'bone' as const})),
  ...cartilage.filter(q=>q.side===s&&q.kind==='costal'||q.kind==='laryngeal'||q.side===s&&q.kind==='articular'&&q.boneIds.some(id=>id===s+'.humerus'||id===s+'.clavicle')).map(mesh=>({mesh,kind:'bone' as const})),
  ...underlying.map(mesh=>({mesh,kind:'deep' as const}))];
 const bins=corticalBins(cortical);
 type Node=RadialSheetNode&{cap:number};
 const nodes:Node[][]=fit.rows.map(([sy,a,b,radial])=>radial.map(([inner,thick],j)=>{
  const theta=a+(b-a)*j/(radial.length-1),sourceX=Math.max(0,Math.cos(theta)*(inner+thick/2)),
   lateral=smooth((sourceX-f.sourceRib6LateralExtentMm*.6)/(f.sourceShoulderLateralExtentMm-f.sourceRib6LateralExtentMm*.6)),
   cervical=smooth((sy-f.sourceBodyAnchors[5][1])/(f.sourceBodyAnchors[7][1]-f.sourceBodyAnchors[5][1]))*(1-lateral),
   xScale=mix(mix(chestX,shoulderX,lateral),neck,cervical),zScale=mix(chestZ,neck,cervical),
   dx=Math.cos(theta)*xScale,dz=Math.sin(theta)*zScale,metric=Math.hypot(dx,dz),
   y=piecewise(sy,anchors)+lateral*deltaY,q=sagittal(y),
   depth=mix(torsoDepth(y),ext.neckcircumference/Math.PI,cervical),z=q.skeletalZ+q.offset*depth,
   cortex=cortexAt(bins,y,z,sign*dx/metric,dz/metric),prior=inner*metric,nominal=Math.max(.08,thick*metric);
  const clearance=(kind:string)=>kind==='bone'?.32:.22;
  // Pack against the actual local support, but a more distant bone or
  // adjacent muscle is a ceiling, not a reason to leap past it.
  let lower=prior,cap=Infinity;
  for(const [lo,hi,kind] of cortex)if(lo<=prior+nominal){
   if(hi>=prior-clearance(kind))lower=Math.max(lower,hi+clearance(kind));
  }
  // Overlapping supports can extend one another. Solve the union in
  // sorted radial order before deciding where the next free band ends.
  for(const [lo,hi,kind] of cortex)if(lo<=lower+clearance(kind)&&hi>=lower)lower=Math.max(lower,hi+clearance(kind));
  for(const [lo,,kind] of cortex)if(lo>lower+clearance(kind))cap=Math.min(cap,lo-clearance(kind));
  const cell:RadialSheetCell={y,z,dx:sign*dx/metric,dz:dz/metric,metric,sourceY:sy,sourceAngle:theta,cortex};
  return {inner:lower,thickness:nominal,prior,cell,cap:Math.max(lower+.015,cap)};
 }));
 const make=(factor:number)=>shell(nodes.map(row=>row.map(n=>({...n,thickness:Math.min(n.thickness*factor,n.cap-n.inner)}))));
 let lo=.001,hi=1;while(Math.abs(volume(make(hi)))<target.volume&&hi<64)hi*=2;
 for(let i=0;i<28;i++){const k=(lo+hi)/2;if(Math.abs(volume(make(k)))<target.volume)lo=k;else hi=k;}
 const factor=(lo+hi)/2,m=make(factor),centerline=nodes.map(row=>{const n=row[Math.floor(row.length/2)],p=n.inner+Math.min(n.thickness*factor,n.cap-n.inner)*.5;return [p*n.cell.dx,n.cell.y,n.cell.z+p*n.cell.dz] as Vec3;}),
   actual=Math.abs(volume(m)),t0=tendon(origin.point,nearest(m,origin.point),1.7),t1=tendon(nearest(m,insertion.point),insertion.point,2.0),flat=nodes.flat();
 return {id:s+'.muscle.'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),name,side:s,region:'torso',...m,volumeTargetMl:target.volume,actualVolumeMl:actual,volumeModel:target.model+' + measured combined atlas constituent radial sheet with local actual tissue limits',sourceR2:target.r2,origin,insertion,centerline,bellyLengthMm:centerline.slice(1).reduce((n,p,i)=>n+dist(p,centerline[i]),0),tendonMeshes:[t0,t1].filter((x):x is TissueMesh=>!!x),maxBellyShiftMm:Math.max(...flat.map(n=>Math.abs(n.inner-n.prior))),reference:{sourceParts:fit.parts.map(q=>q.part).join(', '),sourceRows:fit.rows.length,packedNodes:flat.length,capLimitedNodes:flat.filter(n=>n.thickness*factor>n.cap-n.inner).length,thicknessFactor:factor,volumeRelativeError:Math.abs(actual/target.volume-1),insertionYRegistrationMm:deltaY,sourceModel:'BodyParts3D v3 one donor quantitative angular bands; no atlas mesh import'}};
}

function quadratus(r:AnatomyRig,s:Side,map:Map<string,TissueMesh>,volumes:Record<BoneName,BoneVolumeReceipt>){
 const q=sideSign(s),body=r.body,j=body[s],v=(id:string)=>r.vertebrae.find(x=>x.id===id)!.center,
  crest=surface(map,s+'.osCoxae',j.iliacCrest),t12=surface(map,'T12',add(v('T12'),[q*12,0,-38])),len=dist(j.hip,j.knee)+dist(j.knee,j.ankle),
  t=targetVolume(r,'Quadratus lumborum',volumes,len),rings=genericRings([add(crest.point,[-q*15,0,-8]),[q*53,body.lumbar[1]+15,v('L3')[2]-22],t12.point],[q,0,0],1.2);
 return makeMuscle('Quadratus lumborum',s,'torso',rings,crest,t12,t.volume,t.model,t.r2);
}
function sourceUpper(r:AnatomyRig,s:Side,map:Map<string,TissueMesh>,volumes:Record<BoneName,BoneVolumeReceipt>,ext:ReturnType<typeof externalTargets>,lower:MuscleGeometry[],viscera:VisceralVolume|undefined,ql:MuscleGeometry,cartilage:CartilageSolid[],backOnly=false,implicitBack=false,timings?:Record<string,number>){
 let phase=performance.now();const mark=(key:string)=>{if(timings){timings[s+'.upper.'+key]=performance.now()-phase;phase=performance.now();}};
 const q=sideSign(s),j=r.body[s],sh=frame(j.shoulder,j.elbow,s),fore=frame(j.elbow,j.wrist,s);
 const body=r.body,k=r.params.sexProfile==='male'?0:1;
 const len=dist(j.hip,j.knee)+dist(j.knee,j.ankle);
 const h=r.longBones.find(b=>b.id===s+'.humerus')!,ul=r.pairedBones.find(b=>b.id===s+'.ulna')!;
 const sc=r.shoulderGirdle[s].scapula,cl=r.shoulderGirdle[s].clavicle;
 const bone=(id:string,pt:Vec3)=>surface(map,id,pt),humerus=s+'.humerus',radius=s+'.radius',ulna=s+'.ulna',pelvis=s+'.osCoxae';
 const Y:[number,number,number]=[0,1,0],X:[number,number,number]=[q,0,0],Z:[number,number,number]=[0,0,1];
 const v=(id:string)=>r.vertebrae.find(x=>x.id===id)!.center;
 const rib5=r.ribs.find(x=>x.id===s+'.rib5')!,rib8=r.ribs.find(x=>x.id===s+'.rib8')!;
 const ribPoint=(b:typeof rib5,t:number)=>b.centers[Math.round((b.centers.length-1)*t)];
 const sternumId=Array.from(map.keys()).find(id=>id==='sternum.body')??'sternum.manubrium';
 const sternumMid=bone(sternumId,add(r.sternum.joint,[q*12,-20,18]));
 const sternumLow=bone(sternumId,add(r.sternum.lowerJoint,[q*10,15,12]));
 const clav=bone(cl.id,lerp(cl.sc,cl.ac,.8)),acro=bone(sc.id,sc.world[24]),cor=bone(sc.id,sc.world[21]),supra=bone(sc.id,sc.world[17]);
 const scapMed=bone(sc.id,sc.world[4]),scapInf=bone(sc.id,sc.world[6]);
 const inferiorGlenoid=sc.world.slice(14,18).reduce((a,b)=>a[1]<b[1]?a:b);
 const infraGlenoid=bone(sc.id,add(inferiorGlenoid,[0,-5,-2]));
 const proximalAnterior=bone(humerus,at(sh,.12,-12,23)),proximalPosterior=bone(humerus,at(sh,.10,10,-21));
 const proximalLateral=bone(humerus,at(sh,.07,22,2));
 const deltInsert=bone(humerus,at(sh,.48,25,0)),elbowBack=bone(ulna,at(fore,.01,0,-20));
 const footprints=shoulderMuscleFootprints(h,map.get(humerus)!,s,deltInsert);map.set(humerus,implicitBack?{...footprints.mesh,queryIndexed:true}:footprints.mesh);
 const ldFoot=footprints.footprints.LD,tmFoot=footprints.footprints.TM,pmFoot=footprints.footprints.PM,footprintReceipt=JSON.stringify(footprints.reference);
 const radix=bone(radius,at(fore,.15,8,14)),ulnaInsert=bone(ulna,at(fore,.13,-8,17));
 const medEpic=bone(humerus,at(sh,.98,-h.distalDiameters[0]*.5,0)),latEpic=bone(humerus,at(sh,.98,h.distalDiameters[0]*.5,0));
 const hand=r.hands[s],handBone=(digit:number,kind:string)=>{
  const b=hand.bones.find(b=>b.digit===digit&&b.kind===kind)??hand.bones.find(b=>b.kind==='metacarpal')!;
  return bone(b.id,b.start);
 };
 const chestX=ext.chestbreadth/2,chestZ=externalTorsoDepthAt(r,ext,body.thoraxMid[1])/2;
 const waistX=ext.naturalWaistBreadth/2,waistZ=ext.naturalWaistDepth/2;
 // Use bony thoracic support as the anterior/posterior center rather
 // than centering the chest on the spinal column.
 const chestCenterZ=(r.sternum.joint[2]+v('T6')[2])/2;
 const chestBack=chestCenterZ-chestZ*.75;
 const waistCenterZ=(v('L3')[2]+chestCenterZ)/2,waistFront=waistCenterZ+waistZ*.78,waistBack=waistCenterZ-waistZ*.72;
 const crest=bone(pelvis,body[s].iliacCrest),pub=bone(pelvis,[q*18,body.pelvis[1]-55,j.hip[2]+60]);
 const t6=bone('T6',add(v('T6'),[q*14,0,-42])),t12=bone('T12',add(v('T12'),[q*12,0,-38]));
 const l5=bone('L5',add(v('L5'),[q*12,0,-35])),c7=bone('C7',add(v('C7'),[q*8,0,-28]));
 const out:MuscleGeometry[]=[];
 const addMuscle=(name:RiemName,region:BodyRegion,a:MuscleAttachment,b:MuscleAttachment,path:Vec3[],ref:Vec3,aspect=1,wide?:number[],clip?:Frame)=>{
  const target=targetVolume(r,name,volumes,len),rings=genericRings(path,ref,aspect,wide);
  const clear=clip?{mesh:clip===sh?map.get(humerus)!:combinedSupport(map.get(radius)!,map.get(ulna)!),frame:clip}:undefined;
  out.push(makeMuscle(name,s,region,rings,a,b,target.volume,target.model,target.r2,clear,!!wide));
 };
 addMuscle('Pectoralis minor','torso',bone(rib5.id,ribPoint(rib5,.82)),cor,
  [add(ribPoint(rib5,.82),[q*8,4,9]),[q*chestX*.72,body.thoraxMid[1]+35,chestCenterZ+chestZ*.52],lerp(cor.point,j.shoulder,.24)],Y,1,[24,35,6]);
 const serrOrigin=bone(rib8.id,ribPoint(rib8,.65)),serr=trunkSheet(r,s,'Serratus anterior',serrOrigin,scapMed,map,ext,targetVolume(r,'Serratus anterior',volumes,len));
 out.push(serr);
 // Deltoid, rotator cuff and independent upper-arm attachments.
 out.push(deltoidSector(r,s,sh,map.get(humerus)!,acro,deltInsert,targetVolume(r,'Deltoid',volumes,len)));
 {
  const t=targetVolume(r,'Supraspinatus',volumes,len),rings=atlasUpperRings('Supraspinatus',s,scapMed,proximalLateral);
  out.push(makeMuscle('Supraspinatus',s,'shoulder',rings,scapMed,proximalLateral,t.volume,t.model+' + direct atlas sections',t.r2));
 }
 {
  const t=targetVolume(r,'Infraspinatus and teres minor',volumes,len);
  const infraOrigin=bone(sc.id,lerp(scapMed.point,scapInf.point,.55)),teresOrigin=bone(sc.id,lerp(scapInf.point,sc.glenoid,.48));
  for(const [i,name,origin] of [[0,'Infraspinatus',infraOrigin],[1,'Teres minor',teresOrigin]] as const){
   const rings=atlasUpperRings(name,s,origin,proximalPosterior),m=makeMuscle('Infraspinatus and teres minor',s,'shoulder',rings,origin,proximalPosterior,t.volume*CUFF_SOURCE_VOLUME_SPLIT[i],t.model+' + atlas source component volume split',t.r2);
   out.push({...m,id:s+'.muscle.'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),name});
  }
 }
 addMuscle('Subscapularis','shoulder',scapMed,proximalAnterior,[add(scapMed.point,[q*5,-15,10]),add(lerp(scapMed.point,proximalAnterior.point,.55),[0,-8,12]),proximalAnterior.point],Y,1,[29,43,6]);
 {
  const source=SHOULDER_TERMINAL_SOURCE.teresMajor,t=targetVolume(r,'Teres major',volumes,len),
   rings=measuredAtlasRings(source.lengthMm,source.ref,source.rows,s,scapInf,tmFoot.attachment),m=makeMuscle('Teres major',s,'shoulder',rings,scapInf,tmFoot.attachment,t.volume,t.model+' + measured independent teres major donor sections',t.r2);
  m.reference={...m.reference,humeralFootprints:footprintReceipt,sourceValidSections:source.rows.length};out.push(m);
 }

 mark('attachmentsCuffAndSerratus');
 const sacralOrigin=bone('sacrum',[q*16,body[s].iliacCrest[1]-20,body[s].hip[2]-55]),
  t3=bone('T3',add(v('T3'),[q*8,0,-40])),c3=bone('C3',add(v('C3'),[q*15,0,-15]));
 const back=buildBackLayers(r,s,map,cartilage,[ql,...out.filter(m=>['Serratus anterior','Supraspinatus','Infraspinatus','Teres minor','Teres major','Subscapularis'].includes(m.name))],
  {'Multifidus':targetVolume(r,'Multifidus',volumes,len),'Erector spinae':targetVolume(r,'Erector spinae',volumes,len),'Rhomboid':targetVolume(r,'Rhomboid',volumes,len),'Levator scapulae':targetVolume(r,'Levator scapulae',volumes,len)},
  {'Multifidus':sacralOrigin,'Erector spinae':sacralOrigin,'Rhomboid':t3,'Levator scapulae':c3},
  {'Multifidus':t6,'Erector spinae':c7,'Rhomboid':scapMed,'Levator scapulae':scapMed},implicitBack,timings);
 out.push(...back);mark('backLayers');
 const fascia=buildPosteriorLumbarFascia(r,s,map,[ql,...back],cartilage);mark('lumbarFascia');
 const deltoid=out.find(m=>m.name==='Deltoid')!,routeObstacles:RadialObstacle[]=[
  ...[...map.entries()].filter(([id])=>id===humerus||id===sc.id||id===cl.id||id.startsWith(s+'.rib')&&Number(id.split('rib')[1])<=7).map(([id,mesh])=>({id,mesh,kind:'bone' as const})),
  ...out.filter(m=>['Deltoid','Teres major','Teres minor','Infraspinatus','Supraspinatus','Subscapularis','Serratus anterior','Pectoralis minor'].includes(m.name)).map(mesh=>({id:mesh.id,mesh,kind:mesh.name==='Deltoid'?'overlying' as const:'deep' as const})),
  ...out.filter(m=>m.name==='Teres major').flatMap(m=>m.tendonMeshes.map((mesh,i)=>({id:m.id+'.tendon'+i,mesh,kind:'deep' as const})))];
 const lat=trunkSheet(r,s,'Latissimus dorsi',l5,ldFoot.attachment,map,ext,targetVolume(r,'Latissimus dorsi',volumes,len),[serr,fascia,...back,...out.filter(m=>['Teres minor','Teres major','Infraspinatus'].includes(m.name))],{surface:footprints.surface,footprint:ldFoot,deltoid,obstacles:routeObstacles,axialScale:footprints.reference.axialScale,widthScale:footprints.reference.widthScale});
 lat.reference={...lat.reference,humeralFootprints:footprintReceipt};out.push(lat);
 if(lat.tendonMeshes.length){const d=targetVolume(r,'Deltoid',volumes,len);out[out.indexOf(deltoid)]=deltoidSector(r,s,sh,map.get(humerus)!,acro,deltInsert,d,lat.tendonMeshes);}
 mark('latissimusAndRoute');
 const pec=upperTorsoSheet(r,s,'Pectoralis major',sternumMid,pmFoot.attachment,map,ext,targetVolume(r,'Pectoralis major',volumes,len),cartilage,[...out.filter(m=>['Pectoralis minor','Serratus anterior'].includes(m.name)),...lat.tendonMeshes]);
 pec.reference={...pec.reference,humeralFootprints:footprintReceipt};out.push(pec);
 out.push(upperTorsoSheet(r,s,'Trapezius',t6,acro,map,ext,targetVolume(r,'Trapezius',volumes,len),cartilage,out.filter(m=>['Rhomboid','Levator scapulae','Erector spinae','Multifidus','Latissimus dorsi','Supraspinatus','Infraspinatus','Deltoid','Teres minor'].includes(m.name))));
 mark('pectoralTrapezius');
 if(backOnly)return {muscles:[...out,ql],abdominalWalls:[],fascia};
 {
  const t=targetVolume(r,'Rectus abdominis',volumes,len),rings=atlasUpperRings('Rectus abdominis',s,pub,sternumLow);
  // Actual cavity clearance determines abdominal shape, never a second manual waist-compression factor.
  out.push(makeMuscle('Rectus abdominis',s,'torso',rings,pub,sternumLow,t.volume,t.model+' + direct atlas sections constrained anterior to actual visceral cavity',t.r2,undefined,false,viscera,r.params.sexProfile==='female'?y=>rectusGapMm(y,navelLandmark(r).y,r.sternum.tip[1],pub.point[1])/2:undefined));
 }
 out.push(ql);
 const neighbors=[...out.filter(m=>['Rectus abdominis','Quadratus lumborum','Pectoralis major','Latissimus dorsi','Serratus anterior'].includes(m.name)),...lower.filter(m=>['Gluteus medius','Gluteus maximus'].includes(m.name))];
 const abdominalOrigin=bone(rib8.id,ribPoint(rib8,.53)),abdomen=buildAbdominalLayers(r,s,map,ext,abdominalOrigin,crest,targetVolume(r,'External oblique',volumes,len),out.find(m=>m.name==='Pectoralis major')!,neighbors,viscera);
 const eo=abdomen.external,eo0=tendon(abdominalOrigin.point,nearest(eo,abdominalOrigin.point),1.7),eo1=tendon(nearest(eo,crest.point),crest.point,1.6);
 eo.tendonMeshes=[eo0,eo1].filter((x):x is TissueMesh=>!!x);out.push(eo);mark('abdominalLayers');

 addMuscle('Biceps brachii','upperArm',cor,radix,[at(sh,.11,0,24),at(sh,.42,0,34),at(sh,.74,-4,27),at(sh,.91,-4,16)],sh.lat,1.0,undefined,sh);
 addMuscle('Triceps brachii','upperArm',infraGlenoid,elbowBack,[at(sh,.12,-3,-28),at(sh,.44,-1,-32),at(sh,.73,1,-25),at(sh,.95,0,-18)],sh.lat,1.2,undefined,sh);
 addMuscle('Brachialis','upperArm',bone(humerus,at(sh,.34,0,18)),ulnaInsert,[at(sh,.40,1,19),at(sh,.67,0,26),at(sh,.86,-2,18),at(sh,.97,-2,10)],sh.lat,1.2,undefined,sh);
 addMuscle('Coracobrachialis','upperArm',cor,bone(humerus,at(sh,.5,-19,8)),[at(sh,.08,-12,13),at(sh,.26,-21,12),at(sh,.48,-18,8)],sh.lat,.75,undefined,sh);
 addMuscle('Brachioradialis','forearm',latEpic,bone(radius,at(fore,1.0,23,0)),[at(fore,.02,19,8),at(fore,.23,29,8),at(fore,.48,22,3),at(fore,.76,12,1)],fore.lat,.8,undefined,fore);
 const foreDefs:{name:RiemName;start:MuscleAttachment;end:MuscleAttachment;ml:number;ap:number;endT:number;aspect:number}[]=[
  {name:'Flexor digitorum superficialis',start:medEpic,end:handBone(2,'proximal'),ml:-5,ap:21,endT:.80,aspect:1.3},
  {name:'Flexor digitorum profundus',start:bone(ulna,at(fore,.12,-9,10)),end:handBone(2,'distal'),ml:-11,ap:13,endT:.84,aspect:1.1},
  {name:'Flexor carpi radialis and palmaris longus',start:medEpic,end:handBone(1,'metacarpal'),ml:8,ap:18,endT:.78,aspect:.8},
  {name:'Flexor carpi ulnaris',start:medEpic,end:bone(hand.bones.find(b=>b.id.endsWith('.pisiform'))!.id,hand.bones.find(b=>b.id.endsWith('.pisiform'))!.start),ml:-21,ap:11,endT:.80,aspect:.85},
  {name:'Flexor pollicis longus',start:bone(radius,at(fore,.22,9,7)),end:handBone(0,'distal'),ml:12,ap:9,endT:.74,aspect:.7},
  {name:'Extensor carpi radialis',start:latEpic,end:handBone(1,'metacarpal'),ml:19,ap:-10,endT:.79,aspect:.8},
  {name:'Digit extensors',start:latEpic,end:handBone(2,'distal'),ml:4,ap:-23,endT:.79,aspect:1.2},
  {name:'Extensor carpi ulnaris',start:latEpic,end:handBone(4,'metacarpal'),ml:-17,ap:-16,endT:.78,aspect:.8},
  {name:'Deep forearm extensors',start:bone(ulna,at(fore,.25,-5,-10)),end:handBone(0,'distal'),ml:0,ap:-12,endT:.77,aspect:1.1},
  {name:'Pronator teres',start:medEpic,end:bone(radius,at(fore,.53,9,7)),ml:-8,ap:15,endT:.52,aspect:1.2},
  {name:'Supinator',start:latEpic,end:bone(radius,at(fore,.30,9,-7)),ml:7,ap:-10,endT:.30,aspect:1.1},
 ];
 for(const f of foreDefs)addMuscle(f.name,'forearm',f.start,f.end,
  [at(fore,.06,f.ml*.62,f.ap*.64),at(fore,.24,f.ml,f.ap),at(fore,f.endT*.7,f.ml*.85,f.ap*.75),at(fore,f.endT,f.ml*.45,f.ap*.4)],fore.lat,f.aspect,undefined,fore);
 // Long forearm tendons pass through the actual wrist region, not
 // directly from the belly to a splayed thumb/finger along a straight
 // diagonal. Register carpal channels on the actual generated cortex.
 const loc=(p:Vec3)=>hand.frame.map(a=>dot(difference(p,hand.origin),a)) as Vec3,
   world=(p:Vec3)=>add(hand.origin,add(mul(hand.frame[0],p[0]),add(mul(hand.frame[1],p[1]),mul(hand.frame[2],p[2])))),
   carpal=(name:string)=>hand.bones.find(b=>b.id.endsWith('.'+name))!,
   center=(b:typeof hand.bones[number])=>loc(lerp(b.start,b.end,.5)),
   cap=center(carpal('capitate')),trap=center(carpal('trapezium')),ham=center(carpal('hamate')),pis=center(carpal('pisiform')),scaph=center(carpal('scaphoid')),
   wristY=loc(j.wrist)[1],cortices=[radius,ulna,...hand.bones.map(b=>b.id)].flatMap(id=>{const m=map.get(id)!;return Array.from({length:m.positions.length/3},(_,i)=>loc(point(m,i)));});
 for(const m of out.filter(m=>m.region==='forearm'&&m.insertion.bone.includes('.hand.'))){
  const start=m.centerline.at(-1)!,end=m.insertion.point,old=m.tendonMeshes.at(-1);if(!old)continue;
  const oldCenter=lerp(start,end,.5),rad=Math.max(.6,Math.min(3.5,...Array.from({length:12},(_,i)=>dist(point(old,12+i),oldCenter)))),
   a=loc(start),b=loc(end),dorsal=m.name.includes('Extensor')||m.name==='Digit extensors'||m.name==='Deep forearm extensors',
   channel=m.name==='Flexor carpi ulnaris'?pis[0]:m.name==='Flexor carpi radialis and palmaris longus'||m.name==='Extensor carpi radialis'?trap[0]:m.name==='Flexor pollicis longus'||m.name==='Deep forearm extensors'?(cap[0]+scaph[0])/2:m.name==='Extensor carpi ulnaris'?ham[0]:cap[0],
   route:Vec3[]=[a,[channel,wristY,a[2]],[channel,cap[1],cap[2]],b].filter((p,i,arr)=>i===0||p[1]>arr[i-1][1]+.4).map(p=>p as Vec3);
  if(route.at(-1)!==b)route.push(b);
  // Preserve proximal-distal order even for pisiform insertion
  // proximal to the capitate center.
  const ordered=route.filter((p,i)=>i===0||i===route.length-1||p[1]<b[1]-.4).sort((a,b)=>a[1]-b[1]),samples:Vec3[]=[];
  for(let k=1;k<ordered.length;k++){
   const u=ordered[k-1],v=ordered[k],n=Math.max(2,Math.ceil(dist(u,v)/7));
   for(let i=0;i<n;i++){
    if(k===1&&i===0){samples.push(start);continue;}
    const p=lerp(u,v,i/n),near=cortices.filter(q=>Math.abs(q[0]-p[0])<=rad+3&&Math.abs(q[1]-p[1])<5);
    if(near.length){const z=dorsal?Math.max(...near.map(q=>q[2])):Math.min(...near.map(q=>q[2]));p[2]=dorsal?Math.max(p[2],z+rad+.45):Math.min(p[2],z-rad-.45);}
    samples.push(world(p));
   }
  }
  samples.push(end);if(samples.length<3)continue;
  // Use the actual routed anatomical arc, with a single connected
  // tendon mesh and the existing numerical radius prior.
  const rings:Ring[]=samples.map((p,i)=>{
   const axis=vectorUnit(difference(samples[Math.min(samples.length-1,i+1)],samples[Math.max(0,i-1)])),
    u=vectorUnit(difference(hand.frame[0],mul(axis,dot(hand.frame[0],axis)))),v=vectorUnit(cross(axis,u)),t=i===0?.65:i===samples.length-1?.75:1;
   return {p,a:rad*t,b:rad*t,u,v};
  });
  m.tendonMeshes=m.tendonMeshes.slice(0,-1).concat(ringMesh(rings,12));
  m.reference={...m.reference,wristRoute:'actual current carpal cortex; anatomical flexor/extensor compartment proxy',routeStations:samples.length,tendonRadiusMm:rad};
 }
 mark('upperArmForearmRoutes');
 return {muscles:out,abdominalWalls:abdomen.deep,fascia};
}
/** One side of the actual production posterior pathway, stopping
 * before abdomen/forearm/skin. Used only for the coherent back
 * package's local anatomical feasibility witness. */
export function buildUpperBackWitness(r:AnatomyRig,s:Side){
 const boneMeshes=skeletonMeshes(r),volumes=boneVolumes(r,boneMeshes),external=externalTargets(r);addUpperCervicalBackSupport(r,boneMeshes);
 const cartilageMeshes=buildBodyCartilage(r,boneMeshes),ql=quadratus(r,s,boneMeshes,volumes[s]),
  upper=sourceUpper(r,s,boneMeshes,volumes[s],external,[],undefined,ql,cartilageMeshes,true);
 return {boneMeshes,cartilageMeshes,muscles:upper.muscles,fascia:upper.fascia,external};
}
const softCache=new WeakMap<AnatomyRig,BodySoftTissue>(),outerCache=new WeakMap<AnatomyRig,BodySoftTissue>(),supportCache=new WeakMap<AnatomyRig,BodySoftTissue>();
const softNeckPoints=new WeakMap<BodySoftTissue,Vec3[]>();
export function reapplyHeadNeckSupport(r:AnatomyRig,soft:BodySoftTissue):void{
 const pts=softNeckPoints.get(soft);
 if(pts&&pts.length)registerHeadNeckSupport(r,pts);
}
export function buildBodySoftTissue(r:AnatomyRig,options:{mode?:'detailed'|'implicit-outer';supportOnly?:boolean}={}):BodySoftTissue{
 const mode=options.mode??'detailed',supportOnly=!!options.supportOnly,implicitBack=mode==='implicit-outer';
 const cache=supportOnly?supportCache:implicitBack?outerCache:softCache,old=cache.get(r);if(old)return old;
 const timingsMs:Record<string,number>={},mark=(key:string)=>{if(implicitBack){timingsMs[key]=performance.now()-phase;phase=performance.now();}};let phase=performance.now();
 const boneMeshes=skeletonMeshes(r,implicitBack,supportOnly);mark('skeletonMeshes');
 const volumes=boneVolumes(r,boneMeshes),external=externalTargets(r);addUpperCervicalBackSupport(r,boneMeshes,implicitBack,supportOnly);mark('boneVolumesAndCervical');
 const sides=['left','right'] as const;
 let lower:MuscleGeometry[][];
 let cartilageMeshes:CartilageSolid[];
 let deep:MuscleGeometry[];
 let viscera:VisceralVolume;
 let upper:ReturnType<typeof sourceUpper>[];
 let handIntrinsic:HandIntrinsic[];
 if(supportOnly){
  const lowerL=sourceLower(r,'left',boneMeshes,volumes.left,external,implicitBack?timingsMs:undefined);mark('leftLower');
  lower=[lowerL,lowerL.map(m=>mirrorMuscleX(m,'left','right'))];
  cartilageMeshes=buildBodyCartilage(r,boneMeshes,implicitBack?timingsMs:undefined,true);mark('cartilage');
  const deepL=quadratus(r,'left',boneMeshes,volumes.left);
  deep=[deepL,mirrorMuscleX(deepL,'left','right')];mark('quadratus');
  viscera=buildVisceralCavity(r,external,boneMeshes,implicitBack?cartilageMeshes.map(m=>(m.queryIndexed=true,m)):cartilageMeshes,[...lower.flat(),...deep]);mark('viscera');
  const upperL=sourceUpper(r,'left',boneMeshes,volumes.left,external,lowerL,viscera,deepL,cartilageMeshes,false,implicitBack,implicitBack?timingsMs:undefined);mark('leftUpper');
  const upperR:ReturnType<typeof sourceUpper>={
   muscles:upperL.muscles.map(m=>mirrorMuscleX(m,'left','right')),
   abdominalWalls:upperL.abdominalWalls.map(w=>({...w,id:swapSideId(w.id,'left','right'),side:'right' as const,...mirrorMeshX(w),boneIds:w.boneIds.map(id=>swapSideId(id,'left','right'))})),
   fascia:{...upperL.fascia,id:swapSideId(upperL.fascia.id,'left','right'),side:'right' as const,...mirrorMeshX(upperL.fascia)},
  };
  upper=[upperL,upperR];
  const handL=buildIntrinsicHandTissues(r,'left',boneMeshes);
  handIntrinsic=[...handL,...handL.map(h=>({...h,id:swapSideId(h.id,'left','right'),side:'right' as const,...mirrorMeshX(h)}))];
 }else{
  lower=sides.map(s=>{const m=sourceLower(r,s,boneMeshes,volumes[s],external,implicitBack?timingsMs:undefined);mark(s+'Lower');return m;});
  cartilageMeshes=buildBodyCartilage(r,boneMeshes,implicitBack?timingsMs:undefined,false);mark('cartilage');
  deep=sides.map(s=>quadratus(r,s,boneMeshes,volumes[s]));mark('quadratus');
  viscera=buildVisceralCavity(r,external,boneMeshes,implicitBack?cartilageMeshes.map(m=>(m.queryIndexed=true,m)):cartilageMeshes,[...lower.flat(),...deep]);mark('viscera');
  upper=sides.map((s,i)=>{const m=sourceUpper(r,s,boneMeshes,volumes[s],external,lower[i],viscera,deep[i],cartilageMeshes,false,implicitBack,implicitBack?timingsMs:undefined);mark(s+'Upper');return m;});
  handIntrinsic=sides.flatMap(s=>buildIntrinsicHandTissues(r,s,boneMeshes));
 }
 const muscles=sides.flatMap((s,i)=>[...lower[i],...upper[i].muscles]);
 // Exact emitted source-registered neck tissue, in the same local
 // coordinate frame as the head membrane, not a second neck model.
 const neckPoints:Vec3[]=[],neckY=r.body.headOrigin[1]-148*r.sy-4,seen=new Set<string>();for(const m of muscles.filter(q=>['Trapezius','Levator scapulae','Rhomboid','Erector spinae','Multifidus'].includes(q.name)))forEachTissueVertex(m,p=>{
  const [x,y,z]=difference(p,r.body.headOrigin);if(y<-148*r.sy-4)return;
  if(m.implicit){const k=x+','+y+','+z;if(seen.has(k))return;seen.add(k);}neckPoints.push([x,y,z]);
 },neckY);
 for(const id of ['C1','C2']){const m=boneMeshes.get(id)!;for(let i=0;i<m.positions.length;i+=3){const [x,y,z]=difference(point(m,i/3),r.body.headOrigin);if(y>=-148*r.sy-4)neckPoints.push([x,y,z]);}}
 registerHeadNeckSupport(r,neckPoints);mark('neckSupport');
 const rectus=upper.map(q=>q.muscles.find(m=>m.name==='Rectus abdominis')!),linea=buildLineaAlba(r,rectus[0],rectus[1],viscera,navelLandmark(r).y);
 const wallMuscles=[...buildBodyWalls(r,boneMeshes,cartilageMeshes),...upper.flatMap(q=>q.abdominalWalls),...(linea?[linea]:[])];
 mark('bodyWalls');
 mark('handIntrinsic');
 const development:BodySoftTissue['development']={level:r.params.muscleDevelopment,supported:true,modeledAdditionalVolumeMl:0,modeledAdditionalMassKg:0,actualMinusNeutralTargetVolumeMl:0,actualMinusNeutralTargetMassKg:0,unfilledRequestedVolumeMl:0,groups:{},regionalGroups:{},regional:{},massProtocol:'requested target-volume delta and actual volume minus neutral target separately × approximate 1.06 g/mL; not actual neutral re-generation or automatic compensation elsewhere at fixed input mass'};
 for (const m of muscles) {
  const part = m.name === 'Infraspinatus' ? 0 : m.name === 'Teres minor' ? 1 : undefined;
  const key = part === undefined ? m.name : 'Infraspinatus and teres minor';
  if (!Object.hasOwn(MUSCLE_VOLUME_FIT, key)) continue;
  const j = r.body[m.side], length = dist(j.hip,j.knee) + dist(j.knee,j.ankle);
  const d = targetVolume(r, key as RiemName, volumes[m.side], length).development;
  if (!d.region) continue;
  if (part !== undefined) {
   for (const k of ['neutralMl','targetMl','lowerMl','upperMl'] as const) d[k] *= CUFF_SOURCE_VOLUME_SPLIT[part];
  }
  development.regional[m.id] = d;
  const base = d.neutralMl, q = development.regionalGroups[d.region] ??= {baseMl:0,targetMl:0};
  q.baseMl += base;
  q.targetMl += m.volumeTargetMl;
  const legacy = developmentMultiplier(r.params.sexProfile, r.params.muscleDevelopment, m.name).group;
  if (legacy && r.params.sexProfile === 'male') {
   const g = development.groups[legacy] ??= {baseMl:0,targetMl:0};
   g.baseMl += base;
   g.targetMl += m.volumeTargetMl;
  }
  development.modeledAdditionalVolumeMl += m.volumeTargetMl - base;
  development.actualMinusNeutralTargetVolumeMl += m.actualVolumeMl - base;
  development.unfilledRequestedVolumeMl += Math.max(0, m.volumeTargetMl - m.actualVolumeMl);
 }
 development.modeledAdditionalMassKg=development.modeledAdditionalVolumeMl*1.06/1000;development.actualMinusNeutralTargetMassKg=development.actualMinusNeutralTargetVolumeMl*1.06/1000;
 mark('developmentAndMeasures');
 const result={mode,timingsMs:implicitBack?timingsMs:undefined,muscles,boneVolumes:volumes,externalTargets:external,fatThicknessMm:fatThickness(r),boneMeshes,cartilageMeshes,wallMuscles,fasciaMeshes:upper.map(q=>q.fascia),viscera,handIntrinsic,development};
 softNeckPoints.set(result,neckPoints);
 cache.set(r,result);return result;
}
