// The Goldman TML proximal endpoint is an intercondylar spine, not the
// articular plateau plane. Source-conditioned, non-template proximal tibia.
import type {SexProfile,Vec3} from './anatomy.ts';
import {openPatch,type Patch} from './epiphysealPatch.ts';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t)};
const rad=(x:number)=>x*Math.PI/180;
const norm=(p:Vec3)=>Math.hypot(...p);
export function tibialPlateauTargets(sex:SexProfile,TPB:number,neutralTPB:number){
 const male=sex==='male',k=TPB/neutralTPB,em=TPB/73.6;
 // One 157-adult 3D-CT study, three AP chords and two slopes; no
 // radiographic values are substituted for the source CT definitions.
 const centralAP=(male?44.44:39.86)*k,medialAP=(male?46.66:41.88)*k,lateralAP=(male?42.44:37.78)*k;
 const medialSlope=male?8.24:7.71,lateralSlope=male?5.70:5.52,coronalSlope=male?3.5:2.5;
 const medialDepth=(22*3.1+33*2.7)/55; // 55 mature subjects; no significant sex difference
 // 200 intact-ACL MRI observations. Scale through the plateau width
 // reference, not an asserted within-person regression.
 const medialHeight=8.2*em,lateralHeight=7.5*em,peakWidth=13*em,valleyAngle=116.9;
 const c=Math.cos(rad(coronalSlope)),s=Math.sin(rad(coronalSlope));
 const span=Math.sqrt(peakWidth**2-(medialHeight-lateralHeight)**2);
 const point=(u:number,h:number,z:number):Vec3=>[u*c-h*s,-u*s-h*c,z];
 // Independent 16-control rescaled shape study: distance from posterior
 // plane to medial/lateral spine 20/18 mm at 52 mm total plateau AP.
 const m=point(-span/2,medialHeight,(20/52-.5)*Math.max(medialAP,centralAP));
 const l=point(span/2,lateralHeight,(18/52-.5)*Math.max(medialAP,centralAP));
 const referenceY=-Math.min(m[1],l[1]);m[1]+=referenceY;l[1]+=referenceY;
 const valleyX=(m[0]+l[0])/2,valleyZ=(m[2]+l[2])/2;
 const angle=(y:number)=>{
  const a=[m[0]-valleyX,m[1]-y],b=[l[0]-valleyX,l[1]-y];
  return Math.acos(clamp((a[0]*b[0]+a[1]*b[1])/Math.hypot(...a)/Math.hypot(...b),-1,1))*180/Math.PI;
 };
 let lo=Math.max(m[1],l[1]),hi=referenceY+10;
 for(let i=0;i<40;i++){const y=(lo+hi)/2;if(angle(y)>valleyAngle)lo=y;else hi=y;}
 const valley:Vec3=[valleyX,(lo+hi)/2,valleyZ];
 return {width:TPB,centralAP,medialAP,lateralAP,medialSlope,lateralSlope,coronalSlope,
  medialDepth,medialHeight,lateralHeight,peakWidth,valleyAngle,referenceY,medialPeak:m,lateralPeak:l,valley};
}
export type TibialPlateauTargets=ReturnType<typeof tibialPlateauTargets>;
// Smooth planform interpolates independent AP chords at the central and
// quarter-width lines. The fourth-power taper is a shape prior, not data.
export function plateauHalfAP(t:TibialPlateauTargets,x:number){
 const u=clamp(Math.abs(2*x/t.width),0,1),s=Math.sqrt(Math.max(0,1-u**4)),mid=Math.sqrt(1-.5**4);
 const ap=x<0?t.medialAP:t.lateralAP;
 return s*mix(t.centralAP/2,ap/(2*mid),Math.min(1,u*2));
}
export function plateauY(t:TibialPlateauTargets,x:number,z:number){
 const d=Math.tan(rad(t.coronalSlope)),half=plateauHalfAP(t,x),zNorm=clamp(z/Math.max(1,half),-1,1);
 const side=smooth((x/(t.peakWidth)+.5)),slope=mix(t.medialSlope,t.lateralSlope,side);
 // Low medial subchondral bowl vs essentially flat lateral compartment.
 // In sagittal section the AP rim slope and medial sag depth are independent.
 const basinWeight=1-side;
 return t.referenceY-d*x-Math.tan(rad(slope))*z-basinWeight*t.medialDepth*zNorm*zNorm/Math.cos(rad(slope));
}
export function proximalTibialSurface(t:TibialPlateauTargets,x:number,z:number){
 const m=t.medialPeak,l=t.lateralPeak,v=t.valley,base=plateauY(t,x,z);
 const mid=x<=v[0],a=mid?m:v,b=mid?v:l;
 const q=clamp((x-a[0])/(b[0]-a[0]),0,1);
 const ridgeY=mix(a[1],b[1],smooth(q)),ridgeZ=mix(a[2],b[2],q);
 const extension=t.peakWidth*.48,edge=Math.max(0,m[0]-x,x-l[0]);
 const apRadius=t.centralAP*.20; // unknown spine-base AP extent, local prior
 const longitudinal=smooth(1-Math.abs(z-ridgeZ)/apRadius),lateral=smooth(1-edge/extension);
 return Math.max(0,mix(base,Math.min(base,ridgeY),longitudinal*lateral));
}
export function plateauWitness(t:TibialPlateauTargets):Vec3[]{
 const out=[t.medialPeak,t.lateralPeak,t.valley];
 for(const x of [-t.width/2,t.width/2])out.push([x,proximalTibialSurface(t,x,0),0]);
 for(const x of [-t.width/4,0,t.width/4])for(const z of [-plateauHalfAP(t,x),plateauHalfAP(t,x)])out.push([x,proximalTibialSurface(t,x,z),z]);
 return out;
}
const cache=new Map<string,Patch>();
export function proximalTibialPatch(t:TibialPlateauTargets,cutY:number,dims:[number,number],step=1.3):Patch{
 const key=JSON.stringify([t,cutY,dims,step]),old=cache.get(key);if(old)return old;
 const field=(x:number,y:number,z:number)=>{
  const k=smooth((y-(t.referenceY+8))/(cutY-t.referenceY-8)),rx=mix(t.width/2,dims[0]/2,k);
  const x0=x*(t.width/2)/rx,half=mix(plateauHalfAP(t,x0),dims[1]/2*Math.sqrt(Math.max(0,1-(x/rx)**2)),k);
  // At the two ML poles, avoid division by zero; outside is positive.
  const section=Math.max(Math.abs(x)-rx,Math.abs(z)-half);
  const top=proximalTibialSurface(t,x,z)-y;
  if(y>cutY-3){
   const shaft=(Math.hypot(x/(dims[0]/2),z/(dims[1]/2))-1)*Math.min(dims[0]/2,dims[1]/2);
   return mix(Math.max(section,top),shaft,clamp((y-cutY+3)/3,0,1));
  }
  return Math.max(section,top,-y);
 };
 const xmin=Math.floor((-t.width/2-5)/step)*step,zBound=Math.max(t.centralAP,t.medialAP,t.lateralAP)*.65+5,zmin=Math.floor(-zBound/step)*step,
 ny=Math.ceil((cutY+4)/step)+1,nx=Math.ceil((t.width/2+5-xmin)/step)+1,nz=Math.ceil((zBound-zmin)/step)+1;
 const {positions:p,indices,boundary}=openPatch(field,[xmin,cutY-(ny-1)*step,zmin],[nx,ny,nz],step);
 for(const v of boundary){
  const a=Math.atan2(p[3*v+2]/dims[1],p[3*v]/dims[0]);
  p[3*v]=dims[0]/2*Math.cos(a);p[3*v+1]=cutY;p[3*v+2]=dims[1]/2*Math.sin(a);
 }
 const selected=new Set<number>();
 for(const target of plateauWitness(t)){
  let i=-1,err=Infinity;
  for(let j=0;j<p.length;j+=3){
   if(selected.has(j))continue;
   const d=norm([p[j]-target[0],p[j+1]-target[1],p[j+2]-target[2]]);
   if(d<err){err=d;i=j;}
  }
  if(err>step*1.9)throw new Error('Missing proximal tibial anchor '+err);
  p.splice(i,3,...target);selected.add(i);
 }
 const result={positions:new Float32Array(p),indices:new Uint32Array(indices),boundary};
 cache.set(key,result);if(cache.size>12)cache.delete(cache.keys().next().value!);return result;
}
