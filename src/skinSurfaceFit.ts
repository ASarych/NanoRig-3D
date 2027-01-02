import type {PosteriorBandReceipt} from './posteriorSkinBand.ts';
// Independent skin geometry: external numerical shape prior, measured
// local layer depths, and projected membrane/bending residual solve.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import {SKIN_SHAPE,LIMB_CENTER_FIT,SURFACE_LANDMARK_FIT,localSAT,localSkin,type LayerSite} from './skinFit.ts';
import {difference,dot} from './postcranial.ts';
import {BODY_EXTERNAL_FIT} from './bodySoftFit.ts';
import {AXILLA_FIT} from './axillaFit.ts';
import {HIP_SKIN_TRANSITION} from './hipSkinTransitionFit.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {FEMALE_SKIN_REFERENCE as FEMALE_SURFACE} from './femaleSkinFit.ts';
import {convexTape} from './bodyGirthFit.ts';
import {femaleTrunkCoverage} from './femaleTrunkCoverage.ts';
import {posteriorBackCoverage} from './backCoverage.ts';
import {mammaryRootDimensions} from './mammaryGeometry.ts';
import {siteFatMm} from './bodyComposition.ts';
import {pubicFrontRay} from './pelvicFront.ts';
import type {BendingRegion,BendingReceipt} from './skinBending.ts';
type Side='left'|'right';
export type Region='torso'|'shoulder'|'upperArm'|'forearm'|'thigh'|'calf'|'hip'|'hand'|'foot';
export interface SkinStation {p:Vec3;a:number;b:number;region:Region;tag?:string;fatScale?:number;radialShape?:number[];}
export interface RingConstraint {target:number[];support:number[];nominalSAT:number[];minimumSAT?:number[];skinNormal:number[];lower:number[];navelTarget:number;upper?:number[];anatomicalFeature?:number[];slopeLimit?:number;tensionScale?:number;angularTension?:number[];curvatureRegion?:BendingRegion;posteriorBandRange?:[number,number];posteriorWaistRange?:[number,number];}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1);
const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const norm=(p:Vec3)=>Math.hypot(...p);
const fraction=(p:Vec3,a:Vec3,b:Vec3)=>{const d=difference(b,a);return clamp(dot(difference(p,a),d)/Math.max(1,norm(d)**2),0,1);};
const sample=(x:readonly number[],angle:number)=>{const q=((angle/(2*Math.PI)*x.length)%x.length+x.length)%x.length,i=Math.floor(q),t=q-i;return mix(x[i],x[(i+1)%x.length],t);};
const profile=(x:readonly number[],angle:number)=>{
 const h=2*Math.PI/x.length;
 return (sample(x,angle-h)+2*sample(x,angle)+sample(x,angle+h))*.25;
};
const ellipse=(a:number,b:number,t:number)=>1/Math.sqrt((Math.cos(t)/Math.max(1,a))**2+(Math.sin(t)/Math.max(1,b))**2);
function circumference(x:number[]){let s=0;for(let i=0;i<x.length;i++){const a=2*Math.PI*i/x.length,b=2*Math.PI*(i+1)/x.length;s+=Math.hypot(x[i]*Math.cos(a)-x[(i+1)%x.length]*Math.cos(b),x[i]*Math.sin(a)-x[(i+1)%x.length]*Math.sin(b));}return s;}
export function prepareSagittalProfile(r:AnatomyRig){
 const src=SKIN_SHAPE.longitudinal,rows=src.rows,names=['L5','L4','L3','L2','L1','T12','T11','T10','T9','T8','T7','T6','T5','T4','T3','T2','T1','C7','C6','C5','C4','C3'];
 const anchors: [number,number,number][]=src.anchors.map((a,i)=>{const b=i===0?r.body.pelvis:r.vertebrae.find(q=>q.id===names[i-1])!.center;return [b[1],a[1],b[2]];});
 return (y:number)=>{
 let sy=anchors[0][1]+y-anchors[0][0],z=anchors[0][2];
 for(let i=1;i<anchors.length;i++){const a=anchors[i-1],b=anchors[i];if(y>a[0]&&y<=b[0]){const t=(y-a[0])/(b[0]-a[0]);sy=mix(a[1],b[1],t);z=mix(a[2],b[2],t);break;}if(y>b[0]){sy=b[1]+y-b[0];z=b[2];}}
 for(let i=1;i<rows.length;i++)if(sy<=rows[i][0]){const t=clamp((sy-rows[i-1][0])/(rows[i][0]-rows[i-1][0]),0,1);return {depth:mix(rows[i-1][1],rows[i][1],t),offset:mix(rows[i-1][2],rows[i][2],t),skeletalZ:z};}
 const a=rows.at(-1)!;return {depth:a[1],offset:a[2],skeletalZ:z};
 };
}
export function sagittalProfile(r:AnatomyRig,y:number){return prepareSagittalProfile(r)(y);}
// Distinguish the living natural indentation from the measured ANSUR-II
// navel-level omphalion; both are physical independent stations.
export function naturalWaistLandmarkY(r:AnatomyRig){
 const b=r.body,crest=r.bodyInverse?superiorIliacCrestY(r):(b.left.iliacCrest[1]+b.right.iliacCrest[1])/2;
 const observed=r.bodyInverse?.surfaceProtocol.predicted.naturalHeightAboveOmphalionMm;
 return observed===undefined?clamp(b.lumbar[1],crest+12,b.thoraxLow[1]-25):clamp(navelLandmark(r).y+observed,crest+5,b.thoraxLow[1]-15);
}
export function buttockTapeLandmarkY(r:AnatomyRig,hipBreadth:number){
 const b=r.body,ref=r.bodyInverse?.surfaceProtocol.predicted.buttockPointBelowTrochanterMm,l=surfaceLandmarks(r,hipBreadth);
 return ref===undefined?b.pelvis[1]-22:clamp(l.trochanterProxyY-ref,l.crotchY+12,(r.bodyInverse?superiorIliacCrestY(r):b.left.iliacCrest[1])-8);
}
function femaleShapeAt(y:number,angle:number){
 const rows=FEMALE_SURFACE.shape;if(y<=rows[0][0])return profile(rows[0][1],angle);
 for(let i=1;i<rows.length;i++)if(y<=rows[i][0])return mix(profile(rows[i-1][1],angle),profile(rows[i][1],angle),smooth((y-rows[i-1][0])/(rows[i][0]-rows[i-1][0])));
 return profile(rows.at(-1)![1],angle);
}
export function naturalWaistDimensions(r:AnatomyRig,breadth:number,depth:number){
 const requested=r.params.waistCircumferenceMm;
 if(!requested)return {breadth,depth};
 const ratios=Array.from({length:64},(_,i)=>{const a=2*Math.PI*i/64;return ellipse(breadth/2,depth/2,a)*(r.params.sexProfile==='female'?femaleShapeAt(FEMALE_SURFACE.waistY,a):profile(SKIN_SHAPE.torso.waist,a));}),
  k=requested/convexTape(ratios);
 return {breadth:breadth*k,depth:depth*k};
}
export function underbustDimensions(r:AnatomyRig,breadth:number,baseDepth:number){
 const target=r.bodyInverse?.surfaceProtocol.predicted.underbustCircumferenceMm;
 if(!target||r.params.sexProfile!=='female')return {breadth,depth:baseDepth,targetMm:0};
 const y=FEMALE_SURFACE.waistY+(FEMALE_SURFACE.axillaY-FEMALE_SURFACE.waistY)*.55,
  q=Array.from({length:64},(_,i)=>{const a=2*Math.PI*i/64;return ellipse(breadth/2,baseDepth/2,a)*femaleShapeAt(y,a);}),k=target/convexTape(q);
 return {breadth:breadth*k,depth:baseDepth*k,targetMm:target};
}
export function prepareExternalTorsoDepthAt(r:AnatomyRig,e:Record<string,number>){
 const a=navelLandmark(r).y,b=naturalWaistLandmarkY(r),c=r.body.thoraxLow[1],o=e.waistdepth,n=e.naturalWaistDepth??o;
 const m=r.bodyInverse?mammaryTargets(r):undefined,base=e.chestdepth-(m?.projectionMm??0),under=m?underbustDimensions(r,e.chestbreadth,base):undefined,underY=m?Math.max(b+8,m.y-m.rootLowerRadiusMm):c;
 return (y:number)=>{
 if(y<=a)return o;if(y<=b)return mix(o,n,smooth((y-a)/Math.max(1,b-a)));
 if(y<=underY)return mix(n,under?.depth??base,smooth((y-b)/Math.max(1,underY-b)));
 return mix(under?.depth??base,base,smooth((y-underY)/Math.max(1,(m?.y??c)-underY)));
 };
}
export function externalTorsoDepthAt(r:AnatomyRig,e:Record<string,number>,y:number){return prepareExternalTorsoDepthAt(r,e)(y);}
/** The atlas supplies dimensionless lateral continuity through the
 * pelvis-to-thigh junction. Source absolute male breadth and anterior
 * groin shape are not transferred to the adult female. Actual local
 * cortical & tissue constraints always override this independent cap.
 */
