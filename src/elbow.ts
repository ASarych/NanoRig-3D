// Source-conditioned distal humerus and proximal radius geometry.
// Humeral local X is lateral, Y proximal, Z anterior.
import type {SexProfile,Vec3} from './anatomy.ts';
import {openPatch,type Patch} from './epiphysealPatch.ts';

export interface ElbowTargets {
  epicondyleWidth:number;articularWidth:number;capWidth:number;capHeight:number;capDepth:number;
  trochWidth:number;trochMedialHeight:number;trochGrooveHeight:number;trochLateralHeight:number;trochDepth:number;
  ridgeDistance:number;distalOffset:number;bendAngle:number;bendLength:number;anteriorOffset:number;
  radialMajor:number;radialMinor:number;radialDishMajor:number;radialDishMinor:number;
  radialHeight:number;radialDishDepth:number;radialNeck:number;radialNeckLength:number;radialGap:number;
  olecranonFossa:[number,number,number];coronoidFossa:[number,number,number];radialFossa:[number,number,number];
}
export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(t:number)=>t*t*(3-2*t);

/** Direct sex means from Yang et al. 2024 (80 CT), Group-transfer
 * ratios using Goldman HEB / same-sex neutral HEB, not a fitted
 * cross-cohort within-person slope. Leclerc 50 CT native radial head
 * diameter uses a genuine forward OLS estimated from reported moments. */
