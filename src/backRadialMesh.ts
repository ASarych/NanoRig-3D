// Multi-interval tissue chart mesher. This is a generated physical
// polar-coordinate volume, not a source anatomical mesh transform.
// A common tetrahedral grid preserves disconnected radial intervals
// and joins them when the sampled occupied tissue actually meets.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {emptyMesh,triangleSlabFlux,type ImplicitSurface,type TriangleVisitor} from './implicitSurface.ts';
export interface BackRadialFrame {y:number;z:number;dx:number;dz:number;}
export type BackRadialIntervals=readonly (readonly [number,number])[];
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const tetrahedra=[[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6],[0,5,1,6]];
const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
// The topological cases depend only on the original eight signs.
// Preserve original tetra order, inside/outside order, and first
// interpolated edge order including the quad split diagonal.
interface BoundaryCase { inside:number[];outside:number[];edges:[number,number][]; }
const boundaryCases:BoundaryCase[][]=Array.from({length:256},(_,mask)=>tetrahedra.flatMap(t=>{
 const inside=t.filter(x=>(mask&(1<<x))!==0),outside=t.filter(x=>(mask&(1<<x))===0);
 if(!inside.length||!outside.length)return [];
 let edges:[number,number][];
 if(inside.length===1)edges=outside.map(x=>[inside[0],x]);
 else if(outside.length===1)edges=inside.map(x=>[outside[0],x]);
 else {const [u,v]=inside,[w,x]=outside;edges=[[u,w],[u,x],[v,x],[v,w]];}
 return [{inside,outside,edges}];
}));
function backLattice(frames:BackRadialFrame[][],rays:BackRadialIntervals[][],sign:number,radialStepMm=.9,forbidden?:BackRadialIntervals[][],fast=false){
 let ia=Infinity,ib=-Infinity,ja=Infinity,jb=-Infinity;
 for(let i=0;i<rays.length;i++)for(let j=0;j<rays[i].length;j++)if(rays[i][j].length){ia=Math.min(ia,i);ib=Math.max(ib,i);ja=Math.min(ja,j);jb=Math.max(jb,j);}
 if(!Number.isFinite(ia))return;
 ia--;ib++;ja--;jb++;
 const dr=radialStepMm,ny=ib-ia+1,nx=jb-ja+1,chart=new Float64Array(ny*nx),known=new Int8Array(ny*nx),queue:number[]=[];
 let lo=Infinity,hi=-Infinity;
 // Transport the physical radial coordinate along the generated
 // muscle's occupied chord. A fixed global radial lattice could lose
 // a continuous muscle halfway between adjacent sections whose
 // positions differ by more than their thickness. This is a local
 // chart registration BEFORE mesh generation; no existing mesh moves.
 for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){
  const row=rays[i+ia]?.[j+ja]??[];if(!row.length)continue;
  const v=i*nx+j,weight=row.reduce((n,[a,b])=>n+b-a,0),
   center=row.reduce((n,[a,b])=>n+(b*b-a*a)/2,0)/Math.max(1e-6,weight);
  chart[v]=center;known[v]=1;queue.push(v);
  for(const [a,b]of row){lo=Math.min(lo,a-center);hi=Math.max(hi,b-center);}
 }
 // Extend just the coordinate chart through unoccupied padding. Its
 // scalar field remains strictly outside; no tissue is filled there.
 for(let h=0;h<queue.length;h++){
  const v=queue[h],i=Math.floor(v/nx),j=v%nx;
  for(const [a,b]of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
   if(a<0||a>=ny||b<0||b>=nx)continue;const t=a*nx+b;if(known[t])continue;
   chart[t]=chart[v];known[t]=1;queue.push(t);
  }
 }
 const r0=Math.floor(lo/dr-2)*dr,r1=Math.ceil(hi/dr+2)*dr,nr=Math.round((r1-r0)/dr)+1,
  total=ny*nx*nr,index=(i:number,j:number,k:number)=>(i*nx+j)*nr+k,values=new Float32Array(total);
 for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){
  const row=rays[i+ia]?.[j+ja]??[],blocked=forbidden?.[i+ia]?.[j+ja]??[],base=chart[i*nx+j];
  if(fast&&!row.length&&!blocked.length&&Math.abs(dr)>=1e-5){values.fill(dr,index(i,j,0),index(i,j,0)+nr);continue;}
  for(let k=0;k<nr;k++){
   const rr=r0+k*dr+base;let q=Infinity;
   for(const [a,b]of row)q=Math.min(q,Math.max(a-rr,rr-b));
   if(!Number.isFinite(q))q=dr;
   // Hard actual cortical occupancy is intersected with the tissue
   // field BEFORE tetrahedral boundary extraction. The same local
   // transported radial coordinate is used for both fields.
   if(blocked.length){let d=Infinity;for(const [a,b]of blocked)d=Math.min(d,Math.max(a-rr,rr-b));q=Math.max(q,-d);}
   values[index(i,j,k)]=Math.abs(q)<1e-5?1e-5:q;
  }
 }
 const at=(i:number,j:number,rr:number):Vec3=>{
  const rowCount=frames.length,angleCount=frames[0].length,a=clamp(i+ia,0,rowCount-1),b=clamp(j+ja,0,angleCount-1),
   i0=Math.min(rowCount-2,Math.floor(a)),i1=i0+1,j0=Math.min(angleCount-2,Math.floor(b)),j1=j0+1,t=a-i0,u=b-j0,
   q=frames[i0][j0],w=frames[i0][j1],e=frames[i1][j0],r=frames[i1][j1],
   interp=(k:keyof BackRadialFrame)=>mix(mix(q[k],w[k],u),mix(e[k],r[k],u),t);
  let y=interp('y');if(i+ia<0)y+= (i+ia)*(frames[1][0].y-frames[0][0].y);if(i+ia>rowCount-1)y+=(i+ia-rowCount+1)*(frames[rowCount-1][0].y-frames[rowCount-2][0].y);
  const ci=clamp(i,0,ny-1),cj=clamp(j,0,nx-1),u0=Math.min(ny-2,Math.floor(ci)),v0=Math.min(nx-2,Math.floor(cj)),
   base=mix(mix(chart[u0*nx+v0],chart[u0*nx+v0+1],cj-v0),mix(chart[(u0+1)*nx+v0],chart[(u0+1)*nx+v0+1],cj-v0),ci-u0);
  rr=Math.max(.12,rr+base);
  let dx=interp('dx'),dz=interp('dz');const m=Math.hypot(dx,dz)||1;dx/=m;dz/=m;
  return [sign*Math.max(.12,sign*dx*rr),y,interp('z')+dz*rr];
 };
 return {ny,nx,nr,total,index,values,at,r0,dr};
}
export function multiIntervalBackMesh(frames:BackRadialFrame[][],rays:BackRadialIntervals[][],sign:number,radialStepMm=.9,forbidden?:BackRadialIntervals[][]):TissueMesh{
 const lattice=backLattice(frames,rays,sign,radialStepMm,forbidden);if(!lattice)return emptyMesh();
 const {ny,nx,nr,total,index,values,at,r0,dr}=lattice;
 const positions:number[]=[],indices:number[]=[],edges=new Map<number,number>();
 const coord=(id:number)=>{const k=id%nr,j=Math.floor(id/nr)%nx,i=Math.floor(id/(nr*nx));return [i,j,k] as const;};
 const edge=(a:number,b:number)=>{
  const key=Math.min(a,b)*total+Math.max(a,b),cached=edges.get(key);if(cached!==undefined)return cached;
  const A=coord(a),B=coord(b),t=values[a]/(values[a]-values[b]),p=at(mix(A[0],B[0],t),mix(A[1],B[1],t),r0+mix(A[2],B[2],t)*dr),id=positions.length/3;
  positions.push(...p);edges.set(key,id);return id;
 };
 const nodeP=(id:number)=>{const [i,j,k]=coord(id);return at(i,j,r0+k*dr);};
 const mean=(ids:number[]):Vec3=>{const r:Vec3=[0,0,0];for(const id of ids){const p=nodeP(id);for(let j=0;j<3;j++)r[j]+=p[j]/ids.length;}return r;};
 const emit=(a:number,b:number,c:number,n:Vec3)=>{
  const p=positions.slice(a*3,a*3+3),q=positions.slice(b*3,b*3+3),w=positions.slice(c*3,c*3+3),
   x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],u=w[0]-p[0],v=w[1]-p[1],t=w[2]-p[2];
  if((y*t-z*v)*n[0]+(z*u-x*t)*n[1]+(x*v-y*u)*n[2]<0)indices.push(a,c,b);else indices.push(a,b,c);
 };
 for(let i=0;i<ny-1;i++)for(let j=0;j<nx-1;j++)for(let k=0;k<nr-1;k++){
  // Cheap exact sign rejection before allocating a boundary cell.
  const A=index(i,j,k),B=A+nr,C=B+nx*nr,E=A+nx*nr;
  const mask=(values[A]<0?1:0)|(values[B]<0?2:0)|(values[C]<0?4:0)|(values[E]<0?8:0)|(values[A+1]<0?16:0)|(values[B+1]<0?32:0)|(values[C+1]<0?64:0)|(values[E+1]<0?128:0);
  if(mask===0||mask===255)continue;
  const ids=corners.map(([x,y,z])=>index(i+y,j+x,k+z)),negative=ids.map(id=>values[id]<0);
  for(const t of tetrahedra){
   const inside=t.filter(x=>negative[x]).map(x=>ids[x]),outside=t.filter(x=>!negative[x]).map(x=>ids[x]);
   if(!inside.length||!outside.length)continue;
   const a=mean(inside),b=mean(outside),n=b.map((v,k)=>v-a[k]) as Vec3;
   if(inside.length===1){emit(edge(inside[0],outside[0]),edge(inside[0],outside[1]),edge(inside[0],outside[2]),n);}
   else if(outside.length===1){emit(edge(outside[0],inside[0]),edge(outside[0],inside[1]),edge(outside[0],inside[2]),n);}
   else{const [u,v]=inside,[w,x]=outside,p=edge(u,w),q=edge(u,x),r=edge(v,x),s=edge(v,w);emit(p,q,r,n);emit(p,r,s,n);}
  }
 }
 return {positions:new Float32Array(positions),indices:new Uint32Array(indices)};
}