export function hipLateralReference(r:AnatomyRig,hipBreadthMm:number,y:number){
 if(!r.params.hipCircumferenceMm)return;
 if(r.params.sexProfile==='female'&&r.bodyInverse){
  const f=FEMALE_SURFACE,l=surfaceLandmarks(r,hipBreadthMm),b=r.body,hip=buttockTapeLandmarkY(r,hipBreadthMm),crest=superiorIliacCrestY(r),knee=(b.left.knee[1]+b.right.knee[1])/2,
   knots:[[number,number],[number,number],[number,number],[number,number]]=[[knee,f.kneeY],[l.crotchY,f.crotchY],[hip,f.hipReferenceY],[crest,f.crestY]];
  if(y<knee||y>crest+12)return;
  let src=f.crestY+(y-crest);for(let i=1;i<knots.length;i++)if(y<=knots[i][0]){const a=knots[i-1],c=knots[i];src=mix(a[1],c[1],(y-a[0])/Math.max(1,c[0]-a[0]));break;}
  const rows=f.lateral;let i=1;while(i<rows.length-1&&src>rows[i][0])i++;
  const a=rows[i-1],c=rows[i],w=mix(a[1],c[1],(src-a[0])/Math.max(1,c[0]-a[0]))*hipBreadthMm/2,
   weight=smooth((y-knee)/Math.max(1,l.crotchY-knee))*smooth((crest+12-y)/Math.max(1,crest+12-hip));
  return {halfBreadthMm:w,weight,sourceRelativeY:src-f.hipY};
 }
 const f=HIP_SKIN_TRANSITION,b=r.body,hip=b.pelvis[1],crest=r.bodyInverse?superiorIliacCrestY(r):(b.left.iliacCrest[1]+b.right.iliacCrest[1])/2,crotch=surfaceLandmarks(r,hipBreadthMm).crotchY,knee=(b.left.knee[1]+b.right.knee[1])/2;
 const src=y>=hip?(y-hip)/(crest-hip)*(f.crestY-f.hipY):y>=crotch?(hip-y)/(hip-crotch)*f.crotchRelativeY:
  f.crotchRelativeY+(crotch-y)/(crotch-knee)*(f.kneeY-f.hipY-f.crotchRelativeY);
 const rows=f.rows,first=rows[0][0],last=rows.at(-1)![0];if(src<=first||src>=last)return;
 let i=1;while(i<rows.length-1&&src>rows[i][0])i++;
 const [a,c]=[rows[i-1],rows[i]],w=mix(a[1],c[1],(src-a[0])/(c[0]-a[0]))*hipBreadthMm/2;
 const weight=smooth((src-first)/(rows[12][0]-first))*smooth((last-src)/(last-(f.crestY-f.hipY)));
 return {halfBreadthMm:w,weight,sourceRelativeY:src};
}
function torsoShape(r:AnatomyRig,y:number,angle:number){
 const b=r.body,t=SKIN_SHAPE.torso;
 // Chest section fused with upper arm in this atlas is rejected. Use
 // its isolated low-thorax shape as a prior at chest; actual geometry
 // and ANSUR independent dimensions remain authoritative.
 const rows=([[b.pelvis[1]-78,t.buttock],[b.pelvis[1]-22,t.buttock],[b.pelvis[1]+42,t.hipHigh],[b.lumbar[1]+15,t.waist],[b.thoraxLow[1],t.thoraxLow],[b.thoraxMid[1]+5,t.thoraxLow],[b.thoraxTop[1]-22,t.shoulderLow],[b.neckBase[1]+10,t.neck],[b.headOrigin[1]-122*r.sy,t.neck]] as [number,readonly number[]][]).sort((a,b)=>a[0]-b[0]);
 const fallback=()=>{
  if(y<=rows[0][0])return profile(rows[0][1],angle);
  for(let i=1;i<rows.length;i++)if(y<=rows[i][0])return mix(profile(rows[i-1][1],angle),profile(rows[i][1],angle),smooth((y-rows[i-1][0])/Math.max(1,rows[i][0]-rows[i-1][0])));
  return profile(rows.at(-1)![1],angle);
 };
 if(r.params.sexProfile==='female'&&r.bodyInverse){
  const l=surfaceLandmarks(r,r.bodyInverse.predicted.hipbreadth),f=FEMALE_SURFACE,hip=buttockTapeLandmarkY(r,r.bodyInverse.predicted.hipbreadth),crest=superiorIliacCrestY(r),waist=naturalWaistLandmarkY(r),
   chest=surfaceLandmarks(r,r.bodyInverse.predicted.hipbreadth).chestReferenceY,ax=chest-25,
   knots=[[l.crotchY,f.crotchY],[hip,f.hipReferenceY],[crest,f.crestY],[waist,f.waistY],[ax,f.axillaY-25]];
  // Feather the female trunk chart smoothly into the upper-thorax and
  // perineal fallback charts instead of switching discontinuously at y=ax.
  const w=smooth((y-l.crotchY)/28)*smooth((ax+45-y)/90);
  if(w>1e-5){
   const cy=clamp(y,l.crotchY,ax);
   let i=1;while(i<knots.length-1&&cy>knots[i][0])i++;
   const a=knots[i-1],c=knots[i],sy=mix(a[1],c[1],(cy-a[0])/Math.max(1,c[0]-a[0]));
   const fem=femaleShapeAt(sy,angle);
   return w>=1-1e-5?fem:mix(fallback(),fem,w);
  }
 }
 return fallback();
}
function limbShape(r:AnatomyRig,s:SkinStation,id:string,side:Side,angle:number):[number,number]{
 const b=r.body[side],arm=id.includes('.arm'),q=side==='left'?angle:Math.PI-angle;
 const groupShape=(upper:boolean):[number,number]=>{
  const group=arm?(upper?'upperArm':'forearm'):(upper?'thigh':'calf');
  const a=arm?(upper?b.shoulder:b.elbow):(upper?b.hip:b.knee),c=arm?(upper?b.elbow:b.wrist):(upper?b.knee:b.ankle);
  const f=fraction(s.p,a,c),rows=SKIN_SHAPE.limbs[group];
  if(f<=rows[0][0])return [rows[0][1],profile(rows[0][2],q)];
  for(let i=1;i<rows.length;i++)if(f<=rows[i][0]){const t=smooth((f-rows[i-1][0])/(rows[i][0]-rows[i-1][0]));return [mix(rows[i-1][1],rows[i][1],t),mix(profile(rows[i-1][2],q),profile(rows[i][2],q),t)];}
  return [rows.at(-1)![1],profile(rows.at(-1)![2],q)];
 };
 const a=groupShape(true),c=groupShape(false),y=(arm?b.elbow:b.knee)[1],t=smooth((s.p[1]-y+36)/72);
 return [mix(c[0],a[0],t),mix(c[1],a[1],t)];
}
/** Register measured exterior cross-section centers to the generated
 * tibia/femur axis, rather than incorrectly centering calf/thigh skin on
 * the skeleton itself. Source offset is normalized by local semiaxis.
 * The source radius-axis forearm is not silently transferred to the
 * runtime midpoint between its two bones. */
