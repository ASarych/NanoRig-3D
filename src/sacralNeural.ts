// Source-conditioned sacral cortex with a single communicating neural graph.
import type {Vec3,SexProfile} from './anatomy.ts';
import type {PelvisAnchors} from './pelvis.ts';
import {sacroiliacFacet} from './pelvicJointGeometry.ts';
type Field=(x:number,y:number,z:number)=>number;
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec3,k:number):Vec3=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(v:Vec3)=>mul(v,1/Math.hypot(...v));
const avg=(a:Vec3,b:Vec3)=>mul(add(a,b),.5);
const sat=(x:number)=>Math.max(0,Math.min(1,x));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
type Knot=[number,number];
type Section=[number,number];
const interpolate=(pairs:Knot[])=>{
 const sorted=[...pairs].sort((a,b)=>a[0]-b[0]);
 return (s:number)=>{
  let i=1;while(i<sorted.length-1&&s>sorted[i][0])i++;
  const [a,b]=sorted[i-1],[c,d]=sorted[i];
  return lerp(b,d,sat((s-a)/Math.max(1e-6,c-a)));
 };
};
export interface SacralOpening{level:number;side:-1|1;surface:'anterior'|'posterior';width:number;height:number;center:Vec3;axis:Vec3;path:Vec3[];}
export interface SacralNeuralGeometry {openings:SacralOpening[];canal:Vec3[];canalSections:Section[];hiatus:Vec3[];void:Field;outer:Field;field:Field;localField:Field;}
/** Intrinsic coordinates s (caudal) and v (posterior), based on measured
 * S1 and caudion. Every contour knot comes from a source landmark; a
 * rounded rectangular cross-section is an explicit unmeasured shape prior. */
export function sacralEnvelope(p:PelvisAnchors){
 const q=p.points,origin=avg(q[177],q[216]),end=avg(q[312],q[249]),caudal=unit(sub(end,origin)),posterior:Vec3=[0,-caudal[2],caudal[1]];
 const local=(p:Vec3):Vec3=>{const v=sub(p,origin);return [v[0],dot(v,caudal),dot(v,posterior)];};
 const world=(p:Vec3):Vec3=>add(add(add(origin,[p[0],0,0]),mul(caudal,p[1])),mul(posterior,p[2]));
 const L=(i:number)=>local(q[i]);
 const S1=L(177),S1b=L(216),floor=L(234),roof=L(255),bottomA=L(312),bottomP=L(249),alaTop=L(213)[1];
 const front=interpolate([[-15,S1[2]],...[177,294,297,300,303,306,309,312].map(i=>{const z=L(i);return [z[1],z[2]] as Knot;})]);
 // q234 is canal floor, not dorsal outer cortex. The measured 12.99 mm
 // inlet AP aperture plus an explicit 4 mm cortical wall gives the
 // inferred cranial roof knot; inferior dorsal knots are measured.
 const back=interpolate([[-15,S1b[2]+12.99+4],[floor[1],floor[2]+12.99+4],
  ...[240,243,246,255,249].map(i=>{const z=L(i);return [z[1],z[2]] as Knot;})]);
 const width=interpolate([213,210,252,318,315].map(i=>{const z=L(i);return [z[1],Math.abs(z[0])];}));
 const si=sacroiliacFacet(p),[siY0,siY1,siZ0,siZ1]=si.bounds;
 const facetCache=new Map<number,Map<number,{d:number;x:number}|null>>();
 const facetAt=(y:number,z:number)=>{
  if(y<siY0-3||y>siY1+3||z<siZ0-3||z>siZ1+3)return null;
  // Every transverse scan station reuses the same sagittal query.
  // Exact coordinate keys, no quantization of the measured field.
  let row=facetCache.get(y);if(!row){row=new Map();facetCache.set(y,row);}
  if(row.has(z))return row.get(z)!;
  const d=si.distance(y,z),q=d>3?null:{d,x:si.lateralX(y,z)};row.set(z,q);return q;
 };
 const baseLocal:Field=(x,s,v)=>{
  const f=front(s),b=back(s),r=Math.max(2,(b-f)/2),w=width(s);
  const k=Math.pow(Math.pow(Math.abs(x/w),4)+Math.pow(Math.abs((v-(f+b)/2)/r),4),.25)-1;
  // S1 endplate slope from the real anterior and posterior body points.
  // The elevated lateral alae retain the directly observed q213 extent.
  const cap=lerp(lerp(S1[1],S1b[1],sat((v-S1[2])/(S1b[2]-S1[2]))),alaTop,sat((Math.abs(x)-24)/16));
  const tip=lerp(bottomA[1],bottomP[1],sat((v-bottomA[2])/Math.max(1,bottomP[2]-bottomA[2])));
  return Math.max(k*Math.min(w,r),cap-s,s-tip);
 };
 // Reconstruct the lateral auricular plate from independent source
 // margin x coordinates. Union only this measured domain and retain
 // the original canal/openings and adjoining sacral body.
 const fieldLocal:Field=(x,s,v)=>{
  const base=baseLocal(x,s,v);if(Math.abs(x)<20)return base;
  const y=origin[1]+caudal[1]*s+posterior[1]*v,z=origin[2]+caudal[2]*s+posterior[2]*v,q=facetAt(y,z);
  if(!q)return base;
  const shell=Math.max(Math.abs(x)-q.x,24-Math.abs(x),q.d);
  return Math.min(base,shell);
 };
 const outer:Field=(x,y,z)=>fieldLocal(...local([x,y,z]));
 // Exact transverse support of the generated rounded section. The
 // cap slope is monotonic towards the elevated alae, so the lateral
 // extremum also determines whether that sagittal section exists.
 const lateralExtent=(y:number,z:number)=>{
  const [,s,v]=local([0,y,z]),f=front(s),b=back(s),r=Math.max(2,(b-f)/2);
  const n=Math.abs((v-(f+b)/2)/r);
  const q=facetAt(y,z),facet=q&&q.d<=0?q.x:0;
  if(n>=1)return facet;
  const x=width(s)*Math.pow(1-Math.pow(n,4),.25);
  return Math.max(facet,baseLocal(x*(1-1e-6),s,v)>1e-4?0:x);
 };
 return {origin,caudal,posterior,local,world,L,front,back,width,fieldLocal,outer,lateralExtent,floor,roof,bottomA,bottomP};
}
/** Saluja 108 dry sacra first/second apertures and 2016 sex-specific
 * posterior heights. The smaller lower-section width and ventral
 * taper are explicit cross-cohort shape priors, not fitted individual data. */
