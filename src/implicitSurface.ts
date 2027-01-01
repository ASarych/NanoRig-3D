// Geometry support contract: no materialized vertex/index buffers.
// Exact virtual faces are evaluated only for requested physical slabs.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
export type TriangleVisitor=(a:Vec3,b:Vec3,c:Vec3)=>void;
export type SurfaceBounds={lo:Vec3;hi:Vec3};
export type SurfaceSegment=[number,number,number,number,number?,number?,number?];
export interface ImplicitSurface {
 readonly bounds:SurfaceBounds;
 readonly virtualTriangles:number;
 readonly storedBytes:number;
 readonly volumeMl:number;
 readonly signedVolumeMl:number;
 readonly origin:Vec3;
 readonly surfaceFluxPerMm:Vec3;
 visitTriangles(f:TriangleVisitor,loY?:number,hiY?:number,oriented?:boolean,cacheRows?:boolean):void;
 queryCacheStats?():Record<string,number>;
 slabVolume(lo:number,hi:number):number;
}
export const emptyMesh=()=>({positions:new Float32Array(0),indices:new Uint32Array(0)});
const clip=(ps:Vec3[],y:number,above:boolean)=>{
 const out:Vec3[]=[];
 for(let i=0;i<ps.length;i++){const a=ps[i],b=ps[(i+1)%ps.length],u=above?a[1]>=y:a[1]<=y,v=above?b[1]>=y:b[1]<=y;
  if(u)out.push(a);if(u!==v){const t=(y-a[1])/(b[1]-a[1]);out.push([a[0]+t*(b[0]-a[0]),y,a[2]+t*(b[2]-a[2])]);}}
 return out;
};
const flux=(a:Vec3,b:Vec3,c:Vec3)=>(a[0]+b[0]+c[0])*((b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]))/6000;
export function triangleSlabFlux(a:Vec3,b:Vec3,c:Vec3,lo:number,hi:number){
 const min=Math.min(a[1],b[1],c[1]),max=Math.max(a[1],b[1],c[1]);if(max<=lo||min>=hi)return 0;
 if(min>=lo&&max<=hi)return flux(a,b,c);
 let p=[a,b,c];if(min<lo)p=clip(p,lo,true);if(max>hi&&p.length>=3)p=clip(p,hi,false);
 let v=0;for(let i=1;i+1<p.length;i++)v+=flux(p[0],p[i],p[i+1]);return v;
}
export function signedTriangleVolume(a:Vec3,b:Vec3,c:Vec3){
 return (a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6000;
}
export function combinedImplicit(parts:TissueMesh[]):ImplicitSurface{
 const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity];
 for(const m of parts){const s=m.implicit;if(!s)throw Error('Mixed implicit group');for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],s.bounds.lo[j]);hi[j]=Math.max(hi[j],s.bounds.hi[j]);}}
 const origin=parts[0].implicit!.origin,flux:Vec3=[0,0,0];let signed=0;
 for(const m of parts){const s=m.implicit!,flip=s.signedVolumeMl<0?-1:1;for(let j=0;j<3;j++)flux[j]+=flip*s.surfaceFluxPerMm[j];
  signed+=flip*(s.signedVolumeMl+s.surfaceFluxPerMm.reduce((v,f,j)=>v+f*(s.origin[j]-origin[j]),0));}
 return {bounds:{lo,hi},virtualTriangles:parts.reduce((v,m)=>v+m.implicit!.virtualTriangles,0),storedBytes:parts.reduce((v,m)=>v+m.implicit!.storedBytes,0),volumeMl:Math.abs(signed),signedVolumeMl:signed,origin,surfaceFluxPerMm:flux,
  visitTriangles(f,l,h,o=true,c=true){for(const m of parts){const s=m.implicit!;s.visitTriangles(o&&s.signedVolumeMl<0?(a,b,c)=>f(a,c,b):f,l,h,o,c);}},queryCacheStats(){const stats:Record<string,number>={};for(const m of parts)for(const [k,v]of Object.entries(m.implicit!.queryCacheStats?.()??{}))stats[k]=(stats[k]??0)+v;return stats;},slabVolume(l,h){return parts.reduce((v,m)=>v+m.implicit!.slabVolume(l,h),0);}};

}
export function forEachTissueVertex(m:TissueMesh,f:(p:Vec3)=>void,lo=-Infinity,hi=Infinity){
 if(m.implicit){m.implicit.visitTriangles((a,b,c)=>{for(const p of [a,b,c])if(p[1]>=lo&&p[1]<=hi)f(p);},lo,hi,false);return;}
 for(let i=0;i<m.positions.length;i+=3)if(m.positions[i+1]>=lo&&m.positions[i+1]<=hi)f([m.positions[i],m.positions[i+1],m.positions[i+2]]);
}
export function subsetImplicit(s:ImplicitSurface,predicate:(p:Vec3)=>boolean):ImplicitSurface{
 // The same immutable rounded edge points are shared across local
 // triangles and cached rows. Predicate evaluations are exact, and
 // disappear when the row packet is evicted.
 const memo=new WeakMap<Vec3,boolean>(),keep=(p:Vec3)=>{const old=memo.get(p);if(old!==undefined)return old;const v=predicate(p);memo.set(p,v);return v;};
 return {bounds:s.bounds,virtualTriangles:s.virtualTriangles,storedBytes:0,volumeMl:NaN,signedVolumeMl:NaN,origin:s.origin,surfaceFluxPerMm:[NaN,NaN,NaN],
  visitTriangles(f,l,h,o,cache){s.visitTriangles((a,b,c)=>{if(keep(a)&&keep(b)&&keep(c))f(a,b,c);},l,h,o,cache);},
  slabVolume(){throw Error('Open support subset has no volume');}};
}
export function mirrorImplicitX(s:ImplicitSurface):ImplicitSurface{
 const bounds:SurfaceBounds={lo:[-s.bounds.hi[0],s.bounds.lo[1],s.bounds.lo[2]],hi:[-s.bounds.lo[0],s.bounds.hi[1],s.bounds.hi[2]]};
 const flip=(p:Vec3):Vec3=>[-p[0],p[1],p[2]];
 return {
  bounds,virtualTriangles:s.virtualTriangles,storedBytes:0,volumeMl:s.volumeMl,signedVolumeMl:s.signedVolumeMl,
  origin:flip(s.origin),surfaceFluxPerMm:[-s.surfaceFluxPerMm[0],s.surfaceFluxPerMm[1],s.surfaceFluxPerMm[2]],
  visitTriangles(f,l,h,o,c){s.visitTriangles((a,b,d)=>f(flip(a),flip(d),flip(b)),l,h,o,c);},
  slabVolume(l,h){return s.slabVolume(l,h);},
 };
}
const sectionCache=new WeakMap<ImplicitSurface,Map<number,SurfaceSegment[]>>();
export function implicitSection(s:ImplicitSurface,y:number,z:number,withNormals=false):SurfaceSegment[]{
 let cache=sectionCache.get(s);if(!cache){cache=new Map();sectionCache.set(s,cache);}
 let out=cache.get(y);if(!out){
  out=[];s.visitTriangles((a,b,c)=>{
   const p=[a,b,c],h:Vec3[]=[];
   for(let i=0;i<3;i++){const u=p[i],v=p[(i+1)%3];if((u[1]<y)===(v[1]<y)||u[1]===v[1])continue;const t=(y-u[1])/(v[1]-u[1]);h.push([u[0]+(v[0]-u[0])*t,y,u[2]+(v[2]-u[2])*t]);}
   if(h.length!==2)return;const q:SurfaceSegment=[h[0][0],h[0][2],h[1][0],h[1][2]],u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);
   if(l>1e-9)q.push(n[0]/l,n[1]/l,n[2]/l);out!.push(q);
  },y,y,false);cache.set(y,out);if(cache.size>48)cache.delete(cache.keys().next().value!);
 }
 return out.map(q=>withNormals?[q[0],q[1]-z,q[2],q[3]-z,...q.slice(4)] as SurfaceSegment:[q[0],q[1]-z,q[2],q[3]-z]);
}