export function limbCenterOffset(r:AnatomyRig,s:SkinStation,id:string,side:Side):[number,number]{
 if(!id.includes('.leg'))return [0,0];
 const b=r.body[side],sign=side==='left'?1:-1;
 const value=(key:'thigh'|'calf',f:number)=>{
  const rows:readonly (readonly [number,number,number,number])[]=LIMB_CENTER_FIT[key];let a=rows[0],c=rows[0],t=0;
  for(let i=1;i<rows.length;i++){if(f<=rows[i][0]){a=rows[i-1];c=rows[i];t=smooth((f-a[0])/(c[0]-a[0]));break;}a=rows[i];c=a;}
  // Near an unobserved proximal station retain the measured nearest
  // normalized shape; actual tissue constraints can override.
  return [mix(a[1],c[1],t)*s.a,mix(a[2],c[2],t)*s.b] as const;
 };
 const f=fraction(s.p,b.hip,b.knee),g=fraction(s.p,b.knee,b.ankle),a=value('thigh',f),c=value('calf',g),t=smooth((s.p[1]-b.knee[1]+35)/70);
 // End-to-foot junction needs its measured malleolar anchor; preserve
 // registration through the muscle belly and taper only at end plane.
 const taper=1-smooth((g-.84)/.16),calfX=c[0]*taper,calfZ=c[1]*taper;
 return [sign*mix(calfX,a[0],t),mix(calfZ,a[1],t)];
}
function layerValues(r:AnatomyRig,s:SkinStation,id:string,side:Side|undefined,angle:number,q:number):[number,number,number]{
 const sex=r.params.sexProfile,f=(Math.sin(angle)+1)/2;
 type Value=[number,number,number];
 const v=(k:LayerSite):Value=>[siteFatMm(r,k),localSAT(sex,k,0),localSkin(sex,k)];
 const blend=(a:Value,b:Value,t:number):Value=>a.map((x,i)=>mix(x,b[i],t)) as Value;
 if(id==='torso'){
  const y=s.p[1],b=r.body;
  const front=blend(v('abdomen'),v('chest'),smooth((y-b.thoraxLow[1]+35)/70));
  const trunk=blend(v('back'),front,smooth(f)),pelvis=blend(blend(v('buttock'),v('abdomen'),smooth(f)),v('hip'),smooth(Math.abs(Math.cos(angle))));
  const abdomen=blend(pelvis,trunk,smooth((y-b.pelvis[1]-18)/70));
  return blend(abdomen,v('neck'),smooth((y-b.neckBase[1]+25)/50));
 }
 if(s.region==='hand'){const q0=v('hand'),palmar=smooth(Math.max(0,-Math.sin(angle)));return [q0[0],q0[1],mix(1.4,(.601/.446+.637/.406)/2,palmar)];}if(s.region==='foot')return v('foot');
 const b=r.body[side!];
 if(id.includes('.arm')){
  const u=blend(v('upperArmBack'),v('upperArmFront'),smooth(f)),d=blend(v('forearmBack'),v('forearmFront'),smooth(f));
  return blend(d,u,smooth((s.p[1]-b.elbow[1]+32)/64));
 }
 const lateral=(Math.cos(angle)*(side==='left'?1:-1)+1)/2,calf=blend(v('calfMedial'),v('calfLateral'),smooth(lateral)),thigh=blend(v('thighOuter'),v('thighFront'),smooth(Math.max(0,Math.sin(angle))));
 return blend(calf,thigh,smooth((s.p[1]-b.knee[1]+40)/80));
}
export function surfaceLandmarks(r:AnatomyRig,hipBreadthMm:number){
 if(r.bodyInverse){const p=r.bodyInverse.predicted,y=(r.body.left.trochanter[1]+r.body.right.trochanter[1])/2;return {trochanterProxyY:y,crotchY:y+p.crotchheight-p.trochanterionheight,navelReferenceY:y+p.waistheightomphalion-p.trochanterionheight,chestReferenceY:y+p.chestheight-p.trochanterionheight,frontCrotchArcMm:p.crotchlengthomphalion-p.crotchlengthposterioromphalion,backCrotchArcMm:p.crotchlengthposterioromphalion};}
 const fit=SURFACE_LANDMARK_FIT[r.params.sexProfile],x=[r.anthropometryStatureMm,hipBreadthMm].map((v,i)=>clamp(v,fit.predictorRange[i][0],fit.predictorRange[i][1])-fit.predictorMean[i]);
 const value=(k:keyof typeof fit.targets)=>{const [a,b,range]=fit.targets[k];return clamp(a+b[0]*x[0]+b[1]*x[1],range[0],range[1]);};
 const y=(r.body.left.trochanter[1]+r.body.right.trochanter[1])/2;
 return {trochanterProxyY:y,crotchY:y-value('crotchBelowTrochanter'),navelReferenceY:y+value('waistAboveTrochanter'),chestReferenceY:y+value('chestAboveTrochanter'),frontCrotchArcMm:value('frontCrotchArc'),backCrotchArcMm:value('backCrotchArc')};
}
export function axillaLandmark(r:AnatomyRig,chestBreadth:number){
 if(r.bodyInverse){const p=r.bodyInverse.predicted,acromionY=(r.shoulderGirdle.left.scapula.world[24][1]+r.shoulderGirdle.right.scapula.world[24][1])/2,drop=p.acromialheight-p.axillaheight;return {y:acromionY-drop,acromionY,acromionToAxillaMm:drop,independentAxillaAboveChestMm:p.axillaheight-p.chestheight};}
 const f=AXILLA_FIT[r.params.sexProfile],x=[r.anthropometryStatureMm,chestBreadth].map((a,j)=>clamp(a,f.predictorRange[j][0],f.predictorRange[j][1])-f.predictorMean[j]);
 const value=(k:keyof typeof f.targets)=>{const [a,b,range]=f.targets[k];return clamp(a+b[0]*x[0]+b[1]*x[1],range[0],range[1]);};
 const acromionY=(r.shoulderGirdle.left.scapula.world[24][1]+r.shoulderGirdle.right.scapula.world[24][1])/2,drop=value('acromionAboveAxilla');
 return {y:acromionY-drop,acromionY,acromionToAxillaMm:drop,independentAxillaAboveChestMm:value('axillaAboveChest')};
}
export function axillaSeparationReference(r:AnatomyRig,e:Record<string,number>,y:number){
 const q=axillaLandmark(r,e.chestbreadth),b=r.body.left;
 if(y>=q.y||y<r.body.thoraxLow[1]-55)return;
 const t=clamp((b.shoulder[1]-y)/(b.shoulder[1]-b.elbow[1]),0,1),armX=Math.abs(b.shoulder[0]+(b.elbow[0]-b.shoulder[0])*t),armRadius=e.bicepscircumferenceflexed/(2*Math.PI);
 const h=clamp((y-r.body.thoraxLow[1])/(r.body.thoraxMid[1]-r.body.thoraxLow[1]),0,1),breadth=e.waistbreadth*(1-h)+e.chestbreadth*h;
 const trunk=breadth/2+localSAT(r.params.sexProfile,'chest',0)+localSkin(r.params.sexProfile,'chest'),medial=armX-armRadius;
 const fade=clamp((q.y-y)/18,0,1);
 return {x:(trunk+medial)/2,extraMm:(1-fade)*26,clearanceMm:2*fade,landmarkY:q.y};
}
export function navelLandmark(r:AnatomyRig){
 const crest=r.bodyInverse?superiorIliacCrestY(r):(r.body.left.iliacCrest[1]+r.body.right.iliacCrest[1])/2,
  l4=r.vertebrae.find(v=>v.id==='L4')!.center[1],source=r.bodyInverse?surfaceLandmarks(r,r.bodyInverse.predicted.hipbreadth).navelReferenceY:l4,
  l3=r.vertebrae.find(v=>v.id==='L3')!.center[1],l5=r.vertebrae.find(v=>v.id==='L5')!.center[1],y=clamp(source,Math.min(l3,l5),Math.max(l3,l5));
 return {x:0,y,width:23,height:21,targetDepth:15,bonyCrestY:crest,palpationReferenceY:crest-7,lumbarReferenceY:l4,sourceLivingY:source,sourceResidualMm:y-source};
}
function mammaryCap(rho:number){
 if(rho>=1)return 0;if(rho<=.70)return Math.sqrt(1-rho);
 const t=(rho-.70)/.30,g=Math.sqrt(.30);
 // Match the half-ellipse value and derivative at rho=.70, reach
 // zero with zero derivative at the tissue boundary.
 return g*(1-t)**2*(1+1.5*t);
}
const CAP_INTEGRAL=Array.from({length:256},(_,i)=>mammaryCap((i+.5)/256)).reduce((a,b)=>a+b,0)/256;
type MammaryTargets={x:number;y:number;volumeMl:number;projectionMm:number;radiusMm:number;rootLowerRadiusMm:number;qiaoStraightProxyY:number;sourceInterNippleMm:number;sourceInterNippleProtocol:'straight transverse breadth'|'front arc';analyticFrontArcMm:number;};
const mammaryCache=new WeakMap<AnatomyRig,MammaryTargets>();
export function mammaryTargets(r:AnatomyRig):MammaryTargets|undefined{
 if(r.params.sexProfile!=='female')return;
 const cached=mammaryCache.get(r);if(cached)return cached;
 // Qiao, 125 young women: mean volume 325.36 ml, forward projection
 // 30–40 mm, notch to projection point 190.5 mm and bilateral span
 // 200 mm. A surface measurement is not a world X coordinate.
 const q=clamp(r.params.adiposity,-1,1),volume=r.params.breastVolumeMl||mix(325.36,q<0?250:350,Math.abs(q)),
  projection=r.params.breastProjectionMm||clamp(35*Math.cbrt(volume/325.36),20,60),radius=Math.sqrt(volume*1000/(Math.PI*projection*CAP_INTEGRAL));
 const f=BODY_EXTERNAL_FIT.female,h=clamp(r.anthropometryStatureMm,f.heightRange[0],f.heightRange[1]),hb=f.targets.hipbreadth,hip=clamp(hb[1]+hb[2]*(h-f.heightMean),hb[5][0],hb[5][1]),landmark=surfaceLandmarks(r,hip);
 const external=(key:'chestbreadth'|'chestdepth')=>{if(r.bodyInverse)return r.bodyInverse.predicted[key];const k=f.targets[key];return clamp(k[1]+k[2]*(h-f.heightMean),k[5][0],k[5][1]);};
 // Interpret the anthropometric bilateral span as a front surface arc
 // on an independently fitted chest, rather than silently treating a
 // tape measurement as a chord. Qiao does not provide the full
 // protocol in the available abstract; report both on the actual mesh.
 const chestSource=f.targets.chestcircumference,sourceGirth=clamp(chestSource[1]+chestSource[2]*(h-f.heightMean),chestSource[5][0],chestSource[5][1]),
  chestScale=r.params.chestCircumferenceMm>0&&!r.bodyInverse?r.params.chestCircumferenceMm/sourceGirth:1,
  A=external('chestbreadth')*chestScale/2,B=(external('chestdepth')*chestScale-projection)/2,target=200;
 const arc=(cx:number)=>{
  const z=(x:number)=>B*Math.sqrt(Math.max(0,1-(x/A)**2))+projection*(mammaryCap(((x-cx)/radius)**2)+mammaryCap(((x+cx)/radius)**2));
  let last=-cx,depth=z(last),sum=0;for(let i=1;i<=128;i++){const x=-cx+2*cx*i/128,w=z(x);sum+=Math.hypot(x-last,w-depth);last=x;depth=w;}return sum;
 };
 let lo=10,hi=Math.min(100,A*.95);for(let i=0;i<35;i++){const x=(lo+hi)/2;if(arc(x)<target)lo=x;else hi=x;}
 const paired=r.bodyInverse?.surfaceProtocol.predicted.bustpointBreadthMm,x=paired?clamp(paired/2,10,A*.95):(lo+hi)/2,dy=Math.sqrt(Math.max(1,190.5**2-x*x));
 // Direct standing ANSUR chest point height locates the cap. The Qiao
 // tape-path distance is an independent reference, not a vertical drop.
 // Measured Qiao volume effect: 10 mm downward per 300 ml larger
 // volume, relative to neutral reference.
 const y=landmark.chestReferenceY-(volume-325.36)*10/300;
 // A smooth compact cap has numerical integral over squared radius;
 // its base is derived from measured volume and projected depth.
 const result={x,y,volumeMl:volume,projectionMm:projection,radiusMm:radius,rootLowerRadiusMm:mammaryRootDimensions(volume,projection).inferiorMm,qiaoStraightProxyY:r.sternum.top[1]-dy,sourceInterNippleMm:paired??target,sourceInterNippleProtocol:paired?'straight transverse breadth' as const:'front arc' as const,analyticFrontArcMm:arc(x)};
 mammaryCache.set(r,result);return result;
}
export function mammaryProjection(r:AnatomyRig,x:number,y:number){
 const t=mammaryTargets(r);if(!t)return 0;
 const rho=((Math.abs(x)-t.x)/t.radiusMm)**2+((y-t.y)/t.radiusMm)**2;
 return t.projectionMm*mammaryCap(rho);
}
export function mammarySkinTargets(r:AnatomyRig,external:Record<string,number>){
 const f=mammaryTargets(r),p=r.params,female=p.sexProfile==='female';
 // Sanuki et al. 300 adult women: 40/13/9 mm means.
 // Suwajo et al. 38 healthy adult males: oval 24.7x19 mm,
 // nipple diameter 5 mm, projection 1.8 mm. Their supine surface
 // landmark ratios give a standing skeletal-registration prior only.
 const width=p.areolaDiameterMm||(female?40:24.7),height=female?width:width*19/24.7,
  diameter=p.nippleDiameterMm||(female?13:5),projection=p.nippleProjectionMm||(female?9:1.8),
  x=f?.x??.228*external.chestcircumference/2,
  y=f?.y??r.sternum.top[1]-.42*(r.sternum.top[1]-navelLandmark(r).y);
 return ([-1,1] as const).map(s=>({side:s===1?'left' as const:'right' as const,x:s*x,y,
  areolaRadiusMm:width/2,areolaRadiusVMm:height/2,nippleRadiusMm:diameter/2,projectionMm:projection}));
}
// Frank et al. 2019, DOI 10.1097/PRS.0000000000005707,
// open CC BY4.0 proceeding 10.3205/19dgpraec169: female local
// ultrasound TOTAL subcutaneous FAT (not skin), age/BMI. The
// infragluteal fold itself is not yet a solved anatomical landmark;
// use a local posterior crotch-height+30 mm registration proxy,
// never assign this single-site equation across the entire buttock.
export function glutealFatSite(r:AnatomyRig,y:number,x:number,angle:number){
 if(r.params.sexProfile!=='female'||!r.bodyInverse||Math.sin(angle)>=0)return;
 const p=r.bodyInverse.predicted,age=p.ageYears,bmi=p.weightkg/(r.anthropometryStatureMm/1000)**2;
 if(!(age>=20&&age<=69&&bmi>=18.5&&bmi<30))return; // conservative modeled window, not exact study range
 const l=surfaceLandmarks(r,p.hipbreadth),siteY=Math.max(l.crotchY+54,buttockTapeLandmarkY(r,p.hipbreadth)),siteX=Math.abs(r.body.left.trochanter[0]+(-r.body.right.trochanter[0]))/4,
  rho=((y-siteY)/64)**2+((Math.abs(x)-siteX)/54)**2;
 if(rho>=1)return;
 const raw=Math.max(.12,-56.997+.1*age+3.86*bmi),neutral=localSAT('female','buttock',0),actual=siteFatMm(r,'buttock'),
  weight=(1-rho)**2*smooth(-Math.sin(angle));
 return {siteY,siteX,age,bmi,meanSATMm:raw,controlledSATMm:raw*actual/Math.max(.12,neutral),weight};
}
export function ringConstraint(r:AnatomyRig,s:SkinStation,id:string,side:Side|undefined,raw:number[],N:number,featureRaw?:number[]):RingConstraint{
 const target:number[]=[],support:number[]=[],sat:number[]=[],minimumSAT:number[]=[],skin:number[]=[],lower:number[]=[],anatomicalFeature:number[]=[],pubicUpper:number[]=[];
 const q=clamp(r.params.adiposity,-1,1),torso=id==='torso',limb=!!side&&(id.includes('.arm')||id.includes('.leg'));
 const basis=Array.from({length:N},(_,j)=>{const a=2*Math.PI*j/N;if(s.radialShape)return ellipse(s.a,s.b,a)*(s.radialShape[j]??1);if(torso)return ellipse(s.a,s.b,a)*torsoShape(r,s.p[1],a);
  if(limb){const [ratio,shape]=limbShape(r,s,id,side!,a),av=Math.sqrt(s.a*s.b*ratio),bv=Math.sqrt(s.a*s.b/ratio);return ellipse(av,bv,a)*shape;}
  return ellipse(s.a,s.b,a)*(s.radialShape?.[j]??1);});
 // For limb profiles retain the reference girth while changing its
 // dimensionless shape. Torso breadth and depth are independent direct
 // anthropometric controls, so do not normalize its whole perimeter.
 if(limb&&!s.radialShape||(torso&&s.p[1]>=r.body.neckBase[1]+7)){const g=circumference(Array.from({length:N},(_,j)=>ellipse(s.a,s.b,2*Math.PI*j/N))),h=circumference(basis);for(let j=0;j<N;j++)basis[j]*=g/Math.max(1,h);}
 const navel=torso?navelLandmark(r):undefined,coverageProfile=torso&&r.params.sexProfile==='female'&&r.bodyInverse?{
  m:mammaryTargets(r)!,waist:naturalWaistLandmarkY(r),navel:navel!.y,hip:buttockTapeLandmarkY(r,r.bodyInverse.predicted.hipbreadth)}:undefined;
 let navelTarget=0;
 for(let j=0;j<N;j++){
  const a=2*Math.PI*j/N,[satAt,neutralAt,thickness]=layerValues(r,s,id,side,a,q),f=s.fatScale??1;
  let nominal=satAt*f,minSAT=Math.max(.12,nominal*.30);let neutral=neutralAt*f;
  if(coverageProfile){
   const {m,waist,navel,hip}=coverageProfile,coverage=femaleTrunkCoverage(s.p[1],a,m.y-m.rootLowerRadiusMm,waist,navel,hip,m.y);
   if(coverage){const sourceMean=Math.max(.12,coverage.meanTotalMm-thickness),sourceLow=Math.max(.12,coverage.meanTotalMm-coverage.sdTotalMm-thickness);
    nominal=mix(nominal,Math.max(nominal,sourceMean),coverage.weight);minSAT=mix(minSAT,Math.max(minSAT,sourceLow),coverage.weight);}
  }
  if(torso){const g=glutealFatSite(r,s.p[1],basis[j]*Math.cos(a),a);
   if(g){nominal=mix(nominal,g.controlledSATMm*f,g.weight);neutral=mix(neutral,g.meanSATMm*f,g.weight);minSAT=Math.max(minSAT,.30*nominal);}
  }
  if(torso)for(const q of posteriorBackCoverage(r,s.p[1],basis[j]*Math.cos(a),a)){
   // Source ultrasound STT/probe adipose path is not independent
   // cutis thickness. Conservative combined-path registration keeps
   // the separately measured cutis and local normal SAT independent.
   const measured=Math.max(.12,q.meanTotalMm-thickness),low=Math.max(.12,q.meanTotalMm-q.sdMm-thickness);
   nominal=mix(nominal,measured,q.weight);minSAT=mix(minSAT,Math.max(minSAT,low),q.weight);
  }
  let ref=basis[j]+nominal-neutral,actual=Math.max(0,raw[j]),feature=0;
  if(torso&&Math.sin(a)>0){
   const x=basis[j]*Math.cos(a),sin=Math.sin(a);
   // Target the independently emitted mammary tissue along this exact
   // section ray. A Cartesian projection is not a radial displacement.
   const breast=featureRaw?.[j]??0,mammary=breast>0?Math.max(0,breast+thickness+minSAT-ref):0;
   if(mammary>0)ref+=mammary;
   const n=navel!,rho=(x/(n.width/2))**2+((s.p[1]-n.y)/(n.height/2))**2;
   if(rho<1){const depth=Math.min(n.targetDepth,Math.max(0,nominal*.73))*(1-rho)**2*sin;ref-=depth;feature-=depth;navelTarget=Math.max(navelTarget,depth);}
  }
  let pelvicFrontUpper=Infinity,pelvicFrontLower=0;
  if(torso&&Math.sin(a)>.35){
   const pubic=pubicFrontRay(r,s.p,a,basis[j]);
   if(pubic){
    // Source is a gross living exterior target. Existing bone/muscle
    // support is independent. The required additional SAT occupies
    // the reflected physical gap; never blanket-offset the skin.
    const current=actual+thickness+minSAT,desired=Math.max(current,pubic.radiusMm),
      floor=mix(current,desired,pubic.weight),required=Math.max(0,(floor-actual)*pubic.normalCosine-thickness);
    pelvicFrontLower=floor;
    minSAT=Math.max(minSAT,required);nominal=Math.max(nominal,required);ref=Math.max(ref,floor);
    // The gross anterior contour also limits excessive free fill in
    // the terminal pelvic junction. Otherwise the curvature solver
    // propagates the large lateral thigh support into a false central
    // anterior bulge. A normal-female abdomen SAT SD (8.55 mm,
    // Annunziata source) supplies a numerical variation allowance.
    if(pubic.weight>.15)pelvicFrontUpper=Math.max(floor,pubic.radiusMm+8.55/pubic.weight);

   }
  }
  // A site mean is not a mandatory fat depth over every prominence;
  // the minimum allowance is geometric, with local realized error
  // retained in the final fascia and adipose interface, not hidden.
  minimumSAT.push(minSAT);pubicUpper.push(pelvicFrontUpper);
  target.push(Math.max(1,ref));support.push(actual);sat.push(nominal);skin.push(thickness);lower.push(Math.max(1,actual+minSAT+thickness,pelvicFrontLower));anatomicalFeature.push(feature);
 }
 const y=s.p[1],body=r.body,joint=side?body[side]:undefined;
 const join=torso?(y>body.neckBase[1]-43||y<body.pelvis[1]+30):id.includes('.arm')?y>joint!.shoulder[1]-75:id.includes('.leg')?y>joint!.hip[1]-65:false;
 return {target,support,nominalSAT:sat,minimumSAT,skinNormal:skin,lower,upper:pubicUpper.some(Number.isFinite)?pubicUpper:undefined,navelTarget,anatomicalFeature,slopeLimit:join?1.1:.27,tensionScale:join?.55:1,curvatureRegion:torso?(r.params.sexProfile==='female'&&r.bodyInverse?'femaleTorso':'otherTorso'):id.includes('.arm')?'arm':id.includes('.leg')?(r.params.sexProfile==='female'&&r.bodyInverse?'femaleLeg':'leg'):undefined,posteriorBandRange:torso&&r.params.sexProfile==='female'&&r.bodyInverse?[superiorIliacCrestY(r)-60,r.body.thoraxLow[1]+55]:undefined,posteriorWaistRange:torso&&r.params.sexProfile==='female'&&r.bodyInverse?[naturalWaistLandmarkY(r)-35,naturalWaistLandmarkY(r)+20]:undefined};
}
export interface SurfaceRingResult {skin:number[];fat:number[];inner:number[];fatMeanMm:number;skinMeanMm:number;maxSupportResidualMm:number;bendingReceipt?:BendingReceipt;posteriorBandReceipt?:PosteriorBandReceipt;}
/** Numerical obstacle membrane solve in physical rest coordinates. The
 * regularizers act on deviations from the analytical/anatomical target,
 * not its intended anatomical contours. These dimensionless numerical
 * weights are not claimed as measured Young's moduli or Cutometer values. */
