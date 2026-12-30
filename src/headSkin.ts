// Head exterior membrane generated from actual cortical and tissue fields,
// separately measured cutis/SAT, and licensed numeric atlas sections.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import {HEAD_SKIN_SOURCE} from './headAnatomyFit.ts';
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
 const normal=(i:number,j:number)=>{
  const ip=Math.max(0,i-1),inext=Math.min(n-1,i+1),k=(j+N-1)%N,l=(j+1)%N,dy=Math.max(.001,p[inext][1]-p[ip][1]),
   dr=(r[inext][j]-r[ip][j])/dy,dc=(p[inext][2]-p[ip][2])/dy,dtheta=(r[i][l]-r[i][k])/(2*TAU/N),radius=r[i][j],
   ay=dr*cos[j],az=dc+dr*sin[j],tx=dtheta*cos[j]-radius*sin[j],tz=dtheta*sin[j]+radius*cos[j],
   nx=tz,ny=tx*az-tz*ay,nz=-tx;
  return Math.max(.45,Math.abs(nx*cos[j]+nz*sin[j])/Math.max(.001,Math.hypot(nx,ny,nz)));
 };
 // Smooth obstacle-bridging relaxation: prevent bony/muscular spikes from printing through the outer skin
 for(let pass=0;pass<30;pass++){
  const old=r.map(q=>q.slice());
  for(let i=1;i<n-1;i++)for(let j=0;j<N;j++){
   const k=(j+N-1)%N,l=(j+1)%N,feature=Math.abs(c[i].anatomicalFeature?.[j]??0),f=1/(1+.16*feature),
    ax=.28*f,an=.20*(c[i].angularTension?.[j]??1)*f,anchor=.08,
    vertical=(old[i-1][j]+old[i+1][j]+(p[i-1][2]+p[i+1][2]-2*p[i][2])*sin[j])/2,around=(old[i][k]+old[i][l])/2,
    v=old[i][j]*(1-ax-an-anchor)+vertical*ax+around*an+base[i][j]*anchor;
   const supportFloor=pass>=18?Math.max(c[i].lower[j],c[i].support[j]+.07+c[i].skinNormal[j]/normal(i,j)):c[i].lower[j];
   r[i][j]=clamp(v,supportFloor,Math.max(supportFloor,ceiling[i][j]));
  }
 }
 // Final gentle curvature fairing (spreads any remaining localized ridge smoothly without sinking below support)
 for(let pass=0;pass<4;pass++){
  const old=r.map(q=>q.slice());
  for(let i=1;i<n-1;i++)for(let j=0;j<N;j++){
   const k=(j+N-1)%N,l=(j+1)%N,feature=Math.abs(c[i].anatomicalFeature?.[j]??0);
   if(feature>2.5)continue;
   const avg=.25*(old[i-1][j]+old[i+1][j]+old[i][k]+old[i][l]);
   const next=old[i][j]*.68+avg*.32;
   r[i][j]=Math.max(next,c[i].support[j]+.07+c[i].skinNormal[j]);
  }
 }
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
   // Harmonious attractive average female facial contour refinement (compensates for the male donor atlas):
   // smooth forehead/brow, softly sculpted high cheekbones, refined petite nose, fuller lips, delicate oval jaw & chin.
   if(r.params.sexProfile==='female'&&!last){
    const frontFace=ss((B-.15)/.55);
    // 1. Soften heavy male supraorbital brow ridge & glabellar overhang
    const browZone=frontFace*gauss(y-(r.orbit.y+15*r.sy),10*r.sy)*gauss(Math.abs(A*ref),34*r.sx);
    ref-=2.6*browZone*(1-.4*r.params.brow);
    // 2. Smooth forehead fullness (soft gentle dome above brow)
    const foreheadZone=frontFace*gauss(y-(r.orbit.y+38*r.sy),18*r.sy)*gauss(Math.abs(A*ref),42*r.sx);
    ref+=1.3*foreheadZone;
    // 3. Softly elevated, smooth feminine cheekbones (malar fullness, filling gaunt male cheek hollows)
    const malarZone=ss((B-.25)/.45)*gauss(y-(r.left.zygoma[1]+3*r.sy),17*r.sy)*gauss(Math.abs(A*ref)-36*r.sx,17*r.sx);
    const subMalarSmooth=ss((B-.15)/.45)*gauss(y-(r.left.zygoma[1]-20*r.sy),18*r.sy)*gauss(Math.abs(A*ref)-32*r.sx,18*r.sx);
    ref+=2.4*malarZone+1.2*subMalarSmooth;
    // 4. Delicate oval lower jawline taper & petite rounded chin (removes square male gonial/jowl fullness)
    const jawCornerZone=gauss(y-(r.left.gonion[1]+6*r.sy),22*r.sy)*gauss(Math.abs(A*ref)-48*r.sx,20*r.sx)*(B>-.45?1:0);
    const chinSideTaper=frontFace*gauss(y-(m.menton[1]+10*r.sy),16*r.sy)*gauss(Math.abs(A*ref)-24*r.sx,14*r.sx);
    const chinTipSoft=ss((B-.75)/.25)*gauss(y-(m.menton[1]+6*r.sy),11*r.sy)*gauss(Math.abs(A*ref),14*r.sx);
    ref-=3.6*jawCornerZone*(1-.35*r.params.jaw)+2.2*chinSideTaper-1.4*chinTipSoft;
    // 5. Refined slender nasal dorsum & softly rounded petite tip (removes broad male nasal bridge)
    const noseSideZone=ss((B-.72)/.25)*gauss(y-(m.noseTip[1]+12*r.sy),18*r.sy)*gauss(Math.abs(A*ref)-14*r.sx,8*r.sx);
    const noseTipRefine=ss((B-.88)/.12)*gauss(y-(m.noseTip[1]-1*r.sy),8*r.sy)*gauss(Math.abs(A*ref),9*r.sx);
    ref-=2.2*noseSideZone*(1-.3*r.params.nose)+1.1*noseTipRefine;
    // 6. Naturally fuller, harmonious upper & lower lips with gentle Cupid's bow & mentolabial curve
    const lipMidY=.5*(m.upperLip[1]+m.lowerLip[1]),mouthHalf=Math.abs(r.left.mouthCorner[0])*.95;
    const lipX=Math.abs(A*ref);
    const upperLipFill=ss((B-.82)/.18)*gauss(y-(m.upperLip[1]-1.2*r.sy),4.6*r.sy)*gauss(lipX,mouthHalf*.82)*(1+.18*Math.cos(Math.min(Math.PI,lipX/Math.max(4,mouthHalf*.35)*Math.PI)));
    const lowerLipFill=ss((B-.82)/.18)*gauss(y-(m.lowerLip[1]+1.5*r.sy),5.2*r.sy)*gauss(lipX,mouthHalf*.78);
    const mentoGroove=ss((B-.82)/.18)*gauss(y-(lipMidY-15*r.sy),5.5*r.sy)*gauss(lipX,mouthHalf*.72);
    ref+=2.8*upperLipFill+3.1*lowerLipFill-1.1*mentoGroove;
    // 7. Slender graceful neck taper below jawline
    if(y<m.menton[1]-12*r.sy){
     const neckT=ss((m.menton[1]-12*r.sy-y)/(36*r.sy));
     ref*=1-.09*neckT;
    }
   }
   // The subnasale is a separate soft landmark: use the actual
   // anatomically parameterized nose base subject to real plate
   // support, instead of letting the nose-tip contour fill the
   // philtrum. Its local target is a landmark prior, not a hard fit
   // to force through cartilage.
   const anterior=B>.8,midlineX=Math.abs(A*ref),subW=anterior?gauss(y-m.subnasale[1],4.3*r.sy)*gauss(midlineX,7*r.sx):0;
   if(subW>.01){const local=Math.max(outer+st+minSat,(m.subnasale[2]-cz)/B);ref=mix(ref,local,subW);}
   target.push(Math.max(last?.35:1,ref));support.push(outer);skin.push(st);sat.push(ft);
   // Cap local interior support smoothly on female face so sharp male-atlas/cranial points do not create facial bumps
   const smoothSupport=r.params.sexProfile==='female'?Math.min(outer,ref+1.2):outer;
   lower.push(Math.max(last?.35:1,smoothSupport+st+minSat));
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
 let v=cache.get(r);if(!v){v=solveHead(r,raw,bone,points());cache.set(r,v);}return v;
}
function monotone(a:number,b:number){return a*b<=0?0:2*a*b/(a+b);}
function cubic(a:number,b:number,da:number,db:number,t:number){
 return (2*t**3-3*t*t+1)*a+(t**3-2*t*t+t)*da+(-2*t**3+3*t*t)*b+(t**3-t*t)*db;
}
function smoothAngle(arr:number[],theta:number){
 const u=((theta%TAU+TAU)%TAU)*N/TAU,i=Math.floor(u),j=(i+1)%N,t=u-i,a=arr[i],b=arr[j],d=b-a;
 return cubic(a,b,monotone(a-arr[(i+N-1)%N],d),monotone(d,arr[(j+1)%N]-b),t);
}
function membraneCoordinates(ref:HeadSkinReference,x:number,y:number,z:number){
 const q=ref.rows;let lo=0,hi=q.length-1;while(hi-lo>1){const i=(lo+hi)>>1;if(q[i].y<y)lo=i;else hi=i;}
 const a=q[lo],b=q[hi],dy=Math.max(.01,b.y-a.y),t=clamp((y-a.y)/dy,0,1),p=q[Math.max(0,lo-1)],n=q[Math.min(q.length-1,hi+1)],d=(b.z-a.z)/dy,
  za=lo===0?d:monotone((a.z-p.z)/Math.max(.01,a.y-p.y),d),zb=hi===q.length-1?d:monotone(d,(n.z-b.z)/Math.max(.01,n.y-b.y)),
  cz=cubic(a.z,b.z,dy*za,dy*zb,t),u=Math.hypot(x,z-cz),theta=Math.atan2(z-cz,x);
 const radial=(key:'skin'|'fat'|'inner')=>{
  const A=smoothAngle(a[key],theta),B=smoothAngle(b[key],theta),d=(B-A)/dy,p=q[Math.max(0,lo-1)],n=q[Math.min(q.length-1,hi+1)],
   da=lo===0?d:monotone((A-smoothAngle(p[key],theta))/Math.max(.01,a.y-p.y),d),db=hi===q.length-1?d:monotone(d,(smoothAngle(n[key],theta)-B)/Math.max(.01,n.y-b.y));
  return cubic(A,B,dy*da,dy*db,t);
 };
 return {radial,u,cz,theta,axis:Math.max(q[0].y-y,y-q.at(-1)!.y)};
}
function exactGlobeRadialSupport(r:AnatomyRig,y:number,cz:number,theta:number,base:number){
 const o=r.orbit,c=r.profile.cranialScale,dy=y-o.y,R=o.radius+.85*c+(r.params.sexProfile==='male'?.85:.75)+mix(.68+.57,.74+.91,ss((dy+2)/4)),pad=4*c;
 if(Math.abs(dy)>=R+pad)return base;
 const rr=Math.max(0,R*R-dy*dy),section=Math.sqrt(rr),A=Math.cos(theta),B=Math.sin(theta),wy=ss((R+pad-Math.abs(dy))/pad);let out=base;
 for(const side of [-1,1]){
  const ox=side*o.separation/2,oz=o.z-cz,t=ox*A+oz*B,p=Math.abs(ox*B-oz*A);
  if(p>section+pad||t<=0)continue;
  const q=t+Math.sqrt(Math.max(0,rr-p*p)),w=wy*ss((section+pad-p)/pad);
  // All genuinely intersecting rays have exact full support. The
  // continuous local transition outside the spherical tangent avoids
  // a false crease or discontinuity in the brow/cheek membrane.
  out=Math.max(out,base+Math.max(0,q-base)*w);
 }
 return out;
}
export function headMembraneSkinField(ref:HeadSkinReference,x:number,y:number,z:number,r?:AnatomyRig){
 const q=membraneCoordinates(ref,x,y,z),base=q.radial('skin'),outer=r?exactGlobeRadialSupport(r,y,q.cz,q.theta,base):base;
 return Math.max(q.u-outer,q.axis);
}
export function headMembraneFields(ref:HeadSkinReference,x:number,y:number,z:number,r?:AnatomyRig){
 const {radial,u,axis,cz,theta}=membraneCoordinates(ref,x,y,z),o=radial('skin'),outer=r?exactGlobeRadialSupport(r,y,cz,theta,o):o,deep=radial('fat'),fascia=radial('inner');
 return {skin:Math.max(u-outer,axis),fat:Math.max(u-deep,fascia-u,axis),cutis:Math.max(u-outer,deep-u,axis)};
}
