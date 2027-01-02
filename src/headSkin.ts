// Head exterior membrane generated from actual cortical and tissue fields,
// separately measured cutis/SAT, and licensed numeric atlas sections.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import {HEAD_SKIN_SOURCE} from './headAnatomyFit.ts';
import {faceRelief} from './faceSurface.ts';
import {solveSkinRings,type RingConstraint,type SurfaceRingResult} from './skinSurfaceFit.ts';

const N=64,TAU=2*Math.PI;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const ss=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const angleDiff=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const gauss=(a:number,b:number)=>Math.exp(-((a/b)**2));
const cos=Array.from({length:N},(_,j)=>Math.cos(j*TAU/N)),sin=Array.from({length:N},(_,j)=>Math.sin(j*TAU/N));
const SOURCE=HEAD_SKIN_SOURCE;
export interface RawHeadSupport {bone:number;muscle:number;nasal:number;fat:number;}
export type HeadSupportSampler=(x:number,y:number,z:number)=>RawHeadSupport;
export interface HeadSkinRing extends SurfaceRingResult{y:number;z:number;target:number[];support:number[];normalSkin:number[];nominalSAT:number[];sourceY:number;}
export interface HeadSkinReference{rows:HeadSkinRing[];sourceCorticalRays:number;actualCorticalRays:number;outerTopY:number;maxSupportResidualMm:number;nominalSkinRangeMm:[number,number];}
const cache=new WeakMap<AnatomyRig,HeadSkinReference>();
// Full-body generation emits the actual named posterior cervical
// trapezius. Its real geometry must participate in head/neck skin
// solving, not a second overlapping proxy or a visible exposed layer.
const neckSupport=new WeakMap<AnatomyRig,Vec3[]>();
export function registerHeadNeckSupport(r:AnatomyRig,points:Vec3[]){
 neckSupport.set(r,points);cache.delete(r);
}
export function generatedHeadNeckSupport(r:AnatomyRig){return neckSupport.get(r);}

function interp(x:number,src:readonly number[],dst:readonly number[]){let i=1;while(i<src.length-1&&src[i]<x)i++;return mix(dst[i-1],dst[i],clamp((x-src[i-1])/Math.max(.001,src[i]-src[i-1]),0,1));}
function sampleAngle(a:readonly number[],ang:number){const t=((ang%TAU+TAU)%TAU)/TAU*N,i=Math.floor(t),j=(i+1)%N;return mix(a[i],a[j],t-i);}
function sampleCortical(a:readonly (number|null)[],ang:number){const t=((ang%TAU+TAU)%TAU)/TAU*N,i=Math.floor(t),j=(i+1)%N;
 const x=a[i],y=a[j];if(x===null||y===null)return null;return mix(x,y,t-i);}
type Site='forehead'|'glabella'|'temple'|'eyelid'|'nasal'|'zygoma'|'submandibular'|'neck';
const CUTIS={male:{forehead:[.22,1.17],glabella:[.21,1.14],temple:[.19,1.06],eyelid:[.18,.67],nasal:[.20,1.03],zygoma:[.19,1.14],submandibular:[.21,1.02],neck:[.19,.98]},
 female:{forehead:[.20,.86],glabella:[.19,.90],temple:[.18,.80],eyelid:[.17,.58],nasal:[.19,.93],zygoma:[.20,.87],submandibular:[.18,.91],neck:[.17,.99]}} as const;
