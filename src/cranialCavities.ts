// Source-constrained orbital and piriform cavities. No reference mesh is warped.
// See docs/anatomy/CRANIAL_CAVITIES.md for metric definitions and limitations.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import {MAXILLARY_FITS} from './maxillaryFit.ts';

type OrbitCavity={
  centerX:number; centerY:number; a:number;b:number; shape:number;
  rimZ:number; rimDX:number; rimDY:number; rimQuadratic:number;
  apex:Vec3; canalEnd:Vec3; canalR0:number; canalR1:number;
  depth:number; exponent:number; area:number; volume:number; wall:number;
};
type NasalCavity={
  width:number; bottomY:number; topY:number; bottomZ:number; topZ:number;
  k:number; maxShape:number; posteriorZ:number;
};
export type CranialCavities={orbit:OrbitCavity; nasal:NasalCavity};
const cache = new WeakMap<AnatomyRig,CranialCavities>();
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));

/** Planar area divided by enclosing rectangle, numerically integrated. */
function superellipseAreaRatio(n:number){
  let area=0;
  const steps=512;
  for(let i=0;i<steps;i++){
    const u=(i+.5)/steps;
    area+=Math.pow(1-Math.pow(u,n),1/n)/steps;
  }
  return area;
}
function solveShape(ratio:number){
  let lo=1.5,hi=8;
  for(let i=0;i<36;i++){
    const mid=(lo+hi)/2;
    if(superellipseAreaRatio(mid)<ratio)lo=mid;else hi=mid;
  }
  return (lo+hi)/2;
}
const ORBIT_SHAPES=[solveShape(1180/(40.02*33.35)),solveShape(1110/(38*33.22))];

