// Reusable open local epiphyseal surface extraction. No source mesh or runtime dependency.
import type {Vec3} from './anatomy.ts';
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec3,k:number):Vec3=>[a[0]*k,a[1]*k,a[2]*k];
const clip=(v:number,l:number,h:number)=>Math.max(l,Math.min(h,v));
export type Patch={positions:Float32Array;indices:Uint32Array;boundary:number[]};
const CORNERS:Vec3[]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
// Kuhn decomposition consistent across grid cells, six tetrahedra.
const TETS=[[0,1,2,6],[0,1,5,6],[0,4,5,6],[0,4,7,6],[0,3,7,6],[0,3,2,6]];
export function openPatch(field:(x:number,y:number,z:number)=>number, origin:Vec3, counts:[number,number,number],step:number):{positions:number[];indices:number[];boundary:number[]} {
  const [minX,minY,minZ]=origin,[nx,ny,nz]=counts,sy=nz,sx=ny*nz,N=nx*ny*nz;
  const vals=new Float32Array(N);let q=0;
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++)vals[q++]=field(minX+i*step,minY+j*step,minZ+k*step);
  const pts:number[]=[],tri:number[]=[],edgeMap=new Map<number,number>();
  const gridPoint=(i:number):Vec3=>{const z=i%nz,y=((i-z)/nz)%ny,x=(i-z-y*nz)/sx;return [minX+x*step,minY+y*step,minZ+z*step];};
  const vertex=(i:number,j:number)=>{
    if(i>j)[i,j]=[j,i];const key=i*N+j;let v=edgeMap.get(key);if(v!==undefined)return v;
    const a=vals[i],b=vals[j],t=clip(-a/(b-a),.005,.995),pa=gridPoint(i),pb=gridPoint(j);
    v=pts.length/3;pts.push(...add(pa,mul(sub(pb,pa),t)));edgeMap.set(key,v);return v;
  };
  const point=(i:number):Vec3=>[pts[3*i],pts[3*i+1],pts[3*i+2]];
  function emit(a:number,b:number,c:number,out:Vec3){
    const n=cross(sub(point(b),point(a)),sub(point(c),point(a)));
    if(dot(n,out)<0)[b,c]=[c,b];tri.push(a,b,c);
  }
  const cids=new Int32Array(8),offs=CORNERS.map(([x,y,z])=>x*sx+y*sy+z);
  for(let i=0;i<nx-1;i++)for(let j=0;j<ny-1;j++)for(let k=0;k<nz-1;k++){
    const base=i*sx+j*sy+k;let mask=0;
    for(let c=0;c<8;c++){cids[c]=base+offs[c];if(vals[cids[c]]<0)mask|=1<<c;}
    if(mask===0||mask===255)continue;
    for(const tet of TETS){
      const ins:number[]=[],out:number[]=[];
      for(const c of tet)(vals[cids[c]]<0?ins:out).push(cids[c]);
      if(!ins.length||!out.length)continue;
      const inside=mul(ins.map(gridPoint).reduce(add,[0,0,0]),1/ins.length);
      const outside=mul(out.map(gridPoint).reduce(add,[0,0,0]),1/out.length),d=sub(outside,inside);
      if(ins.length===1)emit(vertex(ins[0],out[0]),vertex(ins[0],out[1]),vertex(ins[0],out[2]),d);
      else if(ins.length===3)emit(vertex(out[0],ins[0]),vertex(out[0],ins[1]),vertex(out[0],ins[2]),d);
      else{
        const a=vertex(ins[0],out[0]),b=vertex(ins[0],out[1]),c=vertex(ins[1],out[1]),d0=vertex(ins[1],out[0]);
        emit(a,b,c,d);emit(a,c,d0,d);
      }
    }
  }
  const edges=new Map<number,{a:number;b:number;count:number}>(),n=pts.length/3;
  for(let i=0;i<tri.length;i+=3)for(let j=0;j<3;j++){
    const a=tri[i+j],b=tri[i+(j+1)%3],key=Math.min(a,b)*n+Math.max(a,b),v=edges.get(key);
    if(v)v.count++;else edges.set(key,{a,b,count:1});
  }
  const boundaryEdges=[...edges.values()].filter(e=>e.count===1),next=new Map(boundaryEdges.map(e=>[e.a,e.b]));
  if(boundaryEdges.length<8||next.size!==boundaryEdges.length)throw new Error('Invalid epiphyseal seam');
  const start=boundaryEdges[0].a,boundary=[start];let at=next.get(start)!;
  while(at!==start&&boundary.length<=boundaryEdges.length){boundary.push(at);at=next.get(at)!;}
  if(boundary.length!==boundaryEdges.length||at!==start)throw new Error('Multiple epiphyseal boundary loops');
  return {positions:pts,indices:tri,boundary};
}