export const HEAD_CUTIS_MEASUREMENTS=CUTIS;
function siteAnchors(r:AnatomyRig):[Site,Vec3][]{
 const m=r.midline,o=r.orbit,c=r.profile.cranialScale;
 const q:[Site,Vec3][]=[['forehead',[0,30*r.sy,62*r.sz]],['glabella',m.glabella],['nasal',[0,(m.nasion[1]+m.noseTip[1])/2,m.noseTip[2]-8]],
 ['submandibular',[0,m.menton[1]-6*c,m.menton[2]-17*c]],['neck',[0,-140*r.sy,22*r.sz]]];
 for(const s of [1,-1]){const l=s===1?r.left:r.right;
  q.push(['temple',[l.temple[0],l.temple[1]+9*r.sy,l.temple[2]-4*r.sz]],['eyelid',[s*o.separation/2,o.y+o.radius*.45,o.z+o.radius*.80]],['zygoma',l.zygoma]);}
 return q;
}
function localCutis(r:AnatomyRig,p:Vec3,a:ReturnType<typeof siteAnchors>){
 let z=0,w=0;
 for(const [site,q] of a){const d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),h=(1+((d/14)**2))**-2,v=CUTIS[r.params.sexProfile][site];z+=(v[0]+v[1])*h;w+=h;}
 return z/w;
}
function localSat(r:AnatomyRig,p:Vec3){
 // Iyengar et al., 32 adults: forehead 2, mental eminence 5,
 // submental/temporal/supraglenoid 6 mm. Remote areas are interpolated
 // rather than assigned unsupported individual measurements.
 const m=r.midline,pts:[Vec3,number][]=[[[0,38*r.sy,65*r.sz],2],[[0,m.nasion[1]-12*r.sy,m.nasion[2]+7*r.sz],1.61],[m.upperLip,5.14],[m.lowerLip,5.14],[m.pogonion,5],[[0,m.menton[1]-6,m.menton[2]-18],6],
  [r.left.temple,6],[r.right.temple,6],[r.left.mastoid,6],[r.right.mastoid,6]];
 let z=0,w=0;for(const [q,v] of pts){const d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),h=(1+(d/22)**2)**-2;z+=v*h;w+=h;}
 // Existing independent adiposity control remains a prior, not a
 // validated facial BMI equation. Skin thickness itself is independent.
 return z/w*(1+.35*r.params.adiposity);
}
interface DepthSite {y:number;angle:number;value:number;spread:number;}
function depthSites(r:AnatomyRig,centerZ:(y:number)=>number):DepthSite[]{
 // 2023 adult global T-table (Stephan et al.; actual bone->skin
 // thickness, not cutis and not SAT). Approximate ray directions of
 // exact named sites on the generated skull. Other T-table rows are
 // not used where directions or homologous points are undefined.
 const m=r.midline,l=r.left,o=r.orbit,pts:[Vec3,number,number][]=[
  [m.glabella,5.5,1],[m.nasion,6,1.5],[m.prosthion,12,3],[m.infradentale,13.5,3],[m.pogonion,11,2.5],
  [[o.separation/2,o.y+o.height*.5,o.z-5],7,2],[[o.separation/2,o.y-o.height*.5,o.z-5],6.5,3],
  [l.zygoma,7.5,3],[l.gonion,12.5,6],[r.right.zygoma,7.5,3],[r.right.gonion,12.5,6]
 ];
 return pts.map(([p,value,spread])=>({y:p[1],angle:Math.atan2(p[2]-centerZ(p[1]),p[0]),value,spread}));
}
function measuredDepth(y:number,ang:number,sourceDepth:number,sites:DepthSite[]){
 let z=sourceDepth,w=1;
 for(const q of sites){const p=4*gauss(y-q.y,7)*gauss(angleDiff(ang,q.angle),.13);z+=p*q.value;w+=p;}
 return z/w;
}
export function actualHeadCorticalTop(r:AnatomyRig,bone:(x:number,y:number,z:number)=>number){
 let best=70*r.sy;
 for(const x of [0,-25*r.sx,25*r.sx,-40*r.sx,40*r.sx])for(const z of [-45*r.sz,-22*r.sz,0]){
  let last=-1;for(let y=136*r.sy;y>=65*r.sy;y-=2){if(bone(x,y,z)<=0){last=y;break;}}
  if(last<0)continue;let lo=last,hi=last+2;for(let i=0;i<8;i++){const p=(lo+hi)/2;if(bone(x,p,z)<=0)lo=p;else hi=p;}best=Math.max(best,(lo+hi)/2);
 }return best;
}
/** Local final curvature relaxation in world section coordinates,
 * with actual tissue obstacles and independently measured layer depth.
 * The numerical weights are not measured material constants. */
