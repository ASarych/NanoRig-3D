// Exact conservative arbitrary-frame axial support index.
// Used by muscle clearance/packing against the actual cortical mesh,
// not a replacement anatomy or an approximate convex bone primitive.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {difference,dot} from './postcranial.ts';
type Frame={a:Vec3;axis:Vec3;lat:Vec3;ap:Vec3;};
type BucketIndex=Map<number,Uint32Array>;
interface FrameIndex {
 vertices(origin:Vec3,halfSpan:number):Uint32Array;
 triangles(origin:Vec3):Uint32Array;
 project(origin:Vec3,vertices:Uint32Array):Float64Array;
 storedBytes:number;
}
const STEP=8,cache=new WeakMap<TissueMesh,WeakMap<Frame,{p:Float32Array;i:Uint32Array;index:FrameIndex}>>();
const empty=new Uint32Array(0);
export function corticalFrameIndex(m:TissueMesh,f:Frame):FrameIndex{
 let byFrame=cache.get(m);if(!byFrame){byFrame=new WeakMap();cache.set(m,byFrame);}const prior=byFrame.get(f);if(prior?.p===m.positions&&prior.i===m.indices)return prior.index;
 const p=m.positions,ix=m.indices,N=p.length/3,axial=new Float64Array(N),vertices0=new Map<number,number[]>(),triangles0=new Map<number,number[]>();let worldMax=0;
 const add=(map:Map<number,number[]>,k:number,i:number)=>{const q=map.get(k)??[];q.push(i);map.set(k,q);};
 for(let i=0;i<N;i++){
  const q:Vec3=[p[i*3],p[i*3+1],p[i*3+2]],v=dot(difference(q,f.a),f.axis);
  axial[i]=v;worldMax=Math.max(worldMax,Math.abs(q[0]),Math.abs(q[1]),Math.abs(q[2]));add(vertices0,Math.floor(v/STEP),i);
 }
 for(let i=0;i<ix.length;i+=3){
  const a=axial[ix[i]],b=axial[ix[i+1]],c=axial[ix[i+2]];
  for(let k=Math.floor(Math.min(a,b,c)/STEP);k<=Math.floor(Math.max(a,b,c)/STEP);k++)add(triangles0,k,i);
 }
 const typed=(m:Map<number,number[]>):BucketIndex=>new Map([...m].map(([k,v])=>[k,Uint32Array.from(v)]));
 const vertices=typed(vertices0),triangles=typed(triangles0),coords=new Float64Array(p.length),marks=new Uint32Array(N);let epoch=0;
 const get=(map:BucketIndex,origin:Vec3,half:number)=>{
  const w=dot(difference(origin,f.a),f.axis);
  // Original per-query projections subtract origin BEFORE the dot.
  // This conservative margin covers cancellation/reassociation in
  // the binning-only test, not any final geometric calculation.
  const eps=1e-6+128*Number.EPSILON*(1+worldMax+Math.max(...origin.map(Math.abs))+Math.max(...f.a.map(Math.abs)))*Math.max(1,f.axis.reduce((n,v)=>n+Math.abs(v),0)),
   a=Math.floor((w-half-eps)/STEP),b=Math.floor((w+half+eps)/STEP);
  if(a===b)return map.get(a)??empty;
  const out=new Set<number>();for(let k=a;k<=b;k++)for(const v of map.get(k)??empty)out.add(v);
  return Uint32Array.from([...out].sort((a,b)=>a-b));
 };
 const result:FrameIndex={
  vertices(origin,halfSpan){return get(vertices,origin,halfSpan);},
  triangles(origin){return get(triangles,origin,0);},
  project(origin,candidates){
   epoch=(epoch+1)>>>0;if(epoch===0){marks.fill(0);epoch=1;}
   const mark=(k:number)=>{if(marks[k]===epoch)return;marks[k]=epoch;const i=k*3,
    q:Vec3=[p[i]-origin[0],p[i+1]-origin[1],p[i+2]-origin[2]];
    // Same original Float64 projected coordinates and arithmetic.
    coords[i]=dot(q,f.lat);coords[i+1]=dot(q,f.ap);coords[i+2]=dot(q,f.axis);};
   for(const i of candidates){mark(ix[i]);mark(ix[i+1]);mark(ix[i+2]);}return coords;
  },
  storedBytes:coords.byteLength+marks.byteLength+[...vertices.values(),...triangles.values()].reduce((v,q)=>v+q.byteLength,0)
 };
 byFrame.set(f,{p,i:ix,index:result});return result;
}