export function sacralNeuralGeometry(p:PelvisAnchors,sex:SexProfile):SacralNeuralGeometry{
 const env=sacralEnvelope(p),{L,world,local,front,back,fieldLocal,outer,roof,bottomP}=env,male=sex==='male';
 const ph=male?[12.52,7.70,6.98,6.79]:[11.92,7.07,6.59,6.06];
 const aw=[12.23,13.13,13.13*ph[2]/ph[1],13.13*ph[3]/ph[1]];
 const ah=[12.97,12.85,12.85*ph[2]/ph[1],12.85*ph[3]/ph[1]];
 const pw=[7.66,7.30,7.30*ph[2]/ph[1],7.30*ph[3]/ph[1]];
 const xa=[(30.10+aw[0])/2,(27.33+aw[1])/2,Math.abs(L(252)[0])*.56,Math.abs(L(318)[0])*.55];
 const xp=[(37.49+pw[0])/2,(30.47+pw[1])/2,Math.abs(L(252)[0])*.58,Math.abs(L(318)[0])*.57];
 // Match the physical superior/posterior station pairs in the same
 // caudal axis. Source transverse fusion lines define ventral landmarks.
 const stations=[294,297,303,306].map((id,i)=>(L(id)[1]+L([240,243,246,255][i])[1])/2);
 const inlet=L(216),apEnd=male?4.57:4.32;
 const canalS=[-16,0,...stations],canalW=[29.33,29.33,22,18,16,14],canalAP=[12.99,12.99,9,5.5,5,apEnd];
 const canalV=interpolate([[-16,inlet[2]+12.99/2],[0,inlet[2]+12.99/2],
  [env.floor[1],env.floor[2]+5.5],...stations.map((s,i)=>[s,lerp(front(s),back(s),i>=2?.54:.64)] as Knot)]);
 const cr=interpolate(canalS.map((s,i)=>[s,canalW[i]/2] as Knot)),ar=interpolate(canalS.map((s,i)=>[s,canalAP[i]/2] as Knot));
 const canal:Field=(x,s,v)=>{
  const r=cr(s),a=ar(s);return Math.max((Math.hypot(x/r,(v-canalV(s))/a)-1)*Math.min(r,a),s-stations[3]-4,-16-s);
 };
 const parts:Field[]=[canal],openings:SacralOpening[]=[];
 const hit=(s:number,x:number,sign:number)=>{
  const mid=(front(s)+back(s))/2;let lo=mid,hi=mid+sign*(back(s)-front(s)+10);
  if(fieldLocal(x,s,lo)>=0)throw new Error('No sacral cortex beneath aperture '+s+' '+x);
  for(let j=0;j<30;j++){const m=(lo+hi)/2;if(fieldLocal(x,s,m)<0)lo=m;else hi=m;}
  return (lo+hi)/2;
 };
 for(let i=0;i<4;i++)for(const side of [-1,1] as const){
  const s=stations[i],cv=canalV(s),rx=cr(s),xA=xa[i],xP=xp[i],xMid=(xA+xP)/2;
  const vA=hit(s,side*xA,-1),vP=hit(s,side*xP,1);
  // One anterior-to-posterior neural passage with measured apertures
  // and a narrower shared lateral root. This creates a tree, rather
  // than overlapping oblique caps with accidental additional cycles.
  const xAt=interpolate([[vA,xA],[cv,xMid],[vP,xP]]);
  const wAt=interpolate([[vA,aw[i]/2],[cv,3.3],[vP,pw[i]/2]]);
  const hAt=interpolate([[vA,ah[i]/2],[cv,2.8],[vP,ph[i]/2]]);
  parts.push((x,q,v)=>{
   const w=wAt(v),h=hAt(v);
   return (Math.hypot((side*x-xAt(v))/w,(q-s)/h)-1)*Math.min(w,h);
  });
  const root:Vec3=[side*rx*.42,s,cv],node:Vec3=[side*xMid,s,cv];
  const rt=i>=2?2.4:2.8,rv=i>=2?2.5:3.5;
  parts.push((x,q,v)=>Math.max((Math.hypot((q-s)/rt,(v-cv)/rv)-1)*rt,rx*.42-side*x,side*x-xMid));
  for(const surface of ['anterior','posterior'] as const){
   const ant=surface==='anterior',sign=ant?-1:1,w=(ant?aw:pw)[i],h=(ant?ah:ph)[i],x=side*(ant?xa:xp)[i],v=ant?vA:vP;
   const center:Vec3=[x,s,v],midV=lerp(cv,v,.5),seat:Vec3=[side*xAt(midV),s,midV],out:Vec3=[x,s,v+sign*12];
   openings.push({level:i+1,side,surface,width:w,height:h,center:world(center),axis:mul(env.posterior,sign),path:[root,node,seat,center,out].map(world)});
  }
 }
 // Dorsal sacral hiatus: q255 actual posterior roof end, caudal wedge
 // open to the terminal sacral edge; 6.48/17.70 mm apex/base width.
 const hs=roof[1]-1,he=bottomP[1]+4;
 const hiatus:Field=(x,s,v)=>{
  const a=sat((s-hs)/(he-hs)),w=lerp(6.48,17.70,a)/2;
  const lower=Math.max(front(s)+2,canalV(s)-apEnd/2);
  return Math.max(Math.abs(x)-w,hs-s,s-he,lower-v);
 };
 parts.push(hiatus);
 const voidLocal:Field=(x,s,v)=>{let f=Infinity;for(const t of parts)f=Math.min(f,t(x,s,v));return f;};
 const voidField:Field=(x,y,z)=>voidLocal(...local([x,y,z]));
 const localField:Field=(x,s,v)=>Math.max(fieldLocal(x,s,v),-voidLocal(x,s,v));
 const field:Field=(x,y,z)=>localField(...local([x,y,z]));
 return {openings,canal:canalS.map(s=>world([0,s,canalV(s)])),canalSections:canalW.map((w,i)=>[w/2,canalAP[i]/2]),
  hiatus:[world([0,hs+1,canalV(hs+1)]),world([0,(hs+he)/2,back((hs+he)/2)+2]),world([0,he,back(he)+2])],void:voidField,outer,field,localField};
}