function relaxHeadSkin(c:RingConstraint[],p:Vec3[],input:SurfaceRingResult[]){
 const n=p.length,r=input.map(q=>q.skin.slice()),base=r.map(q=>q.slice()),ceiling=c.map(q=>q.lower.map((v,j)=>Math.max(v,q.upper?.[j]??Infinity)));
 for(let pass=0;pass<22;pass++){
  const old=r.map(q=>q.slice());
  for(let i=1;i<n-1;i++)for(let j=0;j<N;j++){
   const k=(j+N-1)%N,l=(j+1)%N,feature=Math.abs(c[i].anatomicalFeature?.[j]??0),f=1/(1+.15*feature),
    ax=.24*f,an=.15*(c[i].angularTension?.[j]??1)*f,anchor=.10,
    vertical=(old[i-1][j]+old[i+1][j]+(p[i-1][2]+p[i+1][2]-2*p[i][2])*sin[j])/2,around=(old[i][k]+old[i][l])/2,
    v=old[i][j]*(1-ax-an-anchor)+vertical*ax+around*an+base[i][j]*anchor;
   r[i][j]=clamp(v,c[i].lower[j],ceiling[i][j]);
  }
 }
 const normal=(i:number,j:number)=>{
  const ip=Math.max(0,i-1),inext=Math.min(n-1,i+1),k=(j+N-1)%N,l=(j+1)%N,dy=Math.max(.001,p[inext][1]-p[ip][1]),
   dr=(r[inext][j]-r[ip][j])/dy,dc=(p[inext][2]-p[ip][2])/dy,dtheta=(r[i][l]-r[i][k])/(2*TAU/N),radius=r[i][j],
   ay=dr*cos[j],az=dc+dr*sin[j],tx=dtheta*cos[j]-radius*sin[j],tz=dtheta*sin[j]+radius*cos[j],
   nx=tz,ny=tx*az-tz*ay,nz=-tx;
  return Math.max(.40,Math.abs(nx*cos[j]+nz*sin[j])/Math.max(.001,Math.hypot(nx,ny,nz)));
 };
 // Reimpose actual normal cutis support after the curvature fit.
 for(let pass=0;pass<2;pass++)for(let i=0;i<n;i++)for(let j=0;j<N;j++)r[i][j]=Math.max(r[i][j],c[i].support[j]+.07+c[i].skinNormal[j]/normal(i,j));
 return r.map((skin,i)=>{
  const fat:number[]=[],inner:number[]=[],sat:number[]=[],cutis:number[]=[];
  for(let j=0;j<N;j++){
   const cosine=normal(i,j),deep=Math.max(c[i].support[j]+.07,skin[j]-c[i].skinNormal[j]/cosine);
   skin[j]=Math.max(skin[j],deep+c[i].skinNormal[j]/cosine);
   const fascia=Math.min(deep-.03,Math.max(.1,c[i].support[j],deep-c[i].nominalSAT[j]/cosine));
   fat.push(deep);inner.push(fascia);sat.push((deep-fascia)*cosine);cutis.push((skin[j]-deep)*cosine);
  }
  return {skin,fat,inner,fatMeanMm:sat.reduce((a,b)=>a+b,0)/N,skinMeanMm:cutis.reduce((a,b)=>a+b,0)/N,maxSupportResidualMm:Math.max(0,...inner.map((v,j)=>c[i].support[j]-v))};
 });
}

