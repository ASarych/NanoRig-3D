import { PELVIC_REFERENCE } from './pelvisFit.ts';
import type { SexProfile, Vec3, AnatomyRig, GridSpec, AnatomyVolume, TissueLayer } from './anatomy.ts';
import type { PostcranialMeasurements } from './postcranial.ts';

export interface PelvisAnchors {
  points: Record<number,Vec3>;
  asis:Vec3;
  psis:Vec3;
  hip:Vec3;
  crest:Vec3;
  sacralBody:Vec3;
  bib:number;
  ibl:number;
  socketHeight:number;
  headRadius:number;
  socketRadius:number;
}
type Field=(x:number,y:number,z:number)=>number;
const d=(a:Vec3,b:Vec3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const avg=(a:Vec3,b:Vec3):Vec3=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** The reference is in ASIS-midpoint frame; map anatomical dimensions before generation.
 * Pelvis height remains a source-group reference, not a learned individual prediction. */
export function pelvisAnchors(profile:SexProfile,m:PostcranialMeasurements):PelvisAnchors {
  const r=PELVIC_REFERENCE[profile==='male'?'mediumMale':'smallFemale'];
  const sx=m.BIB/r.dimensionsMm.BIB;
  const dx=(r.asis[0]-r.psis[0])*sx,dy=r.asis[1]-r.psis[1];
  const dep2=m.IBL*m.IBL-dx*dx-dy*dy;
  if(!(dep2>0))throw new Error('Pelvic breadth and blade length violate Euclidean geometry');
  const sz=Math.sqrt(dep2)/Math.abs(r.asis[2]-r.psis[2]);
  const local=(p:readonly number[]):Vec3=>[p[0]*sx,p[1]-r.hip[1],(p[2]-r.hip[2])*sz];
  const points=Object.fromEntries(Object.entries(r.points).map(([id,p])=>[id,local(p)]));
  return {points,asis:local(r.asis),psis:local(r.psis),hip:local(r.hip),
    crest:local(r.points[String(r.dimensionsMm.crestId) as keyof typeof r.points]),
    sacralBody:points[291],bib:m.BIB,ibl:m.IBL,socketHeight:m.AcH,headRadius:m.FHD/2,
    // 223 normal adult pelvis radiographs: apical JSW mean 4.19 mm.
    // Independent AcH remains the rim-height target; radius sets deeper
    // spherical cavity, not scaling the pelvis or the head.
    socketRadius:Math.max(m.AcH/2,m.FHD/2+4.19)};
}

function capsule(a:Vec3,b:Vec3,r0:number,r1:number):Field{
  const v=sub(b,a),vl=dot(v,v);
  return (x,y,z)=>{
    const p:Vec3=[x-a[0],y-a[1],z-a[2]],t=vl>1e-9?Math.max(0,Math.min(1,dot(p,v)/vl)):0;
    return Math.hypot(p[0]-t*v[0],p[1]-t*v[1],p[2]-t*v[2])-r0-t*(r1-r0);
  };
}
function union(fields:Field[],k=0):Field{
  return (x,y,z)=>{let f=1e6;for(const p of fields){const a=p(x,y,z),h=k>0?Math.max(0,1-Math.abs(f-a)/k):0;
    f=Math.min(f,a)-k*h*h/4;}return f;};
}
// Signed sagittal contour, extruded only between measured medial/lateral surfaces.
function sagittalContour(points:Vec3[]) {
  return (y:number,z:number)=>{
    let inside=false,dist=Infinity;
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],ay=a[1],az=a[2],by=b[1],bz=b[2];
      const dy=by-ay,dz=bz-az,len=dy*dy+dz*dz;
      const t=len>0?Math.max(0,Math.min(1,((y-ay)*dy+(z-az)*dz)/len)):0;
      dist=Math.min(dist,Math.hypot(y-ay-t*dy,z-az-t*dz));
      if((ay>y)!==(by>y)&&z<az+(y-ay)*dz/dy)inside=!inside;
    }
    return inside?-dist:dist;
  };
}