export function elbowTargets(sex:SexProfile,heb:number,referenceHEB:number):ElbowTargets {
  const male=sex==='male',k=heb/referenceHEB;
  const capWidth=(male?18.64:16.25)*k,capHeight=(male?22.25:19.62)*k,capDepth=(male?11.45:10.04)*k;
  const articularWidth=(male?47.10:40.88)*k,trochWidth=articularWidth-capWidth;
  const trochMedialHeight=(male?25.23:22.12)*k,trochGrooveHeight=(male?17.57:15.43)*k,trochLateralHeight=(male?19.72:17.60)*k;
  const trochDepth=(male?17.22:15.08)*k; // projected depth; distinct from vertical diameter
  const ridgeDistance=capWidth+(23.0-18.4)*k; // transferred group landmark separation
  const radialMajor=24.7+.90*2.3/2.1*(ridgeDistance-23.0);
  const radialMinor=23.5+.90*2.3/2.1*(ridgeDistance-23.0);
  const distalOffset=Math.max(capHeight,trochMedialHeight)/2,bendAngle=9.3,bendLength=70.1;
  const neckScale=radialMajor/(male?24.24:20.18);
  return {epicondyleWidth:heb,articularWidth,capWidth,capHeight,capDepth,
    trochWidth,trochMedialHeight,trochGrooveHeight,trochLateralHeight,trochDepth,ridgeDistance,distalOffset,
    bendAngle,bendLength,anteriorOffset:Math.tan(bendAngle*Math.PI/180)*(bendLength-distalOffset),
    radialMajor,radialMinor,radialDishMajor:18.2*radialMajor/24.7,radialDishMinor:16.8*radialMinor/23.5,
    radialHeight:10.14*radialMajor/23.36,radialDishDepth:1.92*radialMajor/23.36,
    radialNeck:(male?13.90:11.515)*neckScale,radialNeckLength:11.44*neckScale,
    olecranonFossa:[22.32*heb/56.66,16.98*heb/56.66,6.73*heb/56.66],
    coronoidFossa:[13.07*heb/58.38,9.56*heb/58.38,4.48*heb/58.38],
    radialFossa:[9.32*k,7.34*k,2.06*k],
    radialGap:2.8}; // neutral bony spacing prior, not a measured RC mean
}
export function elbowCenters(t:ElbowTargets){
  const lo=-t.articularWidth/2,split=lo+t.trochWidth;
  return {medial:lo+2.5,groove:lo+t.trochWidth*.52,lateral:t.articularWidth/2-t.ridgeDistance,
    capitellum:[split+t.capWidth/2,0,t.anteriorOffset] as Vec3};
}
const smoothMin=(a:number,b:number,k:number)=>{const t=Math.max(0,k-Math.abs(a-b));return Math.min(a,b)-t*t/(4*k);};
const ell=(x:number,y:number,z:number,rx:number,ry:number,rz:number)=>(Math.hypot(x/rx,y/ry,z/rz)-1)*Math.min(rx,ry,rz);
export function distalHumerusField(t:ElbowTargets,cutY:number,cutDims:[number,number],fossaWitness?:{name:string;rim:Vec3;floor:Vec3}[]){
  const centers=elbowCenters(t),lo=-t.articularWidth/2,hi=lo+t.trochWidth,cap=centers.capitellum;
  const stations=[lo,centers.medial,centers.groove,centers.lateral,hi];
  const heights=[t.trochMedialHeight*.82,t.trochMedialHeight,t.trochGrooveHeight,t.trochLateralHeight,t.trochLateralHeight*.84];
  const depths=[t.trochDepth*.85,t.trochDepth,t.trochDepth*.85,t.trochDepth,t.trochDepth*.85];
  const base=(x:number,y:number,z:number)=>{
    let j=1;while(j<stations.length-1&&x>stations[j])j++;
    const w=smooth(clamp((x-stations[j-1])/(stations[j]-stations[j-1]),0,1));
    const h=lerp(heights[j-1],heights[j],w)/2,d=lerp(depths[j-1],depths[j],w)/2;
    // Spool profile: medial/lateral ridges and central groove; a true
    // transverse articular surface, not a distal shaft cap.
    const troch=Math.max((Math.hypot(y/h,(z-cap[2])/d)-1)*Math.min(h,d),lo-x,x-hi);
    const capField=ell(x-cap[0],y,z-cap[2],t.capWidth/2,t.capHeight/2,t.capDepth);
    let f=smoothMin(troch,capField,2);
    const r=(t.epicondyleWidth-t.articularWidth)/2+4;
    // Epicondyles are nonarticular. Independent overall HEB remains exact.
    const med=ell(x+(t.epicondyleWidth/2-r),y-8,z-cap[2]*.6,r,t.trochMedialHeight*.48,t.capDepth*.72);
    const lat=ell(x-(t.epicondyleWidth/2-r),y-7,z-cap[2]*.6,r,t.capHeight*.42,t.capDepth*.62);
    f=smoothMin(smoothMin(f,med,2),lat,2);
    const p=smooth(clamp(y/cutY,0,1)),rx=lerp(t.articularWidth*.39,cutDims[0]/2,p),rz=lerp(t.capDepth*.72,cutDims[1]/2,p);
    const sh=(Math.hypot(x/rx,(z-cap[2]*(1-p))/rz)-1)*Math.min(rx,rz);
    f=smoothMin(f,Math.max(sh,-y),3);
    if(y>cutY-3)f=lerp(f,sh,clamp((y-cutY+3)/3,0,1));
    return Math.max(f,-y-t.distalOffset,Math.abs(x)-t.epicondyleWidth/2);
  };
  // Independently measured depressions. Determine original exterior AP
  // surface on the source-conditioned epiphysis, then cut actual local
  // concavity, retaining the opposite cortical wall.
  const fossa=(name:string,x:number,y:number,d:[number,number,number],sign:number)=>{
    const [w,h,depth]=d;let lo=cap[2],hi=cap[2]+sign*60;
    // For lateral radial centre the shaft may be narrower than the cap;
    // find nearest existing exterior at this superior location.
    if(base(x,y,lo)>0){
      for(let z=0;z<40;z+=.25){const q=cap[2]-sign*z;if(base(x,y,q)<0){lo=q;break;}}
    }
    if(base(x,y,lo)>0)return undefined;
    for(let i=0;i<32;i++){const mid=(lo+hi)/2;if(base(x,y,mid)<0)lo=mid;else hi=mid;}
    const surface=(lo+hi)/2,rz=depth*1.25,cz=surface+sign*depth*.25;
    fossaWitness?.push({name,rim:[x,y,surface],floor:[x,y,surface-sign*depth]});
    return (px:number,py:number,pz:number)=>-ell(px-x,py-y,pz-cz,w/(2*Math.sqrt(.96)),h/(2*Math.sqrt(.96)),rz);
  };
  const posterior=fossa('olecranon',centers.groove,18,t.olecranonFossa,-1),anterior=fossa('coronoid',centers.groove,15,t.coronoidFossa,1),
    radial=fossa('radial',cap[0]*.85,15,t.radialFossa,1);
  return (x:number,y:number,z:number)=>Math.max(base(x,y,z),posterior?.(x,y,z)??-Infinity,anterior?.(x,y,z)??-Infinity,radial?.(x,y,z)??-Infinity);
}
const cache=new Map<string,Patch>();
export function distalHumerusPatch(t:ElbowTargets,cutY:number,cutDims:[number,number],step=1.6):Patch {
  const key=JSON.stringify([t,cutY,cutDims,step]),c=cache.get(key);
  if(c){cache.delete(key);cache.set(key,c);return c;}
  const field=distalHumerusField(t,cutY,cutDims),xmin=Math.floor((-t.epicondyleWidth/2-4)/step)*step,
    zmin=Math.floor((-t.capDepth-5)/step)*step,ny=Math.ceil((cutY+t.distalOffset+4)/step)+1,
    nx=Math.ceil((t.epicondyleWidth/2+4-xmin)/step)+1,nz=Math.ceil((t.anteriorOffset+t.capDepth+5-zmin)/step)+1;
  const {positions:p,indices,boundary}=openPatch(field,[xmin,cutY-(ny-1)*step,zmin],[nx,ny,nz],step);
  for(const v of boundary){
    const a=Math.atan2(p[v*3+2]/cutDims[1],p[v*3]/cutDims[0]);
    p[v*3]=cutDims[0]/2*Math.cos(a);p[v*3+1]=cutY;p[v*3+2]=cutDims[1]/2*Math.sin(a);
  }
  // Anchor only the physical extrema, within one grid sampling cell.
  const centers=elbowCenters(t);
  for(const target of [[centers.medial,-t.distalOffset,t.anteriorOffset],[-t.epicondyleWidth/2,8,t.anteriorOffset*.6],[t.epicondyleWidth/2,7,t.anteriorOffset*.6]]){
    let best=-1,err=Infinity;for(let i=0;i<p.length;i+=3){const d=Math.hypot(p[i]-target[0],p[i+1]-target[1],p[i+2]-target[2]);if(d<err){err=d;best=i;}}
    if(err>step*2)throw new Error('Missing humeral landmark '+err);
    p.splice(best,3,...target);
  }
  const result={positions:new Float32Array(p),indices:new Uint32Array(indices),boundary};
  cache.set(key,result);if(cache.size>8)cache.delete(cache.keys().next().value!);
  return result;
}

