// Adult talar trochlea: source two-sphere geometry, not an atlas deformation.
import type {SexProfile} from './anatomy.ts';
import {TALAR_FIT,TALAR_CHORD_RANGE} from './talarFit.ts';

export function talarTargets(sex:SexProfile,dryTrochlearLength:number){
 const chord=Math.max(TALAR_CHORD_RANGE[0],Math.min(TALAR_CHORD_RANGE[1],dryTrochlearLength));
 const predict=(key:keyof typeof TALAR_FIT)=>{
  const [a,b,c]=TALAR_FIT[key];return a+b*(sex==='female'?1:0)+c*(chord-30);
 };
 const rm=predict('RM'),rl=predict('RL'),separation=predict('L');
 const d=(rm*rm-rl*rl+separation*separation)/(2*separation);
 const intersectionRadius=Math.sqrt(rm*rm-d*d);
 const h=Math.sqrt(intersectionRadius**2-(chord/2)**2);
 if(!Number.isFinite(h)||!(h>0))throw new Error('Incompatible source talar spheres');
 return {chord,dryTrochlearLength,rm,rl,separation,d,h,intersectionRadius,lm:predict('LM'),ll:predict('LL'),
  alphaM:predict('alphaM'),alphaL:predict('alphaL'),betaM:predict('betaM'),betaL:predict('betaL'),
  peakX:rm>rl?-d:separation-d,peakY:Math.max(rm,rl)};
}
export type TalarTargets=ReturnType<typeof talarTargets>;
export function trochleaY(t:TalarTargets,x:number,z:number){
 const r=x<0?t.rm:t.rl,c=x<0?-t.d:t.separation-t.d;
 return Math.sqrt(Math.max(0,r*r-(x-c)**2-z*z));
}
// Two lateral cutting planes. The source reports unsigned angles;
// the superior convergence / anterior widening signs are construction
// choices consistent with separately reported anterior/posterior breadth.
export function trochleaEdges(t:TalarTargets,z:number){
 const solve=(side:-1|1)=>{
  const a=(side===-1?t.alphaM:t.alphaL)*Math.PI/180;
  const b=(side===-1?t.betaM:t.betaL)*Math.PI/180;
  const nx=Math.cos(b),ny=Math.cos(a),nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
  const l=side===-1?t.lm:t.ll;
  const c=side===-1?t.d:t.separation-t.d;
  const r=side===-1?t.rm:t.rl;
  const maxX=c+Math.sqrt(Math.max(0,r*r-z*z-t.h*t.h));
  let lo=c,hi=Math.max(c,maxX);
  for(let i=0;i<30;i++){
   const x=(lo+hi)/2,y=trochleaY(t,side*x,z);
   if(nx*(x-l)+ny*(y-t.h)-nz*z>0)hi=x;else lo=x;
  }
  return side*(lo+hi)/2;
 };
 return [solve(-1),solve(1)] as const;
}

import type {Vec3} from './anatomy.ts';
import {openPatch,type Patch} from './epiphysealPatch.ts';
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const sat=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(x:number)=>{const t=sat(x);return t*t*(3-2*t)};
const ell=(x:number,y:number,z:number,a:number,b:number,c:number)=>(Math.hypot(x/a,y/b,z/c)-1)*Math.min(a,b,c);
const smin=(a:number,b:number,k:number)=>Math.min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k);
export const ANKLE_GAPS={medial:1.70,plafond:2.04,lateral:2.13};
export function ankleTargets(sex:SexProfile,TML:number,neutralTML:number,talusWidth:number){
 const M=sex==='male',k=TML/neutralTML;
 const mean=(m1:number,m2:number,f1:number,f2:number)=>M?(10*m1+13*m2)/23:(10*f1+17*f2)/27;
 // Matched-sex group reference; scale transfer is explicitly not regression.
 const tibWidth=mean(32.58,32.53,30.02,29.22)*k;
 const tibDepth=mean(39.99,40.39,36.02,35.84)*k;
 const tibChord=mean(29.75,29.20,26.76,26.12)*k;
 const tibSag=mean(4.71,4.59,4.13,4.24)*k;
 const medialTip=mean(14.64,13.83,12.91,12.71)*k;
 const lateralTip=mean(25.92,24.57,25.27,23.41)*k;
 // Pandit 50 dry tibiae: forward OLS from length correlation, not inverse.
 const plafondWidth=24.8+.62*2.5/21.4*(TML-361.1);
 const notchAP=23+.30*2.7/21.4*(TML-361.1);
 // Independent adults: medial malleolar AP 44 dry; narrow width 2014
 // dry osteometry; lateral ML/AP/height 300 dry fibulae (2026).
 const medialML=11.33*k,medialAP=25.08*k;
 const fibML=(16.70*152+17.24*148)/300*k;
 const fibAP=(22.76*152+23.33*148)/300*k;
 const fibHeight=(25.84*152+25.41*148)/300*k;
 return {tibWidth,tibDepth,tibChord,tibSag,medialTip,lateralTip,plafondWidth,notchAP,
  notchDepth:3.60*k,notchHeight:48.21*k,posteriorMalleolusHeight:6.74*k,posteriorMalleolusWidth:21.41*k,
  medialML,medialAP,fibML,fibAP,fibHeight,talusWidth,
  malleolarSpanReference:mean(68.42,67.84,60.49,60.55)*k};
}
export type AnkleTargets=ReturnType<typeof ankleTargets>;
const surfaceCache=new Map<string,Surface>();
type Surface={x0:number;z0:number;nx:number;nz:number;step:number;heights:number[];key:string};
/** Conservative sampled height envelope in canonical ankle frame, from
 * our generated talus triangles (no outside mesh/template). */
