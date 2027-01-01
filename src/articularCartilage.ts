// Local articular cartilage generated on the actual bone triangulations.
// Thickness and coverage are different quantities. The opposite-bone
// triangle distance limits admissible thickness, not the source target.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import {MCP_RECIPROCAL_PRIOR,PIP_CARTILAGE,SI_CARTILAGE,THUMB_CMC_CARTILAGE,TOE3_CARTILAGE,mcpHeadThickness} from './smallJointCartilageFit.ts';
import {sacroiliacFacet} from './pelvicJointGeometry.ts';
import {sacralEnvelope} from './sacralNeural.ts';
import {lunateDomain} from './hipCartilageFit.ts';
import {acetabularCapPoint} from './acetabularRim.ts';
import {difference,dot,cross,move,vectorUnit} from './postcranial.ts';
type Side='left'|'right';
const sub=difference,add=(a:Vec3,b:Vec3)=>move(a,b,1),mul=(a:Vec3,t:number)=>move([0,0,0],a,t);
const norm=(a:Vec3)=>Math.hypot(...a),dist=(a:Vec3,b:Vec3)=>norm(sub(a,b)),clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const unit=(v:Vec3)=>norm(v)>1e-9?vectorUnit(v):[0,0,0] as Vec3;
const p=(m:TissueMesh,i:number):Vec3=>[m.positions[3*i],m.positions[3*i+1],m.positions[3*i+2]];
const d2=(a:Vec3,b:Vec3)=>{const q=sub(a,b);return dot(q,q);};
function closestTriangle(q:Vec3,a:Vec3,b:Vec3,c:Vec3):Vec3{
 const ab=sub(b,a),ac=sub(c,a),ap=sub(q,a),d1=dot(ab,ap),d2v=dot(ac,ap);
 if(d1<=0&&d2v<=0)return a;
 const bp=sub(q,b),d3=dot(ab,bp),d4=dot(ac,bp);
 if(d3>=0&&d4<=d3)return b;
 const vc=d1*d4-d3*d2v;
 if(vc<=0&&d1>=0&&d3<=0)return move(a,ab,d1/(d1-d3));
 const cp=sub(q,c),d5=dot(ab,cp),d6=dot(ac,cp);
 if(d6>=0&&d5<=d6)return c;
 const vb=d5*d2v-d1*d6;
 if(vb<=0&&d2v>=0&&d6<=0)return move(a,ac,d2v/(d2v-d6));
 const va=d3*d6-d5*d4;
 if(va<=0&&d4-d3>=0&&d5-d6>=0)return move(b,sub(c,b),(d4-d3)/((d4-d3)+(d5-d6)));
 const inv=1/(va+vb+vc||1);return add(a,add(mul(ab,vb*inv),mul(ac,vc*inv)));
}
// Same exact closest-point branches and operation order, without
// ephemeral point/vector allocation for every visited triangle.
const dot3=(ax:number,ay:number,az:number,bx:number,by:number,bz:number)=>(0+ax*bx)+ay*by+az*bz;
function closestTriangleFast(q:Vec3,a:Vec3,b:Vec3,c:Vec3):Vec3{
 const abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2],acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2],
  apx=q[0]-a[0],apy=q[1]-a[1],apz=q[2]-a[2],d1=dot3(abx,aby,abz,apx,apy,apz),d2v=dot3(acx,acy,acz,apx,apy,apz);
 if(d1<=0&&d2v<=0)return a;
 const bpx=q[0]-b[0],bpy=q[1]-b[1],bpz=q[2]-b[2],d3=dot3(abx,aby,abz,bpx,bpy,bpz),d4=dot3(acx,acy,acz,bpx,bpy,bpz);
 if(d3>=0&&d4<=d3)return b;
 const vc=d1*d4-d3*d2v;
 if(vc<=0&&d1>=0&&d3<=0){const t=d1/(d1-d3);return [a[0]+abx*t,a[1]+aby*t,a[2]+abz*t];}
 const cpx=q[0]-c[0],cpy=q[1]-c[1],cpz=q[2]-c[2],d5=dot3(abx,aby,abz,cpx,cpy,cpz),d6=dot3(acx,acy,acz,cpx,cpy,cpz);
 if(d6>=0&&d5<=d6)return c;
 const vb=d5*d2v-d1*d6;
 if(vb<=0&&d2v>=0&&d6<=0){const t=d2v/(d2v-d6);return [a[0]+acx*t,a[1]+acy*t,a[2]+acz*t];}
 const va=d3*d6-d5*d4;
 if(va<=0&&d4-d3>=0&&d5-d6>=0){const t=(d4-d3)/((d4-d3)+(d5-d6));return [b[0]+(c[0]-b[0])*t,b[1]+(c[1]-b[1])*t,b[2]+(c[2]-b[2])*t];}
 const inv=1/(va+vb+vc||1),v=vb*inv,w=vc*inv;
 return [a[0]+((0+abx*v)+(0+acx*w)*1)*1,a[1]+((0+aby*v)+(0+acy*w)*1)*1,a[2]+((0+abz*v)+(0+acz*w)*1)*1];
}
interface Tri {a:Vec3;b:Vec3;c:Vec3;lo:Vec3;hi:Vec3;center:Vec3}
// Exact Möller-Trumbore arithmetic used by the original ray and
// parity queries. The two tolerances remain independently defined.
function intersection(o:Vec3,d:Vec3,t:Tri,strict:boolean):number|undefined{
 const ex=t.b[0]-t.a[0],ey=t.b[1]-t.a[1],ez=t.b[2]-t.a[2],gx=t.c[0]-t.a[0],gy=t.c[1]-t.a[1],gz=t.c[2]-t.a[2],
  hx=d[1]*gz-d[2]*gy,hy=d[2]*gx-d[0]*gz,hz=d[0]*gy-d[1]*gx,det=dot3(ex,ey,ez,hx,hy,hz);
 if(Math.abs(det)<1e-10)return;
 const vx=o[0]-t.a[0],vy=o[1]-t.a[1],vz=o[2]-t.a[2],u=dot3(vx,vy,vz,hx,hy,hz)/det,lo=strict?0:-1e-7,hi=strict?1:1.0000001;
 if(u<lo||u>hi)return;
 const wx=vy*ez-vz*ey,wy=vz*ex-vx*ez,wz=vx*ey-vy*ex,b=dot3(d[0],d[1],d[2],wx,wy,wz)/det;
 if(b<lo||u+b>hi)return;
 return dot3(gx,gy,gz,wx,wy,wz)/det;
}
interface Bvh {lo:Vec3;hi:Vec3;left?:Bvh;right?:Bvh;tris?:Tri[]}
function bounds(ts:Tri[]){
 const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(const t of ts)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],t.lo[j]);hi[j]=Math.max(hi[j],t.hi[j]);}
 return {lo,hi};
}
function makeBvh(ts:Tri[]):Bvh{
 const b=bounds(ts);if(ts.length<=18)return {...b,tris:ts};
 const e=sub(b.hi,b.lo),j=e.indexOf(Math.max(...e));ts.sort((a,b)=>a.center[j]-b.center[j]);
 const n=ts.length>>1;return {...b,left:makeBvh(ts.slice(0,n)),right:makeBvh(ts.slice(n))};
}
function boxDist(q:Vec3,n:Bvh){let d=0;for(let j=0;j<3;j++){const x=Math.max(0,n.lo[j]-q[j],q[j]-n.hi[j]);d+=x*x;}return d;}
type SurfaceHit={distance:number;point:Vec3;normal:Vec3};
class SurfaceIndex{
 tree:Bvh;fast:boolean;
 constructor(m:TissueMesh,center:Vec3,radius:number,fast=false){
  this.fast=fast;
  const ts:Tri[]=[],near=fast&&Number.isFinite(radius)?new Uint8Array(m.positions.length/3):undefined;
  if(near)for(let i=0;i<near.length;i++)near[i]=dist(p(m,i),center)<=radius?1:0;
  for(let i=0;i<m.indices.length;i+=3){
   const ai=m.indices[i],bi=m.indices[i+1],ci=m.indices[i+2];
   if(near&&!(near[ai]||near[bi]||near[ci]))continue;
   const a=p(m,ai),b=p(m,bi),c=p(m,ci);
   if(!fast&&Math.min(dist(a,center),dist(b,center),dist(c,center))>radius)continue;
   const lo=a.map((v,j)=>Math.min(v,b[j],c[j])) as Vec3,hi=a.map((v,j)=>Math.max(v,b[j],c[j])) as Vec3;
   ts.push({a,b,c,lo,hi,center:mul(add(add(a,b),c),1/3)});
  }
  this.tree=makeBvh(ts);
 }
 nearest(q:Vec3,maxDistance:number){
  let best=maxDistance*maxDistance,point:Vec3|undefined;
  const walk=(n:Bvh)=>{
   if(boxDist(q,n)>best)return;
   if(n.tris){for(const t of n.tris){const hit=this.fast?closestTriangleFast(q,t.a,t.b,t.c):closestTriangle(q,t.a,t.b,t.c),d=this.fast?dot3(q[0]-hit[0],q[1]-hit[1],q[2]-hit[2],q[0]-hit[0],q[1]-hit[1],q[2]-hit[2]):d2(q,hit);if(d<best){best=d;point=hit;}}return;}
   const l=n.left!,r=n.right!;
   if(boxDist(q,l)<boxDist(q,r)){walk(l);walk(r);}else{walk(r);walk(l);}
  };
  walk(this.tree);return point?{point,distance:Math.sqrt(best)}:undefined;
 }
 ray(o:Vec3,d:Vec3,maxDistance:number,preferred?:number):SurfaceHit|undefined{
  if(this.fast){const q=this.rayBoth(o,d,maxDistance,preferred,preferred===undefined);return preferred===undefined?q.first:q.preferred;}
  let best=Infinity,hit:{distance:number;point:Vec3;normal:Vec3}|undefined;
  const walk=(n:Bvh)=>{
   let lo=0,hi=maxDistance;
   for(let k=0;k<3;k++){
    if(Math.abs(d[k])<1e-9){if(o[k]<n.lo[k]||o[k]>n.hi[k])return;}
    else {const a=(n.lo[k]-o[k])/d[k],b=(n.hi[k]-o[k])/d[k];lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
   }
   if(hi<lo)return;
   if(n.tris)for(const t of n.tris){
    const e=sub(t.b,t.a),g=sub(t.c,t.a),h=cross(d,g),det=dot(e,h);if(Math.abs(det)<1e-10)continue;
    const v=sub(o,t.a),u=dot(v,h)/det;if(u< -1e-7||u>1.0000001)continue;
    const w=cross(v,e),b=dot(d,w)/det;if(b< -1e-7||u+b>1.0000001)continue;
    const distance=dot(g,w)/det;if(distance<=1e-7||distance>maxDistance)continue;
    const score=preferred===undefined?distance:Math.abs(distance-preferred);
    if(score<best){best=score;hit={distance,point:move(o,d,distance),normal:unit(cross(e,g))};}
   }else{walk(n.left!);walk(n.right!);}
  };
  walk(this.tree);return hit;
 }
 // The lunate shell previously walked the same cortical BVH twice.
 // Traverse in the original left/right order and keep separate strict
 // improvement scores, so equal-distance tie choices do not change.
 rayBoth(o:Vec3,d:Vec3,maxDistance:number,preferred?:number,wantFirst=true):{first:SurfaceHit|undefined;preferred:SurfaceHit|undefined}{
  if(!this.fast)return {first:wantFirst?this.ray(o,d,maxDistance):undefined,preferred:preferred===undefined?undefined:this.ray(o,d,maxDistance,preferred)};
  let first:SurfaceHit|undefined,closest:SurfaceHit|undefined,firstScore=Infinity,preferredScore=Infinity;
  const walk=(n:Bvh)=>{
   let lo=0,hi=maxDistance;
   for(let k=0;k<3;k++){
    if(Math.abs(d[k])<1e-9){if(o[k]<n.lo[k]||o[k]>n.hi[k])return;}
    else{const a=(n.lo[k]-o[k])/d[k],b=(n.hi[k]-o[k])/d[k];lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
   }
   if(hi<lo)return;
   // Keep the identical original AABB traversal; the ray barycentric
   // tolerance can admit a hit slightly outside a true triangle box,
   // so do not introduce an additional score-distance prune.
   if(n.tris){for(const t of n.tris){
    const distance=intersection(o,d,t,false);if(distance===undefined||distance<=1e-7||distance>maxDistance)continue;
    const fs=wantFirst&&distance<firstScore,score=preferred===undefined?Infinity:Math.abs(distance-preferred),ps=preferred!==undefined&&score<preferredScore;
    if(!fs&&!ps)continue;
    const hit={distance,point:move(o,d,distance),normal:unit(cross(sub(t.b,t.a),sub(t.c,t.a)))};
    if(fs){firstScore=distance;first=hit;}if(ps){preferredScore=score;closest=hit;}
   }}else{walk(n.left!);walk(n.right!);}
  };
  walk(this.tree);return {first,preferred:closest};
 }
 contains(q:Vec3){
  // Full-mesh odd ray parity, independent from the patch's interpolated
  // normals. Slight obliquity avoids collinear grid triangles.
  const direction:Vec3=[1,.019,.031];
  let count=0;
  const walk=(n:Bvh)=>{
   let lo=0,hi=Infinity;
   for(let k=0;k<3;k++){lo=Math.max(lo,(n.lo[k]-q[k])/direction[k]);hi=Math.min(hi,(n.hi[k]-q[k])/direction[k]);}
   if(hi<lo)return;
   if(n.tris){for(const t of n.tris){
    if(this.fast){const distance=intersection(q,direction,t,true);if(distance!==undefined&&distance>1e-6)count++;continue;}
    const e=sub(t.b,t.a),g=sub(t.c,t.a),h=cross(direction,g),det=dot(e,h);if(Math.abs(det)<1e-10)continue;
    const v=sub(q,t.a),u=dot(v,h)/det;if(u<0||u>1)continue;
    const w=cross(v,e),b=dot(direction,w)/det;if(b<0||u+b>1)continue;
    if(dot(g,w)/det>1e-6)count++;
   }return;}
   walk(n.left!);walk(n.right!);
  };
  walk(this.tree);return count%2===1;
 }
}
// Scope the cache to one articular build. Full SI safety surfaces
// can be shared across left/right; keep only a handful of local BVHs,
// and release all of them when cartilage construction returns.
type SurfaceCache={full:WeakMap<TissueMesh,SurfaceIndex>;local:{mesh:TissueMesh;key:string;index:SurfaceIndex}[]};
function actualSurfaceIndex(m:TissueMesh,center:Vec3,radius:number,cache?:SurfaceCache){
 if(!m.queryIndexed)return new SurfaceIndex(m,center,radius);
 if(!cache)return new SurfaceIndex(m,center,radius,true);
 if(!Number.isFinite(radius)){let q=cache.full.get(m);if(!q){q=new SurfaceIndex(m,center,radius,true);cache.full.set(m,q);}return q;}
 const key=center.join('|')+'|'+radius,i=cache.local.findIndex(q=>q.mesh===m&&q.key===key);
 if(i>=0){const [q]=cache.local.splice(i,1);cache.local.push(q);return q.index;}
 const index=new SurfaceIndex(m,center,radius,true);cache.local.push({mesh:m,key,index});if(cache.local.length>12)cache.local.shift();return index;
}
function signedVol(m:TissueMesh){
 let v=0;const o=p(m,0);
 for(let i=0;i<m.indices.length;i+=3)v+=dot(sub(p(m,m.indices[i]),o),cross(sub(p(m,m.indices[i+1]),o),sub(p(m,m.indices[i+2]),o)));
 return v/6000;
}
function normals(m:TissueMesh){
 const n=new Float64Array(m.positions.length),sign=signedVol(m)>=0?1:-1;
 for(let i=0;i<m.indices.length;i+=3){
  const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2],q=mul(cross(sub(p(m,b),p(m,a)),sub(p(m,c),p(m,a))),sign);
  for(const k of [a,b,c])for(let j=0;j<3;j++)n[k*3+j]+=q[j];
 }
 return n;
}
function nAt(n:Float64Array,i:number):Vec3{return unit([n[i*3],n[i*3+1],n[i*3+2]]);}
function refineJoint(m:TissueMesh,center:Vec3,radius:number,step=3):TissueMesh{
 const fast=!!m.queryIndexed;
 let vertices=Array.from(m.positions),f=Array.from(m.indices);
 const q=(i:number):Vec3=>[vertices[i*3],vertices[i*3+1],vertices[i*3+2]];
 for(let pass=0;pass<4;pass++){
  const map=new Map<number,number>(),next:number[]=[],n=vertices.length/3;let accepted=0;
  const midpoint=(a:number,b:number)=>{
   const key=Math.min(a,b)*n+Math.max(a,b),old=map.get(key);if(old!==undefined)return old;
   const x=q(a),y=q(b),m=mul(add(x,y),.5);
   if(dist(x,y)<=step||Math.min(dist(x,center),dist(y,center),dist(m,center))>radius+step){if(fast)map.set(key,-1);return -1;}
   const j=vertices.length/3;vertices.push(...m);map.set(key,j);accepted++;return j;
  };
  for(let i=0;i<f.length;i+=3){
   const v=[f[i],f[i+1],f[i+2]],md=[midpoint(v[0],v[1]),midpoint(v[1],v[2]),midpoint(v[2],v[0])],count=md.filter(x=>x>=0).length;
   if(!count){next.push(...v);continue;}
   if(count===3){const [a,b,c]=v,[ab,bc,ca]=md;next.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);continue;}
   const j=count===1?md.findIndex(x=>x>=0):(md.findIndex(x=>x<0)+1)%3;
   const a=v[j],b=v[(j+1)%3],c=v[(j+2)%3],ab=md[j],bc=md[(j+1)%3];
   if(count===1)next.push(a,ab,c,ab,b,c);
   else next.push(b,bc,ab,a,ab,c,ab,bc,c);
  }
  f=next;if(!accepted)break;
 }
 return {positions:new Float32Array(vertices),indices:new Uint32Array(f)};
}
interface Opp {id:string;target:number}
interface PatchSpec {id:string;bone:string;opponents:Opp[];center:Vec3;radius:number;gap:number;target:number;source:string;side:Side;mask?:(p:Vec3,n:Vec3)=>boolean;unopposed?:boolean;resolution?:number;ownClearance?:boolean;targetAt?:(p:Vec3)=>number}
function componentShell(m:TissueMesh,n:Float64Array,tri:number[][],thick:Float64Array,s:PatchSpec,part:number,rejected:number):CartilageSolid|undefined{
 // A selected anatomical patch may have two incident face fans
 // touching only at one vertex. Split that source vertex per fan
 // rather than rejecting a valid large articular surface.
 const incident=new Map<number,number[]>(),verts:number[]=[],localTri=tri.map(()=>[-1,-1,-1]);
 for(let i=0;i<tri.length;i++)for(const v of tri[i]){const list=incident.get(v)??[];list.push(i);incident.set(v,list);}
 for(const [v,faces] of incident){
  const pa=Int32Array.from({length:faces.length},(_,i)=>i),edge=new Map<number,number>();
  const root=(i:number)=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i];}return i;};
  for(let i=0;i<faces.length;i++)for(const q of tri[faces[i]])if(q!==v){const old=edge.get(q);if(old!==undefined)pa[root(i)]=root(old);else edge.set(q,i);}
  const parts=new Map<number,number>();
  for(let i=0;i<faces.length;i++){const k=root(i);let loc=parts.get(k);if(loc===undefined){loc=verts.length;verts.push(v);parts.set(k,loc);}
   const fi=faces[i];localTri[fi][tri[fi].indexOf(v)]=loc;
  }
 }
 if(verts.length<6)return;
 const counts=new Map<string,{a:number;b:number;n:number}>();
 for(const f of localTri)for(let k=0;k<3;k++){
  const a=f[k],b=f[(k+1)%3],key=Math.min(a,b)+':'+Math.max(a,b),old=counts.get(key);
  if(old)old.n++;else counts.set(key,{a,b,n:1});
 }
 const boundary=[...counts.values()].filter(e=>e.n===1),border=new Set(boundary.flatMap(x=>[x.a,x.b]));
 // Edge-sharing components can still touch at a single nonmanifold
 // vertex. Reject such ambiguous sampled domains, not a false solid.
 const bd=new Map<number,number>();for(const e of boundary)for(const j of [e.a,e.b])bd.set(j,(bd.get(j)??0)+1);
 if(!boundary.length||[...bd.values()].some(x=>x!==2))return;
 const adjacent=Array.from({length:verts.length},()=>[] as number[]);
 for(const {a,b} of counts.values()){adjacent[a].push(b);adjacent[b].push(a);}
 const ds=new Int16Array(verts.length).fill(10),queue=[...border];for(const i of queue)ds[i]=0;
 for(let j=0;j<queue.length;j++){const i=queue[j];if(ds[i]>=3)continue;for(const k of adjacent[i])if(ds[k]>ds[i]+1){ds[k]=ds[i]+1;queue.push(k);}}
 const positions:number[]=[],indices:number[]=[],nn=verts.length;
 const tt=verts.map((v,i)=>Math.max(.07,thick[v]*(.48+.52*clamp(ds[i]/2,0,1))));
 for(const j of verts)positions.push(...p(m,j));
 for(let i=0;i<verts.length;i++)positions.push(...move(p(m,verts[i]),nAt(n,verts[i]),tt[i]+.025));
 const outward=signedVol(m)>=0;
 for(const f of localTri){const [a,b,c]=f;
  if(outward)indices.push(a,c,b,a+nn,b+nn,c+nn);else indices.push(a,b,c,a+nn,c+nn,b+nn);
 }
 for(const e of boundary){const {a,b}=e;if(outward)indices.push(a,b,b+nn,a,b+nn,a+nn);else indices.push(b,a,a+nn,b,a+nn,b+nn);}
 const mesh={positions:new Float32Array(positions),indices:new Uint32Array(indices)};
 const v=signedVol(mesh);if(v<0)for(let i=0;i<mesh.indices.length;i+=3)[mesh.indices[i+1],mesh.indices[i+2]]=[mesh.indices[i+2],mesh.indices[i+1]];
 let area=0;for(const [a,b,c] of tri)area+=norm(cross(sub(p(m,b),p(m,a)),sub(p(m,c),p(m,a))))/2;
 return {id:s.id+'.'+part,kind:'articular',side:s.side,...mesh,boneIds:[s.bone,...s.opponents.map(o=>o.id)],source:s.source,centerline:[s.center],volumeMl:Math.abs(v),
  reference:{targetThicknessMm:s.target,meanEmittedThicknessMm:tt.reduce((a,b)=>a+b,0)/tt.length,maxEmittedThicknessMm:Math.max(...tt),minEmittedThicknessMm:Math.min(...tt),areaMm2:area,constrainedVertices:verts.filter(j=>thick[j]<(s.targetAt?.(p(m,j))??s.target)-.06).length,sourceVertices:verts.length,rejectedBoundaryPatches:rejected}};
}
function generatePatch(m:TissueMesh,op:{target:number;index:SurfaceIndex}[],s:PatchSpec,cache?:SurfaceCache):CartilageSolid[]{
 const own=s.ownClearance?actualSurfaceIndex(m,s.center,Infinity,cache):undefined;
 m=refineJoint(m,s.center,s.radius,s.resolution??3);
 const n=normals(m),thick=new Float64Array(m.positions.length/3),valid=new Uint8Array(thick.length);
 for(let i=0;i<thick.length;i++){
  const q=p(m,i);if(dist(q,s.center)>s.radius)continue;
  const nn=nAt(n,i);if(s.mask&&!s.mask(q,nn))continue;
  let best:{distance:number;target:number}|undefined;
  for(const o of op){const hit=o.index.nearest(q,s.gap);if(!hit)continue;
   const facing=dot(nn,unit(sub(hit.point,q)));if(facing<.18&&!s.unopposed)continue;
   if(!best||hit.distance<best.distance)best={distance:hit.distance,target:o.target};
  }
  const target=s.targetAt?.(q)??s.target;
  if(!best){if(s.unopposed){thick[i]=target;valid[i]=1;}continue;}
  // Distinct surfaces consume their source-proportional shares of
  // the true nearest opposite-triangle separation. Reserve .08 mm
  // on each side; no cartilage protrudes through its partner.
  const cap=best.distance*target/(target+best.target)-.08;
  if(cap<.075)continue;
  thick[i]=Math.min(target,cap);valid[i]=1;
 }
 // For the thin, deeply curved SI facet, averaged vertex normals
 // may point into a neighboring cortical fold. Test *each possible*
 // tapered shell thickness against the original emitted full cortex.
 if(own)for(let i=0;i<valid.length;i++)if(valid[i]){
  const q=p(m,i),nn=nAt(n,i);
  for(const w of [.48,.74,1]){
   const outer=move(q,nn,Math.max(.07,thick[i]*w)+.025);
   if(own.contains(outer)&&(own.nearest(outer,3)?.distance??Infinity)>.065){valid[i]=0;break;}
  }
 }
 const tri:number[][]=[];
 for(let i=0;i<m.indices.length;i+=3){
  const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];
  if(valid[a]&&valid[b]&&valid[c])tri.push([a,b,c]);
 }
 // Component extraction on shared edges, not shared vertices.
 const edges=new Map<string,number>(),pa=Int32Array.from({length:tri.length},(_,i)=>i);
 const root=(i:number)=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i];}return i;};
 for(let i=0;i<tri.length;i++)for(let j=0;j<3;j++){
  const a=tri[i][j],b=tri[i][(j+1)%3],k=Math.min(a,b)+':'+Math.max(a,b),old=edges.get(k);
  if(old===undefined)edges.set(k,i);else pa[root(i)]=root(old);
 }
 const groups=new Map<number,number[][]>();for(let i=0;i<tri.length;i++){const k=root(i),a=groups.get(k)??[];a.push(tri[i]);groups.set(k,a);}
 const ordered=[...groups.values()].sort((a,b)=>b.length-a.length),out:CartilageSolid[]=[];
 let rejected=0;for(const a of ordered){if(a.length<Math.max(6,ordered[0].length*.015)){rejected++;continue;}
  const p=componentShell(m,n,a,thick,s,out.length+1,rejected);if(p)out.push(p);else rejected++;
 }
 if(out.length)for(const c of out)c.reference!.rejectedBoundaryPatches=rejected;
 return out;
}
/** One connected oriented lunate shell, sampled from actual emitted
 * cup triangles. The base and top use identical physical rays, so
 * independent generic patches cannot overlap each other. */
