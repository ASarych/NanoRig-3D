import {angularBin,forAngularBins} from './angularSupport.ts';
// Source-conditioned abdominal wall: three independently generated,
// non-overlapping radial sheets in a common anatomical coordinate frame.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {MuscleAttachment,MuscleGeometry,TissueMesh} from './bodySoftTissue.ts';
import type {WallMuscle} from './bodyWall.ts';
import type {VisceralVolume} from './visceralCavity.ts';
import {ABDOMINAL_WALL_FIT as FIT} from './abdominalWallFit.ts';
import {regionalMuscularity} from './bodyComposition.ts';
import {prepareSagittalProfile,prepareExternalTorsoDepthAt,sagittalProfile,axillaLandmark,externalTorsoDepthAt,naturalWaistLandmarkY} from './skinSurfaceFit.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {implicitSection,indexedTissueSurface} from './implicitSurface.ts';
import {dot,cross,difference} from './postcranial.ts';

type Side='left'|'right';
type Layer='Transversus abdominis'|'Internal oblique'|'External oblique';
const LAYERS:Layer[]=['Transversus abdominis','Internal oblique','External oblique'];
const N=64,DEG=Math.PI/N;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(x:number)=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[3*i],m.positions[3*i+1],m.positions[3*i+2]];
const dist=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
export function volume(m:TissueMesh){
 const o=pt(m,0);let v=0;
 for(let i=0;i<m.indices.length;i+=3)v+=dot(difference(pt(m,m.indices[i]),o),cross(difference(pt(m,m.indices[i+1]),o),difference(pt(m,m.indices[i+2]),o)));
 return v/6000;
}
function span(m:TissueMesh,k:number){let a=Infinity,b=-Infinity;for(let i=k;i<m.positions.length;i+=3){a=Math.min(a,m.positions[i]);b=Math.max(b,m.positions[i]);}return b-a;}
function maxAbs(m:TissueMesh,k:number){let a=0;for(let i=k;i<m.positions.length;i+=3)a=Math.max(a,Math.abs(m.positions[i]));return a;}
function piece(x:number,rows:readonly(readonly [number,number])[]){
 let i=1;while(i<rows.length-1&&x>rows[i][0])i++;
 const a=rows[i-1],b=rows[i];return mix(a[1],b[1],(x-a[0])/Math.max(.001,b[0]-a[0]));
}
type SourceRow=readonly [number,number,number,readonly (readonly [number,number])[]];
const sources=FIT.layers as unknown as Record<Layer,readonly SourceRow[]>;
function sourceAt(name:Layer,y:number,a:number){
 const rows=sources[name];if(y<rows[0][0]-1e-5||y>rows.at(-1)![0]+1e-5)return;
 let i=1;while(i<rows.length-1&&y>rows[i][0])i++;
 const u=rows[i-1],v=rows[i],t=clamp((y-u[0])/(v[0]-u[0]),0,1),lo=mix(u[1],v[1],t),hi=mix(u[2],v[2],t);
 if(a<lo-1e-8||a>hi+1e-8||hi-lo<1e-6)return;
 const f=clamp((a-lo)/(hi-lo),0,1),sample=(r:SourceRow,k:0|1)=>{
  const n=r[3].length,q=f*(n-1),j=Math.min(n-2,Math.floor(q));return mix(r[3][j][k],r[3][j+1][k],q-j);
 };
 return [mix(sample(u,0),sample(v,0),t),mix(sample(u,1),sample(v,1),t)] as const;
}
// Actual cortical triangle slices; each named closed bone supplies its
// own paired positive radial crossings. Never fill a convex hull across
// two independent bones or treat the whole pelvis as one solid.
type Tri={v:[Vec3,Vec3,Vec3];lo:number;hi:number;};
const BIN=4;
export type ObstacleKind='bone'|'deep'|'rectus'|'overlying'|'adjacent'|'viscera';
export type RadialObstacle={mesh:TissueMesh;kind:ObstacleKind;id?:string};
export function corticalBins(meshes:RadialObstacle[]){
 return meshes.map(({mesh:m,kind,id})=>{
  const bins=new Map<number,Tri[]>();
  if(m.implicit||m.queryIndexed&&m.indices.length)return {bins,kind,id,implicit:m.implicit??indexedTissueSurface(m)};
  for(let i=0;i<m.indices.length;i+=3){
   const v=[pt(m,m.indices[i]),pt(m,m.indices[i+1]),pt(m,m.indices[i+2])] as [Vec3,Vec3,Vec3],lo=Math.min(...v.map(q=>q[1])),hi=Math.max(...v.map(q=>q[1]));
   if(hi-lo<1e-8)continue;const t={v,lo,hi};
   for(let k=Math.floor(lo/BIN);k<=Math.floor(hi/BIN);k++){const q=bins.get(k)??[];q.push(t);bins.set(k,q);}
  }
  return {bins,kind,id,implicit:undefined};
 });
}
export type RadialInterval=[number,number,ObstacleKind,string?];
type Interval=RadialInterval;
export type RadialSection={kind:ObstacleKind;id?:string;segments:[number,number,number,number,number?,number?,number?][];};
/** The exact original triangle-plane intersection can be reused for
 * every ray through the same physical plane and center. No ray,
 * triangle or obstacle is approximated or omitted. */