export function solveSkinRings(c:RingConstraint[],positions:Vec3[],N:number,options:{referencePasses?:number;fast?:boolean}={}):SurfaceRingResult[]{
 const n=c.length,stepCache=options.fast?new Map<number,number>():undefined,step=(i:number,j:number)=>{
  const key=i*n+j,old=stepCache?.get(key);if(old!==undefined)return old;
  const v=norm(difference(positions[i],positions[j]));stepCache?.set(key,v);return v;
 };
 // Remove staircase in the external reference itself with a constrained
 // low-curvature fit. Navel only is a deliberately narrow landmark;
 // preserve it rather than smoothing the measured local depression.
 const base=c.map(q=>q.target.map((x,j)=>x-(q.anatomicalFeature?.[j]??0)));
 for(let pass=0;pass<(options.referencePasses??12);pass++){
  const prev=base.map(q=>q.slice());
  for(let i=1;i<n-1;i++)for(let j=0;j<N;j++){
   base[i][j]=.64*prev[i][j]+.12*(prev[i-1][j]+prev[i+1][j])+.06*(prev[i][(j+N-1)%N]+prev[i][(j+1)%N]);
  }
 }
 for(let i=0;i<n;i++)for(let j=0;j<N;j++)base[i][j]+=c[i].anatomicalFeature?.[j]??0;
 // In the paired limb, source outer shape cannot cross the real
 // midsagittal separation plane. A conflicting actual tissue lower
 // support wins and remains reportable rather than silently clipping it.
 const ceiling=c.map(q=>q.lower.map((v,j)=>Math.max(v,q.upper?.[j]??Infinity)));
 for(let i=0;i<n;i++)for(let j=0;j<N;j++)base[i][j]=Math.min(base[i][j],ceiling[i][j]);
 const lower=c.map((q,i)=>base[i].map((a,j)=>Math.max(0,q.lower[j]-a)));
 // The positive support residual has a geometric axial slope bound.
 // This spreads isolated bony/muscular prominences into neighboring
 // skin instead of imprinting each ring. Source external shape remains
 // unchanged, and intentional navel/mammary features are separate.
 for(let j=0;j<N;j++){
  for(let i=1;i<n;i++)lower[i][j]=Math.min(ceiling[i][j]-base[i][j],Math.max(lower[i][j],lower[i-1][j]-Math.max(c[i].slopeLimit??.27,c[i-1].slopeLimit??.27)*step(i,i-1)));
  for(let i=n-2;i>=0;i--)lower[i][j]=Math.min(ceiling[i][j]-base[i][j],Math.max(lower[i][j],lower[i+1][j]-Math.max(c[i].slopeLimit??.27,c[i+1].slopeLimit??.27)*step(i,i+1)));
 }
 const d=lower.map(q=>q.slice());
 // Solve the obstacle membrane with a larger section-dependent
 // geometric tension length scale, so individual rib or muscle
 // contours do not print through the skin. Curvature and tension
 // are numerical regularization, not clinical material stiffness.
 // Invariant stencil coefficients, evaluated once with the exact
 // original expressions. Iteration count, row order and updates stay.
 const stencil=options.fast?new Float64Array(n*N*6):undefined;
 if(stencil)for(let i=0;i<n;i++)for(let j=0;j<N;j++){
  const a=Math.max(3,2*Math.PI*base[i][j]/N),length=clamp(base[i][j]*.48,14,65)*(c[i].tensionScale??1),wa=clamp((length/a)**2,.45,24)*(c[i].angularTension?.[j]??1),wb=.65*wa,
    ip=Math.max(0,i-1),inext=Math.min(n-1,i+1),wp=i===0?0:clamp((length/Math.max(1,step(i,ip)))**2,.35,24),wn=i===n-1?0:clamp((length/Math.max(1,step(i,inext)))**2,.35,24),wy=i>1&&i<n-2?.32*Math.min(wp,wn):0;
  stencil.set([wa,wb,wp,wn,wy,1+2*wa+wp+wn+6*wb+6*wy],(i*N+j)*6);
 }
 for(let pass=0;pass<170;pass++){
  const old=d.map(x=>x.slice());let delta=0;
  for(let i=0;i<n;i++)for(let j=0;j<N;j++){
   const l=(j+N-1)%N,k=(j+1)%N,ll=(j+N-2)%N,kk=(j+2)%N;
   const ip=Math.max(0,i-1),inext=Math.min(n-1,i+1),ipp=Math.max(0,i-2),inn=Math.min(n-1,i+2);
   let wa:number,wb:number,wp:number,wn:number,wy:number,den:number;
   if(stencil){const o=(i*N+j)*6;wa=stencil[o];wb=stencil[o+1];wp=stencil[o+2];wn=stencil[o+3];wy=stencil[o+4];den=stencil[o+5];}
   else{const a=Math.max(3,2*Math.PI*base[i][j]/N),length=clamp(base[i][j]*.48,14,65)*(c[i].tensionScale??1);
    wa=clamp((length/a)**2,.45,24)*(c[i].angularTension?.[j]??1);wb=.65*wa;
    wp=i===0?0:clamp((length/Math.max(1,step(i,ip)))**2,.35,24);wn=i===n-1?0:clamp((length/Math.max(1,step(i,inext)))**2,.35,24);
    wy=i>1&&i<n-2?.32*Math.min(wp,wn):0;den=1+2*wa+wp+wn+6*wb+6*wy;}
   const cur=old[i][j],value=(wa*(old[i][l]+old[i][k])+wp*old[ip][j]+wn*old[inext][j]+wb*(4*(old[i][l]+old[i][k])-old[i][ll]-old[i][kk])+wy*(4*(old[ip][j]+old[inext][j])-old[ipp][j]-old[inn][j]))/den;
   const q=Math.min(ceiling[i][j]-base[i][j],Math.max(lower[i][j],cur*.66+value*.34));delta=Math.max(delta,Math.abs(q-cur));d[i][j]=q;
  }
  if(delta<.003)break;
 }
 const outer=c.map((q,i)=>base[i].map((v,j)=>v+d[i][j]));
 return c.map((q,i)=>{
  const fat:number[]=[],inner:number[]=[],actualSat:number[]=[],actualSkin:number[]=[];let excess=0;
  for(let j=0;j<N;j++){
   const r=Math.max(1,outer[i][j]),a=(outer[i][(j+1)%N]-outer[i][(j+N-1)%N])/(4*Math.PI/N*r),ip=Math.max(0,i-1),inext=Math.min(n-1,i+1),b=(outer[inext][j]-outer[ip][j])/Math.max(1,step(ip,inext));
   const cosine=1/Math.sqrt(1+a*a+b*b),normal=Math.max(.55,cosine),skinDepth=q.skinNormal[j]/normal;
   let deep=r-skinDepth;if(deep<q.support[j]+.07){deep=q.support[j]+.07;outer[i][j]=deep+skinDepth;}
   const fascia=Math.max(.25,q.support[j],deep-q.nominalSAT[j]/normal);
   fat.push(deep);inner.push(Math.min(deep-.03,fascia));actualSkin.push((outer[i][j]-deep)*normal);actualSat.push((deep-inner.at(-1)!)*normal);
   excess=Math.max(excess,Math.max(0,q.support[j]-inner.at(-1)!));
  }
  return {skin:outer[i],fat,inner,fatMeanMm:actualSat.reduce((a,b)=>a+b,0)/N,skinMeanMm:actualSkin.reduce((a,b)=>a+b,0)/N,maxSupportResidualMm:excess};
 });
}