/** A connected curved plate follows projected bony margins; construct its
 * two surfaces and side walls with exactly shared edges. No 3-D thin-shell
 * voxel aliasing or deletion of disconnected components. */
export function hemipelvisMesh(p:PelvisAnchors,side:1|-1=1,step=2.5){
  const q=p.points;
  const crestR=[d(q[333],q[336]),d(q[342],q[345]),d(q[351],q[354]),d(q[357],q[360])].sort((a,b)=>a-b);
  const r=(crestR[1]+crestR[2])/4;
  const rim=[201,327,333,330,339,342,351,357,363,366,369,372,375,378,381,384,390,393,396,
    399,414,423,426,183,432,435,444,492,489,486].map(i=>q[i]);
  const outer=sagittalContour(rim),hole=sagittalContour([441,417,420,411,429].map(i=>q[i]));
  const surface=(y:number,z:number)=>Math.max(outer(y,z),-hole(y,z));
  const cortex=[330,333,339,342,351,357,363,366,369,372,375,378,381,384,390,393,402,399,
    414,423,426,183,432,435,444,492,489,486,498,501,504,507,510,513,516].map(i=>q[i]);
  const hip=p.hip,cavity=p.socketHeight/2;
  const xBounds=(y:number,z:number)=>{
    let weight=0,lat=0;
    for(const a of cortex){
      const dy=y-a[1],dz=z-a[2],w=1/Math.pow(r*r+dy*dy+dz*dz,2);
      weight+=w;lat+=a[0]*w;
    }
    const baseLat=lat/weight,baseMed=baseLat-2*r;
    const radial=Math.hypot(y-hip[1],z-hip[2]);
    const gate=Math.max(0,Math.min(1,(cavity+2*r-radial)/(2*r)));
    const depth=Math.sqrt(Math.max(0,p.socketRadius*p.socketRadius-radial*radial));
    const lateral=Math.max(r,baseLat+gate*(hip[0]-depth-baseLat));
    const medial=Math.max(0,Math.min(baseMed,lateral-2*r));
    return [lateral,medial];
  };
  const minY=Math.floor(Math.min(...rim.map(q=>q[1]))/step)*step-step;
  const minZ=Math.floor(Math.min(...rim.map(q=>q[2]))/step)*step-step;
  const ny=Math.ceil((Math.max(...rim.map(q=>q[1]))-minY)/step)+2;
  const nz=Math.ceil((Math.max(...rim.map(q=>q[2]))-minZ)/step)+2;
  const f=new Float64Array(ny*nz);
  const yz=(i:number):[number,number]=>[minY+Math.floor(i/nz)*step,minZ+i%nz*step];
  for(let i=0;i<f.length;i++){const [y,z]=yz(i);f[i]=surface(y,z)+1e-5;}
  const points:[number,number][]=[];
  const ids=new Map<number,number>(),front:number[]=[];
  const point=(a:number,b=a)=>{
    if(a>b)[a,b]=[b,a];
    const key=a*f.length+b;
    let id=ids.get(key);
    if(id!==undefined)return id;
    const [y,z]=yz(a),[yy,zz]=yz(b),t=a===b?0:Math.max(1e-4,Math.min(1-1e-4,-f[a]/(f[b]-f[a])));
    id=points.length;ids.set(key,id);points.push([y+t*(yy-y),z+t*(zz-z)]);return id;
  };
  const clip=(tri:number[])=>{
    const out:number[]=[];
    for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3];
      if(f[a]<0)out.push(point(a));
      if((f[a]<0)!==(f[b]<0))out.push(point(a,b));
    }
    for(let j=1;j+1<out.length;j++)front.push(out[0],out[j],out[j+1]);
  };
  for(let iy=0;iy+1<ny;iy++)for(let iz=0;iz+1<nz;iz++){
    const a=iy*nz+iz,b=a+nz,c=b+1,d=a+1;
    clip([a,b,c]);clip([a,c,d]);
  }
  const n=points.length,positions=new Float32Array(n*6),indices:number[]=[];
  for(let i=0;i<n;i++){
    const [y,z]=points[i], [hi,lo]=xBounds(y,z);
    positions.set([side*hi,y,z],i*3);positions.set([side*lo,y,z],(n+i)*3);
  }
  const edge=new Map<number,[number,number,number]>();
  for(let i=0;i<front.length;i+=3){
    const [a,b,c]=front.slice(i,i+3);
    indices.push(a,b,c,a+n,c+n,b+n);
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      const key=Math.min(u,v)*n+Math.max(u,v),old=edge.get(key);
      edge.set(key,old?[old[0],old[1],old[2]+1]:[u,v,1]);
    }
  }
  for(const [a,b,count] of edge.values())if(count===1)indices.push(b,a,a+n,b,a+n,b+n);
  if(side<0)for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  return {positions,indices:new Uint32Array(indices)};
}

