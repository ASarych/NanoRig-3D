// Source-conditioned distal radius/ulna. Canonical X radial, Y proximal, Z palmar.
import type {SexProfile,Vec3} from './anatomy.ts';
import {openPatch,type Patch} from './epiphysealPatch.ts';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const sat=(x:number)=>clamp(x,0,1);
const smooth=(x:number)=>{const t=sat(x);return t*t*(3-2*t)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const rad=(a:number)=>a*Math.PI/180;
const ell=(x:number,y:number,z:number,a:number,b:number,c:number)=>(Math.hypot(x/a,y/b,z/c)-1)*Math.min(a,b,c);
const smin=(a:number,b:number,k:number)=>Math.min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k);
export const WRIST_GAPS={drUJ:.905,scaphoid:1.37,lunate:1.48};
export function distalRadiusBreadth(sex:SexProfile,L:number,cohort:'dry'|'radiographic'='dry'){
 // Baumbach 2012 Table 2/3 sex-adjusted common length-on-width slope,
 // group SDs and n. Reconstruct covariance, do NOT invert regression.
 const dry=cohort==='dry',nM=dry?59:49,nF=dry?76:51;
 const lM=dry?245.7:260.4,lF=dry?220.4:233.2,wM=dry?36.28:33.44,wF=dry?32.11:28.73;
 const slM=dry?12.6:15.3,slF=dry?10.4:13.3,swM=dry?3.56:2.03,swF=dry?2.25:2.04;
 const sLL=(nM-1)*slM**2+(nF-1)*slF**2,sWW=(nM-1)*swM**2+(nF-1)*swF**2;
 const beta=(dry?1.3404:3.4172)*sWW/sLL;
 const male=sex==='male';
 return (male?wM:wF)+beta*(L-(male?lM:lF));
}
export function wristTargets(sex:SexProfile,L:number,neutralL:number,stature:number){
 const male=sex==='male',k=L/neutralL;
 const grossWidth=distalRadiusBreadth(sex,L),altWidth=distalRadiusBreadth(sex,L,'radiographic');
 const artWidth=male?27.8+.33*2.3/7.5*(stature/10-167.4):24.2+.47*1.7/5.7*(stature/10-155.7);
 const apChord=male?14.5:12.9,radialInclination=male?24.2:25.7,palmarTilt=male?10.9:13.2;
 // Three source chord/angle constraints; axis intersection location within
 // chord and styloid z are explicitly local pose/outline priors.
 const xS=artWidth*.44,xN=xS-artWidth,zS=apChord*.12,zV=apChord/2,zD=-apChord/2;
 const b=-Math.tan(rad(palmarTilt)),a=(artWidth*Math.tan(rad(radialInclination))-b*(zV-zS))/(xN-xS);
 const plane=(x:number,z:number)=>a*x+b*z;
 const styloid:Vec3=[xS,plane(xS,zS),zS],volar:Vec3=[xN,plane(xN,zV),zV],dorsal:Vec3=[xN,plane(xN,zD),zD];
 const radiusOffset=-styloid[1],listerY=14-radiusOffset;
 const cut=(male?[[33,23.8],[31.2,21.6],[28.6,18.6]]:[[29,21],[28.2,19.5],[26.3,17.2]]).map(([w,d])=>[w*k,d*k] as [number,number]);
 const scaphAP=(male?13.92:11.65)*k,lunateAP=(male?17.48:14.65)*k;
 const scaphX=xS-artWidth*.27,lunateX=xN+artWidth*.25;
 const notchRadius=male?17.51:18.91,notchAP=(12.93+12.84)/2,notchHeight=(7.76+7.74)/2;
 const notchDepth=notchRadius-Math.sqrt(notchRadius**2-(notchAP/2)**2);
 const ulnaML=(18.82+18.81)/2,ulnaAP=16.44,seatHeight=(5.9+6.9)/2,styloidLength=(4.46+4.41+4.55+4.66)/4;
 const ulnaOffset=seatHeight/2+styloidLength,headX=-2.5/Math.sqrt(2),headZ=2.5/Math.sqrt(2);
 return {grossWidth,altWidth,artWidth,apChord,radialInclination,palmarTilt,a,b,styloid,volar,dorsal,radiusOffset,
   listerY,listerHeight:3.3,listerWidth:5.4,listerLength:12.6,eplDepth:2.8,cut,
   scaphAP,lunateAP,scaphX,lunateX,scaphRadius:10/.7,lunateRadius:10/.8,
   notchRadius,notchAP,notchHeight,notchDepth,ulnaML,ulnaAP,seatHeight,styloidLength,ulnaOffset,headX,headZ,
   uvReference:male?-1.9:-1.1};
}
export type WristTargets=ReturnType<typeof wristTargets>;
export type WristTransform={offset:Vec3;axes:[Vec3,Vec3,Vec3]};
export interface WristSpec{t:WristTargets;radiusTransform?:WristTransform;radiusCut?:number;radiusDims?:[number,number];}
export const transformWrist=(tf:WristTransform,x:number,y:number,z:number):Vec3=>tf.offset.map((v,i)=>v+x*tf.axes[0][i]+y*tf.axes[1][i]+z*tf.axes[2][i]) as Vec3;
export function radiusArticularY(t:WristTargets,x:number,z:number){
 const bowl=(cx:number,ml:number,ap:number,R:number)=>{
  const rr=((x-cx)/ml)**2+(z/ap)**2;
  if(rr>=1)return 0;
  // Local spherical curvature matched at the pole; independent AP/ML
  // rim aperture with a zero-depth transition at its elliptical edge.
  const d2=(x-cx)**2+z*z,depth=R-Math.sqrt(Math.max(0,R*R-ap*ap));
  return Math.max(0,depth*(1-rr*rr)-d2/(2*R)*(1-rr));
 };
 const s=bowl(t.scaphX,t.artWidth*.26,t.scaphAP/2,t.scaphRadius),l=bowl(t.lunateX,t.artWidth*.245,t.lunateAP/2,t.lunateRadius);
 return Math.max(-t.radiusOffset,t.a*x+t.b*z+Math.max(0,s,l));
}
export function radiusSection(t:WristTargets,y:number,cutY:number,dims:[number,number]){
 const stations=[{y:-t.radiusOffset,d:[t.grossWidth,t.cut[0][1]]},{y:t.listerY,d:t.cut[0]},
  {y:t.listerY+3.5,d:t.cut[1]},{y:t.listerY+7,d:t.cut[2]},{y:cutY,d:dims}];
 let i=stations.findIndex(s=>s.y>=y);
 if(i<=0)return [...stations[i<0?stations.length-1:0].d] as [number,number];
 const a=stations[i-1],b=stations[i],w=smooth((y-a.y)/(b.y-a.y));
 return [mix(a.d[0],b.d[0],w),mix(a.d[1],b.d[1],w)] as [number,number];
}
export function distalRadiusField(t:WristTargets,cutY:number,dims:[number,number]){
 const xN=t.volar[0],xS=t.styloid[0],ncy=(t.volar[1]+t.dorsal[1])/2+t.notchHeight*.45;
 const notCenter=xN-t.notchRadius+t.notchDepth;
 const listerX=-.04*t.cut[0][0];
 return (x:number,y:number,z:number)=>{
  const [w,d]=radiusSection(t,y,cutY,dims),rx=w/2;
  const q=smooth((y-(t.listerY+7))/(cutY-(t.listerY+7)));
  const ridge=(x-listerX)/t.listerWidth;
  const dorsalLoss=t.listerHeight*smooth(1-Math.abs(y-t.listerY)/(t.listerLength*.7))*Math.exp(-((ridge/3)**2))*(1-Math.exp(-((ridge/.5)**2)));
  const rz=(d-dorsalLoss)/2,zc=dorsalLoss/2;
  const p=Math.abs(x/rx),shape=mix(x<0?5.5:2.7,2,q);
  const section=(Math.sqrt(Math.pow(p,shape)+((z-zc)/rz)**2)-1)*Math.min(rx,rz);
  let distal=radiusArticularY(t,x,z);
  // Past the radial tip, the cortical wall converges rather than creating
  // another lower axial plane; the styloid is a real local endpoint.
  distal=Math.max(distal,-t.radiusOffset+Math.max(0,x-xS)*1.3);
  let f=Math.max(section,distal-y);
  // EPL channel opens through the dorsal cortex at every depth; do not
  // subtract an enclosed ellipsoid or build an artificial tunnel.
  const gr=Math.hypot((x-(listerX-t.listerWidth*.8))/(t.listerWidth*.5),(y-t.listerY)/(t.listerLength*.55));
  const floor=-d/2+dorsalLoss+t.eplDepth*Math.sqrt(Math.max(0,1-gr*gr));
  const groove=-Math.max((gr-1)*t.listerWidth*.5,z-floor);
  f=Math.max(f,groove);
  // The sigmoid notch is an actual cylindrical concave excision. Its
  // AP chord, height and curvature give depth, not a symmetric ulna cap.
  const notch=Math.max(Math.hypot(x-notCenter,z)-t.notchRadius,Math.abs(y-ncy)-t.notchHeight/2,Math.abs(z)-t.notchAP/2);
  f=Math.max(f,-notch,-y-t.radiusOffset);
  if(y>cutY-3){
   const seam=(Math.hypot(x/(dims[0]/2),z/(dims[1]/2))-1)*Math.min(...dims)/2;
   f=mix(f,seam,sat((y-cutY+3)/3));
  }
  return f;
 };
}
export function ulnaStyloid(t:WristTargets):Vec3{return [t.headX-t.ulnaML*.32,-t.ulnaOffset,t.headZ-t.ulnaAP*.29];}
export function distalUlnaField(s:WristSpec,cutY:number,dims:[number,number],xCut:number){
 const t=s.t,headX=t.headX,headZ=t.headZ,h=t.seatHeight/2,sty=ulnaStyloid(t);
 const rf=s.radiusTransform&&s.radiusCut&&s.radiusDims?distalRadiusField(t,s.radiusCut,s.radiusDims):undefined;
 return (x:number,y:number,z:number)=>{
  const rx=t.ulnaML/2,rz=t.ulnaAP/2,taper=1-.12*Math.min(1,(Math.abs(y)/h)**4);
  const head=Math.max((Math.hypot((x-headX)/(rx*taper),(z-headZ)/(rz*taper))-1)*Math.min(rx,rz),Math.abs(y)-h);
  const w=smooth((y-h*.7)/(cutY-h*.7)),a=mix(rx*.80,dims[0]/2,w),b=mix(rz*.80,dims[1]/2,w);
  const shaft=(Math.hypot((x-mix(headX,xCut,w))/a,(z-headZ*(1-w))/b)-1)*Math.min(a,b);
  const styloid=ell(x-sty[0],y-(-h-t.styloidLength*.38),z-sty[2],2.8,t.styloidLength*.62,2.7);
  let f=smin(smin(head,Math.max(shaft,h*.65-y),1.3),styloid,1.0);
  // Fovea between head and styloid; dimensions of the TFCC pole are
  // observed, the shallow depression is a local construction prior.
  const fovea=-ell(x-(headX+sty[0])*.5,y+h,z-(headZ+sty[2])*.5,2.875,1.7,2.875);
  f=Math.max(f,fovea,-y-t.ulnaOffset);
  if(rf)f=Math.max(f,-rf(...transformWrist(s.radiusTransform!,x,y,z))+WRIST_GAPS.drUJ);
  if(y>cutY-3)f=mix(f,shaft,sat((y-cutY+3)/3));
  return f;
 };
}
const cache=new Map<string,Patch>();
export function distalWristPatch(s:WristSpec,kind:'radius'|'ulna',cutY:number,dims:[number,number],xCut:number,step=1.3):Patch{
 const t=s.t,key=JSON.stringify([s,kind,cutY,dims,xCut,step],(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v);
 const old=cache.get(key);if(old)return old;
 const radBone=kind==='radius',offset=radBone?t.radiusOffset:t.ulnaOffset;
 const field=radBone?distalRadiusField(t,cutY,dims):distalUlnaField(s,cutY,dims,xCut);
 const r=radBone?Math.max(t.grossWidth/2,t.cut[0][0]/2):Math.max(t.ulnaML/2+Math.abs(t.headX),Math.abs(xCut)+dims[0]/2);
 const az=radBone?Math.max(...t.cut.map(q=>q[1]))/2+4:t.ulnaAP/2+Math.abs(t.headZ)+4;
 // Offset the tangential lattice from anatomical symmetry planes. This
 // avoids near-coincident tetrahedral edge crossings after Float32 world
 // conversion; the continuous surface and physical source anchors are unchanged.
 const xmin=(Math.floor((-r-6)/step)-(radBone?0:.17))*step,zmin=(Math.floor((-az-6)/step)-(radBone?0:.31))*step;
 const nx=Math.ceil((r+6-xmin)/step)+1,nz=Math.ceil((az+6-zmin)/step)+1,ny=Math.ceil((cutY+offset+4)/step)+1;
 const {positions:p,indices,boundary}=openPatch(field,[xmin,cutY-(ny-1)*step,zmin],[nx,ny,nz],step);
 for(const v of boundary){
  const a=Math.atan2(p[3*v+2]/dims[1],(p[3*v]-xCut)/dims[0]);
  p[3*v]=xCut+dims[0]/2*Math.cos(a);p[3*v+1]=cutY;p[3*v+2]=dims[1]/2*Math.sin(a);
 }
 const targets=radBone?[t.styloid,t.volar,t.dorsal]:[ulnaStyloid(t)];
 const used=new Set<number>();
 for(const target of targets){
  let j=-1,err=Infinity;
  for(let i=0;i<p.length;i+=3){if(used.has(i))continue;const d=Math.hypot(p[i]-target[0],p[i+1]-target[1],p[i+2]-target[2]);if(d<err){err=d;j=i;}}
  if(err>step*2)throw new Error('Missing wrist landmark '+kind+' '+target+' '+err);
  p.splice(j,3,...target);used.add(j);
 }
 const result={positions:new Float32Array(p),indices:new Uint32Array(indices),boundary};
 cache.set(key,result);if(cache.size>16)cache.delete(cache.keys().next().value!);return result;
}