type Transform={offset:Vec3;axes:[Vec3,Vec3,Vec3]};
export interface UlnaElbowSpec {
  t:ElbowTargets;length:number;hTransform:Transform;rTransform:Transform;
  groove:Vec3;hCut:number;hDims:[number,number];cutX:number;
}
const apply=(t:Transform,x:number,y:number,z:number):Vec3=>t.offset.map((v,i)=>v+t.axes[0][i]*x+t.axes[1][i]*y+t.axes[2][i]*z) as Vec3;
export function ulnaElbowTargets(L:number){
  const k=L/251.02;
  return {notchDepth:11.57*k,notchLength:(251.02-223.49)*k,radialNotchWidth:18.5*k,radialNotchHeight:12.09*k,
    olecranonThickness:17.8*k,coronoidHeight:15*k,coronoidAP:35.1*k,notchAngle:25.5,radialNotchROC:15,radialNotchDepth:2.2,medialGap:2.8,lateralGap:3.6};
}
export function proximalUlnaField(s:UlnaElbowSpec,cutY:number,dims:[number,number]){
  const t=s.t,g=s.groove,u=ulnaElbowTargets(s.length),h=distalHumerusField(t,s.hCut,s.hDims);
  const notchWidth=t.trochWidth*.85;
  const olecranonZ=g[2]-u.notchDepth,olecranonY=u.olecranonThickness*.44;
  return (x:number,y:number,z:number)=>{
    const olec=ell(x-g[0],y-olecranonY,z-olecranonZ,notchWidth*.43,olecranonY,u.olecranonThickness/2);
    const coroY=g[1]+u.notchLength*.60,coro=ell(x-g[0],y-coroY,z-g[2]+u.coronoidAP*.06,
      notchWidth*.53,u.coronoidHeight*.88,u.coronoidAP/2);
    // The independent distal ulnar-variance registration can move the
    // olecranon tip proximally. Generate its continuous posterior cortex
    // around the trochlear notch rather than detaching the olecranon.
    // Wall placement/section ratios are local shape priors; the actual
    // humeral and radial cavities are still subtracted below.
    const wallY=(olecranonY+coroY)/2;
    const wall=ell(x-g[0],y-wallY,z-(olecranonZ-u.olecranonThickness*.20),
      notchWidth*.40,(coroY-olecranonY)/2+3,u.olecranonThickness*.30);
    let f=smoothMin(smoothMin(olec,coro,3),wall,2);
    const p=smooth(clamp((y-coroY)/(cutY-coroY),0,1)),rx=lerp(notchWidth*.45,dims[0]/2,p),rz=lerp(u.coronoidAP*.30,dims[1]/2,p);
    const sh=(Math.hypot((x-lerp(g[0],s.cutX,p))/rx,(z-lerp(g[2]-4,0,p))/rz)-1)*Math.min(rx,rz);
    f=smoothMin(f,Math.max(sh,coroY-y),3);
    const q=apply(s.hTransform,x,y,z);
    // Subtract the independently measured humeral surface with a required
    // bony clearance, rather than superimposing the original generic cap.
    // The field is not exact Euclidean distance; actual triangle clearance
    // is measured separately on the finished surfaces.
    const gap=lerp(u.medialGap,u.lateralGap,clamp((q[0]+t.articularWidth/2)/t.trochWidth,0,1));
    f=Math.max(f,-h(...q)+gap);
    const a=apply(s.rTransform,x,y,z),R=Math.max(u.radialNotchROC,t.radialMajor/2+1.6);
    const H=Math.max(u.radialNotchHeight,t.radialHeight),end=(H+t.radialHeight)/2,start=(t.radialHeight-H)/2;
    const rf=Math.max(Math.hypot(a[0],a[2])-R,start-a[1],a[1]-end);
    // Lesser sigmoid notch: direct CT curvature radius 15 mm and radial
    // head registration, with a separate safety margin for large heads.
    f=Math.max(f,-rf);
    if(y>cutY-3)f=lerp(f,sh,clamp((y-cutY+3)/3,0,1));
    return Math.max(f,-y);
  };
}
const ulnaCache=new Map<string,Patch>();
export function proximalUlnaPatch(s:UlnaElbowSpec,cutY:number,dims:[number,number],step=1.5):Patch{
  // Translation-invariant rest geometry; rounding removes insignificant
  // floating-point global-position differences only (0.00001 mm).
  const key=JSON.stringify([s,cutY,dims,step],(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v),old=ulnaCache.get(key);
  if(old){ulnaCache.delete(key);ulnaCache.set(key,old);return old;}
  const field=proximalUlnaField(s,cutY,dims),g=s.groove,u=ulnaElbowTargets(s.length),xmin=Math.floor((g[0]-s.t.trochWidth*.65-5)/step)*step,
    zmin=Math.floor((g[2]-u.notchDepth-u.olecranonThickness/2-5)/step)*step,
    ny=Math.ceil((cutY+4)/step)+1,nx=Math.ceil((g[0]+s.t.trochWidth*.65+5-xmin)/step)+1,nz=Math.ceil((g[2]+u.coronoidAP/2+5-zmin)/step)+1;
  const {positions:p,indices,boundary}=openPatch(field,[xmin,cutY-(ny-1)*step,zmin],[nx,ny,nz],step);
  for(const v of boundary){
    const a=Math.atan2(p[3*v+2]/dims[1],(p[3*v]-s.cutX)/dims[0]);
    p[3*v]=s.cutX+dims[0]/2*Math.cos(a);p[3*v+1]=cutY;p[3*v+2]=dims[1]/2*Math.sin(a);
  }
  // Olecranon tip is the osteometric axial extreme, not an arbitrary
  // disconnected pole. Choose actual surviving surface closest to Y=0.
  let v=0;for(let i=3;i<p.length;i+=3)if(p[i+1]<p[v+1])v=i;
  if(p[v+1]>step*1.5)throw new Error('Olecranon tip not formed '+p[v+1]);
  p[v+1]=0;
  const result={positions:new Float32Array(p),indices:new Uint32Array(indices),boundary};
  ulnaCache.set(key,result);if(ulnaCache.size>8)ulnaCache.delete(ulnaCache.keys().next().value!);
  return result;
}