/** Separate sacrum proxy from measured anterior/posterior profile and lateral ala.
 * Foramina and separate coccyx are deliberately not claimed. */
export function sacrumField(p:PelvisAnchors):Field{
  const q=p.points;
  const stations=[
    {front:q[177],back:q[216],wing:q[210]},
    {front:q[294],back:q[240],wing:q[213]},
    {front:q[297],back:q[243],wing:q[252]},
    {front:q[300],back:q[246],wing:q[318]},
    {front:q[306],back:q[255],wing:q[315]},
    {front:q[312],back:q[249],wing:q[315]},
  ];
  const fields:Field[]=stations.map((s,i)=>{
    const c=avg(s.front,s.back),rx=Math.abs(s.wing[0]),
      rz=Math.max(3,Math.abs(s.front[2]-s.back[2])/2);
    const prev=stations[Math.max(0,i-1)],next=stations[Math.min(stations.length-1,i+1)];
    const ry=Math.max(rz,Math.abs(avg(prev.front,prev.back)[1]-avg(next.front,next.back)[1])/2);
    return (x,y,z)=>(Math.hypot(x/rx,(y-c[1])/ry,(z-c[2])/rz)-1)*Math.min(rx,ry,rz);
  });
  for(let i=0;i<stations.length-1;i++){
    const a=stations[i],b=stations[i+1];
    fields.push(capsule(avg(a.front,a.back),avg(b.front,b.back),
      Math.abs(a.front[2]-a.back[2])/2,Math.abs(b.front[2]-b.back[2])/2));
  }
  return union(fields,2);
}

export function sampleSacrumField(rig:AnatomyRig,step=3.0):{
  volume:AnatomyVolume;evaluate:Field
}{
  const p=rig.pelvisAnatomy;
  const all=Object.values(p.points),margin=35;
  const bounds=(axis:number)=>{
    const values=all.map(x=>x[axis]);
    let a=Math.min(...values)-margin,b=Math.max(...values)+margin;
    if(axis===0){a=-90;b=90;}
    return [Math.floor(a/step)*step,Math.ceil(b/step)*step];
  };
  const [minX,maxX]=bounds(0),[minY,maxY]=bounds(1),[minZ,maxZ]=bounds(2);
  const grid:GridSpec={minX,maxX,minY,maxY,minZ,maxZ,step};
  const nx=Math.round((maxX-minX)/step)+1,ny=Math.round((maxY-minY)/step)+1,nz=Math.round((maxZ-minZ)/step)+1;
  const field=new Float32Array(nx*ny*nz);
  const evaluate=sacrumField(p);
  let pos=0;
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)
    field[pos++]=evaluate(minX+x*step,minY+y*step,minZ+z*step);
  // Extraction reads only the requested scalar layer; do not allocate unrelated fields.
  const fields={bone:field} as Record<TissueLayer,Float32Array>;
  return {volume:{rig,grid,nx,ny,nz,fields},evaluate};
}