function rimPlane(o:Pick<OrbitCavity,'centerX'|'centerY'|'a'|'b'|'rimZ'|'rimDX'|'rimDY'|'rimQuadratic'>,x:number,y:number){
  const u=(x-o.centerX)/o.a,v=(y-o.centerY)/o.b;
  return o.rimZ+o.rimDX*u+o.rimDY*v+o.rimQuadratic*(u*u-v*v);
}
function pearShape(t:number,k:number){
  return t<=0||t>=1?0:Math.sqrt(4*t*(1-t))*Math.exp(-k*t);
}
function volumeFactor(p:number,q:number){
  // Integral of [q+(1-q)*(1-t)^p]^2 dt over t in [0,1].
  return q*q+2*q*(1-q)/(p+1)+(1-q)**2/(2*p+1);
}
function solveTaper(factor:number,q:number){
  let lo=.01,hi=20;
  for(let i=0;i<48;i++){
    const p=(lo+hi)/2;
    if(volumeFactor(p,q)>factor)lo=p;else hi=p;
  }
  return (lo+hi)/2;
}
export function cranialCavities(rig:AnatomyRig):CranialCavities{
  const old=cache.get(rig);if(old)return old;
  const male=rig.params.sexProfile==='male', idx=male?0:1;
  const o=rig.orbit, cornea=o.z+o.radius;
  // CT distances from corneal apex to medial/lateral/superior/inferior orbital rim.
  const [med,lat,sup,inf]=male?[5.8,18,5.3,11.6]:[5.8,17.9,6.3,12.4];
  const mz=cornea-med,lz=cornea-lat,sz=cornea-sup,iz=cornea-inf;
  const rim={centerX:o.separation/2,centerY:o.y,a:o.width/2,b:o.height/2,
    rimZ:(mz+lz+sz+iz)/4,rimDX:(lz-mz)/2,rimDY:(sz-iz)/2,rimQuadratic:(mz+lz-sz-iz)/4};
  // Medial canal wall to MSP, canal measured length/opening and independent
  // CT axis orientation. The circular canal is a width-constrained prior.
  const canalLength=male?9.81:9.38,canalR0=(male?3.17:2.97)/2,canalR1=(male?4.34:3.99)/2;
  const angle=34.34*Math.PI/180,incline=15*Math.PI/180;
  const delta:Vec3=[canalLength*Math.sin(angle)*Math.cos(incline),-canalLength*Math.sin(incline),
    canalLength*Math.cos(angle)*Math.cos(incline)];
  const medialWall=male?10.91:9.70;
  const apexX=medialWall+(canalR0+canalR1)/2+delta[0]/2;
  // Fit apex y,z to independently measured rim-to-optic-foramen straight
  // distances. The four correspondences represent different study cohorts;
  // never report them as observations on the Howells individuals.
  const rpoints:Vec3[]=[[rim.centerX-rim.a,rim.centerY,mz],[rim.centerX+rim.a,rim.centerY,lz],
    [rim.centerX,rim.centerY+rim.b,sz],[rim.centerX,rim.centerY-rim.b,iz]];
  const lengths=male?[40.40,46.15,46.49,45.24]:[38.39,43.58,43.29,42.8];
  let ay=o.y,az=rim.rimZ-38,best=Infinity;
  for(let y=o.y-12;y<=o.y+16;y+=.5)for(let z=rim.rimZ-48;z<=rim.rimZ-24;z+=.5){
    const error=rpoints.reduce((sum,p,i)=>sum+(Math.hypot(p[0]-apexX,p[1]-y,p[2]-z)-lengths[i])**2,0);
    if(error<best){best=error;ay=y;az=z;}
  }
  const apex:Vec3=[apexX,ay,az],canalEnd:Vec3=[apexX-delta[0],ay-delta[1],az-delta[2]];
  const depth=rimPlane(rim,apexX,ay)-az;
  const shape=ORBIT_SHAPES[idx],area=4*rim.a*rim.b*superellipseAreaRatio(shape);
  const referenceArea=male?1180:1110,referenceVolume=male?26020:23320;
  // Cross-sectional area drives volume across cranial morphs; depth is determined
  // by metric fit above. The exponent is an analytic geometric parameter.
  const volume=referenceVolume*area/referenceArea;
  const q=canalR0/Math.min(rim.a,rim.b);
  const exponent=solveTaper(volume/(area*depth),q);
  const orbit={...rim,apex,canalEnd,canalR0,canalR1,depth,shape,area,volume,exponent,wall:2.4};
  // Nasospinale from actual nasion–nasal aperture height; front/back sagittal
  // placement is a stated geometric prior. PA length is a separate CT measure.
  const n=rig.midline.nasion,p=rig.midline.prosthion;
  const bottomZ=p[2]+2,topZ=n[2]+1;
  const bottomY=n[1]-Math.sqrt(Math.max(0,rig.cranial.NLH**2-(bottomZ-n[2])**2));
  const fullLength=(male?36.35:32.54)*rig.cranial.NLH/(male?51.39121629903449:48.23135457164474);
  const topY=bottomY+Math.sqrt(Math.max(1,fullLength**2-(topZ-bottomZ)**2));
  // Relative upper/lower width at symmetric heights from Korean dry skulls.
  const k=-2*Math.log((male?16.8:17)/(male?25.7:25.4));
  // derivative of log(pearShape)=0 gives this interior maximum.
  const tPeak=k>0?(k+1-Math.sqrt(k*k+1))/(2*k):.5;
  const nasal={width:rig.cranial.NLB,bottomY,topY,bottomZ,topZ,k,maxShape:pearShape(tPeak,k),
    posteriorZ:rig.midline.basion[2]+18};
  const result={orbit,nasal};cache.set(rig,result);return result;
}
function canalField(x:number,y:number,z:number,o:OrbitCavity,expand:number){
  const a=o.apex,b=o.canalEnd;
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz);
  const u=(x-a[0])*dx/l+(y-a[1])*dy/l+(z-a[2])*dz/l;
  const t=clamp(u/l,0,1),r=o.canalR0+(o.canalR1-o.canalR0)*t+expand;
  // A small Boolean throat overlap prevents two exactly tangent voids
  // from becoming a sealed 2 mm raster seam. Source center-to-center
  // canal length and widths remain unchanged.
  return Math.max(Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t,z-a[2]-dz*t)-r,-u-expand-1.2,u-l-expand-1.2);
}
function orbitField(x:number,y:number,z:number,o:OrbitCavity,expand:number,open:boolean){
  const t=(rimPlane(o,x,y)-z)/o.depth, tc=clamp(t,0,1);
  const q=o.canalR0/Math.min(o.a,o.b);
  const scale=q+(1-q)*Math.pow(1-tc,o.exponent);
  const cx=o.centerX+(o.apex[0]-o.centerX)*tc,cy=o.centerY+(o.apex[1]-o.centerY)*tc;
  const a=o.a*scale+expand,b=o.b*scale+expand;
  const radial=(Math.pow(Math.pow(Math.abs(x-cx)/a,o.shape)+Math.pow(Math.abs(y-cy)/b,o.shape),1/o.shape)-1)*Math.min(a,b);
  return Math.max(radial,(t-1)*o.depth-expand,open?-1e4:-t*o.depth-expand);
}
export function nasalHalfWidth(n:NasalCavity,y:number){
  return n.width/2*pearShape((y-n.bottomY)/(n.topY-n.bottomY),n.k)/n.maxShape;
}
function nasalField(x:number,y:number,z:number,n:NasalCavity){
  const h=n.topY-n.bottomY;
  const t=clamp((y-n.bottomY)/h,0,1);
  const rimZ=n.bottomZ+(n.topZ-n.bottomZ)*t;
  // Keep nasal floor and roof; depth is a prior bounded before basion.
  const side=Math.abs(x)-nasalHalfWidth(n,y);
  const section=Math.max(side,n.bottomY-y,y-n.topY);
  // Septum is recessed by 8 mm behind the bony aperture, not a front cover.
  const septum=Math.max(Math.abs(x)-1.2,z-(rimZ-8),n.posteriorZ-z);
  return Math.max(section,n.posteriorZ-z,-septum);
}
/** Add actual orbital wall support then subtract cavities. The old soft-tissue
 * envelope remains independent; bone support never fills the aperture. */
