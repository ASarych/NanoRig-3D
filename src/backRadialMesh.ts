// Multi-interval tissue chart mesher. This is a generated physical
// polar-coordinate volume, not a source anatomical mesh transform.
// A common tetrahedral grid preserves disconnected radial intervals
// and joins them when the sampled occupied tissue actually meets.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
export interface BackRadialFrame {y:number;z:number;dx:number;dz:number;}
export type BackRadialIntervals=readonly (readonly [number,number])[];
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const tetrahedra=[[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6],[0,5,1,6]];
const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
export function multiIntervalBackMesh(frames:BackRadialFrame[][],rays:BackRadialIntervals[][],sign:number,radialStepMm=.9,forbidden?:BackRadialIntervals[][]):TissueMesh{
 let ia=Infinity,ib=-Infinity,ja=Infinity,jb=-Infinity;
 for(let i=0;i<rays.length;i++)for(let j=0;j<rays[i].length;j++)if(rays[i][j].length){ia=Math.min(ia,i);ib=Math.max(ib,i);ja=Math.min(ja,j);jb=Math.max(jb,j);}
 if(!Number.isFinite(ia))return {positions:new Float32Array(0),indices:new Uint32Array(0)};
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