// The same transported radial scalar field/edge crossings as the
// detailed P61 mesh. Bin active *cells*, not materialized triangles.
// No global vertex/face buffers are produced.
export function multiIntervalBackImplicit(frames:BackRadialFrame[][],rays:BackRadialIntervals[][],sign:number,radialStepMm=.9,forbidden?:BackRadialIntervals[][],slab?:readonly [number,number]):TissueMesh{
 const l=backLattice(frames,rays,sign,radialStepMm,forbidden,true);if(!l)return emptyMesh();
 const {ny,nx,nr,total,index,at,r0,dr}=l,rows:{cells:Uint32Array;values:Float32Array;masks:Uint8Array}[]=[],rowYs:number[]=[];
 for(let i=0;i<ny;i++)rowYs.push(at(i,0,r0)[1]);
 // Retain only original scalar values at exposed cells. Even the
 // transported dense scalar lattice is not a persistent resource.
 for(let i=0;i<ny-1;i++){
  const cells:number[]=[],rowValues:number[]=[],masks:number[]=[];for(let j=0;j<nx-1;j++)for(let k=0;k<nr-1;k++){
   const A=index(i,j,k),B=A+nr,C=B+nx*nr,E=A+nx*nr,v=l.values,
   mask=(v[A]<0?1:0)|(v[B]<0?2:0)|(v[C]<0?4:0)|(v[E]<0?8:0)|(v[A+1]<0?16:0)|(v[B+1]<0?32:0)|(v[C+1]<0?64:0)|(v[E+1]<0?128:0);
   if(mask!==0&&mask!==255){cells.push(j*nr+k);masks.push(mask);rowValues.push(v[A],v[B],v[C],v[E],v[A+1],v[B+1],v[C+1],v[E+1]);}
  }rows.push({cells:Uint32Array.from(cells),values:Float32Array.from(rowValues),masks:Uint8Array.from(masks)});
 }
 l.values=new Float32Array(0);
 const coord=(id:number)=>{const k=id%nr,j=Math.floor(id/nr)%nx,i=Math.floor(id/(nr*nx));return [i,j,k] as const;};
 // A row packet is only a bounded transient query memo, never
 // the global anatomical mesh. Most oblique muscle-wall queries
 // request several distinct physical y values inside the same
 // transported lattice row. Reusing exactly the rounded crossings
 // avoids re-evaluating them for every ray and query.
 type Face=[Vec3,Vec3,Vec3];
 type Packet={faces:Face[];};
 const packets=new Map<number,Packet>(),rowHits=new Uint8Array(rows.length),MAX_ROWS=8,MAX_TRIS=12000;
 let packetTriangles=0,peakTriangles=0,peakRows=0,cacheHits=0,cacheMisses=0,builtPackets=0;
 // Seven possible unordered tetrahedral edge directions within
 // this two-row structured grid. Dense integer lookup only for the
 // visited row, never the full mesh. Retain exact first-edge direction,
 // Float64 interpolation and Float32 rounding from the original walk.
 type Edge={p:Vec3;q:Vec3};
 const rowStride=nx*nr,edgeDirection=(d:number)=>d===1?0:d===nr?1:d===nr+1?2:d===rowStride?3:d===rowStride+1?4:d===rowStride+nr?5:d===rowStride+nr+1?6:-1;
 const makeScratch=()=>({edgeSlots:new Int32Array(2*rowStride*7),nodeSlots:new Int32Array(2*rowStride),edges:[] as Edge[],nodes:[] as Vec3[]});
 type Scratch=ReturnType<typeof makeScratch>;
 const rebuildRow=(i:number,f:TriangleVisitor,loY:number,hiY:number,oriented:boolean,scratch:Scratch)=>{
   const {edgeSlots,nodeSlots,edges,nodes}=scratch,baseRow=i*rowStride;
   edgeSlots.fill(-1);nodeSlots.fill(-1);edges.length=0;nodes.length=0;
   const node=(id:number)=>{const key=id-baseRow,hit=nodeSlots[key];if(hit>=0)return nodes[hit];const [i,j,k]=coord(id),p=at(i,j,r0+k*dr);nodeSlots[key]=nodes.length;nodes.push(p);return p;};
   const mean=(indices:number[],ids:number[]):Vec3=>{const r:Vec3=[0,0,0];for(const id of indices){const p=node(ids[id]);for(let j=0;j<3;j++)r[j]+=p[j]/indices.length;}return r;};
   const edge=(a:number,b:number,fa:number,fb:number)=>{
    const low=Math.min(a,b),direction=edgeDirection(Math.abs(a-b));
    if(direction<0)throw Error('Invalid tetrahedral edge direction');
    const key=(low-baseRow)*7+direction,hit=edgeSlots[key];if(hit>=0)return edges[hit];
    const A=coord(a),B=coord(b),t=fa/(fa-fb),p=at(mix(A[0],B[0],t),mix(A[1],B[1],t),r0+mix(A[2],B[2],t)*dr),out:Edge={p,q:[Math.fround(p[0]),Math.fround(p[1]),Math.fround(p[2])]};
    edgeSlots[key]=edges.length;edges.push(out);return out;
   };
   const emit=(a:Edge,b:Edge,c:Edge,n:Vec3|undefined)=>{
    let flip=false;
    if(n){const A=a.p,B=b.p,C=c.p,x=B[0]-A[0],y=B[1]-A[1],z=B[2]-A[2],u=C[0]-A[0],v=C[1]-A[1],t=C[2]-A[2];
     flip=(y*t-z*v)*n[0]+(z*u-x*t)*n[1]+(x*v-y*u)*n[2]<0;}
    const A=a.q,B=(flip?c:b).q,C=(flip?b:c).q;
    if(Math.max(A[1],B[1],C[1])>=loY&&Math.min(A[1],B[1],C[1])<=hiY)f(A,B,C);
   };
   const row=rows[i];
   for(let ci=0;ci<row.cells.length;ci++){
    const cell=row.cells[ci],j=Math.floor(cell/nr),k=cell%nr,A=index(i,j,k),B=A+nr,C=B+nx*nr,E=A+nx*nr,
     ids=[A,B,C,E,A+1,B+1,C+1,E+1],base=ci*8,
     ed=([a,b]:[number,number])=>edge(ids[a],ids[b],row.values[base+a],row.values[base+b]);
    for(const action of boundaryCases[row.masks[ci]]){
     let n:Vec3|undefined;
     if(oriented){const a=mean(action.inside,ids),b=mean(action.outside,ids);n=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];}
     const edges=action.edges,p=ed(edges[0]),q=ed(edges[1]),r=ed(edges[2]);
     if(edges.length===3)emit(p,q,r,n);
     else{const s=ed(edges[3]);emit(p,q,r,n);emit(p,r,s,n);}
    }
   }
 };
 const queryPacket=(p:Packet,f:TriangleVisitor,loY:number,hiY:number)=>{
  for(const [a,b,c]of p.faces)if(Math.max(a[1],b[1],c[1])>=loY&&Math.min(a[1],b[1],c[1])<=hiY)f(a,b,c);
 };
 let spareScratch:Scratch|undefined;
 const visit=(f:TriangleVisitor,loY=-Infinity,hiY=Infinity,oriented=true,cacheRows=true)=>{
  const scratch=spareScratch??makeScratch();spareScratch=undefined;
  const useCache=cacheRows&&!oriented&&Number.isFinite(loY)&&Number.isFinite(hiY)&&hiY-loY<=12;
  try{for(let i=0;i<rows.length;i++){
   if(Math.max(rowYs[i],rowYs[i+1])+1e-4<loY||Math.min(rowYs[i],rowYs[i+1])-1e-4>hiY||!rows[i].cells.length)continue;
   if(!useCache){rebuildRow(i,f,loY,hiY,oriented,scratch);continue;}
   const packet=packets.get(i);
   if(packet){cacheHits++;packets.delete(i);packets.set(i,packet);queryPacket(packet,f,loY,hiY);continue;}
   cacheMisses++;
   if(rowHits[i]===0){rowHits[i]=1;rebuildRow(i,f,loY,hiY,false,scratch);continue;}
   const faces:Face[]=[];rebuildRow(i,(a,b,c)=>faces.push([a,b,c]),-Infinity,Infinity,false,scratch);builtPackets++;
   if(faces.length<=MAX_TRIS){
    while(packets.size>=MAX_ROWS||packetTriangles+faces.length>MAX_TRIS){const first=packets.keys().next().value!;packetTriangles-=packets.get(first)!.faces.length;packets.delete(first);}
    packets.set(i,{faces});packetTriangles+=faces.length;peakTriangles=Math.max(peakTriangles,packetTriangles);peakRows=Math.max(peakRows,packets.size);
   }
   queryPacket({faces},f,loY,hiY);
  }}finally{scratch.edges.length=0;scratch.nodes.length=0;spareScratch=scratch;}
 };

 let volume=0,slabV=0,triangles=0,origin:Vec3|undefined;const lo:Vec3=[Infinity,Infinity,Infinity],hi:Vec3=[-Infinity,-Infinity,-Infinity],flux:Vec3=[0,0,0];
 // The legacy mesh has a small signed orientation flux residual, so
 // its volume is NOT invariant to an arbitrary origin. Match exactly
 // the original first emitted Float32 vertex, and retain the surface
 // flux moment to reproduce the legacy joined-group origin too.
 visit((a,b,c)=>{
  origin??=a;triangles++;
  // Same signed origin-relative tetra scalar integral; no per-face
  // temporary vector arrays. Keep the original operation order.
  const ax=a[0]-origin[0],ay=a[1]-origin[1],az=a[2]-origin[2],bx=b[0]-origin[0],by=b[1]-origin[1],bz=b[2]-origin[2],cx=c[0]-origin[0],cy=c[1]-origin[1],cz=c[2]-origin[2];
  volume+=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6000;
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  flux[0]+=(uy*vz-uz*vy)/6000;flux[1]+=(uz*vx-ux*vz)/6000;flux[2]+=(ux*vy-uy*vx)/6000;
  if(slab)slabV+=triangleSlabFlux(a,b,c,...slab);
  for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],a[k],b[k],c[k]);hi[k]=Math.max(hi[k],a[k],b[k],c[k]);}
 });
 const surface:ImplicitSurface={bounds:{lo,hi},virtualTriangles:triangles,storedBytes:ny*nx*8+rows.reduce((n,q)=>n+q.cells.byteLength+q.values.byteLength+q.masks.byteLength,0),volumeMl:Math.abs(volume),signedVolumeMl:volume,origin:origin??[0,0,0],surfaceFluxPerMm:flux,
  visitTriangles:visit,queryCacheStats(){return {cacheHits,cacheMisses,builtPackets,residentRows:packets.size,residentTriangles:packetTriangles,peakRows,peakTriangles,maximumCachedRows:MAX_ROWS,maximumCachedTriangles:MAX_TRIS,localLookupBytes:spareScratch?spareScratch.edgeSlots.byteLength+spareScratch.nodeSlots.byteLength:0};},slabVolume(l,h){if(slab&&l===slab[0]&&h===slab[1])return Math.abs(slabV);let v=0;visit((a,b,c)=>v+=triangleSlabFlux(a,b,c,l,h),l,h);return Math.abs(v);}};
 return {...emptyMesh(),implicit:surface};
}