const compiledSections=new WeakMap<ReturnType<typeof corticalBins>,Map<string,RadialSection[]>>();
const fastSections=new WeakSet<RadialSection[]>();
export function cortexSectionsAt(bins:ReturnType<typeof corticalBins>,y:number,z:number,withNormals=false,memoize=true):RadialSection[]{
 // Exact same solved physical plane and coordinate origin. Memoize the
 // result, not the anatomy; no rounding or shared-profile cache.
 const fast=memoize&&bins.some(q=>q.implicit),key=y+'|'+z+'|'+withNormals;
 let cache=fast?compiledSections.get(bins):undefined;
 if(fast&&!cache){cache=new Map();compiledSections.set(bins,cache);}
 const prior=cache?.get(key);if(prior){cache!.delete(key);cache!.set(key,prior);return prior;}
 const result=bins.map(({bins:bin,kind,id,implicit})=>{
  if(implicit)return {segments:implicitSection(implicit,y,z,withNormals),kind,id};
  const segments:RadialSection['segments']=[];
  for(const {v,lo,hi} of bin.get(Math.floor(y/BIN))??[]){
   if(y<lo||y>hi)continue;const h:Vec3[]=[];
   for(let i=0;i<3;i++){const a=v[i],b=v[(i+1)%3];if((a[1]<y)===(b[1]<y)||a[1]===b[1])continue;const t=(y-a[1])/(b[1]-a[1]);h.push([mix(a[0],b[0],t),y,mix(a[2],b[2],t)-z]);}
   if(h.length===2){
    const q:RadialSection['segments'][number]=[h[0][0],h[0][2],h[1][0],h[1][2]];
    if(withNormals){const a=difference(v[1],v[0]),b=difference(v[2],v[0]),n=cross(a,b),l=Math.hypot(...n);if(l>1e-9)q.push(n[0]/l,n[1]/l,n[2]/l);}
    segments.push(q);
   }
  }
  return {segments,kind,id};
 });
 if(cache){cache.set(key,result);fastSections.add(result);if(cache.size>32)cache.delete(cache.keys().next().value!);}
 return result;
}
const ANGULAR_BINS=64,typeAngles=new WeakMap<RadialSection[],{queries:number;bins?:RadialSection['segments'][][]}>();
function candidates(sections:RadialSection[],x:number,z:number):RadialSection['segments'][]|undefined{
 if(!fastSections.has(sections)||!Number.isFinite(x+z)||Math.hypot(x,z)<1e-12)return undefined;
 let q=typeAngles.get(sections);if(!q){q={queries:0};typeAngles.set(sections,q);}
 if(++q.queries<2)return undefined;
 if(!q.bins)q.bins=sections.map(({segments})=>{
  const bins=Array.from({length:ANGULAR_BINS},()=>[] as RadialSection['segments']);
  for(const s of segments)forAngularBins(s[0],s[1],s[2],s[3],ANGULAR_BINS,0,j=>bins[j].push(s));
  return bins;
 });
 const j=angularBin(x,z,ANGULAR_BINS);return q.bins.map(b=>b[j]);
}
export function cortexFromSections(sections:RadialSection[],xDir:number,zDir:number):Interval[]{
 const intervals:Interval[]=[],maybe=candidates(sections,xDir,zDir);
 for(let i=0;i<sections.length;i++){
  const {segments,kind,id}=sections[i],hits:number[]=[];
  for(const [x,z,bx,bz]of maybe?.[i]??segments){
   const dx=bx-x,dz=bz-z,det=xDir*dz-zDir*dx;
   if(Math.abs(det)<1e-10)continue;
   const rr=(x*dz-z*dx)/det,w=(x*zDir-z*xDir)/det;
   if(rr>=0&&w>=0&&w<=1)hits.push(rr);
  }
  const h=hits.sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>.001);
  if(h.length%2)h.unshift(0);
  for(let j=0;j+1<h.length;j+=2)if(h[j+1]-h[j]>.01)intervals.push([h[j],h[j+1],kind,id]);
 }
 return intervals.sort((a,b)=>a[0]-b[0]);
}
// Actual protected radial cortical intervals. The normal-based ray
// clearance is a numerical geometric proxy; near a grazing hit the
// capped conversion avoids an arbitrarily huge radial barrier.
export function cortexProtectedIntervals(sections:RadialSection[],xDir:number,zDir:number):[number,number][]{
 const intervals:[number,number][]=[],maybe=candidates(sections,xDir,zDir);
 for(let i=0;i<sections.length;i++){
  const {segments,kind}=sections[i],hits:{r:number;pad:number}[]=[],reserve=kind==='bone'?.32:.22;
  for(const [x,z,bx,bz,nx,,nz]of maybe?.[i]??segments){
   const dx=bx-x,dz=bz-z,det=xDir*dz-zDir*dx;if(Math.abs(det)<1e-10)continue;
   const rr=(x*dz-z*dx)/det,w=(x*zDir-z*xDir)/det;if(rr<0||w<0||w>1)continue;
   const cosine=nx!==undefined&&nz!==undefined?Math.abs(nx*xDir+nz*zDir):Math.abs(det)/Math.max(1e-9,Math.hypot(dx,dz));
   hits.push({r:rr,pad:reserve/Math.max(.20,cosine)});
  }
  hits.sort((a,b)=>a.r-b.r);const h:{r:number;pad:number}[]=[];
  for(const q of hits){const last=h.at(-1);if(last&&q.r-last.r<=.001)last.pad=Math.max(last.pad,q.pad);else h.push({...q});}
  if(h.length%2)h.unshift({r:0,pad:reserve});
  for(let j=0;j+1<h.length;j+=2)if(h[j+1].r-h[j].r>.01)intervals.push([Math.max(0,h[j].r-h[j].pad),h[j+1].r+h[j+1].pad]);
 }
 return unionRadialIntervals(intervals);
}
export function unionRadialIntervals(values:readonly (readonly [number,number])[]):[number,number][]{
 const out:[number,number][]=[];
 for(const [a,b]of values.slice().sort((a,b)=>a[0]-b[0])){if(b<=a)continue;const old=out.at(-1);if(old&&a<=old[1]+1e-6)old[1]=Math.max(old[1],b);else out.push([a,b]);}
 return out;
}
export function cortexAt(bins:ReturnType<typeof corticalBins>,y:number,z:number,xDir:number,zDir:number):Interval[]{
 return cortexFromSections(cortexSectionsAt(bins,y,z),xDir,zDir);
}
export type RadialSheetCell={y:number;z:number;x?:number;dx:number;dz:number;metric:number;sourceY:number;sourceAngle:number;cortex:Interval[];};
type Cell=RadialSheetCell;
export type RadialSheetNode={inner:number;thickness:number;prior:number;cell:Cell;};
type Node=RadialSheetNode;
export function point(n:Node,outer:boolean):Vec3{const x=n.inner+(outer?n.thickness:0),c=n.cell;return [(c.x??0)+c.dx*x,c.y,c.z+c.dz*x];}
export function shell(nodes:(Node|undefined)[][],splitPointContacts=false){
 const h=nodes.length,w=nodes[0].length,tri:number[][]=[],id=(i:number,j:number)=>i*w+j,valid=(i:number,j:number)=>!!nodes[i][j];
 for(let i=0;i<h-1;i++)for(let j=0;j<w-1;j++){
  const a=id(i,j),b=id(i,j+1),c=id(i+1,j+1),d=id(i+1,j),v=[valid(i,j),valid(i,j+1),valid(i+1,j+1),valid(i+1,j)];
  const ids=[a,b,c,d],keep=ids.filter((_,k)=>v[k]);
  if(keep.length===4)tri.push([a,b,c],[a,c,d]);else if(keep.length===3)tri.push(keep);
 }
 // A donor chart can have diagonal-only contacts between separate
 // patches. Split their vertex fans, keeping the actual coordinates
 // and triangles unchanged, rather than adding a nonmanifold join.
 let next=h*w;const aliases=new Map<number,number>();
 if(splitPointContacts){
  const incidence=new Map<number,number[]>();
  for(let i=0;i<tri.length;i++)for(const n of tri[i]){const a=incidence.get(n)??[];a.push(i);incidence.set(n,a);}
  for(const [n,faces]of incidence){
   const unseen=new Set(faces);let fan=0;
   while(unseen.size){
    const active=[unseen.values().next().value!];unseen.delete(active[0]);
    for(let i=0;i<active.length;i++)for(const other of [...unseen])if(tri[active[i]].some(v=>v!==n&&tri[other].some(w=>(aliases.get(w)??w)===(aliases.get(v)??v)))){active.push(other);unseen.delete(other);}
    if(fan++){const id=next++;aliases.set(id,n);for(const k of active)tri[k]=tri[k].map(v=>v===n?id:v);}
   }
  }
 }
 const used=[...new Set(tri.flat())],map=new Map(used.map((v,i)=>[v,i])),p:number[]=[],ix:number[]=[],M=used.length;
 for(const outer of [false,true])for(const id of used){const n=aliases.get(id)??id;p.push(...point(nodes[Math.floor(n/w)][n%w]!,outer));}
 const edges=new Map<string,{a:number;b:number;count:number}>();
 for(const q of tri){
  const [a,b,c]=q.map(k=>map.get(k)!);ix.push(a,c,b,a+M,b+M,c+M);
  for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=Math.min(u,v)+':'+Math.max(u,v),e=edges.get(k);if(e)e.count++;else edges.set(k,{a:u,b:v,count:1});}
 }
 for(const {a,b,count} of edges.values())if(count===1)ix.push(a,b,b+M,a,b+M,a+M);
 const m={positions:Float32Array.from(p),indices:Uint32Array.from(ix)};if(volume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
 return m;
}
function tet6(ax:number,ay:number,az:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number){
 return ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx);
}
function prism6(a:Node,b:Node,c:Node){
 const ca=a.cell,cb=b.cell,cc=c.cell;
 const a0x=(ca.x??0)+ca.dx*a.inner,a0y=ca.y,a0z=ca.z+ca.dz*a.inner;
 const b0x=(cb.x??0)+cb.dx*b.inner,b0y=cb.y,b0z=cb.z+cb.dz*b.inner;
 const c0x=(cc.x??0)+cc.dx*c.inner,c0y=cc.y,c0z=cc.z+cc.dz*c.inner;
 const ao=a.inner+a.thickness,bo=b.inner+b.thickness,co=c.inner+c.thickness;
 const a1x=(ca.x??0)+ca.dx*ao,a1y=ca.y,a1z=ca.z+ca.dz*ao;
 const b1x=(cb.x??0)+cb.dx*bo,b1y=cb.y,b1z=cb.z+cb.dz*bo;
 const c1x=(cc.x??0)+cc.dx*co,c1y=cc.y,c1z=cc.z+cc.dz*co;
 return tet6(b0x-a0x,b0y-a0y,b0z-a0z,c0x-a0x,c0y-a0y,c0z-a0z,a1x-a0x,a1y-a0y,a1z-a0z)
  +tet6(c0x-b0x,c0y-b0y,c0z-b0z,a1x-b0x,a1y-b0y,a1z-b0z,b1x-b0x,b1y-b0y,b1z-b0z)
  +tet6(a1x-c0x,a1y-c0y,a1z-c0z,b1x-c0x,b1y-c0y,b1z-c0z,c1x-c0x,c1y-c0y,c1z-c0z);
}
/** Exact closed-shell volume (mL) of a radial sheet grid without allocating triangles. */
export function shellVolume(nodes:(Node|undefined)[][]):number{
 const h=nodes.length,w=nodes[0].length;let sum=0;
 for(let i=0;i<h-1;i++)for(let j=0;j<w-1;j++){
  const a=nodes[i][j],b=nodes[i][j+1],c=nodes[i+1][j+1],d=nodes[i+1][j];
  if(a&&b&&c&&d){sum+=prism6(a,b,c)+prism6(a,c,d);}
  else{
   const k=(a?1:0)+(b?1:0)+(c?1:0)+(d?1:0);
   if(k===3){
    if(!a)sum+=prism6(b!,c!,d!);
    else if(!b)sum+=prism6(a,c!,d!);
    else if(!c)sum+=prism6(a,b,d!);
    else sum+=prism6(a,b,c);
   }
  }
 }
 return Math.abs(sum)/6000;
}
function pack(prior:number,th:number,lower:number,intervals:Interval[],layer:Layer){
 const start=Math.max(prior,lower,.3),reserve=(kind:ObstacleKind)=>kind==='bone'?.32:.22;
 const forbidden=intervals.map(([a,b,k])=>({lo:a-th-reserve(k),hi:b+reserve(k),kind:k,a,b}));
 const valid=(x:number)=>x>=Math.max(lower,.3)-1e-8&&forbidden.every(q=>x<=q.lo+1e-8||x>=q.hi-1e-8);
 if(valid(start))return start;
 // Solve feasible radial placement against all actual obstacles at
 // once: sequential push-and-pull can oscillate between two layers.
 const possible=[start,Math.max(lower,.3),...forbidden.flatMap(q=>[q.lo,q.hi])].filter(valid);
 const penalty=(x:number)=>{
  let s=Math.abs(x-prior);
  for(const q of forbidden)if(start>q.lo&&start<q.hi){
   // Anatomical order: quadratus lies deep, rectus is anterior to
   // deep sheets, latissimus/pectoralis overlie the abdominal wall.
   const wantOutside=q.kind==='viscera'||q.kind==='deep'||q.kind==='rectus'&&layer==='External oblique'||q.kind==='bone'&&layer==='External oblique',
    wantInside=q.kind==='overlying'||q.kind==='rectus'&&layer!=='External oblique';
   if(wantOutside&&x<=q.lo)s+=Math.min(12,q.hi-q.lo);
   if(wantInside&&x>=q.hi)s+=Math.min(12,q.hi-q.lo);
  }return s;
 };
 possible.sort((a,b)=>penalty(a)-penalty(b));
 return possible[0]??Math.max(start,...forbidden.map(q=>q.hi)); 
}
function localThickness(r:AnatomyRig,side:Side,name:Layer){
 const m=r.params.sexProfile==='male',left=side==='left';
 return name==='Internal oblique'?(m?(left?8.5:8.9):(left?5.8:6.1)):name==='Transversus abdominis'?(m?(left?3.8:4.5):(left?3.3:3.5)):(m?(left?5.4:5.7):4.8);
}
// Tahan Table 1 measured sex/side SD (not a fabricated percentage).
function localThicknessSD(r:AnatomyRig,side:Side,name:Layer){
 const m=r.params.sexProfile==='male',left=side==='left';
 return name==='Internal oblique'?(m?(left?2.0:2.3):(left?1.2:1.3)):name==='Transversus abdominis'?(m?(left?1.0:.9):(left?.7:.8)):(m?(left?1.3:1.2):1.1);
}
function median(a:number[]){const q=a.slice().sort((a,b)=>a-b);return q.length?q[q.length>>1]:0;}
type MeasurementSite={y:number;angle:number;foldY:number;ribInferiorY:number;crestY:number;foldSamples:number};
function ultrasoundSite(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,ext:Record<string,number>,pectoral:TissueMesh):MeasurementSite{
 const sign=side==='left'?1:-1,foldY=axillaLandmark(r,ext.chestbreadth).y,q=sagittalProfile(r,foldY),cz=q.skeletalZ+q.offset*ext.chestdepth;
 const candidates:Vec3[]=[];
 for(let i=0;i<pectoral.positions.length;i+=3){const p=pt(pectoral,i/3);if(Math.abs(p[1]-foldY)<27&&p[0]*sign>ext.chestbreadth*.24)candidates.push(p);}
 if(!candidates.length){
  // Under an extreme shoulder morph, use the closest *emitted*
  // pectoral vertices rather than invent an angular coefficient.
  for(let i=0;i<pectoral.positions.length/3;i++){const p=pt(pectoral,i);if(p[0]*sign>0)candidates.push(p);}
  candidates.sort((a,b)=>Math.abs(a[1]-foldY)-Math.abs(b[1]-foldY));candidates.length=Math.min(30,candidates.length);
 }
 candidates.sort((a,b)=>b[0]*sign-a[0]*sign);
 const edge=candidates.slice(0,Math.max(4,Math.ceil(candidates.length*.22)));
 // The anterior axillary line is the vertical projection of the
 // anterior fold. Its radial angle is inferred from actual generated
 // pectoral support, not a fixed lateral ray.
 if(!edge.length)throw new Error('No actual anterior axillary pectoral support');
 const angle=clamp(median(edge.map(p=>Math.atan2(p[2]-cz,p[0]*sign))),0,Math.PI/2);
 const rib=bones.get(side+'.rib12')!,max=maxAbs(rib,0),inferior:number[]=[];
 for(let i=0;i<rib.positions.length;i+=3){const p=pt(rib,i/3);if(p[0]*sign>max*.80)inferior.push(p[1]);}
 const ribInferiorY=Math.min(...inferior),crestY=r.body[side].iliacCrest[1];
 return {y:(ribInferiorY+crestY)/2,angle,foldY,ribInferiorY,crestY,foldSamples:edge.length};
}
function measuredNormal(nodes:(Node|undefined)[][],site:MeasurementSite){
 const values:{normal:number;d:number}[]=[];
 for(let i=1;i<nodes.length-1;i++)for(let j=1;j<nodes[i].length-1;j++){
  const n=nodes[i][j];if(!n)continue;
  const c=n.cell,a=nodes[i-1][j],b=nodes[i+1][j],u=nodes[i][j-1],v=nodes[i][j+1];
  if(!a||!b||!u||!v)continue;
  const normal=cross(difference(point(b,true),point(a,true)),difference(point(v,true),point(u,true))),len=Math.hypot(...normal);
  if(len<1e-8)continue;
  // Radial thickness projected onto the actual local surface normal.
  const cosine=Math.abs((normal[0]*c.dx+normal[2]*c.dz)/len),angle=Math.atan2(c.dz,Math.abs(c.dx)),d=Math.hypot(c.y-site.y,n.inner*(angle-site.angle));
  if(cosine>.20)values.push({normal:n.thickness*cosine,d});
 }
 values.sort((a,b)=>a.d-b.d);
 const local=values.filter(q=>q.d<=24).slice(0,12),used=local.length?local:values.slice(0,4);
 return {normal:median(used.map(q=>q.normal)),samples:used.length,nearestMm:used[0]?.d??Infinity,farthestMm:used.at(-1)?.d??Infinity,withinSite:local.length>0};
}
export function buildAbdominalLayers(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,ext:Record<string,number>,origin:MuscleAttachment,insertion:MuscleAttachment,target:{volume:number;model:string;r2:number|null},pectoral:TissueMesh,neighbors:MuscleGeometry[]=[],viscera?:VisceralVolume){
 const sign=side==='left'?1:-1,ref=FIT.reference,p=r.pelvisAnatomy,b=r.body,crest=b[side].iliacCrest[1],pubY=b.pelvis[1]+p.points[183][1],
  spine=['L5','L3','T12','T6','T1','C7'],yTargets=spine.map(id=>r.vertebrae.find(v=>v.id===id)!.center[1]),
  medial:[[number,number],...[number,number][]]=[[ref.sourceSuperiorPubicY,pubY],...ref.sourceBodyAnchors.slice(1).map((q,i)=>[q[1],yTargets[i]] as [number,number])],
  lateral:[[number,number],...[number,number][]]=[[ref.sourceSuperiorPubicY,pubY],[ref.sourceIliacCrestY,crest],...ref.sourceBodyAnchors.slice(3).map((q,i)=>[q[1],yTargets[i+2]] as [number,number])];
 const pelvis=bones.get(side+'.osCoxae')!,rib=bones.get(side+'.rib6')!,px=maxAbs(pelvis,0)/ref.sourcePelvisHalfBreadthMm,pz=span(pelvis,2)/ref.sourcePelvisAPSpanMm,rx=maxAbs(rib,0)/ref.sourceRib6LateralExtentMm,rz=span(rib,2)/ref.sourceRib6APExtentMm;
 // The same BP3D atlas supplies the measured FJ2810 skin section at
 // source y=1003.7115: half breadth/depth 136.3706/100.8873 mm.
 // Use it as the outer-shape registration prior, not as a muscle
 // thickness or a fixed hard skin radius. Each real bone, deep
 // muscle and occupied cavity still constrains the generated wall.
 const waistY=naturalWaistLandmarkY(r),crestOuter=superiorIliacCrestY(r),
  thoraxY=b.thoraxLow[1],direct=!!r.bodyInverse&&r.params.waistCircumferenceMm>0,
  waistScaleX=(ext.naturalWaistBreadth??ext.waistbreadth)/(2*136.37060892865844),
  waistScaleZ=(ext.naturalWaistDepth??ext.waistdepth)/(2*100.88734369026199);
 const waistWeight=(y:number)=>direct?y<=waistY?smooth((y-crestOuter)/Math.max(.01,waistY-crestOuter)):smooth((thoraxY-y)/Math.max(.01,thoraxY-waistY)):0;
 const lowerAbWeight=(y:number)=>direct?smooth((y-(pubY+10))/Math.max(.01,crestOuter-(pubY+10)))*(1-smooth((y-waistY)/Math.max(.01,thoraxY-waistY))):0;
 const site=ultrasoundSite(r,side,bones,ext,pectoral);
 const boneObstacles:RadialObstacle[]=[...bones.entries()].filter(([id])=>id===side+'.osCoxae'||id==='sacrum'||id.startsWith(side+'.rib')&&Number(id.split('rib')[1])>=6||/^L[1-5]$|^T1[0-2]$/.test(id)).map(x=>({mesh:x[1],kind:'bone'})),
  nearObstacles:RadialObstacle[]=neighbors.map(m=>({mesh:m,kind:m.name==='Quadratus lumborum'?'deep':m.name==='Rectus abdominis'?'rectus':['Latissimus dorsi','Pectoralis major'].includes(m.name)?'overlying':'adjacent'}));
 const cortical=corticalBins([...boneObstacles,...nearObstacles,...(viscera?[{mesh:viscera,kind:'viscera' as const}]:[])]);
 const low=Math.min(...LAYERS.map(k=>sources[k][0][0])),high=Math.max(...LAYERS.map(k=>sources[k].at(-1)![0])),H=Math.ceil((high-low)/7)+1,ys=Array.from({length:H},(_,i)=>mix(low,high,i/(H-1)));
 const sagittal=prepareSagittalProfile(r),torsoDepth=prepareExternalTorsoDepthAt(r,ext);
 const grid:Cell[][]=ys.map(sy=>Array.from({length:N+1},(_,j)=>{
  const a=-Math.PI/2+j*DEG,lat=Math.cos(a)**2*(1-smooth((sy-ref.sourceIliacCrestY)/(ref.sourceBodyAnchors[3][1]-ref.sourceIliacCrestY))),y=mix(piece(sy,medial),piece(sy,lateral),lat),
   blend=smooth((sy-ref.sourceIliacCrestY)/(ref.sourceBodyAnchors[4][1]-ref.sourceIliacCrestY)),w=waistWeight(y),wl=lowerAbWeight(y),
   scaleZBase=mix(mix(pz,rz,blend),Math.min(pz,waistScaleZ),wl*Math.max(0,Math.sin(a))),
   x=Math.cos(a)*mix(mix(px,rx,blend),waistScaleX,w),z=Math.sin(a)*mix(scaleZBase,waistScaleZ,w),metric=Math.hypot(x,z),dx=sign*x/metric,dz=z/metric,q=sagittal(y),depth=torsoDepth(y),cz=q.skeletalZ+q.offset*depth;
  return {y,z:cz,dx,dz,metric,sourceY:sy,sourceAngle:a,cortex:cortexAt(cortical,y,cz,dx,dz)};
 }));
 // A thin rib can pass between neighboring angular/axial rays.
 // Keep the nearby actual bone intervals as a conservative local
 // clearance envelope; unlike a global inflated torso hull, this
 // expands only occupied bone samples within one generated cell.
 const raw=grid.map(row=>row.map(c=>c.cortex.slice()));
 for(let i=0;i<grid.length;i++)for(let j=0;j<grid[i].length;j++){
  const c=grid[i][j],extra:Interval[]=[];
  for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
   if(!di&&!dj)continue;
   for(const [a,b,k] of raw[i+di]?.[j+dj]??[])if(k==='bone'||k==='viscera')extra.push([Math.max(0,a-.6),b+.6,k]);
  }
  c.cortex.push(...extra);
 }
 const build=(name:Layer,previous:(Node|undefined)[][][],factor:number)=>{
  const nodes=grid.map((row,i)=>row.map((c,j)=>{
   const v=sourceAt(name,c.sourceY,c.sourceAngle);if(!v)return undefined;
   const th=Math.max(.12,v[1]*c.metric*factor),prior=v[0]*c.metric;
   // The occupied visceral domain is a real lower obstacle: all
   // anterior and lateral abdominal sheets must stay outside it, not
   // select the allegedly feasible slot between it and the spine.
   let lower=Math.max(.3,...c.cortex.filter(q=>q[2]==='viscera').map(q=>q[1]+.55));
   for(const x of previous){const q=x[i][j];if(q)lower=Math.max(lower,q.inner+q.thickness+.12);}
   const inner=pack(prior,th,lower,c.cortex,name);
   return {inner,thickness:th,prior,cell:c};
  }));
  const mesh=shell(nodes);return {nodes,mesh,ml:Math.abs(volume(mesh)),local:measuredNormal(nodes,site)};
 };
 const wallControl = regionalMuscularity(r,'trunk') + (r.params.abdominalDevelopment ?? 0);
 const thicknessTarget = (name: Layer) =>
   Math.max(.12, localThickness(r, side, name) + localThicknessSD(r, side, name) * wallControl);
 const measuredDepth=(name:Layer,previous:(Node|undefined)[][][])=>{
  const target=thicknessTarget(name),source=build(name,previous,1);if(!source.local.withinSite)return source;let lo=.025,hi=2;
  while(build(name,previous,hi).local.normal<target&&hi<8)hi*=2;
  for(let i=0;i<16;i++){const f=(lo+hi)/2;if(build(name,previous,f).local.normal<target)lo=f;else hi=f;}
  return build(name,previous,(lo+hi)/2);
 };
 const ta=measuredDepth('Transversus abdominis',[]),io=measuredDepth('Internal oblique',[ta.nodes]);
 let lo=.02,hi=2;
 while(build('External oblique',[ta.nodes,io.nodes],hi).ml<target.volume&&hi<16)hi*=2;
 for(let i=0;i<24;i++){const m=(lo+hi)/2;if(build('External oblique',[ta.nodes,io.nodes],m).ml<target.volume)lo=m;else hi=m;}
 const eo=build('External oblique',[ta.nodes,io.nodes],(lo+hi)/2),centerline:Vec3[]=[];
 for(const row of eo.nodes){const q=row.filter((v):v is Node=>!!v);if(q.length){const x=q[q.length>>1],a=point(x,false),b=point(x,true);centerline.push(a.map((z,k)=>(z+b[k])/2) as Vec3);}}
 const external:MuscleGeometry={id:side+'.muscle.external_oblique',name:'External oblique',side,region:'torso',...eo.mesh,volumeTargetMl:target.volume,actualVolumeMl:eo.ml,volumeModel:target.model+' + direct BodyParts3D broad radial wall',sourceR2:target.r2,origin,insertion,centerline,
  bellyLengthMm:centerline.slice(1).reduce((a,p,i)=>a+dist(centerline[i],p),0),tendonMeshes:[],reference:{localNormalProxyMm:eo.local.normal,localMeasurementSamples:eo.local.samples,localNearestSiteMm:eo.local.nearestMm,localFarthestSiteMm:eo.local.farthestMm,siteY:site.y,siteAngleRad:site.angle,siteFoldSamples:site.foldSamples,localSiteReached:eo.local.withinSite?'yes':'no',waistRegistrationActive:direct?'yes':'no',waistRegistrationY:waistY,waistRegistrationScaleX:waistScaleX,waistRegistrationScaleZ:waistScaleZ,independentUltrasoundMm:thicknessTarget('External oblique')},maxBellyShiftMm:Math.max(0,...eo.nodes.flatMap(row=>row.flatMap(q=>q?[Math.abs(q.inner-q.prior)]:[])))};
 const wall=(name:Layer,x:typeof ta):WallMuscle=>({id:side+'.wall.'+name.toLowerCase().replace(' ','_'),name,side,...x.mesh,boneIds:[side+'.rib10',side+'.osCoxae'],source:'BodyParts3D v3 measured radial intervals; Tahan 2016 156 healthy sex/side-specific lateral ultrasound thickness; transferred through actual bone and adjacent independent sheet packing',nominalThicknessMm:thicknessTarget(name),reference:{localNormalProxyMm:x.local.normal,localMeasurementSamples:x.local.samples,localNearestSiteMm:x.local.nearestMm,localFarthestSiteMm:x.local.farthestMm,siteY:site.y,siteAngleRad:site.angle,siteFoldSamples:site.foldSamples,localSiteReached:x.local.withinSite?'yes':'no',waistRegistrationActive:direct?'yes':'no',waistRegistrationY:waistY,waistRegistrationScaleX:waistScaleX,waistRegistrationScaleZ:waistScaleZ,maxPackingShiftMm:Math.max(0,...x.nodes.flatMap(row=>row.flatMap(q=>q?[Math.abs(q.inner-q.prior)]:[])))},volumeMl:x.ml});
 return {external,deep:[wall('Transversus abdominis',ta),wall('Internal oblique',io)]};
}
