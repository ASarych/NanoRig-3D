// Conforming local high-resolution hand replacement. The low-resolution
// wrist boundary and the independently extracted fine field are joined
// by one oriented annular seam; no overlapping glove mesh.
import type {TissueMesh} from './bodySoftTissue.ts';
import type {Vec3} from './anatomy.ts';
import {difference,dot,move} from './postcranial.ts';
const pt=(p:ArrayLike<number>,i:number):Vec3=>[p[i*3],p[i*3+1],p[i*3+2]];
function clip(mesh:TissueMesh,origin:Vec3,axis:Vec3,keep:1|-1,gate?:(p:Vec3)=>boolean){
 const positions:number[]=[],indices:number[]=[],old=new Map<number,number>(),cuts=new Map<string,number>(),planeBoundary=new Set<number>();
 const vertex=(i:number)=>{let n=old.get(i);if(n===undefined){n=positions.length/3;positions.push(...pt(mesh.positions,i));old.set(i,n);}return n;};
 const value=(p:Vec3)=>keep*dot(difference(p,origin),axis);
 const inter=(a:number,b:number,x:number,y:number)=>{
  if(Math.abs(x)<1e-7){const n=vertex(a);planeBoundary.add(n);return n;}
  if(Math.abs(y)<1e-7){const n=vertex(b);planeBoundary.add(n);return n;}
  const k=Math.min(a,b)+':'+Math.max(a,b);let n=cuts.get(k);if(n===undefined){n=positions.length/3;const p=pt(mesh.positions,a);positions.push(...move(p,difference(pt(mesh.positions,b),p),x/(x-y)));cuts.set(k,n);}planeBoundary.add(n);return n;
 };
 for(let k=0;k<mesh.indices.length;k+=3){
  const a=[mesh.indices[k],mesh.indices[k+1],mesh.indices[k+2]],p=a.map(i=>pt(mesh.positions,i));
  if(gate&&!p.every(gate)){indices.push(...a.map(vertex));continue;}
  const d=p.map(value),out:number[]=[];
  for(let j=0;j<3;j++){const t=(j+1)%3;if(d[j]>=0){const i=vertex(a[j]);out.push(i);if(Math.abs(d[j])<1e-7)planeBoundary.add(i);}if((d[j]>=0)!==(d[t]>=0))out.push(inter(a[j],a[t],d[j],d[t]));}
  const clean=out.filter((v,j)=>!j||v!==out[j-1]);if(clean.length>2&&clean[0]===clean.at(-1))clean.pop();
  for(let j=1;j<clean.length-1;j++)if(new Set([clean[0],clean[j],clean[j+1]]).size===3)indices.push(clean[0],clean[j],clean[j+1]);
 }
 const edges=new Map<string,{a:number;b:number;count:number}>();
 for(let k=0;k<indices.length;k+=3)for(let j=0;j<3;j++){const a=indices[k+j],b=indices[k+(j+1)%3];if(!planeBoundary.has(a)||!planeBoundary.has(b))continue;const key=Math.min(a,b)+':'+Math.max(a,b),e=edges.get(key);if(e)e.count++;else edges.set(key,{a,b,count:1});}
 const e=[...edges.values()].filter(q=>q.count===1),next=new Map(e.map(q=>[q.a,q.b]));
 if(e.length<8||next.size!==e.length)return {positions,indices,loop:[] as number[],failure:'unclosed/branching cut'};
 const loop=[e[0].a];for(let i=1;i<e.length;i++){const b=next.get(loop.at(-1)!);if(b===undefined||loop.includes(b))break;loop.push(b);}
 if(loop.length!==e.length||next.get(loop.at(-1)!)!==loop[0])return {positions,indices,loop:[] as number[],failure:'multiple or open cut loops'};
 return {positions,indices,loop,failure:undefined};
}
export interface HandPatchReceipt {applied:boolean;coarseBoundaryVertices:number;fineBoundaryVertices:number;fineVertices:number;seamTriangles:number;failure?:string;}
export function replaceDistalHand(base:TissueMesh,fine:TissueMesh,origin:Vec3,axis:Vec3,gate:(p:Vec3)=>boolean,gapMm=3.5){
 const a=clip(base,origin,axis,-1,gate),b=clip(fine,move(origin,axis,gapMm),axis,1);
 const receipt:HandPatchReceipt={applied:false,coarseBoundaryVertices:a.loop.length,fineBoundaryVertices:b.loop.length,fineVertices:b.positions.length/3,seamTriangles:0,failure:a.failure??b.failure};
 if(receipt.failure)return {mesh:base,receipt};
 const al=a.loop,raw=b.loop.slice().reverse(),first=pt(a.positions,al[0]);
 const score=(p:Vec3)=>{const d=difference(p,first),w=dot(d,axis);return Math.max(0,dot(d,d)-w*w);};
 const i0=raw.reduce((i,x,j)=>score(pt(b.positions,x))<score(pt(b.positions,raw[i]))?j:i,0),bl=raw.slice(i0).concat(raw.slice(0,i0));
 const arc=(row:number[],p:number[])=>{const d=[0];for(let i=0;i<row.length;i++)d.push(d.at(-1)!+Math.hypot(...difference(pt(p,row[(i+1)%row.length]),pt(p,row[i]))));return d.map(x=>x/d.at(-1)!);};
 const aa=arc(al,a.positions),bb=arc(bl,b.positions),off=a.positions.length/3,ix=a.indices.concat(b.indices.map(i=>i+off));
 let i=0,j=0;while(i<al.length||j<bl.length){
  const u=al[i%al.length],v=bl[j%bl.length]+off;
  if(i<al.length&&(j>=bl.length||aa[i+1]<=bb[j+1])){ix.push(al[(i+1)%al.length],u,v);i++;}
  else{ix.push(u,v,bl[(j+1)%bl.length]+off);j++;}
 }
 // Relax the 2-ring seam neighborhood (coarse loop + fine loop + 2 rings of
 // neighbors) with 5 gentle volume-preserving Taubin passes so the coarse-to-
 // fine wrist and ankle junctions blend seamlessly with zero ring step.
 const pos=Float32Array.from(a.positions.concat(b.positions));
 const idx=Uint32Array.from(ix);
 const seamSet=new Set<number>([...al,...bl.map(v=>v+off)]);
 const ring1=new Set<number>(seamSet);
 for(let k=0;k<idx.length;k+=3){
  const v0=idx[k],v1=idx[k+1],v2=idx[k+2];
  if(seamSet.has(v0)||seamSet.has(v1)||seamSet.has(v2)){ring1.add(v0);ring1.add(v1);ring1.add(v2);}
 }
 const active=new Set<number>(ring1);
 for(let k=0;k<idx.length;k+=3){
  const v0=idx[k],v1=idx[k+1],v2=idx[k+2];
  if(ring1.has(v0)||ring1.has(v1)||ring1.has(v2)){active.add(v0);active.add(v1);active.add(v2);}
 }
 const adj=new Map<number,Set<number>>();
 for(const v of active)adj.set(v,new Set());
 for(let k=0;k<idx.length;k+=3){
  const vs=[idx[k],idx[k+1],idx[k+2]];
  for(let e=0;e<3;e++){
   const s=adj.get(vs[e]);
   if(s){s.add(vs[(e+1)%3]);s.add(vs[(e+2)%3]);}
  }
 }
 const stepSmooth=(factor:number)=>{
  const next=new Map<number,Vec3>();
  for(const [v,nbrs] of adj){
   if(!nbrs.size)continue;
   let sx=0,sy=0,sz=0;
   for(const n of nbrs){sx+=pos[n*3];sy+=pos[n*3+1];sz+=pos[n*3+2];}
   const inv=1/nbrs.size,w=seamSet.has(v)?factor:ring1.has(v)?factor*0.65:factor*0.32;
   next.set(v,[pos[v*3]+w*(sx*inv-pos[v*3]),pos[v*3+1]+w*(sy*inv-pos[v*3+1]),pos[v*3+2]+w*(sz*inv-pos[v*3+2])]);
  }
  for(const [v,q] of next){pos[v*3]=q[0];pos[v*3+1]=q[1];pos[v*3+2]=q[2];}
 };
 for(let pass=0;pass<5;pass++){stepSmooth(0.34);stepSmooth(-0.35);}
 receipt.applied=true;receipt.seamTriangles=al.length+bl.length;
 return {mesh:{positions:pos,indices:idx},receipt};
}
