// Neutral body envelopes from the actual independent muscle/bone surfaces.
// Source anthropometry is an external reference, not a mesh deformation.
import {extractAnatomyLayer,type AnatomyVolume,type AnatomyRig,type Vec3} from './anatomy.ts';
import {vectorUnit,difference,dot,cross,move} from './postcranial.ts';
import {handWorld} from './hand.ts';
import {buildBodySoftTissue,type BodySoftTissue,type TissueMesh,type BodyRegion} from './bodySoftTissue.ts';

type Side='left'|'right';
export type EnvelopeRegion=BodyRegion|'hand'|'foot';
type Pt=[number,number];
export interface EnvelopeRing {p:Vec3;u:Vec3;v:Vec3;axis:Vec3;inner:number[];fat:number[];skin:number[];fatMm:number;skinMm:number;tag?:string;}
export interface EnvelopePart {id:string;region:EnvelopeRegion;side?:Side;rings:EnvelopeRing[];skinMesh:TissueMesh;fatMesh:TissueMesh;}
export interface BodyEnvelope {parts:EnvelopePart[];girths:Record<string,number>;sourceTargets:BodySoftTissue['externalTargets'];}
interface Station {p:Vec3;a:number;b:number;region:EnvelopeRegion;tag?:string;fatScale?:number;}
const N=40;
const mul=(a:Vec3,t:number)=>move([0,0,0],a,t),add=(a:Vec3,b:Vec3)=>move(a,b,1);
const lerp=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const dist=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
const qside=(s:Side)=>s==='left'?1:-1;
function point(m:TissueMesh,i:number):Vec3{return [m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];}
function convexHull(p:Pt[]):Pt[]{
 p.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross2=(a:Pt,b:Pt,c:Pt)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const lower:Pt[]=[],upper:Pt[]=[];
 for(const q of p){while(lower.length>1&&cross2(lower.at(-2)!,lower.at(-1)!,q)<=1e-7)lower.pop();lower.push(q);}
 for(let i=p.length-1;i>=0;i--){const q=p[i];while(upper.length>1&&cross2(upper.at(-2)!,upper.at(-1)!,q)<=1e-7)upper.pop();upper.push(q);}
 return lower.slice(0,-1).concat(upper.slice(0,-1));
}
function radialHull(hull:Pt[],angle:number){
 const d:Pt=[Math.cos(angle),Math.sin(angle)];let r=0;
 for(let j=0;j<hull.length;j++){
  const a=hull[j],b=hull[(j+1)%hull.length],e:Pt=[b[0]-a[0],b[1]-a[1]];
  const det=d[0]*e[1]-d[1]*e[0];if(Math.abs(det)<1e-9)continue;
  const t=(a[0]*e[1]-a[1]*e[0])/det,s=(a[0]*d[1]-a[1]*d[0])/det;
  if(t>=0&&s>=-1e-7&&s<=1+1e-7)r=Math.max(r,t);
 }
 return r;
}
const skinThickness:Record<EnvelopeRegion,number>={torso:1.91,shoulder:2.02,upperArm:2.02,forearm:1.7048,thigh:1.55,calf:1.865,hip:1.91,hand:1.55,foot:1.55};
function fatMm(soft:BodySoftTissue,region:EnvelopeRegion){return region==='hand'||region==='foot'?1.7:soft.fatThicknessMm[region];}
function neutralFat(r:AnatomyRig,region:EnvelopeRegion){
 const male=r.params.sexProfile==='male',u=male?5.290124977211:11.705426482908,t=male?7.512026957654:17.345828929358;
 const f={upperArm:u,forearm:u*.65,thigh:t,calf:t*.55,torso:(u+t)*.55,hip:t*1.1,shoulder:u*.9,hand:1.7,foot:1.7};
 return f[region];
}
function makeRing(rig:AnatomyRig,soft:BodySoftTissue,s:Station,axis:Vec3,u:Vec3,v:Vec3,meshes:TissueMesh[],slab:number){
 const skin=skinThickness[s.region],fat=fatMm(soft,s.region)*(s.fatScale??1),base=neutralFat(rig,s.region)*(s.fatScale??1);
 const a=Math.max(1,s.a-base-skin),b=Math.max(1,s.b-base-skin),p:Pt[]=[];
 for(let j=0;j<N;j++){const q=2*Math.PI*j/N;p.push([a*Math.cos(q),b*Math.sin(q)]);}
 for(const m of meshes)for(let i=0;i<m.positions.length/3;i++){
  const q=difference(point(m,i),s.p);
  if(Math.abs(dot(q,axis))>slab)continue;
  const x=dot(q,u),y=dot(q,v);
  // A point belongs to the selected region's actual source geometry.
  // Avoid accepting distant vertices that are geometrically nearer
  // another joined limb at the axilla / groin.
  if(Math.hypot(x,y)>Math.max(s.a,s.b)*2.4+35)continue;
  p.push([x,y]);
 }
 const h=convexHull(p),raw=Array.from({length:N},(_,j)=>radialHull(h,2*Math.PI*j/N));
 // Smooth only outward: never reduce the actual convex support.
 const inner=raw.map((a,j)=>Math.max(a,(a*2+raw[(j+N-1)%N]+raw[(j+1)%N])/4));
 const outerFat=inner.map(x=>x+fat),outerSkin=outerFat.map(x=>x+skin);
 return {p:s.p,u,v,axis,inner,fat:outerFat,skin:outerSkin,fatMm:fat,skinMm:skin,tag:s.tag};
}
function surfaceVolume(m:TissueMesh){
 const o=point(m,0);let v=0;
 for(let i=0;i<m.indices.length;i+=3){
  const a=difference(point(m,m.indices[i]),o),b=difference(point(m,m.indices[i+1]),o),c=difference(point(m,m.indices[i+2]),o);
  v+=dot(a,cross(b,c));
 }return v;
}
function surfaceMesh(rings:EnvelopeRing[],layer:'skin'|'fat'):TissueMesh{
 const p:number[]=[],idx:number[]=[];
 const write=(key:'inner'|'fat'|'skin')=>{
  const off=p.length/3;
  for(const r of rings)for(let j=0;j<N;j++){
   const a=2*Math.PI*j/N,v=add(r.p,add(mul(r.u,r[key][j]*Math.cos(a)),mul(r.v,r[key][j]*Math.sin(a))));
   p.push(...v);
  }return off;
 };
 const outer=write(layer),n=rings.length;
 const connect=(offset:number,reverse:boolean)=>{
  for(let j=0;j<n-1;j++)for(let k=0;k<N;k++){
   const a=offset+j*N+k,b=offset+j*N+(k+1)%N,c=a+N,d=b+N;
   if(reverse)idx.push(a,d,b,a,c,d);else idx.push(a,b,d,a,d,c);
  }
 };
 connect(outer,false);
 if(layer==='fat'){
  const inside=write('inner');connect(inside,true);
  for(let j=0;j<N;j++){
   const a=j,b=(j+1)%N,c=inside+j,d=inside+(j+1)%N;
   idx.push(a,c,d,a,d,b);
   const e=(n-1)*N+j,f=(n-1)*N+(j+1)%N,g=inside+e,h=inside+f;
   idx.push(e,f,h,e,h,g);
  }
 }else{
  const lo=p.length/3;p.push(...rings[0].p);const hi=p.length/3;p.push(...rings.at(-1)!.p);
  for(let j=0;j<N;j++){idx.push(lo,(j+1)%N,j);idx.push(hi,(n-1)*N+j,(n-1)*N+(j+1)%N);}
 }
 const m={positions:new Float32Array(p),indices:new Uint32Array(idx)};
 if(surfaceVolume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
 return m;
}
function refine(stations:Station[],maximum=28){
 const out:Station[]=[stations[0]];
 for(let i=1;i<stations.length;i++){
  const a=stations[i-1],b=stations[i],n=Math.max(1,Math.ceil(dist(a.p,b.p)/maximum));
  for(let j=1;j<n;j++){const t=j/n;out.push({p:lerp(a.p,b.p,t),a:a.a+(b.a-a.a)*t,b:a.b+(b.b-a.b)*t,
   region:t<.5?a.region:b.region,fatScale:(a.fatScale??1)+((b.fatScale??1)-(a.fatScale??1))*t});}
  out.push(b);
 }return out;
}
function makePart(r:AnatomyRig,soft:BodySoftTissue,id:string,region:EnvelopeRegion,side:Side|undefined,stations:Station[],meshes:TissueMesh[],torso=false){
 const s=refine(stations),rings=s.map((st,i)=>{
  const prev=s[Math.max(0,i-1)].p,next=s[Math.min(s.length-1,i+1)].p;
  const axis:Vec3=torso?[0,1,0]:vectorUnit(difference(next,prev));
  const ref:Vec3=Math.abs(axis[2])>.92?[0,1,0]:[0,0,1];
  const u:Vec3=torso?[1,0,0]:vectorUnit(cross(ref,axis)),v:Vec3=torso?[0,0,1]:vectorUnit(cross(axis,u));
  const slab=Math.max(10,Math.min(30,dist(prev,next)*.26+6));
  return makeRing(r,soft,st,axis,u,v,meshes,slab);
 });
 // Angular hulls are exact support at emitted stations. Expand between
 // neighboring stations slightly to avoid sharp inter-station creases.
 const lower=rings.map(q=>q.inner.slice());
 for(let pass=0;pass<3;pass++){
  const prev=rings.map(q=>q.inner.slice());
  for(let i=1;i<rings.length-1;i++)for(let j=0;j<N;j++){
   const inner=Math.max(lower[i][j],(prev[i-1][j]+2*prev[i][j]+prev[i+1][j])/4);
   rings[i].inner[j]=inner;rings[i].fat[j]=inner+rings[i].fatMm;rings[i].skin[j]=rings[i].fat[j]+rings[i].skinMm;
  }
 }
 return {id,region,side,rings,skinMesh:surfaceMesh(rings,'skin'),fatMesh:surfaceMesh(rings,'fat')};
}
function circumference(r:EnvelopeRing){
 let c=0;
 for(let j=0;j<N;j++){const a=2*Math.PI*j/N,b=2*Math.PI*(j+1)/N,ra=r.skin[j],rb=r.skin[(j+1)%N];
  c+=Math.hypot(ra*Math.cos(a)-rb*Math.cos(b),ra*Math.sin(a)-rb*Math.sin(b));
 }return c;
}
function subset(m:TissueMesh,predicate:(p:Vec3)=>boolean):TissueMesh{
 const p:number[]=[];for(let i=0;i<m.positions.length;i+=3){const q:Vec3=[m.positions[i],m.positions[i+1],m.positions[i+2]];if(predicate(q))p.push(...q);}
 return {positions:new Float32Array(p),indices:new Uint32Array(0)};
}
function pointSegmentDistance(p:Vec3,a:Vec3,b:Vec3){const d=difference(b,a),t=clamp(dot(difference(p,a),d)/Math.max(1e-9,dot(d,d)),0,1);return dist(p,move(a,d,t));}
function torsoPart(r:AnatomyRig,soft:BodySoftTissue){
 const b=r.body,e=soft.externalTargets,hipX=e.hipbreadth/2,hipZ=e.buttockdepth/2,waistX=e.waistbreadth/2,waistZ=e.waistdepth/2,
  chestX=e.chestbreadth/2,chestZ=e.chestdepth/2,neck=e.neckcircumference/(2*Math.PI);
 const meshes=[...soft.boneMeshes.entries()].filter(([id])=>id.includes('.rib')||id.startsWith('sternum')||id.endsWith('osCoxae')||/^[CTL]\d/.test(id)).map(x=>x[1]);
 meshes.push(...soft.cartilageMeshes.filter(m=>m.kind==='costal'||m.kind==='disc'||m.kind==='laryngeal'));
 const muscles=soft.muscles.filter(m=>m.region==='torso'||m.region==='hip'||m.region==='shoulder');
 const pointsForCenter=meshes;
 function centerZ(y:number,fallback:number){
  let lo=Infinity,hi=-Infinity;
  for(const m of pointsForCenter)for(let i=0;i<m.positions.length;i+=3){if(Math.abs(m.positions[i+1]-y)<20){lo=Math.min(lo,m.positions[i+2]);hi=Math.max(hi,m.positions[i+2]);}}
  return Number.isFinite(lo)?(lo+hi)/2:fallback;
 }
 const neckY=b.headOrigin[1]-122*r.sy,neckZ=b.headOrigin[2]-18*r.sz;
 const shoulderX=Math.abs(b.left.shoulder[0]);
 const specs:[number,number,number,EnvelopeRegion,string?,number?][]=[
  [b.pelvis[1]-78,hipX*.68,hipZ*.76,'hip',undefined,.8],
  [b.pelvis[1]-22,hipX,hipZ,'hip','buttockcircumference'],
  [b.pelvis[1]+42,hipX*.93,hipZ*.86,'hip'],
  [b.lumbar[1]+15,waistX,waistZ,'torso','waistcircumference'],
  [b.thoraxLow[1],waistX*.7+chestX*.3,waistZ*.7+chestZ*.3,'torso'],
  [b.thoraxMid[1]+5,chestX,chestZ,'torso','chestcircumference'],
  [b.thoraxTop[1]-22,Math.max(chestX*.93,shoulderX*.81),chestZ*.79,'shoulder'],
  [b.thoraxTop[1]+26,shoulderX*.63,chestZ*.62,'shoulder'],
  [b.neckBase[1]+10,neck*1.15,neck*1.04,'shoulder'],
  [neckY,neck,neck,'shoulder','neckcircumference',.55],
 ];
 const stations=specs.map(([y,a,z,region,tag,fatScale]):Station=>({p:[0,y,y>=b.neckBase[1]+10?neckZ:centerZ(y,b.pelvis[2])],a,b:z,region,tag,fatScale}))
  .sort((a,b)=>a.p[1]-b.p[1]);
 // Near neck, forearm/shoulder extremity vertices are not a torso
 // surface. Only torso/hip tissue points are used to avoid widening
 // the collar from the deltoid's arm cap.
 // Torso anatomy ends at the axilla, not at the distal insertion
 // on the arm. Assign lateral portions of crossing muscles to the
 // actual arm shell rather than inflating chest/neck girth.
 const torsoLimit=(y:number)=>{
  if(y>=b.neckBase[1]+8)return neck*1.18;
  if(y>=b.thoraxTop[1]-35)return shoulderX*.95;
  if(y>=b.thoraxLow[1])return chestX*1.13+15;
  if(y>=b.lumbar[1])return waistX*1.12+12;
  return hipX*1.12+12;
 };
 const torsoMuscles=muscles.filter(m=>m.name!=='Deltoid').map(m=>subset(m,p=>Math.abs(p[0])<=torsoLimit(p[1])+(m.name==='Latissimus dorsi'?20:0)));
 return makePart(r,soft,'torso','torso',undefined,stations,[...meshes,...torsoMuscles],true);
}
function limbPart(r:AnatomyRig,soft:BodySoftTissue,s:Side,arm:boolean){
 const b=r.body[s],e=soft.externalTargets,side=qside(s);
 const circle=(c:number)=>c/(2*Math.PI);
 const row=(p:Vec3,a:number,b:number,region:EnvelopeRegion,tag?:string,fatScale?:number):Station=>({p,a,b,region,tag,fatScale});
 let stations:Station[],regions:BodyRegion[],ids:string[];
 if(arm){
  const u=circle(e.bicepscircumferenceflexed),f=circle(e.forearmcircumferenceflexed),w=circle(e.wristcircumference);
  const h=r.longBones.find(x=>x.id===s+'.humerus')!;
  const elbow=Math.max(h.distalDiameters[0]/2+5,u*.68);
  stations=[row(lerp(b.clavicleEnd,b.shoulder,.42),u*.95,u*.88,'shoulder'),
   row(b.shoulder,u*1.04,u*.94,'shoulder'),row(lerp(b.shoulder,b.elbow,.35),u,u*1.04,'upperArm','bicepscircumferenceflexed'),
   row(lerp(b.shoulder,b.elbow,.72),u*.78,u*.86,'upperArm'),row(b.elbow,elbow,elbow*.9,'upperArm',undefined,.55),
   row(lerp(b.elbow,b.wrist,.27),f,f*.99,'forearm','forearmcircumferenceflexed'),
   row(lerp(b.elbow,b.wrist,.68),f*.76,f*.77,'forearm'),row(b.wrist,w*1.05,w*.95,'forearm','wristcircumference',.45)];
  regions=['shoulder','upperArm','forearm'];ids=[s+'.humerus',s+'.radius',s+'.ulna'];
 }else{
  const t=circle(e.thighcircumference),low=circle(e.lowerthighcircumference),calf=circle(e.calfcircumference),ank=circle(e.anklecircumference);
  const femur=r.longBones.find(x=>x.id===s+'.femur')!,tibia=r.longBones.find(x=>x.id===s+'.tibia')!,pat=r.patellae[s];
  const top=lerp(b.hip,b.trochanter,.4),upper=lerp(top,b.knee,.15);
  const front=pat.center[2]+pat.thickness/2+5,back=b.knee[2]-femur.distalDiameters[1]/2-5;
  const knee:Vec3=[b.knee[0],b.knee[1]+4,(front+back)/2];
  stations=[row(add(top,[0,22,0]),t*.96,t*.98,'hip',undefined,.7),
   row(upper,t,t*1.02,'thigh','thighcircumference'),row(lerp(upper,b.knee,.46),t*.80,t*.82,'thigh'),
   row(lerp(upper,b.knee,.72),low,low*1.03,'thigh','lowerthighcircumference'),
   row(knee,Math.max(femur.distalDiameters[0]/2+7,low*.78),(front-back)/2,'thigh',undefined,.42),
   row(lerp(b.knee,b.ankle,.23),calf*.93,calf*1.04,'calf'),row(lerp(b.knee,b.ankle,.36),calf,calf*1.04,'calf','calfcircumference'),
   row(lerp(b.knee,b.ankle,.73),calf*.66,calf*.68,'calf'),row(b.ankle,ank*1.08,ank*.92,'calf','anklecircumference',.45)];
  regions=['thigh','calf'];ids=[s+'.femur',s+'.tibia',s+'.fibula',pat.id];
 }
 // Include exact generated cortical support and named belly geometry.
 const meshes=ids.flatMap(id=>soft.boneMeshes.has(id)?[soft.boneMeshes.get(id)!]:[]);
 meshes.push(...soft.cartilageMeshes.filter(m=>m.side===s&&(m.kind==='articular'||m.kind==='meniscus')&&m.boneIds.some(id=>ids.includes(id))));
 for(const m of soft.muscles)if(m.side===s){
  if(arm){
   if(m.region==='upperArm'||m.region==='forearm'||m.name==='Deltoid'){
    const near=(p:Vec3)=>Math.min(pointSegmentDistance(p,b.shoulder,b.elbow),pointSegmentDistance(p,b.elbow,b.wrist))<circle(e.bicepscircumferenceflexed)*1.5+15;
    meshes.push(m,...m.tendonMeshes.map(q=>subset(q,near)));
   }
   else if(m.region==='shoulder'||m.region==='torso'){
    const near=(p:Vec3)=>pointSegmentDistance(p,b.shoulder,b.elbow)<=circle(e.bicepscircumferenceflexed)*1.2+10&&p[1]>=b.elbow[1]-5;
    meshes.push(subset(m,near),...m.tendonMeshes.map(q=>subset(q,near)));
   }
  }else if(regions.includes(m.region))meshes.push(m,...m.tendonMeshes);
 }
 return makePart(r,soft,s+(arm?'.arm':'.leg'),arm?'upperArm':'thigh',s,stations,meshes);
}
function extremityParts(r:AnatomyRig,soft:BodySoftTissue,s:Side){
 const h=r.hands[s],foot=r.feet[s],j=r.body[s],parts:EnvelopePart[]=[];
 const region='hand',hb=h.targets.handbreadth,hl=h.targets.handlength;
 const handMeshes=h.bones.filter(b=>b.kind==='carpal'||b.kind==='metacarpal').map(b=>soft.boneMeshes.get(b.id)!);
 const palm:Station[]=[
  {p:j.wrist,a:hb*.28,b:hb*.18,region},
  {p:handWorld(h,[0,hl*.15,0]),a:hb*.39,b:hb*.20,region},
  {p:handWorld(h,[0,hl*.29,0]),a:hb*.49,b:hb*.22,region},
  {p:handWorld(h,[0,hl*.44,0]),a:hb*.46,b:hb*.19,region},
 ];
 parts.push(makePart(r,soft,s+'.palm','hand',s,palm,handMeshes));
 for(let d=0;d<5;d++){
  const bones=h.bones.filter(b=>b.digit===d&&(d===0||b.kind!=='metacarpal')),meshes=bones.map(b=>soft.boneMeshes.get(b.id)!);
  const st:Station[]=[];
  for(const b of bones){
   const length=b.lengthMm,scale=clamp(length/28,.65,1.4);
   if(!st.length)st.push({p:b.start,a:7*scale,b:6*scale,region:'hand'});
   st.push({p:lerp(b.start,b.end,.50),a:6.3*scale,b:5.7*scale,region:'hand'});
   st.push({p:b.end,a:5.5*scale,b:4.8*scale,region:'hand'});
  }
  if(st.length>1)parts.push(makePart(r,soft,s+'.finger'+d,'hand',s,st,meshes));
 }
 const ext=foot.targets.external,heel=foot.heel,ball=foot.head[0][2],mid=foot.head[2][0];
 const heelY=foot.targets.heelPad+foot.targets.calcaneus[4]*.45,headY=Math.max(...foot.head.map(p=>p[1]));
 const fmesh=foot.bones.filter(x=>x.kind==='tarsal'||x.kind==='metatarsal').map(x=>soft.boneMeshes.get(x.id)!);
 const fs:Station[]=[
  {p:[heel[0],heelY,heel[2]+ext.heelbreadth*.28],a:ext.heelbreadth*.5,b:heelY,region:'foot'},
  {p:[heel[0],heelY,heel[2]+ext.footlength*.25],a:ext.heelbreadth*.48,b:heelY,region:'foot'},
  {p:[(heel[0]+mid)/2,heelY*.9,heel[2]+ext.footlength*.49],a:ext.footbreadthhorizontal*.36,b:heelY*.9,region:'foot'},
  {p:[mid,headY,ball-ext.footbreadthhorizontal*.11],a:ext.footbreadthhorizontal*.5,b:headY,region:'foot'},
  {p:[mid,headY*.82,ball+ext.footbreadthhorizontal*.04],a:ext.footbreadthhorizontal*.47,b:headY*.82,region:'foot'},
 ];
 parts.push(makePart(r,soft,s+'.foot','foot',s,fs,fmesh));
 for(let d=0;d<5;d++){
  const bones=foot.bones.filter(b=>b.digit===d&&b.kind!=='metatarsal'),meshes=bones.map(b=>soft.boneMeshes.get(b.id)!);
  const st:Station[]=[];
  for(const b of bones){
   const rad=d===0?9:6.2;
   if(!st.length)st.push({p:b.start,a:rad,b:rad*.72,region:'foot'});
   st.push({p:lerp(b.start,b.end,.55),a:rad*.9,b:rad*.65,region:'foot'});
   st.push({p:b.end,a:rad*.75,b:rad*.55,region:'foot'});
  }
  if(st.length>1)parts.push(makePart(r,soft,s+'.toe'+d,'foot',s,st,meshes));
 }
 return parts;
}
export function buildBodyEnvelope(r:AnatomyRig,soft=buildBodySoftTissue(r)):BodyEnvelope{
 const parts=[torsoPart(r,soft),...(['left','right'] as const).flatMap(s=>[limbPart(r,soft,s,true),limbPart(r,soft,s,false),...extremityParts(r,soft,s)])];
 const girths:Record<string,number>={};
 for(const p of parts)for(const q of p.rings)if(q.tag&&(!p.side||p.side==='left'))girths[q.tag]=circumference(q);
 return {parts,girths,sourceTargets:soft.externalTargets};
}

/** Rest-coordinate bindings to the existing 18-bone animation hierarchy.
 * This is a neutral soft-tissue preview, not a muscle dynamics solver. */
export function bodyBindingWeights(r:AnatomyRig,p:Vec3,region:EnvelopeRegion,side?:Side):[string,number][]{
 const b=r.body;
 const blend=(a:string,c:string,t:number):[string,number][]=>[[a,1-clamp(t,0,1)],[c,clamp(t,0,1)]];
 if(side){
  const s=side==='left'?'L':'R',j=b[side],y=p[1];
  if(region==='hand')return [['hand'+s,1]];
  if(region==='foot')return [['foot'+s,1]];
  if(region==='upperArm'||region==='forearm'||region==='shoulder'){
   if(y>j.shoulder[1]-35)return blend('upperArm'+s,'shoulder'+s,(y-j.shoulder[1]+35)/70);
   if(y>j.elbow[1]+28)return [['upperArm'+s,1]];
   if(y>j.elbow[1]-28)return blend('forearm'+s,'upperArm'+s,(y-j.elbow[1]+28)/56);
   if(y>j.wrist[1]+18)return [['forearm'+s,1]];
   return blend('hand'+s,'forearm'+s,(y-j.wrist[1]+18)/36);
  }
  if(region==='thigh'||region==='calf'||region==='hip'){
   if(y>j.hip[1]-65)return blend('thigh'+s,'root',(y-j.hip[1]+65)/105);
   if(y>j.knee[1]+35)return [['thigh'+s,1]];
   if(y>j.knee[1]-35)return blend('calf'+s,'thigh'+s,(y-j.knee[1]+35)/70);
   if(y>j.ankle[1]+24)return [['calf'+s,1]];
   return blend('foot'+s,'calf'+s,(y-j.ankle[1]+24)/48);
  }
 }
 const anchors:[string,number][]=[['root',b.pelvis[1]],['spine1',b.lumbar[1]],['spine2',b.thoraxLow[1]],
  ['chest',b.thoraxTop[1]],['neck',b.neckBase[1]],['head',b.headOrigin[1]-90*r.sy]];
 if(p[1]<=anchors[0][1])return [['root',1]];
 for(let i=1;i<anchors.length;i++)if(p[1]<=anchors[i][1]){
  const a=anchors[i-1],c=anchors[i];return blend(a[0],c[0],(p[1]-a[1])/Math.max(1,c[1]-a[1]));
 }
 return [['head',1]];
}

type Layer='skin'|'fat'|'inner';
interface Segment {a:EnvelopeRing;b:EnvelopeRing;dx:number;dy:number;dz:number;inv:number;}
interface PartField {part:EnvelopePart;segments:Segment[];lo:Vec3;hi:Vec3;blend:number;}
function partField(part:EnvelopePart):PartField{
 const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(const r of part.rings){
  const max=Math.max(...r.skin)+15;
  for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],r.p[j]-max);hi[j]=Math.max(hi[j],r.p[j]+max);}
 }
 const segments=part.rings.slice(1).map((b,i)=>{
  const a=part.rings[i],dx=b.p[0]-a.p[0],dy=b.p[1]-a.p[1],dz=b.p[2]-a.p[2];
  return {a,b,dx,dy,dz,inv:1/Math.max(1e-6,dx*dx+dy*dy+dz*dz)};
 });
 return {part,segments,lo,hi,blend:part.region==='hand'||part.region==='foot'?7:12};
}
function fieldsAt(f:PartField,x:number,y:number,z:number):[number,number,number]{
 let best=Infinity,t=0,seg=f.segments[0],qx=0,qy=0,qz=0,raw=0;
 const torso=f.part.id==='torso';
 if(torso){
  // Torso stations are horizontal anatomical slices, not planes
  // orthogonal to the zigzagging center-Z path. Nearest-axis selection
  // can lift the chest field through the neck when Z changes sharply.
  seg=f.segments.find(s=>y<=s.b.p[1])??f.segments.at(-1)!;
  raw=(y-seg.a.p[1])/Math.max(.001,seg.dy);t=clamp(raw,0,1);
  qx=x-seg.a.p[0]-seg.dx*t;qy=y-seg.a.p[1]-seg.dy*t;qz=z-seg.a.p[2]-seg.dz*t;
 }else for(const s of f.segments){
  const xx=x-s.a.p[0],yy=y-s.a.p[1],zz=z-s.a.p[2];
  const tt=(xx*s.dx+yy*s.dy+zz*s.dz)*s.inv,k=clamp(tt,0,1);
  const ax=xx-s.dx*k,ay=yy-s.dy*k,az=zz-s.dz*k,d=ax*ax+ay*ay+az*az;
  if(d<best){best=d;t=k;raw=tt;seg=s;qx=ax;qy=ay;qz=az;}
 }
 const {a,b}=seg,u0=a.u[0]+(b.u[0]-a.u[0])*t,u1=a.u[1]+(b.u[1]-a.u[1])*t,u2=a.u[2]+(b.u[2]-a.u[2])*t;
 const v0=a.v[0]+(b.v[0]-a.v[0])*t,v1=a.v[1]+(b.v[1]-a.v[1])*t,v2=a.v[2]+(b.v[2]-a.v[2])*t;
 const u=(qx*u0+qy*u1+qz*u2)/Math.hypot(u0,u1,u2),v=(qx*v0+qy*v1+qz*v2)/Math.hypot(v0,v1,v2);
 const radius=Math.hypot(u,v),angle=(Math.atan2(v,u)+2*Math.PI)%(2*Math.PI)*N/(2*Math.PI),j=Math.floor(angle),k=(j+1)%N,h=angle-j;
 const first=f.part.rings[0],last=f.part.rings.at(-1)!;
 // Enforce both global anatomical end planes regardless of which
 // bent centerline segment supplied the radial interpolation.
 const axial=Math.max(-dot(difference([x,y,z],first.p),first.axis),dot(difference([x,y,z],last.p),last.axis));
 // Extend endcaps modestly at anatomical joins. At distal tips a
 // rounded cap follows the section instead of a planar exposed disk.
 const terminal=f.part.id.includes('.finger')||f.part.id.includes('.toe');
 const pad=terminal?Math.min(6,Math.max(...a.skin)*.52):f.part.region==='hand'||f.part.region==='foot'?8:12;
 const calc=(layer:Layer)=>{
  const radial=(r:EnvelopeRing)=>r[layer][j]+(r[layer][k]-r[layer][j])*h;
  const r0=radial(a),r1=radial(b),delta=r1-r0;
  const i=f.segments.indexOf(seg),pre=i>0?radial(f.segments[i-1].a):r0,next=i+1<f.segments.length?radial(f.segments[i+1].b):r1;
  const slope=(d0:number,d1:number)=>d0*d1<=0?0:2*d0*d1/(d0+d1);
  const m0=i>0?slope(r0-pre,delta):delta,m1=i+1<f.segments.length?slope(delta,next-r1):delta;
  const rr=(2*t**3-3*t*t+1)*r0+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*r1+(t**3-t*t)*m1;
  if(axial<=0)return radius-rr;
  return Math.hypot(radius/Math.max(.1,rr),axial/pad)*rr-rr;
 };
 return [calc('skin'),calc('fat'),calc('inner')];
}
const smin=(a:number,b:number,k:number)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k*.25;};
export interface UnifiedBodyEnvelope {skin:TissueMesh;fat:TissueMesh;stepMm:number;skinField:(p:Vec3)=>number;binding:(p:Vec3)=>[string,number][];}
/** Join the actual radial sections in rest space using a local smooth
 * union. The extracted fat view is its outer interface; the individual
 * closed fat shells remain available in the part records. */