// Exact query index for still-materialized support surfaces. Unlike
// corticalBins' per-query object triangles, this stores only offsets
// into the original immutable typed buffers. No geometry copy.
type IndexedSupport=ImplicitSurface&{subset(predicate:(p:Vec3)=>boolean):ImplicitSurface};
const indexedCache=new WeakMap<TissueMesh,{p:Float32Array;i:Uint32Array;surface:IndexedSupport}>();
export function indexedTissueSurface(m:TissueMesh):IndexedSupport{
 const old=indexedCache.get(m);if(old&&old.p===m.positions&&old.i===m.indices)return old.surface;
 const p=m.positions,ix=m.indices,lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity],temp=new Map<number,number[]>(),step=4;
 for(let i=0;i<p.length;i+=3)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],p[i+j]);hi[j]=Math.max(hi[j],p[i+j]);}
 for(let i=0;i<ix.length;i+=3){const a=p[ix[i]*3+1],b=p[ix[i+1]*3+1],c=p[ix[i+2]*3+1];
  for(let k=Math.floor(Math.min(a,b,c)/step);k<=Math.floor(Math.max(a,b,c)/step);k++){const q=temp.get(k)??[];q.push(i);temp.set(k,q);}
 }
 const bins=new Map([...temp].map(([k,v])=>[k,Uint32Array.from(v)])),storedBytes=[...bins.values()].reduce((v,q)=>v+q.byteLength,0);
 const visit=(f:TriangleVisitor,loY=-Infinity,hiY=Infinity,mask?:Uint8Array)=>{
   const a=Math.floor(Math.max(lo[1],loY)/step),b=Math.floor(Math.min(hi[1],hiY)/step);if(a>b)return;
   const vertices=new Map<number,Vec3>(),point=(k:number)=>{let q=vertices.get(k);if(!q){q=[p[k*3],p[k*3+1],p[k*3+2]];vertices.set(k,q);}return q;};
   const emit=(k:number)=>{const a=ix[k],b=ix[k+1],c=ix[k+2];if(mask&&!(mask[a]&&mask[b]&&mask[c]))return;const y=p[a*3+1],z=p[b*3+1],w=p[c*3+1];if(Math.max(y,z,w)>=loY&&Math.min(y,z,w)<=hiY)f(point(a),point(b),point(c));};
   if(a===b){for(const k of bins.get(a)??[])emit(k);return;}
   if(loY<=lo[1]&&hiY>=hi[1]){for(let k=0;k<ix.length;k+=3)emit(k);return;}
   const selected=new Set<number>();for(let k=a;k<=b;k++)for(const q of bins.get(k)??[])selected.add(q);
   for(const k of [...selected].sort((a,b)=>a-b))emit(k);
 };
 const surface:IndexedSupport={bounds:{lo,hi},virtualTriangles:ix.length/3,storedBytes,volumeMl:NaN,signedVolumeMl:NaN,origin:[0,0,0],surfaceFluxPerMm:[NaN,NaN,NaN],
  visitTriangles(f,l,h){visit(f,l,h);},
  subset(predicate){
   // Exact original subset rule: all three vertices must pass. The
   // mask avoids repeatedly evaluating anatomy for every face and
   // plane, and shares the original immutable coordinates and index.
   const mask=new Uint8Array(p.length/3),a:Vec3=[Infinity,Infinity,Infinity],b:Vec3=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<mask.length;i++){const q:Vec3=[p[i*3],p[i*3+1],p[i*3+2]];if(predicate(q)){mask[i]=1;for(let j=0;j<3;j++){a[j]=Math.min(a[j],q[j]);b[j]=Math.max(b[j],q[j]);}}}
   let faces=0;for(let i=0;i<ix.length;i+=3)if(mask[ix[i]]&&mask[ix[i+1]]&&mask[ix[i+2]])faces++;
   return {bounds:faces?{lo:a,hi:b}:{lo,hi},virtualTriangles:faces,storedBytes:mask.byteLength,volumeMl:NaN,signedVolumeMl:NaN,origin:[0,0,0],surfaceFluxPerMm:[NaN,NaN,NaN],
    visitTriangles(f,l,h){if(faces)visit(f,l,h,mask);},slabVolume(){throw Error('Open indexed subset has no volume');}};
  },slabVolume(){throw Error('Indexed support adapter does not own volume');}};

 indexedCache.set(m,{p,i:ix,surface});return surface;
}