function solveHead(r:AnatomyRig,raw:HeadSupportSampler,bone:(x:number,y:number,z:number)=>number,points:Vec3[]):HeadSkinReference{
 const src=SOURCE.anchors,m=r.midline,top=actualHeadCorticalTop(r,bone),floor=-148*r.sy,
  sySource=[src.neck,src.mentonProxy,src.prosthionProxy,src.noseTip,src.globeCenterY,src.corticalTop,src.skinTop],
  syTarget=[floor,m.menton[1],m.prosthion[1],m.noseTip[1],r.orbit.y,top,top+5],
  zscale=r.cranial.GOL/src.vaultAPSpan, xScale=(y:number)=>interp(y,[src.neck,src.mentonProxy,src.prosthionProxy,src.globeCenterY-12,src.globeCenterY+10,src.corticalTop],
   [r.profile.cranialScale,r.mandibular.gonialSpan/src.mandibleBreadth,r.mandibular.gonialSpan/src.mandibleBreadth,r.cranial.ZYB/src.zygomaticBreadth,r.cranial.XCB/src.vaultBreadth,r.cranial.XCB/src.vaultBreadth]),
  center=(z:number)=>-22*r.sz+(z-src.vaultAPCenter)*zscale;
 // Uniform physical runtime station spacing; source stations include
 // additional landmarks very close together. Equal-index regularizing
 // their nonuniform spacing created visible horizontal bands.
 type SourceRow=readonly [number,number,readonly number[],readonly (number|null)[]];
 const sourceRows=SOURCE.rows as unknown as readonly SourceRow[];
 const sourceAt=(v:number):SourceRow=>{
  let k=1;while(k<sourceRows.length-1&&sourceRows[k][0]<v)k++;
  const a=sourceRows[k-1],b=sourceRows[k],t=clamp((v-a[0])/Math.max(.001,b[0]-a[0]),0,1);
  if(v>=sourceRows.at(-1)![0]){
   const q=sourceRows.at(-1)!,h=clamp((v-q[0])/(src.skinTop-q[0]),0,1);
   return [v,q[1],q[2].map(x=>mix(x,.35,h)),Array(N).fill(null)];
  }
  return [v,mix(a[1],b[1],t),a[2].map((x,j)=>mix(x,b[2][j],t)),
   a[3].map((x,j)=>x===null||b[3][j]===null?null:mix(x,b[3][j]!,t))];
 };
 const count=Math.ceil((top+5-floor)/3.1)+1,p:Vec3[]=[],mapped:SourceRow[]=[];
 for(let i=0;i<count;i++){
  const y=mix(floor,top+5,i/(count-1)),v=interp(y,syTarget,sySource),q=sourceAt(v);
  mapped.push(q);p.push([0,y,center(q[1])]);
 }
 const centers=(y:number)=>interp(y,p.map(x=>x[1]),p.map(x=>x[2])),sites=depthSites(r,centers),anchors=siteAnchors(r);
 // Exact generated thin cartilage/muscle interval vertices supplement
 // radial SDF samples. A submillimetre sheet cannot be lost between
 // two radial probes or rounded away at a source axial station.
 const exact=p.map(()=>Array(N).fill(0) as number[]),stepY=(top+5-floor)/(count-1);
 for(const [x,y,z]of points){
  if(y<floor||y>top+5)continue;
  const t=(y-floor)/stepY,ii=Math.floor(t);
  for(const i of [ii,Math.min(count-1,ii+1)]){
   const zz=z-p[i][2],rr=Math.hypot(x,zz),theta=((Math.atan2(zz,x)+TAU)%TAU)*N/TAU,j=Math.floor(theta),k=(j+1)%N;
   exact[i][j]=Math.max(exact[i][j],rr);exact[i][k]=Math.max(exact[i][k],rr);
  }
 }
 const cs:RingConstraint[]=[],refs:{sourceY:number;normalSkin:number[];nominalSAT:number[];target:number[];support:number[]}[]=[];
 let sourceCorticalRays=0,actualCorticalRays=0;
 for(let i=0;i<p.length;i++){
  const q=mapped[i],last=i===p.length-1,[,y,cz]=p[i],xs=xScale(q[0]),target:number[]=[],support:number[]=[],sat:number[]=[],skin:number[]=[],lower:number[]=[],upper:number[]=[],angularTension:number[]=[];
  for(let j=0;j<N;j++){
   const theta=j*TAU/N,A=cos[j],B=sin[j],phi=Math.atan2(B/zscale,A/xs),metric=Math.hypot(A/xs,B/zscale),
    prior=last?.35:sampleAngle(q[2],phi)/metric,srcBone=last?null:sampleCortical(q[3],phi),srcSkin=last?.35:sampleAngle(q[2],phi);
   const x=(u:number)=>u*A,z=(u:number)=>cz+u*B;
   let cortical=0,outer=0,prevSupport=Infinity,prevBone=Infinity,prevR=Math.max(prior+28,110);
   // Actual independent tissues, angular radial support. Fine nasal
   // plates may be thinner than the sampling interval, so use a
   // conservative .35 mm proximity criterion only for cartilage.
   if(!last)for(let rr=prevR;rr>=0;rr-=2.2){
    const a=raw(x(rr),y,z(rr)),sd=Math.min(a.bone,a.muscle-.30,a.fat,a.nasal-.35);
    if(!outer&&sd<=0){outer=rr;if(Number.isFinite(prevSupport)&&prevSupport>0)outer=rr+(prevR-rr)*(-sd)/(prevSupport-sd);}
    if(!cortical&&a.bone<=0){cortical=rr;if(Number.isFinite(prevBone)&&prevBone>0)cortical=rr+(prevR-rr)*(-a.bone)/(prevBone-a.bone);}
    if(outer&&(cortical||srcBone===null))break;
    prevSupport=sd;prevBone=a.bone;prevR=rr;
   }
   // The actual globe is an independent interior obstacle for the lid
   // membrane. Set its exact ray support before the numerical solve;
   // otherwise a separately unioned thin lid can become detached from
   // the surrounding skin at coarse axial/angular sampling.
   const o=r.orbit,dy=y-o.y,g=o.radius+.85*r.profile.cranialScale+mix(.68+.57,.74+.91,ss((dy+2)/4));
   if(Math.abs(dy)<g){
    const rr=g*g-dy*dy;
    for(const side of [-1,1]){
     const ox=side*o.separation/2,oz=o.z-cz,u=ox*A+oz*B,perp=ox*B-oz*A,d=rr-perp*perp;
     if(d>=0){const v=u+Math.sqrt(d);if(v>0)outer=Math.max(outer,v);}
    }
   }
   outer=Math.max(outer,exact[i][j]);
   if(srcBone!==null)sourceCorticalRays++;
   if(cortical>0)actualCorticalRays++;
   let ref=prior;
   // Bone-to-skin depth is independent from the external reference
   // and mapped to actual cortical ray position only where both
   // homologous source and generated cortex exist.
   if(cortical>0&&srcBone!==null&&srcSkin>=srcBone-1&&srcSkin-srcBone<40){
    const baseDepth=Math.max(.3,srcSkin-srcBone),depth=measuredDepth(y,theta,baseDepth,sites),confidence=(y>16*r.sy?.72:.30)*ss((40-baseDepth)/22);
    ref=mix(prior,cortical+depth,confidence);
   }
   const P:Vec3=[x(Math.max(ref,outer)),y,z(Math.max(ref,outer))],st=localCutis(r,P,anchors),ft=localSat(r,P);
   const minSat=Math.min(1.2,ft*.18);
   // Apply the change in nominal SAT, not cutis, to the same reference
   // contour. Source supports independent adiposity response; .35 is
   // the inherited engineering control, not a clinical BMI regression.
   const baseline=ft/(1+.35*r.params.adiposity);
   const cheekWeight=gauss(y-r.left.zygoma[1],21)*Math.max(gauss(angleDiff(theta,.75),.45),gauss(angleDiff(theta,Math.PI-.75),.45));
   ref+=ft-baseline+.25*r.params.cheek*baseline*cheekWeight;
   // The subnasale is a separate soft landmark: use the actual
   // anatomically parameterized nose base subject to real plate
   // support, instead of letting the nose-tip contour fill the
   // philtrum. Its local target is a landmark prior, not a hard fit
   // to force through cartilage.
   const anterior=B>.8,midlineX=Math.abs(A*ref),subW=anterior?gauss(y-m.subnasale[1],4.3*r.sy)*gauss(midlineX,7*r.sx):0;
   if(subW>.01){const local=Math.max(outer+st+minSat,(m.subnasale[2]-cz)/B);ref=mix(ref,local,subW);}
   target.push(Math.max(last?.35:1,ref));support.push(outer);skin.push(st);sat.push(ft);
   // source donor total tissue depth already includes deep pad and
   // muscle. Do not add full SAT again to the external target.
   lower.push(Math.max(last?.35:1,outer+st+minSat));
   // The medial nasal root and orbital skin are distinct geometric
   // support regions. Globe extension must not spread across the
   // actual interorbital span into the central nasal ridge.
   const nasalY=ss((y-r.orbit.y+25*r.sy)/(10*r.sy))*ss((r.orbit.y+27*r.sy-y)/(10*r.sy)),medial=Math.abs(A*ref),noseHalf=r.cranial.DKB*.62;
   const medialWeight=B>.55?nasalY*(1-ss((medial-noseHalf)/(r.cranial.DKB*.35))):0;
   // Normal external nasal width (115 adults, M 35.24/F 31.59 mm,
   // root 17.83/17.36) is a regional shape prior, not the bony NLB.
   const sex=r.params.sexProfile==='male',rootWidth=sex?17.83:17.36,externalWidth=sex?35.24:31.59,
    width=mix(externalWidth,rootWidth,ss((y-m.noseTip[1])/(r.orbit.y-m.noseTip[1])))*r.cranial.NLB/(sex?26.82236842105263:25.67906574394464),
    edge=width*.5,nearNose=gauss(y-m.noseTip[1],19*r.sy)*gauss(midlineX-edge-9*r.sx,17*r.sx)*(B>.6?1:0),
    bounded=Math.max(medialWeight,nearNose);
   upper.push(bounded>.01?ref+2.0+22*(1-bounded):Infinity);
   angularTension.push(1-.85*bounded);
  }
  // Preserve the observed narrow nasal ridge from the source curve
  // while regularizing the residual due to actual interior support.
  const feature=target.map((v,j)=>{
   const x=Math.abs(cos[j]*v),g=sin[j]>.7?gauss(y-m.noseTip[1],22*r.sy)*gauss(x,15*r.sx):0;
   const local=(target[(j+N-2)%N]+2*target[(j+N-1)%N]+2*target[(j+1)%N]+target[(j+2)%N])/6;
   return (v-local)*g;
  });
  cs.push({target,support,nominalSAT:sat,skinNormal:skin,lower,upper,angularTension,anatomicalFeature:feature,navelTarget:0,slopeLimit:last?4:.62,tensionScale:.63});
  refs.push({sourceY:last?src.skinTop:q[0],normalSkin:skin,nominalSAT:sat,target,support});
 }
 // Source facial contours (nose, philtrum, chin, orbital folds) are
 // intentional structures at a finer spacing than torso rings.
 const result=relaxHeadSkin(cs,p,solveSkinRings(cs,p,N,{referencePasses:6}));
 const rows=result.map((q,i)=>({...q,...refs[i],y:p[i][1],z:p[i][2]}));
 const allSkin=refs.flatMap(q=>q.normalSkin);
 return {rows,sourceCorticalRays,actualCorticalRays,outerTopY:top+5,maxSupportResidualMm:Math.max(...result.map(q=>q.maxSupportResidualMm)),nominalSkinRangeMm:[Math.min(...allSkin),Math.max(...allSkin)]};
}
export function headSkinReference(r:AnatomyRig,raw:HeadSupportSampler,bone:(x:number,y:number,z:number)=>number,points:()=>Vec3[]){
 let v=cache.get(r);
 if(!v){
  const q=points();v=solveHead(r,raw,bone,q);
  fitPads(v,r,q,bone);cache.set(r,v);
 }
 return v;
}
// Fit the support envelope in world coordinates. Ring centres drift near the
// chin, so smoothing only the local radii creates transverse ledges.
type Control={z:number;skin:number[];cutis:number[];sat:number[]};
const contours=new WeakMap<HeadSkinReference,Control[]>();
function controls(ref:HeadSkinReference) {
 const hit=contours.get(ref);if(hit)return hit;
 const rows=ref.rows,n=rows.length;
 const at=(i:number)=>clamp(i,0,n-1);
 const curve=rows.map((q,i)=>{
  let z=0,w=0;
  for(let k=-6;k<=6;k++){const a=gauss(k,3.6);z+=a*rows[at(i+k)].z;w+=a;}
  return {z:z/w,skin:q.skin.slice(),cutis:q.skin.map((s,j)=>s-q.fat[j]),sat:q.fat.map((s,j)=>s-q.inner[j])};
 });
 const min=rows.map((q,i)=>q.support.map((x,j)=>x+q.normalSkin[j]+.36+(q.z-curve[i].z)*sin[j]));
 for(let i=0;i<n;i++)for(let j=0;j<N;j++)curve[i].skin[j]+=(rows[i].z-curve[i].z)*sin[j];
 // An obstacle-constrained low pass. Keep actual muscle and bone support,
 // then reconstruct the small features in the individual's landmark frame.
 for(let pass=0;pass<21;pass++){
  const prev=curve.map(q=>q.skin.slice());
  for(let i=1;i<n-1;i++)for(let j=0;j<N;j++){
   const z=curve[i-1].z+curve[i+1].z-2*curve[i].z;
   const v=.40*prev[i][j]+.24*(prev[i-1][j]+prev[i+1][j]+z*sin[j])+
     .06*(prev[i][(j+1)%N]+prev[i][(j+N-1)%N]);
   curve[i].skin[j]=Math.max(min[i][j],v);
  }
 }
 // Diffuse the compensation for a hard support point around that point.
 // This avoids reproducing a single sampled ray as a ridge in the skin.
 for(let pass=0;pass<8;pass++){
  const prev=curve.map(q=>q.skin.slice());
  for(let i=1;i<n-1;i++)for(let j=0;j<N;j++){
   const a=(j+N-1)%N,b=(j+1)%N;
   const disp=curve[i-1].z+curve[i+1].z-2*curve[i].z;
   curve[i].skin[j]=.36*prev[i][j]+.2*(prev[i-1][j]+prev[i+1][j]+disp*sin[j])+.12*(prev[i][a]+prev[i][b]);
  }
 }
 const allowance=curve.map(()=>new Float64Array(N));
 for(let i=0;i<n;i++)for(let j=0;j<N;j++){
  const h=min[i][j]-curve[i].skin[j];if(h<=0)continue;
  for(let k=-10;k<=10;k++)for(let t=-5;t<=5;t++){
   const row=allowance[at(i+k)],slot=(j+t+N)%N;
   row[slot]=Math.max(row[slot],h*gauss(k,5.8)*gauss(t,2.8));
  }
 }
 for(let i=0;i<n;i++)for(let j=0;j<N;j++)curve[i].skin[j]+=allowance[i][j];
 // Keep the upper frontal/parietal dome full and rounded instead of egg-tapered.
 const k=n-8;
 for(let i=k+1;i<n;i++){
  const t=(i-k)/(n-1-k);
  for(let j=0;j<N;j++)curve[i].skin[j]=mix(curve[i].skin[j],curve[k].skin[j]*Math.pow(1-t,0.44),ss(t*1.35));
  curve[i].z=mix(curve[i].z,curve[k].z,ss(t*1.35));
 }
 contours.set(ref,curve);return curve;
}