export function buildUnifiedBodyEnvelope(r:AnatomyRig,e:BodyEnvelope,step=5):UnifiedBodyEnvelope{
 const fs=e.parts.map(partField),lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(const f of fs)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],f.lo[j]);hi[j]=Math.max(hi[j],f.hi[j]);}
 for(let j=0;j<3;j++){lo[j]=Math.floor(lo[j]/step)*step;hi[j]=Math.ceil(hi[j]/step)*step;}
 const nx=Math.round((hi[0]-lo[0])/step)+1,ny=Math.round((hi[1]-lo[1])/step)+1,nz=Math.round((hi[2]-lo[2])/step)+1;
 const n=nx*ny*nz,skin=new Float32Array(n).fill(1e3),fat=new Float32Array(n).fill(1e3),sx=ny*nz;
 const index=(i:number,j:number,k:number)=>i*sx+j*nz+k;
 for(const f of fs){
  const a=f.lo.map((v,j)=>Math.max(0,Math.floor((v-lo[j])/step))),b=f.hi.map((v,j)=>Math.min([nx,ny,nz][j]-1,Math.ceil((v-lo[j])/step)));
  for(let i=a[0];i<=b[0];i++)for(let j=a[1];j<=b[1];j++)for(let k=a[2];k<=b[2];k++){
   const v=fieldsAt(f,lo[0]+i*step,lo[1]+j*step,lo[2]+k*step),ix=index(i,j,k);
   skin[ix]=smin(skin[ix],v[0],f.blend);fat[ix]=smin(fat[ix],v[1],f.blend);
  }
 }
 const sample=(arr:Float32Array,p:Vec3)=>{
  const x=clamp((p[0]-lo[0])/step,0,nx-1.0001),y=clamp((p[1]-lo[1])/step,0,ny-1.0001),z=clamp((p[2]-lo[2])/step,0,nz-1.0001);
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k;
  let v=0;for(let u=0;u<2;u++)for(let h=0;h<2;h++)for(let w=0;w<2;w++)v+=arr[index(i+u,j+h,k+w)]*(u?a:1-a)*(h?b:1-b)*(w?c:1-c);
  return v;
 };
 const grid={minX:lo[0],maxX:hi[0],minY:lo[1],maxY:hi[1],minZ:lo[2],maxZ:hi[2],step};
 const empty=new Float32Array(0);
 const extract=(arr:Float32Array)=>{
  const v:AnatomyVolume={rig:r,grid,nx,ny,nz,fields:{bone:arr,cranium:empty,mandible:empty,muscle:empty,cartilage:empty,fat:empty,skin:empty}};
  const m=extractAnatomyLayer(v,'bone','#ffffff',(x,y,z)=>sample(arr,[x,y,z]));
  return {positions:m.positions,indices:m.indices};
 };
 const binding=(p:Vec3):[string,number][]=>{
  const candidates=fs.filter(f=>p.every((v,j)=>v>=f.lo[j]&&v<=f.hi[j])).map(f=>({f,d:Math.abs(fieldsAt(f,...p)[0])})).sort((a,b)=>a.d-b.d);
  if(!candidates.length)return bodyBindingWeights(r,p,'torso');
  const first=candidates[0],second=candidates.find(c=>c.f.part.region!==first.f.part.region||c.f.part.side!==first.f.part.side);
  const w=bodyBindingWeights(r,p,first.f.part.region,first.f.part.side);
  if(!second||second.d-first.d>10)return w;
  const t=.5*(1-clamp((second.d-first.d)/10,0,1)),out=new Map<string,number>();
  for(const [id,v] of w)out.set(id,v*(1-t));
  for(const [id,v] of bodyBindingWeights(r,p,second.f.part.region,second.f.part.side))out.set(id,(out.get(id)??0)+v*t);
  const best=[...out.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=best.reduce((n,x)=>n+x[1],0);
  return best.map(([id,v])=>[id,v/sum]);
 };
 return {skin:extract(skin),fat:extract(fat),stepMm:step,skinField:p=>sample(skin,p),binding};
}