function buildLunateCartilage(r:AnatomyRig,pelvis:TissueMesh,femur:TissueMesh,s:PatchSpec,cache?:SurfaceCache):CartilageSolid {
 const q=r.pelvisAnatomy.acetabulum,d=lunateDomain(q,r.params.sexProfile),hip=r.body[s.side].hip,sign=s.side==='left'?1:-1,
  origin:Vec3=[0,r.body.pelvis[1],r.body.left.hip[2]],localHip=r.pelvisAnatomy.hip,pIndex=actualSurfaceIndex(pelvis,hip,65,cache),fIndex=actualSurfaceIndex(femur,hip,65,cache),
  world=(p:Vec3)=>add(origin,[sign*p[0],p[1],p[2]]),A=88.5,half=d.notchDegrees/2;
 // Numerical sub-degree margin from the sharp actual rim. The
 // source depth becomes zero at each horn; omit zero-area rows.
 let start=half,end=360-half;
 while(d.depth(start)<90-A+.6&&start<180)start+=.25;
 while(d.depth(end)<90-A+.6&&end>180)end-=.25;
 const N=Math.ceil((end-start)*Math.PI/180*Math.max(q.radiusAP,q.radiusSI)/1.4),M=24,
  base:Vec3[]=[],outer:Vec3[]=[],thickness:number[]=[],targetThickness=s.target,opposed=1.6;
 let minGap=Infinity,maxRayResidual=0,constrained=0,maxFirstCortexDifference=0,occludedRays=0;
 for(let i=0;i<=N;i++){
  const angle=start+(end-start)*i/N,theta=angle*Math.PI/180,tangent=add(mul(d.down,Math.cos(theta)),mul(d.posterior,Math.sin(theta))),
   u=dot(tangent,q.u),v=dot(tangent,q.v),R=1/Math.hypot(u/q.radiusAP,v/q.radiusSI),inner=90-d.depth(angle);
  for(let j=0;j<=M;j++){
   const fraction=j/M,alpha=(inner+(A-inner)*fraction)*Math.PI/180,rr=Math.sin(alpha)*R,point=acetabularCapPoint(q,u*rr,v*rr),
    dir=unit(sub(world(point),hip)),expected=dist(point,localHip),pair=pIndex.rayBoth(hip,dir,80,expected),bone=pair.preferred,fem=fIndex.ray(hip,dir,80);
   if(!bone||!fem||Math.abs(bone.distance-expected)>.85)throw new Error(s.id+' actual oriented cartilage base ray missing');
   maxRayResidual=Math.max(maxRayResidual,Math.abs(bone.distance-expected));
   const first=pair.first;
   if(first){const difference=bone.distance-first.distance;maxFirstCortexDifference=Math.max(maxFirstCortexDifference,difference);if(difference>.10)occludedRays++;}
   const gap=bone.distance-fem.distance;minGap=Math.min(minGap,gap);
   const cosine=Math.max(.70,Math.abs(dot(bone.normal,dir))),
    edge=Math.min(i,N-i,j,M-j),taper=.48+.52*clamp(edge/3,0,1),
    nominal=targetThickness*taper,radialCap=Math.max(.04,(gap-.20)*targetThickness/(targetThickness+opposed)),
    radial=Math.min(nominal/cosine,radialCap);
   if(radial*cosine<nominal-.05)constrained++;
   // The actual bone interface is sampled at its emitted triangle;
   // the new layer occupies only the intervening real joint space.
   base.push(bone.point);outer.push(move(bone.point,dir,-radial));thickness.push(radial*cosine);
  }
 }
 const points=base.concat(outer),positions=new Float32Array(points.flat()),ix:number[]=[],K=base.length,W=M+1,edges=new Map<string,{a:number;b:number;n:number}>();
 const tri=(a:number,b:number,c:number)=>{
  ix.push(a,b,c,a+K,c+K,b+K);
  for(const [u,v]of [[a,b],[b,c],[c,a]]){const key=Math.min(u,v)+':'+Math.max(u,v),old=edges.get(key);if(old)old.n++;else edges.set(key,{a:u,b:v,n:1});}
 };
 for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=i*W+j,b=(i+1)*W+j,c=b+1,t=a+1;tri(a,b,c);tri(a,c,t);}
 for(const e of edges.values())if(e.n===1)ix.push(e.b,e.a,e.a+K,e.b,e.a+K,e.b+K);
 const mesh={positions,indices:new Uint32Array(ix)},volume=signedVol(mesh);
 if(volume<0)for(let i=0;i<mesh.indices.length;i+=3)[mesh.indices[i+1],mesh.indices[i+2]]=[mesh.indices[i+2],mesh.indices[i+1]];
 let area=0;for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=base[i*W+j],b=base[(i+1)*W+j],c=base[(i+1)*W+j+1],v=base[i*W+j+1];area+=(norm(cross(sub(b,a),sub(c,a)))+norm(cross(sub(c,a),sub(v,a))))/2;}
 return {id:s.id+'.1',kind:'articular',side:s.side,...mesh,boneIds:[s.bone,...s.opponents.map(o=>o.id)],source:s.source,centerline:[hip],volumeMl:Math.abs(volume),
  reference:{targetThicknessMm:targetThickness,meanEmittedThicknessMm:thickness.reduce((s,x)=>s+x,0)/thickness.length,maxEmittedThicknessMm:Math.max(...thickness),minEmittedThicknessMm:Math.min(...thickness),areaMm2:area,constrainedVertices:constrained,sourceVertices:base.length,rejectedBoundaryPatches:0,sourceNotchDegrees:d.notchDegrees,actualExcludedClockDegrees:start+(360-end),sourceLunateAreaFraction:d.targetAreaFraction,maxActualBaseRayResidualMm:maxRayResidual,minActualRadialBoneGapMm:minGap,maxFirstCortexDifferenceMm:maxFirstCortexDifference,occludedRays}};
}
function smallJointSpecs(r:AnatomyRig,s:Side):PatchSpec[]{
 const out:PatchSpec[]=[],side=s,sign=s==='left'?1:-1,hand=r.hands[s],foot=r.feet[s];
 const mid=(a:Vec3,b:Vec3)=>mul(add(a,b),.5);
 type EndBone={id:string;start:Vec3;end:Vec3;axis:Vec3;lengthMm:number;};
 const endMask=(b:EndBone,distal:boolean)=>(q:Vec3,n:Vec3)=>{
  const t=dot(sub(q,b.start),b.axis)/b.lengthMm,f=dot(n,b.axis);
  // A bounded end-articular cap covering actual cortical triangles,
  // not the shaft. Coverage depth is a geometric prior, thickness is
  // measured independently; direct opposite clearance wins.
  return distal?t>=.82&&f>-.05:t<=.18&&f<.05;
 };
 const pair=(name:string,a:EndBone,b:EndBone,ta:number,tb:number,src:string,radius:number,resolution:number,unopposed=true)=>{
  const center=mid(a.end,b.start),gap=5;
  out.push({id:s+'.'+name+'.'+a.id.split('.').at(-1)+'.cartilage',bone:a.id,opponents:[{id:b.id,target:tb}],center,radius,gap,target:ta,source:src,side,mask:endMask(a,true),unopposed,resolution},
   {id:s+'.'+name+'.'+b.id.split('.').at(-1)+'.cartilage',bone:b.id,opponents:[{id:a.id,target:ta}],center,radius,gap,target:tb,source:src,side,mask:endMask(b,false),unopposed,resolution});
 };
 for(let digit=1;digit<5;digit++){
  const b=hand.bones.filter(q=>q.digit===digit),mc=b.find(q=>q.kind==='metacarpal')!,pp=b.find(q=>q.kind==='proximal')!,mp=b.find(q=>q.kind==='middle')!,d=['thumb','index','middle','ring','little'][digit],
   target=mcpHeadThickness(r.params.sexProfile,r.params.age,digit);
  pair('MCP.'+d,mc,pp,target,MCP_RECIPROCAL_PRIOR,'Cipolletta 2021 Table VI adult metacarpal head, sex/age reference; opposing phalanx .60 mm high-resolution MRI reciprocal transfer',Math.max(10,mc.stations[2][1]*.9),.8);
  pair('PIP.'+d,pp,mp,PIP_CARTILAGE.proximalCondyles,PIP_CARTILAGE.middleBase,'Podolsky et al. 2011 48 adult finger surfaces laser cartilage maps: proximal condyle .43 and middle base .40 mm',Math.max(8,pp.stations[2][1]*.9),.72);
 }
 // Thumb CMC has separate primary normal surface-wide thickness on
 // its two different bones, not a transfer from MCP or a generic sphere.
 const trapezium=hand.bones.find(q=>q.id===s+'.hand.trapezium')!,mc1=hand.bones.find(q=>q.digit===0&&q.kind==='metacarpal')!,
  tc=mid(trapezium.start,trapezium.end),d=unit(sub(mc1.start,tc)),q=mid(mc1.start,move(tc,d,trapezium.lengthMm*.35)),
  sr='Koff et al. 2003 normal fresh-frozen thumb CMC: trapezium .8±.2, MC1 .7±.2 mm, surface-wide';
 out.push({id:s+'.CMC.thumb.trapezium.cartilage',bone:trapezium.id,opponents:[{id:mc1.id,target:THUMB_CMC_CARTILAGE.metacarpal}],center:q,radius:16,gap:7,target:THUMB_CMC_CARTILAGE.trapezium,source:sr,side,mask:(p,n)=>dot(n,d)>.05,resolution:.85},
  {id:s+'.CMC.thumb.metacarpal.cartilage',bone:mc1.id,opponents:[{id:trapezium.id,target:THUMB_CMC_CARTILAGE.trapezium}],center:q,radius:14,gap:7,target:THUMB_CMC_CARTILAGE.metacarpal,source:sr,side,mask:endMask(mc1,false),resolution:.85});
 const toes=foot.bones.filter(q=>q.digit===2),pp=toes.find(q=>q.kind==='proximal')!,mp=toes.find(q=>q.kind==='middle')!,dp=toes.find(q=>q.kind==='distal')!;
 pair('toe3.PIP',pp,mp,TOE3_CARTILAGE.proximalCondyle,TOE3_CARTILAGE.middleBase,'Podolsky et al. 2011 third toe PIP actual six donor pairs: proximal .26, middle base .28 mm',7,.62);
 // The source measured middle-phalanx condyle .20 mm (DIP side).
 // Opposing distal base .20 is an explicit reciprocal approximation.
 pair('toe3.DIP',mp,dp,TOE3_CARTILAGE.middleCondyle,TOE3_CARTILAGE.middleCondyle,'Podolsky et al. 2011 third toe middle condyle .20 mm; distal base .20 reciprocal prior',6,.55);
 const f=sacroiliacFacet(r.pelvisAnatomy),sacral=sacralEnvelope(r.pelvisAnatomy),origin:Vec3=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]],
  center=add(origin,[sign*f.center[0],f.center[1],f.center[2]]),iliac=s+'.osCoxae',siSource='McLauchlan/Gardner 2002 15 postmortem adult SI joints: sacral 1.81, iliac .80 mm; FAA measured auricular domain';
 const domain=(q:Vec3)=>f.distance(q[1]-origin[1],q[2]-origin[2])<2.0&&q[0]*sign>0;
 out.push({id:s+'.SI.sacrum.cartilage',bone:'sacrum',opponents:[{id:iliac,target:SI_CARTILAGE.iliac}],center,radius:61,gap:8,target:SI_CARTILAGE.sacral,source:siSource,side,mask:(q,n)=>domain(q)&&n[0]*sign>.10&&q[0]*sign>=sacral.lateralExtent(q[1]-origin[1],q[2]-origin[2])-1.6,resolution:1.25,ownClearance:true},
  {id:s+'.SI.ilium.cartilage',bone:iliac,opponents:[{id:'sacrum',target:SI_CARTILAGE.sacral}],center,radius:61,gap:8,target:SI_CARTILAGE.iliac,source:siSource,side,mask:(q,n)=>domain(q)&&n[0]*sign<-.10,resolution:1.25,ownClearance:true});
 return out;
}
function jointSpecs(r:AnatomyRig,s:Side):PatchSpec[]{
 const side=s,body=r.body[s],id=(b:string)=>s+'.'+b,pat=r.patellae[s];
 const hip=body.hip,knee=body.knee,elbow=body.elbow,wrist=body.wrist,shoulder=body.shoulder,ankle=body.ankle;
 const femur=id('femur'),tibia=id('tibia'),fibula=id('fibula'),humerus=id('humerus'),radius=id('radius'),ulna=id('ulna'),pelvis=id('osCoxae'),scapula=id('scapula'),talus=id('foot.talus');
 const scaphoid=id('hand.scaphoid'),lunate=id('hand.lunate');
 const fSpec=r.longBones.find(b=>b.id===femur)!,fAxis=unit(sub(fSpec.distal,fSpec.proximal));
 const opts=(j:string,bone:string,opponents:Opp[],center:Vec3,radius:number,gap:number,target:number,source:string,mask?:PatchSpec['mask']):PatchSpec=>({id:s+'.'+j+'.'+bone.split('.').at(-1)+'.cartilage',bone,opponents,center,radius,gap,target,source,side,mask});
 const opp=(id:string,target:number):Opp=>({id,target});
 const srcHip='Wyler 2007 12 normal hips, articular gradient; acetabular MRI mean 1.15–1.46 mm (PMID17174117)';
 const srcKnee='Framingham MRI 686 normals: tibial 1.73/2.09, femoral 1.86/1.77 mm; Cohen 14 normal patellofemoral surfaces, femoral 2.2 mm; UM independent volume witness';
 const srcShoulder='38 healthy adults 3T MRI normative thickness 1.2–1.5 mm, PMID28345405';
 const srcElbow='Healthy MRI 78 elbows .4–1.8 mm; 20 cadaver 3D regional radioulnar values PMID31592501';
 const srcAnkle='Normal adult talus 1.6±.2 and distal tibia 1.5±.2 mm, DOI 10.1016/j.joca.2013.09.011';
 const srcWrist='Distal radius three-dimensional cadaver cartilage .70/.75/.64 mm PMID32860992; reciprocal bone thickness is explicit prior';
 return [
  opts('hip',femur,[opp(pelvis,1.4)],hip,r.postcranial.FHD*.63,12,1.6,srcHip),
  opts('hip',pelvis,[opp(femur,1.6)],hip,r.postcranial.FHD*.8,12,1.4,srcHip+'; Köhnlein 2009 measured lunate angular domain / Šalamon 2004 measured area reference'),
  {...opts('knee',femur,[opp(tibia,2),opp(pat.id,3.3)],knee,58,15,2.2,srcKnee,(p,n)=>dot(sub(p,knee),fAxis)>-fSpec.distalOffset*.32&&(dot(n,fAxis)>.14||Math.abs(n[2])>.44)&&(Math.abs(n[0])<.82||dot(n,fAxis)>.5)),unopposed:true,targetAt:(p:Vec3)=>p[2]>knee[2]+3?2.2:1.86},
  {...opts('knee',tibia,[opp(femur,2.2)],knee,50,12,2.09,srcKnee,(p,n)=>n[1]>.03),targetAt:(p:Vec3)=>(p[0]-knee[0])*(s==='left'?1:-1)<0?1.73:2.09},
  opts('patellofemoral',pat.id,[opp(femur,2.2)],pat.center,34,12,3.3,srcKnee+'; Cohen 14 normal patellofemoral surfaces patella 3.3±.6 mm',(p,n)=>n[2]<.2),
  opts('shoulder',humerus,[opp(scapula,1.3)],shoulder,47,13,1.4,srcShoulder),
  opts('shoulder',scapula,[opp(humerus,1.4)],r.shoulderGirdle[s].scapula.glenoid,33,13,1.3,srcShoulder),
  opts('elbow',humerus,[opp(radius,1.0),opp(ulna,1.5)],elbow,43,9,1.1,srcElbow),
  opts('elbow',radius,[opp(humerus,1.1),opp(ulna,1.5)],elbow,27,9,1.0,srcElbow),
  opts('elbow',ulna,[opp(humerus,1.1),opp(radius,1.0)],elbow,33,9,1.5,srcElbow),
  opts('ankle',tibia,[opp(talus,1.6)],ankle,36,9,1.5,srcAnkle),
  opts('ankle',fibula,[opp(talus,1.6)],ankle,32,8,1.0,srcAnkle+'; malleolar thickness prior'),
  opts('ankle',talus,[opp(tibia,1.5),opp(fibula,1.0)],ankle,38,9,1.6,srcAnkle),
  opts('wrist',radius,[opp(scaphoid,.7),opp(lunate,.75),opp(ulna,.64)],wrist,26,6,.7,srcWrist),
  opts('wrist',scaphoid,[opp(radius,.7)],wrist,26,6,.7,srcWrist),
  opts('wrist',lunate,[opp(radius,.7)],wrist,26,6,.75,srcWrist),
 ];
}
export function buildArticularCartilage(r:AnatomyRig,bones:Map<string,TissueMesh>,only?:(id:string)=>boolean,timings?:Record<string,number>):CartilageSolid[]{
 const out:CartilageSolid[]=[],cache:SurfaceCache={full:new WeakMap(),local:[]};
 for(const s of ['left','right'] as const)for(const spec of [...jointSpecs(r,s),...smallJointSpecs(r,s)]){
  if(only&&!only(spec.id))continue;const m=bones.get(spec.bone);if(!m)continue;let t=performance.now();
  if(spec.id.includes('.hip.osCoxae.cartilage')){
   const opposing=bones.get(spec.opponents[0].id);if(opposing)out.push(buildLunateCartilage(r,m,opposing,spec,cache));if(timings)timings['cartilage.patch.'+spec.id]=performance.now()-t;continue;
  }
  const op=spec.opponents.flatMap(o=>{const m=bones.get(o.id);return m?[{target:o.target,index:actualSurfaceIndex(m,spec.center,spec.radius+spec.gap+6,cache)}]:[];});
  if(timings){timings['cartilage.index.'+spec.id]=performance.now()-t;t=performance.now();}
  if(op.length)out.push(...generatePatch(m,op,spec,cache));if(timings)timings['cartilage.patch.'+spec.id]=performance.now()-t;
 }
 return out;
}
