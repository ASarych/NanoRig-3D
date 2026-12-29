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
export function multiIntervalBackMesh(frames:BackRadialFrame[][],rays:BackRadialIntervals[][],sign:number,radialStepMm=.9):TissueMesh{
 let ia=Infinity,ib=-Infinity,ja=Infinity,jb=-Infinity,lo=Infinity,hi=-Infinity;
 for(let i=0;i<rays.length;i++)for(let j=0;j<rays[i].length;j++)for(const [a,b]of rays[i][j]){
  ia=Math.min(ia,i);ib=Math.max(ib,i);ja=Math.min(ja,j);jb=Math.max(jb,j);lo=Math.min(lo,a);hi=Math.max(hi,b);
 }
 if(!Number.isFinite(lo))return {positions:new Float32Array(0),indices:new Uint32Array(0)};
 ia--;ib++;ja--;jb++;const dr=radialStepMm,r0=Math.floor(lo/dr-2)*dr,r1=Math.ceil(hi/dr+2)*dr,ny=ib-ia+1,nx=jb-ja+1,nr=Math.round((r1-r0)/dr)+1,
  total=ny*nx*nr,index=(i:number,j:number,k:number)=>(i*nx+j)*nr+k,values=new Float32Array(total);
 for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){
  const row=rays[i+ia]?.[j+ja]??[];
  for(let k=0;k<nr;k++){
   const rr=r0+k*dr;let q=Infinity;
   for(const [a,b]of row)q=Math.min(q,Math.max(a-rr,rr-b));
   if(!Number.isFinite(q))q=dr;
   values[index(i,j,k)]=Math.abs(q)<1e-5?1e-5:q;
  }
 }
 const at=(i:number,j:number,rr:number):Vec3=>{
  const rowCount=frames.length,angleCount=frames[0].length,a=clamp(i+ia,0,rowCount-1),b=clamp(j+ja,0,angleCount-1),
   i0=Math.min(rowCount-2,Math.floor(a)),i1=i0+1,j0=Math.min(angleCount-2,Math.floor(b)),j1=j0+1,t=a-i0,u=b-j0,
   q=frames[i0][j0],w=frames[i0][j1],e=frames[i1][j0],r=frames[i1][j1],
   interp=(k:keyof BackRadialFrame)=>mix(mix(q[k],w[k],u),mix(e[k],r[k],u),t);
  let y=interp('y');if(i+ia<0)y+= (i+ia)*(frames[1][0].y-frames[0][0].y);if(i+ia>rowCount-1)y+=(i+ia-rowCount+1)*(frames[rowCount-1][0].y-frames[rowCount-2][0].y);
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
  const ids=corners.map(([x,y,z])=>index(i+y,j+x,k+z)),negative=ids.map(id=>values[id]<0);
  if(negative.every(Boolean)||negative.every(v=>!v))continue;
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