export function applyCranialCavities(bone:number,x:number,y:number,z:number,rig:AnatomyRig){
  const {orbit:o,nasal:n}=cranialCavities(rig),ax=Math.abs(x);
  // Bounds avoid superellipse/optical calculations for unrelated voxels.
  if(ax<o.centerX+o.a+o.wall+8&&y>o.centerY-o.b-12&&y<o.centerY+o.b+12&&z>o.canalEnd[2]-6){
    const outer=orbitField(ax,y,z,o,o.wall,false),cavity=orbitField(ax,y,z,o,0,true);
    const canal=canalField(ax,y,z,o,0),canalSupport=canalField(ax,y,z,o,o.wall);
    bone=Math.max(Math.min(bone,outer,canalSupport),-Math.min(cavity,canal));
  }
  if(ax<n.width/2+1&&y>=n.bottomY-1&&y<=n.topY+1&&z>=n.posteriorZ-1)bone=Math.max(bone,-nasalField(x,y,z,n));
  return bone;
}
export function orbitalRimPoints(o:OrbitCavity):Vec3[]{
  return [[o.centerX-o.a,o.centerY,rimPlane(o,o.centerX-o.a,o.centerY)],
    [o.centerX+o.a,o.centerY,rimPlane(o,o.centerX+o.a,o.centerY)],
    [o.centerX,o.centerY+o.b,rimPlane(o,o.centerX,o.centerY+o.b)],
    [o.centerX,o.centerY-o.b,rimPlane(o,o.centerX,o.centerY-o.b)]];
}

/** Primitive maxillary alveolar arch and hard palate. The outer width at
 * second molars is Howells MAB, the inner palate uses independent data.
 * The palate's slope/vertical placement, gingival height and arch curvature
 * remain explicitly geometric priors rather than measurements. */
export function maxillaryAlveolarField(x:number,y:number,z:number,rig:AnatomyRig){
  const p=rig.midline.prosthion,male=rig.params.sexProfile==='male';
  const width=maxillaryTargets(rig).MAB,inner=(male?31.36:29.78)*width/(male?65.3:61.47);
  const length=(male?38.84:37.22)*rig.cranial.BPL/(male?99.61604762464849:95.66591587612226);
  const front=p[2],back=front-length-5;
  // Parabolic arc through anterior prosthion to second-molar breadth.
  const t=clamp((front-z)/(front-back),0,1),outerHalf=width/2*Math.sqrt(t);
  const innerT=clamp((front-5-z)/(front-5-back),0,1);
  const innerHalf=inner/2*Math.sqrt(innerT);
  // A small posterior rise preserves the independently registered
  // maxillary prosthion while avoiding a flat artificial occlusal plane.
  // Its 2.2 mm rise is a prior; teeth and true occlusion are not modeled.
  const floor=p[1]+2.2*t*t;
  const outer=Math.max(Math.abs(x)-outerHalf,z-front,back-z,floor-y,y-(p[1]+15));
  // Below the palatal roof, the oral chamber is hollow and alveolar
  // process stays on each lateral / anterior edge of the arch.
  const oral=Math.max(Math.abs(x)-innerHalf,z-(front-5),back-2-z,y-(p[1]+8));
  return {solid:Math.max(outer,-oral),oral,outer,front,back,width,inner,length};
}