// Tensor cubic B-splines avoid the flat spots of a slope limiter at each
// reversal. Periodic angular neighbours keep the seam continuous.
function spline(a:number,b:number,c:number,d:number,t:number) {
 return (a+4*b+c+t*(3*(c-a)+t*(3*(a-2*b+c)+t*(3*(b-c)+d-a))))/6;
}
function around(v:number[],j:number,t:number) {
 return spline(v[(j+N-1)%N],v[j],v[(j+1)%N],v[(j+2)%N],t);
}
// Fit only positive clearances of the actual generated tissue points.
// The small displacement lattice is rebuilt per head and never serialized.
const pads=new WeakMap<HeadSkinReference,Float32Array>();
const cols=65,rowsY=69,pitch=3;
function fitPads(ref:HeadSkinReference,r:AnatomyRig,points:Vec3[],bone:(x:number,y:number,z:number)=>number) {
 const a=new Float32Array(cols*rowsY);
 function support(x:number,y:number,z:number,room:number){
  if(z<28*r.sz || y< -128*r.sy || y>36*r.sy)return;
  const v=membrane(ref,x,y,z,r).skin+room*r.profile.cranialScale;
  if(v<=0)return;
  const u=x/pitch+32,b=y/pitch+48;
  const width=Math.abs(x)<10?2.8:5.8;
  for(let i=Math.max(0,Math.floor(u)-10);i<=Math.min(cols-1,u+10);i++){
   const h=v*gauss(i-u,width);
   for(let j=Math.max(0,Math.floor(b)-10);j<=Math.min(rowsY-1,b+10);j++){
    const k=j*cols+i;
    a[k]=Math.max(a[k],h*gauss(j-b,width*.91));
   }
  }
 }
 for(const [x,y,z] of points)support(x,y,z,1.38);
 // A narrow orbital wall can sit between two of the 64 section rays.
 const o=r.orbit;
 for(const side of [-1,1])for(let y=o.y-22*r.sy;y<o.y+21*r.sy;y+=2.4){
  for(let d=o.width*.34;d<o.width*.84;d+=2.2){
   const x=side*(o.separation*.5+d);
   for(let z=o.z+18;z>o.z-27;z-=2){
    const v=bone(x,y,z);
    if(v<=.45){support(x,y,z,2.65);break;}
   }
  }
 }
 pads.set(ref,a);
}
function tissuePad(ref:HeadSkinReference,x:number,y:number,z:number) {
 const a=pads.get(ref);if(!a||z<12)return 0;
 const u=x/pitch+32,v=y/pitch+48,i=Math.floor(u),j=Math.floor(v);
 if(i<1||i>=cols-2||j<1||j>=rowsY-2)return 0;
 const at=(k:number)=>spline(a[k-1],a[k],a[k+1],a[k+2],u-i);
 const k=cols*j+i;
 return spline(at(k-cols),at(k),at(k+cols),at(k+2*cols),v-j)*ss((z-12)/18);
}

