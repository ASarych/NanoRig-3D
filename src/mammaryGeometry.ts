// Independent curved mammary tissue contact chart. Source: Suh & Park
// 2022 3-D SizeUSA scan study, doi:10.3390/app12178578, Table 6:
// 30-person smallest, 37-person upward, 41-person large-shape clusters.
// The remaining droopy cluster is distinct and not silently averaged.
// Current chest fascia supplies all contact points; no source mesh.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import type {EnvelopeRing} from './bodyEnvelope.ts';
import {cross,difference,dot} from './postcranial.ts';
export const MAMMARY_ROOT_SOURCE=[
 {n:30,volumeMl:324.552,depthMm:50.294,medialMm:61.0303,lateralMm:73.0947,superiorMm:81.3400,inferiorMm:53.3717},
 {n:37,volumeMl:469.893,depthMm:63.207,medialMm:67.4278,lateralMm:74.0584,superiorMm:83.3943,inferiorMm:60.3454},
 {n:41,volumeMl:725.836,depthMm:70.9993,medialMm:66.2766,lateralMm:93.7429,superiorMm:98.4932,inferiorMm:66.7968},
] as const;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v)),mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1);
type Pt=[number,number];
const lerp=(a:Pt,b:Pt,t:number):Pt=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const distance=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function cap(q:number){if(q>=1)return 0;if(q<=.52)return Math.sqrt(1-q);const t=(q-.52)/.48;return Math.sqrt(.48)*(1-t)**2*(1+1.54*t);}
const capIntegral=Array.from({length:256},(_,i)=>cap((i+.5)/256)).reduce((a,b)=>a+b,0)/256;
export function mammaryRootDimensions(volumeMl:number,projectionMm:number){
 let i=1;while(i<MAMMARY_ROOT_SOURCE.length-1&&volumeMl>MAMMARY_ROOT_SOURCE[i].volumeMl)i++;
 const a=MAMMARY_ROOT_SOURCE[i-1],b=MAMMARY_ROOT_SOURCE[i],t=clamp((volumeMl-a.volumeMl)/(b.volumeMl-a.volumeMl),0,1),s={medialMm:mix(a.medialMm,b.medialMm,t),lateralMm:mix(a.lateralMm,b.lateralMm,t),superiorMm:mix(a.superiorMm,b.superiorMm,t),inferiorMm:mix(a.inferiorMm,b.inferiorMm,t)},area=Math.PI*(s.medialMm+s.lateralMm)*(s.superiorMm+s.inferiorMm)/4,
  scale=Math.sqrt(volumeMl*1000/(area*projectionMm*capIntegral));
 return {medialMm:s.medialMm*scale,lateralMm:s.lateralMm*scale,superiorMm:s.superiorMm*scale,inferiorMm:s.inferiorMm*scale,scale,sourceShapeN:t===0?a.n:t===1?b.n:a.n+b.n};
}
interface Target {x:number;y:number;volumeMl:number;projectionMm:number;}
export interface MammaryGeometryReceipt {sourceShapeN:number;targetVolumeMl:number;actualVolumeMl:number;sourceProjectionMm:number;apex:Vec3;contact:Vec3;contactArcMm:number;medialRootArcMm:number;lateralRootArcMm:number;superiorRootMm:number;inferiorRootMm:number;rootCorrections:number;volumeResidualMl:number;sourceScale:number;}
export type MammaryGeometry=TissueMesh&{receipt:MammaryGeometryReceipt};
function volume(m:TissueMesh){const read=(i:number):Vec3=>[m.positions[3*i],m.positions[3*i+1],m.positions[3*i+2]],o=read(0);let v=0;for(let i=0;i<m.indices.length;i+=3){const a=difference(read(m.indices[i]),o),b=difference(read(m.indices[i+1]),o),c=difference(read(m.indices[i+2]),o);v+=dot(a,cross(b,c));}return v/6000;}
// Front-to-lateral chart on actual generated fascia. Smooth coordinates
// estimate direction only; contact itself stays on the unsmoothed mesh.
function fasciaChart(rings:EnvelopeRing[]){
 const n=rings[0].inner.length,N=n/4;
 const radial=(r:EnvelopeRing,k:number)=>{const i=((N-k)%n+n)%n,a=2*Math.PI*i/n,v=r.inner[i];return [r.p[0]+v*Math.cos(a),r.p[2]+v*Math.sin(a)] as Pt;};
 const at=(y:number)=>{let i=rings.findIndex(r=>r.p[1]>=y);if(i<0)i=rings.length-1;i=Math.max(1,i);const a=rings[i-1],b=rings[i],t=clamp((y-a.p[1])/Math.max(.001,b.p[1]-a.p[1]),0,1);
  const raw=Array.from({length:N+1},(_,k)=>lerp(radial(a,k),radial(b,k),t));return raw;};
 const cache=new Map<number,{raw:Pt[];sm:Pt[];arc:number[];max:number}>();
 return (y:number)=>{const key=Math.round(y*1e5)/1e5,old=cache.get(key);if(old)return old;const raw=at(y),lo=at(y-5),hi=at(y+5),avg=raw.map((p,k)=>lerp(p,lerp(lo[k],hi[k],.5),.5)),
  sm=avg.map((p,k)=>k===0||k===avg.length-1?p:lerp(p,lerp(avg[k-1],avg[k+1],.5),.50)),arc=[0];for(let k=1;k<sm.length;k++)arc.push(arc[k-1]+distance(sm[k-1],sm[k]));
  const q={raw,sm,arc,max:arc.at(-1)!};cache.set(key,q);return q;};
}
function chartPoint(c:ReturnType<ReturnType<typeof fasciaChart>>,s:number){
 s=clamp(s,0,c.max);let i=1;while(i<c.arc.length-1&&s>c.arc[i])i++;const f=(s-c.arc[i-1])/Math.max(.001,c.arc[i]-c.arc[i-1]),p=lerp(c.raw[i-1],c.raw[i],f),smooth=lerp(c.sm[i-1],c.sm[i],f),a=c.sm[Math.max(0,i-2)],b=c.sm[Math.min(c.sm.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],d=Math.max(.001,Math.hypot(dx,dz));
 return {p,smooth,normal:[-dz/d,dx/d] as Pt};
}
/** Each cap is emitted from a curved anatomical contact chart, with
 * independent local asymmetrical root dimensions, projection and exact
 * integrated volume. Width is an arc on fascia, not the X projection of
 * the chest. Neither hard clipping a final mesh nor fake breast skin. */
export function buildCurvedMammary(rings:EnvelopeRing[],target:Target,side:-1|1,bounds:[number,number]):MammaryGeometry{
 const chart=fasciaChart(rings),center=chart(target.y),root=mammaryRootDimensions(target.volumeMl,target.projectionMm);
 // The source bustpoint is the *exterior* transverse coordinate. Solve
 // the contact arc so its forward projection follows the actual lateral
 // normal rather than placing the breast root at the apex X coordinate.
 const apexAt=(s:number)=>{const q=chartPoint(center,s),n=q.normal,d=(q.smooth[0]-q.p[0])*n[0]+(q.smooth[1]-q.p[1])*n[1];return q.p[0]+Math.max(0,target.projectionMm+d)*n[0];};
 let low=0,high=center.max;for(let i=0;i<30;i++){const z=(low+high)/2;if(apexAt(z)<target.x)low=z;else high=z;}
 const s0=(low+high)/2,frac=s0/Math.max(1,center.max),steps=40,rows=14;
 const build=(g:number)=>{
  const verts:number[]=[],idx:number[]=[],up=Math.min(root.superiorMm*g,bounds[1]-target.y),down=Math.min(root.inferiorMm*g,target.y-bounds[0]);let corrected=0;
  const sample=(a:number,f:number,outer:boolean):Vec3=>{
   const co=Math.cos(a),si=Math.sin(a),y=target.y+f*si*(si>=0?up:down),c=chart(y),s=frac*c.max,
    requested=(co>=0?root.lateralMm:root.medialMm)*g,allowed=co>=0?Math.max(.1,c.max-s-1):Math.max(.1,s-1),radius=Math.min(requested,allowed);
   if(radius<requested-.01&&Math.abs(co)>.1)corrected++;
   const q=chartPoint(c,s+f*co*radius),p=q.p,n=q.normal,w=outer?cap(f*f):0,
    // Keep exact lower fascia contact. A smooth independent target is
    // blended locally across the cap rather than transferring a rib
    // edge to the exterior cap. Never place outer inside its base.
    delta=(q.smooth[0]-p[0])*n[0]+(q.smooth[1]-p[1])*n[1],d=Math.max(0,target.projectionMm+delta)*w;
   return [side*(p[0]+n[0]*d),y,p[1]+n[1]*d];
  };
  for(let j=0;j<steps;j++)verts.push(...sample(2*Math.PI*j/steps,1,false));
  let apex:Vec3=[0,0,0],contact:Vec3=[0,0,0];
  for(const surface of [false,true]){
   const first=verts.length/3;
   for(let k=1;k<rows;k++)for(let j=0;j<steps;j++)verts.push(...sample(2*Math.PI*j/steps,1-k/rows,surface));
   const pole=verts.length/3,p=sample(0,0,surface);verts.push(...p);if(surface)apex=p;else contact=p;
   for(let k=0;k<rows-1;k++)for(let j=0;j<steps;j++){const a=(k===0?0:first+(k-1)*steps)+j,b=(k===0?0:first+(k-1)*steps)+(j+1)%steps,c=first+k*steps+j,d=first+k*steps+(j+1)%steps;
    if(surface)idx.push(a,b,d,a,d,c);else idx.push(a,d,b,a,c,d);}
   for(let j=0;j<steps;j++){const a=first+(rows-2)*steps+j,b=first+(rows-2)*steps+(j+1)%steps;if(surface)idx.push(a,b,pole);else idx.push(a,pole,b);}
  }
  const mesh={positions:Float32Array.from(verts),indices:Uint32Array.from(idx)};let ml=volume(mesh);if(ml<0){for(let i=0;i<mesh.indices.length;i+=3)[mesh.indices[i+1],mesh.indices[i+2]]=[mesh.indices[i+2],mesh.indices[i+1]];ml=-ml;}
  return {mesh,ml,receipt:{sourceShapeN:root.sourceShapeN,targetVolumeMl:target.volumeMl,actualVolumeMl:ml,sourceProjectionMm:target.projectionMm,apex,contact,
   contactArcMm:s0,medialRootArcMm:Math.min(root.medialMm*g,s0-1),lateralRootArcMm:Math.min(root.lateralMm*g,center.max-s0-1),superiorRootMm:up,inferiorRootMm:down,rootCorrections:corrected,volumeResidualMl:ml-target.volumeMl,sourceScale:g*root.scale}};
 };
 let lo=.2,hi=1.0,best=build(hi);while(best.ml<target.volumeMl&&hi<2.5){hi*=1.25;best=build(hi);}
 for(let i=0;i<22;i++){const z=(lo+hi)/2,q=build(z);if(Math.abs(q.ml-target.volumeMl)<Math.abs(best.ml-target.volumeMl))best=q;if(q.ml<target.volumeMl)lo=z;else hi=z;}
 return {...best.mesh,receipt:best.receipt};
}