export function applyMaxillaryAlveolar(bone:number,x:number,y:number,z:number,rig:AnatomyRig){
  const p=rig.midline.prosthion;
  if(y>p[1]+16||z<p[2]-60||y<p[1]-10)return bone;
  const a=maxillaryAlveolarField(x,y,z,rig);
  if(z>=p[2]-60)bone=Math.max(bone,p[1]-y);
  // At the lower maxilla, restrict the old rounded facial support to the
  // data-driven arc, leave the upper maxillary buttress connected.
  if(z>=a.back-3){
    const at=clamp((y-(p[1]+11))/5,0,1);
    bone=Math.max(bone,a.outer-at*30);
    bone=Math.max(bone,-a.oral);
  }
  return Math.min(bone,a.solid);
}

const maxillaryCache=new WeakMap<AnatomyRig,{MAB:number;ZMB:number}>();
export function maxillaryTargets(rig:AnatomyRig){
  const old=maxillaryCache.get(rig);if(old)return old;
  const k=rig.params.sexProfile==='male'?0:1,axes=[rig.cranial.XCB,rig.cranial.BBH,rig.cranial.GOL];
  const fit=(name:keyof typeof MAXILLARY_FITS)=>{
    const [,mean,center,weights]=MAXILLARY_FITS[name];
    return mean[k]+weights.reduce<number>((v,w,i)=>v+w*(axes[i]-center[k][i]),0);
  };
  const result={MAB:fit('MAB'),ZMB:fit('ZMB')};maxillaryCache.set(rig,result);return result;
}

export function mandibularCondyleRadii(rig:AnatomyRig):Vec3{
  // 800 person CBCT cohort; bilateral average ML/AP. Vertical radius
  // is the inherited condylion offset, not a measured CT height.
  const male=rig.params.sexProfile==='male';
  return [(male?17.175:17.035)/2,7.5*rig.profile.cranialScale*(1-.14*rig.profile.gonialSoftness),(male?8.88:8.85)/2];
}
function ellipse(x:number,y:number,z:number,rx:number,ry:number,rz:number){
  return (Math.hypot(x/rx,y/ry,z/rz)-1)*Math.min(rx,ry,rz);
}
export function mandibularCondyleField(x:number,y:number,z:number,rig:AnatomyRig,l:Vec3){
  const [rx,ry,rz]=mandibularCondyleRadii(rig),dy=y-l[1],dz=z-l[2];
  const c=Math.cos(rig.jawAngleRad),s=Math.sin(rig.jawAngleRad);
  return ellipse(x-l[0],dy*c+dz*s,-dy*s+dz*c,rx,ry,rz);
}
export function temporalFossaField(bone:number,x:number,y:number,z:number,rig:AnatomyRig){
  const [rx,ry,rz]=mandibularCondyleRadii(rig);
  const c=rig.left.condyle,dx=Math.abs(x)-Math.abs(c[0]),dy=y-c[1],dz=z-c[2];
  if(Math.abs(dx)>rx+9||Math.abs(dy)>ry+13||Math.abs(dz)>rz+10)return bone;
  const male=rig.params.sexProfile==='male';
  // 24 optimal joints MRI-disc verified: A/S/P 1.3/2.5/2.1 mm.
  // Coronal central/lateral/medial spaces approximately 2.6/1.8/2.3 mm.
  const ml=dx>0?1.8:(male?2.3:2.4),ap=dz>0?1.3:2.1;
  const fossa=ellipse(dx,dy,dz,rx+ml,ry+2.5,rz+ap);
  // Open inferior shell: support for articular eminence and roof,
  // not a sphere encasing the moving lower jaw.
  const support=Math.max(ellipse(dx,dy-5,dz,rx+ml+3,ry+5.5,rz+ap+3),-dy-1);
  return Math.max(Math.min(bone,support),-fossa);
}