function membrane(ref:HeadSkinReference,x:number,y:number,z:number,r?:AnatomyRig,layers=false) {
 const v=controls(ref),n=v.length,first=ref.rows[0].y,last=ref.outerTopY;
 const u=clamp((y-first)*(n-1)/(last-first),0,n-1),i=Math.min(n-2,Math.floor(u)),t=u-i;
 const a=v[Math.max(0,i-1)],b=v[i],c=v[i+1],d=v[Math.min(n-1,i+2)];
 const cz=spline(a.z,b.z,c.z,d.z,t),dz=z-cz,rad=Math.sqrt(x*x+dz*dz);
 const theta=((Math.atan2(dz,x)+TAU)*N/TAU)%N,j=Math.floor(theta),s=theta-j;
 const sample=(k:keyof Pick<Control,'skin'|'cutis'|'sat'>)=>
  spline(around(a[k],j,s),around(b[k],j,s),around(c[k],j,s),around(d[k],j,s),t);
 let base=rad-sample('skin');
 if(i>=n-6){
  const cap=around(v[n-6].skin,j,s),height=last-ref.rows[n-6].y;
  const pole=(rad*rad/(cap*cap)-((last-y)/height))*height;
  base=mix(base,pole,ss((u-n+6)/2));
 }
 // Gently tuck the bottom 16 mm of the neck cap inward so head.skin nests
 // seamlessly inside body.skin's neck ramp without a protruding collar shelf.
 const collarTuck=ss((first+16-y)/16);
 if(collarTuck>0)base+=3.8*collarTuck*collarTuck;
 base=Math.max(base,first-y);
 const skin=r?faceRelief(r,x,y,z,base)-tissuePad(ref,x,y,z):base;
 if(!layers)return {skin,fat:0,cutis:0};
 const deep=skin+sample('cutis');
 return {skin,fat:Math.max(deep,-deep-sample('sat'),first-y,y-last),cutis:Math.max(skin,-deep)};
}
export function headMembraneSkinField(ref:HeadSkinReference,x:number,y:number,z:number,r?:AnatomyRig){
 return membrane(ref,x,y,z,r).skin;
}
export function headMembraneFields(ref:HeadSkinReference,x:number,y:number,z:number,r?:AnatomyRig){
 return membrane(ref,x,y,z,r,true);
}
