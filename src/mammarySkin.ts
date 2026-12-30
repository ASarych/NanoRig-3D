// High resolution local anatomical skin patch, using actual emitted skin
// triangles as the base. Only local faces are replaced; outer boundary is
// stitched to the existing skin. No texture or decorative floating mesh.
import type {Vec3} from './anatomy.ts';
import {ShapeUtils,Vector2} from 'three';
import type {TissueMesh} from './bodySoftTissue.ts';
import {cross,difference,dot,move,vectorUnit} from './postcranial.ts';
export interface MammarySkinTarget {
 side:'left'|'right';x:number;y:number;areolaRadiusMm:number;areolaRadiusVMm?:number;nippleRadiusMm:number;projectionMm:number;
}
export interface MammarySkinDetail extends MammarySkinTarget {
 center:Vec3;normal:Vec3;u:Vec3;v:Vec3;areaRing:Vec3[];nippleRing:Vec3[];apex:Vec3;boundaryVertices:number;
}
export interface MammarySkinResult {
 mesh:TissueMesh;regions:Uint8Array;details:MammarySkinDetail[];failed:string[];
}
const pt=(a:ArrayLike<number>,i:number):Vec3=>[a[3*i],a[3*i+1],a[3*i+2]];
const add=(a:Vec3,b:Vec3)=>move(a,b,1);
const mul=(a:Vec3,t:number)=>move([0,0,0],a,t);
const norm=(a:Vec3)=>Math.hypot(...a);
const smooth=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function mammaryLocalHeight(t:MammarySkinTarget,radialMm:number){
 return radialMm>=t.nippleRadiusMm?0:t.projectionMm*smooth((1-radialMm/t.nippleRadiusMm)/.60);
}
function rayTriangle(o:Vec3,d:Vec3,a:Vec3,b:Vec3,c:Vec3){
 const e=difference(b,a),f=difference(c,a),h=cross(d,f),det=dot(e,h);
 if(Math.abs(det)<1e-8)return;
 const s=difference(o,a),u=dot(s,h)/det;if(u< -1e-6||u>1.000001)return;
 const q=cross(s,e),v=dot(d,q)/det;if(v< -1e-6||u+v>1.000001)return;
 return dot(f,q)/det;
}
function sourceFront(a:ArrayLike<number>,f:ArrayLike<number>,x:number,y:number,range:number){
 const faces:number[]=[];
 for(let i=0;i<f.length;i+=3){
  const q=[pt(a,f[i]),pt(a,f[i+1]),pt(a,f[i+2])];
  if(Math.min(...q.map(p=>p[0]))>x+range||Math.max(...q.map(p=>p[0]))<x-range||Math.min(...q.map(p=>p[1]))>y+range||Math.max(...q.map(p=>p[1]))<y-range)continue;
  faces.push(i);
 }
 const sample=(origin:Vec3,normal:Vec3)=>{
  let z=-Infinity;
  for(const i of faces){const t=rayTriangle(origin,normal,pt(a,f[i]),pt(a,f[i+1]),pt(a,f[i+2]));if(t!==undefined)z=Math.max(z,t);}
  return Number.isFinite(z)?move(origin,normal,z):undefined;
 };
 return {faces,sample};
}
export function buildMammarySkinDetails(mesh:TissueMesh,targets:MammarySkinTarget[]):MammarySkinResult {
 const pos=Array.from(mesh.positions),regions=Array(pos.length/3).fill(0),details:MammarySkinDetail[]=[],failed:string[]=[];let ix=Array.from(mesh.indices);
 for(const t of targets){
  const {x,y,areolaRadiusMm:A,nippleRadiusMm:B,projectionMm:H}=t,src=sourceFront(pos,ix,x,y,A+35),
   at=(x:number,y:number)=>src.sample([x,y,0],[0,0,1]),center=at(x,y),l=at(x-2,y),r=at(x+2,y),a=at(x,y-2),b=at(x,y+2);
  if(!center||!l||!r||!a||!b){failed.push(t.side+':missing actual skin');continue;}
  let normal=vectorUnit(cross(difference(r,l),difference(b,a)));if(normal[2]<0)normal=mul(normal,-1);
  const u=vectorUnit(difference([1,0,0],mul(normal,normal[0]))),v=vectorUnit(cross(normal,u)),local=(p:Vec3)=>{const q=difference(p,center);return [dot(q,u),dot(q,v),dot(q,normal)] as const;};
  const rad=(p:Vec3)=>{const q=local(p);return Math.hypot(q[0],q[1]);};
  // The coarse marching-tetra surface can make a jagged boundary
  // at one particular cut radius. Select a nearby star-shaped actual
  // mesh loop, never pull the target anatomical diameter to fit it.
  let patchRadius=A+9,removed=new Set<number>(),loop:number[]=[],angles:number[]=[];
  const chartCandidates=src.faces.filter(i=>{
   const ids=[ix[i],ix[i+1],ix[i+2]],p=ids.map(j=>pt(pos,j)),mid=mul(add(add(p[0],p[1]),p[2]),1/3),q=local(mid);
   return Math.hypot(q[0],q[1])<A+31&&Math.abs(q[2])<Math.max(26,A*1.2);
  });
  const adjacency=new Map<string,number[]>(),fedge=(i:number,j:number)=>Math.min(i,j)+':'+Math.max(i,j);
  for(const i of chartCandidates)for(let j=0;j<3;j++){const k=fedge(ix[i+j],ix[i+(j+1)%3]),v=adjacency.get(k)??[];v.push(i);adjacency.set(k,v);}
  const centerDistance=(i:number)=>norm(difference(mul(add(add(pt(pos,ix[i]),pt(pos,ix[i+1])),pt(pos,ix[i+2])),1/3),center));
  const seed=chartCandidates.reduce((a,b)=>centerDistance(a)<centerDistance(b)?a:b,chartCandidates[0]);
  for(let attempt=0;attempt<16;attempt++){
   patchRadius=A+7+attempt;removed=new Set<number>();
   const edge=new Map<string,{a:number;b:number;n:number}>();
   const addEdge=(a:number,b:number)=>{const k=fedge(a,b),old=edge.get(k);if(old)old.n++;else edge.set(k,{a,b,n:1});};
   const candidates=new Set(chartCandidates.filter(i=>{
    const ids=[ix[i],ix[i+1],ix[i+2]],p=ids.map(j=>pt(pos,j)),mid=mul(add(add(p[0],p[1]),p[2]),1/3),q=local(mid);
    return Math.hypot(q[0],q[1])<=patchRadius;
   }));
   // Connected front skin chart. The local surface can turn toward
   // the lateral chest: do not remove an otherwise connected face
   // merely because its individual triangle normal is nearly tangent.
   const queue=seed!==undefined&&candidates.has(seed)?[seed]:[];if(queue.length)removed.add(seed);
   for(let k=0;k<queue.length;k++)for(let j=0;j<3;j++)for(const i of adjacency.get(fedge(ix[queue[k]+j],ix[queue[k]+(j+1)%3]))??[]){
    if(candidates.has(i)&&!removed.has(i)){removed.add(i);queue.push(i);}
   }
   for(const i of removed)for(let j=0;j<3;j++)addEdge(ix[i+j],ix[i+(j+1)%3]);
   const boundary=[...edge.values()].filter(e=>e.n===1),follow=new Map(boundary.map(e=>[e.a,e.b]));
   if(boundary.length<12||follow.size!==boundary.length)continue;
   const candidate=[boundary[0].a];for(let i=1;i<boundary.length;i++){const next=follow.get(candidate.at(-1)!);if(next===undefined||candidate.includes(next))break;candidate.push(next);}
   if(candidate.length!==boundary.length||follow.get(candidate.at(-1)!)!==candidate[0]||candidate.some(i=>rad(pt(pos,i))<=A+.3))continue;
   const q=candidate.map(i=>local(pt(pos,i))),raw=q.map(a=>Math.atan2(a[1],a[0]));
   const turns=raw.map((a,i)=>Math.atan2(Math.sin(raw[(i+1)%raw.length]-a),Math.cos(raw[(i+1)%raw.length]-a)));
   if(Math.abs(turns.reduce((n,q)=>n+q,0)-2*Math.PI)>.1)continue;
   const edgeDistance=(a:readonly number[],b:readonly number[])=>{const dx=b[0]-a[0],dy=b[1]-a[1],h=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/Math.max(1e-12,dx*dx+dy*dy)));return Math.hypot(a[0]+h*dx,a[1]+h*dy);};
   if(q.some((a,i)=>edgeDistance(a,q[(i+1)%q.length])<Math.max(A,t.areolaRadiusVMm??A)+.2))continue;
   loop=candidate;const N=Math.max(32,4*Math.ceil(2*Math.PI*A/8));angles=Array.from({length:N},(_,i)=>2*Math.PI*i/N);break;
  }
  if(!loop.length){failed.push(t.side+':no geometrically oriented local mesh boundary');continue;}
  const rings:number[][]=[],areaRing:Vec3[]=[],nippleRing:Vec3[]=[];let ok=true;
  const start=pos.length/3,near=src.faces.filter(i=>removed.has(i)||ix.slice(i,i+3).some(j=>rad(pt(pos,j))<patchRadius+8));
  const base=(rr:number,angle:number)=>{
   const vA=t.areolaRadiusVMm??A,stretch=1+(vA/A-1)*Math.max(0,Math.min(1,(rr-B)/(A-B)));
   const p=add(center,add(mul(u,rr*Math.cos(angle)),mul(v,rr*stretch*Math.sin(angle))));let z=-Infinity;
   for(const i of near){const w=rayTriangle(p,normal,pt(pos,ix[i]),pt(pos,ix[i+1]),pt(pos,ix[i+2]));if(w!==undefined)z=Math.max(z,w);}
   return Number.isFinite(z)?move(p,normal,z):undefined;
  };
  const radii=[A,(A+B)/2,B,B*.80,B*.60,B*.40,B*.20];
  for(const rr of radii){
   const ring:number[]=[];
   for(const a of angles){
    const p=base(rr,a);if(!p){ok=false;break;}
    // The measured plateau form sets the height; plateau edge shape
    // is a C1 geometric interpolation, not a measured histological fit.
    const height=mammaryLocalHeight(t,rr),q=move(p,normal,height);
    ring.push(pos.length/3);pos.push(...q);regions.push(rr===A?1:rr>=B?1:2);
    if(rr===A)areaRing.push(q);if(rr===B)nippleRing.push(q);
   }
   if(!ok)break;rings.push(ring);
  }
  if(!ok){pos.length=start*3;regions.length=start;failed.push(t.side+':base surface ray missing');continue;}
  const apex=move(center,normal,H),pole=pos.length/3;pos.push(...apex);regions.push(2);
  const replacement:number[]=[];
  // Existing Three.js constrained polygon-with-hole triangulation
  // handles concave coarse boundary loops. The circular physical
  // areola is the exact inner hole, independent of that discretization.
  const joined=loop.concat(rings[0]),contour=loop.map(i=>{const q=local(pt(pos,i));return new Vector2(q[0],q[1]);}),
    hole=rings[0].map(i=>{const q=local(pt(pos,i));return new Vector2(q[0],q[1]);});
  const boundaryTriangles=ShapeUtils.triangulateShape(contour,[hole]);
  for(const f of boundaryTriangles){
   const [a,b,c]=f.map(i=>joined[i]),q=cross(difference(pt(pos,b),pt(pos,a)),difference(pt(pos,c),pt(pos,a)));
   if(dot(q,normal)>0)replacement.push(a,b,c);else replacement.push(a,c,b);
  }
  const edgeCounts=new Map<string,number>(),ek=(a:number,b:number)=>Math.min(a,b)+':'+Math.max(a,b);
  for(let i=0;i<replacement.length;i+=3)for(let j=0;j<3;j++){const k=ek(replacement[i+j],replacement[i+(j+1)%3]);edgeCounts.set(k,(edgeCounts.get(k)??0)+1);}
  if([loop,rings[0]].some(row=>row.some((a,i)=>edgeCounts.get(ek(a,row[(i+1)%row.length]))!==1))){pos.length=start*3;regions.length=start;failed.push(t.side+':triangulation did not preserve every skin edge');continue;}
  for(let k=0;k<rings.length-1;k++)for(let j=0;j<angles.length;j++){
   const a=rings[k][j],b=rings[k][(j+1)%angles.length],c=rings[k+1][j],d=rings[k+1][(j+1)%angles.length];
   replacement.push(a,b,d,a,d,c);
  }
  for(let j=0;j<angles.length;j++)replacement.push(rings.at(-1)![j],rings.at(-1)![(j+1)%angles.length],pole);
  ix=ix.filter((_,i)=>!removed.has(i-i%3)).concat(replacement);
  details.push({...t,center,normal,u,v,areaRing,nippleRing,apex,boundaryVertices:loop.length});
 }
 // No orphan vertices after replacing the interior triangles.
 const map=new Map<number,number>(),p:number[]=[],region:number[]=[],indices=ix.map(i=>{
  let j=map.get(i);if(j===undefined){j=p.length/3;p.push(...pt(pos,i));region.push(regions[i]);map.set(i,j);}return j;
 });
 return {mesh:{positions:new Float32Array(p),indices:new Uint32Array(indices)},regions:new Uint8Array(region),details,failed};
}