export function talarEnvelope(p:Float32Array,ix:Uint32Array,origin:Vec3,side:1|-1,key:string):Surface{
 const old=surfaceCache.get(key);if(old)return old;
 const v=Array.from({length:p.length/3},(_,i)=>[(p[3*i]-origin[0])*side,p[3*i+1]-origin[1],p[3*i+2]-origin[2]] as Vec3);
 const step=.8,x0=Math.floor(Math.min(...v.map(q=>q[0]))/step)*step-step,z0=Math.floor(Math.min(...v.map(q=>q[2]))/step)*step-step;
 const nx=Math.ceil((Math.max(...v.map(q=>q[0]))-x0)/step)+2,nz=Math.ceil((Math.max(...v.map(q=>q[2]))-z0)/step)+2;
 const heights=Array(nx*nz).fill(-100) as number[];
 for(let j=0;j<ix.length;j+=3){
  const a=v[ix[j]],b=v[ix[j+1]],c=v[ix[j+2]],den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
  if(Math.abs(den)<1e-10)continue;
  const xs=Math.max(0,Math.floor((Math.min(a[0],b[0],c[0])-x0)/step)),xe=Math.min(nx-1,Math.ceil((Math.max(a[0],b[0],c[0])-x0)/step));
  const zs=Math.max(0,Math.floor((Math.min(a[2],b[2],c[2])-z0)/step)),ze=Math.min(nz-1,Math.ceil((Math.max(a[2],b[2],c[2])-z0)/step));
  for(let x=xs;x<=xe;x++)for(let z=zs;z<=ze;z++){
   const X=x0+x*step,Z=z0+z*step,u=((b[2]-c[2])*(X-c[0])+(c[0]-b[0])*(Z-c[2]))/den,
    w=((c[2]-a[2])*(X-c[0])+(a[0]-c[0])*(Z-c[2]))/den;
   if(u>=-1e-7&&w>=-1e-7&&u+w<=1+1e-7)heights[x*nz+z]=Math.max(heights[x*nz+z],u*a[1]+w*b[1]+(1-u-w)*c[1]);
  }
 }
 const result={x0,z0,nx,nz,step,heights,key};surfaceCache.set(key,result);if(surfaceCache.size>16)surfaceCache.delete(surfaceCache.keys().next().value!);return result;
}
export interface AnkleSpec{t:AnkleTargets;surface?:Surface;origin?:Vec3;}
type Transform={offset:Vec3;axes:[Vec3,Vec3,Vec3]};
function envelope(s:Surface,X:number,Z:number){
 const x=(X-s.x0)/s.step,z=(Z-s.z0)/s.step,i=Math.floor(x),j=Math.floor(z);
 let h=-100;
 for(let a=i-1;a<=i+2;a++)for(let b=j-1;b<=j+2;b++){
  if(a<0||b<0||a>=s.nx||b>=s.nz)continue;
  // Continuous upper envelope of cone basis functions. The extra 0.5 mm
  // is a sampling allowance, separate from the requested bony JSW.
  h=Math.max(h,s.heights[a*s.nz+b]-2.2*s.step*Math.hypot(a-x,b-z)+.5);
 }
 return h;
}
function footClearance(s:AnkleSpec,tf:Transform,x:number,y:number,z:number,gap:number){
 if(!s.surface)return -100;
 const [X,Y,Z]=tf.offset.map((v,i)=>v+x*tf.axes[0][i]+y*tf.axes[1][i]+z*tf.axes[2][i]);
 if(Y>2)return -100;
 return envelope(s.surface,X,Z)+gap-Y;
}
function tibialField(s:AnkleSpec,tf:Transform,cutY:number,dims:[number,number],xCut:number){
 const t=s.t,rx=t.tibWidth/2,rz=t.tibDepth/2,medX=-(t.talusWidth/2+ANKLE_GAPS.medial+t.medialML/2);
 const malY=(8-t.medialTip)/2,malR=(8+t.medialTip)/2;
 return (x:number,y:number,z:number)=>{
  const w=ease((y-7)/(cutY-7)),art=ease((y+1)/8),a=mix(mix(t.plafondWidth/2,rx,art),dims[0]/2,w),b=mix(mix(t.tibChord/2,rz,art),dims[1]/2,w),center=xCut*w;
  const shaft=(Math.hypot((x-center)/a,z/b)-1)*Math.min(a,b);
  // Concave sagittal plafond, independent central chord and depth.
  const u=Math.min(1,Math.abs(z)/(t.tibChord/2)),floor=-t.tibSag*u*u;
  let f=Math.max(shaft,floor-y);
  // Medial malleolus and its proximal buttress. The tip marks the
  // actual distal osteometric endpoint, not bottom of a generic cap.
  const mal=ell(x-medX,y-malY,z,t.medialML/2,malR,t.medialAP/2);
  const butt=ell(x-(medX-rx)/2,y-7,z,(Math.abs(medX+rx)+t.medialML)/2,11,t.medialAP*.52);
  f=smin(smin(f,mal,1.4),butt,1.5);
  // Posterior malleolus rim is a real lobe; the tibial notch is a
  // concavity at two measured axial sections, not a colored line.
  const post=ell(x,y-1,z+rz*.76,t.posteriorMalleolusWidth/2,1+t.posteriorMalleolusHeight/2,rz*.30);
  f=smin(f,post,1.2);
  const depth=t.notchDepth,notch=-ell(x-(rx+depth*.60),y-t.notchHeight*.33,z+rz*.12,depth*1.6,t.notchHeight*.54,t.notchAP/2);
  f=Math.max(f,notch,footClearance(s,tf,x,y,z,ANKLE_GAPS.plafond),-y-t.medialTip);
  if(y>cutY-3)f=mix(f,shaft,sat((y-cutY+3)/3));
  return f;
 };
}
function fibularField(s:AnkleSpec,tf:Transform,cutY:number,dims:[number,number],xCut:number,offset:number){
 const t=s.t;
 return (x:number,y:number,z:number)=>{
  const w=ease((y-offset*.55)/(cutY-offset*.55)),a=mix(t.fibML/2,dims[0]/2,w),b=mix(t.fibAP/2,dims[1]/2,w);
  const taper=y<0?Math.sqrt(Math.max(.0001,1-(y/offset)**2)):1;
  const body=(Math.hypot((x-xCut*w)/(a*taper),z/(b*taper))-1)*Math.min(a,b)*taper;
  return Math.max(body,-y-offset,footClearance(s,tf,x,y,z,ANKLE_GAPS.lateral));
 };
}
const cache=new Map<string,Patch>();
export function distalAnklePatch(s:AnkleSpec,kind:'tibia'|'fibula',tf:Transform,cutY:number,dims:[number,number],xCut:number,offset:number,step=1.6):Patch{
 const key=JSON.stringify([s.t,s.surface?.key,kind,tf,cutY,dims,xCut,offset,step],(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v);
 const old=cache.get(key);if(old)return old;
 const field=kind==='tibia'?tibialField(s,tf,cutY,dims,xCut):fibularField(s,tf,cutY,dims,xCut,offset),t=s.t;
 const minX=kind==='tibia'?-(t.talusWidth/2+t.medialML+8):Math.min(-t.fibML/2,xCut-dims[0]/2)-5;
 const maxX=kind==='tibia'?t.tibWidth/2+8:Math.max(t.fibML/2,xCut+dims[0]/2)+5;
 const zBound=Math.max(t.tibDepth/2,t.medialAP/2,t.fibAP/2,dims[1]/2)+7;
 const xmin=Math.floor(minX/step)*step,zmin=Math.floor(-zBound/step)*step;
 const ny=Math.ceil((cutY+offset+4)/step)+1,nx=Math.ceil((maxX-xmin)/step)+1,nz=Math.ceil((zBound-zmin)/step)+1;
 const {positions:p,indices,boundary}=openPatch(field,[xmin,cutY-(ny-1)*step,zmin],[nx,ny,nz],step);
 for(const v of boundary){
  const a=Math.atan2(p[v*3+2]/dims[1],(p[v*3]-xCut)/dims[0]);
  p[v*3]=xCut+dims[0]/2*Math.cos(a);p[v*3+1]=cutY;p[v*3+2]=dims[1]/2*Math.sin(a);
 }
 let low=0;for(let i=3;i<p.length;i+=3)if(p[i+1]<p[low+1])low=i;
 if(Math.abs(p[low+1]+offset)>step*1.8)throw new Error('Missing malleolar tip '+kind+' '+(p[low+1]+offset));
 p[low+1]=-offset;
 const out={positions:new Float32Array(p),indices:new Uint32Array(indices),boundary};
 cache.set(key,out);if(cache.size>16)cache.delete(cache.keys().next().value!);return out;
}
