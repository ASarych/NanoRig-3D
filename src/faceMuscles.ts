// Source-conditioned numerical facial muscle intervals from registered
// BodyParts3D v3 cross sections. Independent source meshes are not used.
import type {AnatomyRig} from './anatomy.ts';
import {HEAD_SKIN_SOURCE} from './headAnatomyFit.ts';
import {actualHeadCorticalTop} from './headSkin.ts';
import {FACE_MUSCLE_SOURCE} from './faceMuscleFit.ts';
const N=FACE_MUSCLE_SOURCE.angles,step=Math.PI/(N-1),A=HEAD_SKIN_SOURCE.anchors,V3=FACE_MUSCLE_SOURCE.registration;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
type Name=keyof typeof FACE_MUSCLE_SOURCE.targets;
export const SOURCE_EXPRESSION_MUSCLES=['Frontalis','Orbicularis oris','Depressor anguli oris','Zygomaticus major','Zygomaticus minor','Levator labii superioris','Levator labii superioris alaeque nasi','Buccinator','Mentalis','Sternocleidomastoid'] as const satisfies readonly Name[];
interface Row{y:number;z:number;xScale:number;rays:(readonly number[]|null)[];sourceCortex:(number|null)[];near:Int16Array;shift:number[];}
interface Muscle{name:Name;rows:Row[];yMin:number;yMax:number;amin:number;amax:number;packing:{sourceRays:number;registeredRays:number;registrationRejectedRays:number;maxRegistrationShiftMm:number;shiftedRays:number;maxShiftMm:number;unresolved:number};}
const cache=new WeakMap<AnatomyRig,{muscles:Muscle[];zScale:number}>();
function map(x:number,src:readonly number[],dst:readonly number[]){
 let i=1;while(i<src.length-1&&src[i]<x)i++;
 return mix(dst[i-1],dst[i],(x-src[i-1])/Math.max(.001,src[i]-src[i-1]));
}
type Cortex=(x:number,y:number,z:number)=>number;
export function faceMuscleReference(r:AnatomyRig,cortex?:Cortex){
 let a=cache.get(r);if(a)return a;
 if(!cortex)throw new Error('A generated cortical field is required to construct the facial muscle reference');
 const actualCortex=(x:number,y:number,z:number)=>Math.min(cortex(x,y,z),cortex(-x,y,z));
 const m=r.midline,sy=[A.neck,A.mentonProxy,A.prosthionProxy,A.noseTip,A.globeCenterY,A.corticalTop],
 y=[-148*r.sy,m.menton[1],m.prosthion[1],m.noseTip[1],r.orbit.y,actualHeadCorticalTop(r,actualCortex)],zScale=r.cranial.GOL/V3.v3VaultAPSpan;
 const xScale=(v:number)=>map(v,[A.neck,A.mentonProxy,A.prosthionProxy,A.globeCenterY-12,A.globeCenterY+10,A.corticalTop],[r.profile.cranialScale,r.mandibular.gonialSpan/V3.v3MandibleBreadth,r.mandibular.gonialSpan/V3.v3MandibleBreadth,r.cranial.ZYB/V3.v3ZygomaticBreadth,r.cranial.XCB/V3.v3VaultBreadth,r.cranial.XCB/V3.v3VaultBreadth]);
 type RawRay=readonly [number,number|null,...number[]];
 type RawRow=readonly [number,number,readonly RawRay[]];
 const src=FACE_MUSCLE_SOURCE.targets as unknown as Record<Name,readonly RawRow[]>,muscles:Muscle[]=[];
 // The axial registration already follows menton. Also register the
 // depth of the mobile lower rows before testing cortical clearance.
 const dy=m.pogonion[1]+28*r.sy,dz=m.pogonion[2]+8*r.sz,angle=r.jawAngleRad;
 const travel=dz*(1-Math.cos(angle))+dy*Math.sin(angle);
 for(const name of SOURCE_EXPRESSION_MUSCLES){
  const moving=name==='Mentalis'||name==='Orbicularis oris'||name==='Depressor anguli oris';
  let amin=Infinity,amax=-Infinity;
  const rows:Row[]=src[name].map(q=>{
   const yy=map(q[0],sy,y),z=-22*r.sz+(q[1]-V3.v3VaultAPCenter)*zScale,rays:(readonly number[]|null)[]=Array(N).fill(null),sourceCortex:(number|null)[]=Array(N).fill(null),near=new Int16Array(N).fill(-1);
   for(const t of q[2]){rays[t[0]]=t.slice(2) as number[];sourceCortex[t[0]]=t[1];amin=Math.min(amin,t[0]);amax=Math.max(amax,t[0]);}
   for(let j=0;j<N;j++)if(rays[j])near[j]=j;else for(let k=1;k<N;k++){if(j-k>=0&&rays[j-k]){near[j]=j-k;break;}if(j+k<N&&rays[j+k]){near[j]=j+k;break;}}
   const align=moving?clamp((m.prosthion[1]+3*r.sy-yy)/Math.max(1,m.prosthion[1]-m.pogonion[1]),0,1):0;
   return {y:yy,z:z+travel*align,xScale:clamp(xScale(q[0]),.65,1.4),rays,sourceCortex,near,shift:Array(N).fill(0)};
  });
  // Preserve each measured interval thickness. If the independently
  // regenerated skull differs from the donor, solve the least outward
  // displacement of the whole radial section, then gently propagate
  // the correction across existing adjacent source sections.
  const packing={sourceRays:0,registeredRays:0,registrationRejectedRays:0,maxRegistrationShiftMm:0,shiftedRays:0,maxShiftMm:0,unresolved:0};
  const good=(q:Row,j:number,shift:number,margin:number)=>{
   const ray=q.rays[j]!,phi=-Math.PI/2+j*step,U=Math.cos(phi)*q.xScale,V=Math.sin(phi)*zScale;
   for(let k=0;k<ray.length;k+=2)for(const t of [0,.25,.5,.75,1]){
    const rr=mix(ray[k],ray[k+1],t)+shift;
    if(actualCortex(rr*U,q.y,q.z+rr*V)<margin)return false;
   }return true;
  };
  for(const q of rows)for(let j=0;j<N;j++)if(q.rays[j]){
   packing.sourceRays++;
   // Transfer the independently measured source bone->muscle gap
   // onto the homologous generated cortical ray whenever the donor
   // muscle is actually superficial to that source cortex.
   // Deep buccinator and SCM are not assumed to lie outside an
   // arbitrary outer skull intersection.
   const ray=q.rays[j]!,source=q.sourceCortex[j],phi=-Math.PI/2+j*step,U=Math.cos(phi)*q.xScale,V=Math.sin(phi)*zScale,metric=Math.hypot(U,V);
   if(name!=='Buccinator'&&name!=='Sternocleidomastoid'&&source!==null&&ray[0]>=source-.8){
    let prior=Math.max(ray.at(-1)!+25,130),prev=Infinity,hit=0;
    for(let rr=prior;rr>=0;rr-=1.5){
     const d=actualCortex(rr*U,q.y,q.z+rr*V);
     if(d<=0){hit=Number.isFinite(prev)&&prev>0?rr+(prior-rr)*(-d)/(prev-d):rr;break;}
     prior=rr;prev=d;
    }
    if(hit>0){
     const target=hit+Math.max(.18,ray[0]-source)/metric,d=target-ray[0];
     // A very remote outer ray may have hit a different bony member
     // (e.g. the posterior jaw through an oral void). Reject that
     // correspondence, not the source muscle, and solve local clearance.
     if(Math.abs(d*metric)<=r.cranial.GOL*.12){
      q.rays[j]=ray.map(x=>x+d);packing.registeredRays++;packing.maxRegistrationShiftMm=Math.max(packing.maxRegistrationShiftMm,Math.abs(d*metric));
     }else packing.registrationRejectedRays++;
    }
   }
   if(good(q,j,0,-.10))continue;
   let d=.5;while(d<=30&&!good(q,j,d,.18))d+=.5;
   if(d>30){packing.unresolved++;d=0;}
   q.shift[j]=d;
  }
  // Preserve the original thin sheet shape at measured sections; only
  // neighboring *occupied* ray intervals share a gradual correction.
  const required=rows.map(q=>q.shift.slice());
  for(let pass=0;pass<4;pass++){
   const old=rows.map(q=>q.shift.slice());
   for(let i=0;i<rows.length;i++)for(let j=0;j<N;j++)if(rows[i].rays[j]){
    const v:number[]=[];
    for(const [u,k]of [[i,j-1],[i,j+1],[i-1,j],[i+1,j]])if(rows[u]?.rays[k])v.push(old[u][k]);
    if(v.length)rows[i].shift[j]=Math.max(required[i][j],.60*old[i][j]+.40*v.reduce((a,b)=>a+b,0)/v.length);
   }
  }
  for(const q of rows)for(let j=0;j<N;j++)if(q.rays[j]){
   let d=q.shift[j];
   if(!good(q,j,d,-.10)){let trial=d;while(trial<=30&&!good(q,j,trial,.18))trial+=.5;if(trial<=30)d=trial;else{d=0;packing.unresolved++;}}
   if(d>1e-5){const phi=-Math.PI/2+j*step;packing.shiftedRays++;packing.maxShiftMm=Math.max(packing.maxShiftMm,d*Math.hypot(Math.cos(phi)*q.xScale,Math.sin(phi)*zScale));}
   q.shift[j]=d;q.rays[j]=q.rays[j]!.map(v=>v+d);
  }
  muscles.push({name,rows,yMin:rows[0].y,yMax:rows.at(-1)!.y,amin,amax,packing});
 }
 a={muscles,zScale};cache.set(r,a);return a;
}
function radialDistance(ray:readonly number[],rho:number){let d=1e3;for(let i=0;i<ray.length;i+=2)d=Math.min(d,Math.max(ray[i]-rho,rho-ray[i+1]));return d;}
function rowDistance(q:Row,x:number,z:number,zScale:number){
 const u=x/q.xScale,v=(z-q.z)/zScale,rho=Math.hypot(u,v),ang=(Math.atan2(v,u)+Math.PI/2)/step,j=clamp(Math.floor(ang),0,N-2),t=clamp(ang-j,0,1);
 const d=(i:number)=>{
  const r=q.rays[i];if(r)return radialDistance(r,rho);
  const p=q.near[i];if(p<0)return 20;
  return Math.hypot(Math.max(0,radialDistance(q.rays[p]!,rho)),Math.max(.35,Math.abs(p-i)*step*rho*.60));
 };
 return mix(d(j),d(j+1),t)*Math.min(q.xScale,zScale);
}
function one(m:Muscle,x:number,y:number,z:number,zScale:number){
 const boundary=Math.max(m.yMin-y,y-m.yMax);
 if(boundary>5)return boundary;
 let lo=0,hi=m.rows.length-1;
 while(hi-lo>1){const k=(lo+hi)>>1;if(m.rows[k].y<y)lo=k;else hi=k;}
 const a=m.rows[lo],b=m.rows[hi],t=clamp((y-a.y)/Math.max(.01,b.y-a.y),0,1);
 const u=x/mix(a.xScale,b.xScale,t),v=(z-mix(a.z,b.z,t))/zScale,ang=(Math.atan2(v,u)+Math.PI/2)/step;
 if(ang<m.amin-5||ang>m.amax+5)return 9;
 return Math.max(boundary,mix(rowDistance(a,x,z,zScale),rowDistance(b,x,z,zScale),t));
}
export function faceMuscleField(x:number,y:number,z:number,r:AnatomyRig,cortex:Cortex){
 const a=faceMuscleReference(r,cortex);let d=1e3;const xx=Math.abs(x);
 for(const m of a.muscles)if(y>m.yMin-4&&y<m.yMax+4)d=Math.min(d,one(m,xx,y,z,a.zScale));
 return d;
}

/** Exact source-derived generated muscle interval endpoints in current
 * rest geometry. These are constraints, not additional emitted assets. */
export function faceMuscleSupportPoints(r:AnatomyRig,cortex:Cortex){
 const a=faceMuscleReference(r,cortex),points:[number,number,number][]=[];
 for(const m of a.muscles)for(const q of m.rows)for(let j=0;j<N;j++){
  const ray=q.rays[j];if(!ray)continue;const phi=-Math.PI/2+j*step,X=Math.cos(phi)*q.xScale,Z=Math.sin(phi)*a.zScale;
  for(let k=0;k<ray.length;k+=2)for(const t of [0,.5,1]){
   const rr=mix(ray[k],ray[k+1],t),x=rr*X,z=q.z+rr*Z;
   points.push([x,q.y,z],[-x,q.y,z]);
  }
 }
 return points;
}
