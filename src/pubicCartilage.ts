// Independent pubic symphysis cartilage on actual generated paired bone surfaces.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import {pubicFacet} from './pelvicJointGeometry.ts';
import {cross,dot,difference,vectorUnit} from './postcranial.ts';
type Side='left'|'right';
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
type Hit={x:number;normalX:number;};
type Triangle={a:Vec3;d:Vec3;e:Vec3;det:number;normalX:number;y0:number;y1:number;z0:number;z1:number};
function candidates(m:TissueMesh,centerY:number,centerZ:number):Triangle[]{
 const out:Triangle[]=[];
 for(let i=0;i<m.indices.length;i+=3){
  const a=pt(m,m.indices[i]),b=pt(m,m.indices[i+1]),c=pt(m,m.indices[i+2]);
  if(Math.min(Math.abs(a[0]),Math.abs(b[0]),Math.abs(c[0]))>25)continue;
  if(Math.min(Math.abs(a[1]-centerY),Math.abs(b[1]-centerY),Math.abs(c[1]-centerY))>55||
     Math.min(Math.abs(a[2]-centerZ),Math.abs(b[2]-centerZ),Math.abs(c[2]-centerZ))>45)continue;
  const d=difference(b,a),e=difference(c,a),det=d[1]*e[2]-d[2]*e[1];if(Math.abs(det)<1e-8)continue;
  out.push({a,d,e,det,normalX:Math.abs(vectorUnit(cross(d,e))[0]),y0:Math.min(a[1],b[1],c[1]),y1:Math.max(a[1],b[1],c[1]),z0:Math.min(a[2],b[2],c[2]),z1:Math.max(a[2],b[2],c[2])});
 }return out;
}
function medialRay(tri:Triangle[],side:1|-1,y:number,z:number):Hit|undefined{
 let best=Infinity,hit:Hit|undefined;
 for(const {a,d,e,det,normalX,y0,y1,z0,z1} of tri){
  if(y<y0-1e-6||y>y1+1e-6||z<z0-1e-6||z>z1+1e-6)continue;
  const u=((y-a[1])*e[2]-(z-a[2])*e[1])/det,v=(d[1]*(z-a[2])-d[2]*(y-a[1]))/det;if(u<-.0001||v<-.0001||u+v>1.0001)continue;
  const x=a[0]+u*d[0]+v*e[0],xx=x*side;if(xx<-.001||xx>25)continue;
  if(xx<best){best=xx;hit={x,normalX};}
 }return hit;
}
function volume(m:TissueMesh){
 const o=pt(m,0);let v=0;
 for(let i=0;i<m.indices.length;i+=3){const a=difference(pt(m,m.indices[i]),o),b=difference(pt(m,m.indices[i+1]),o),c=difference(pt(m,m.indices[i+2]),o);v+=dot(a,cross(b,c));}
 return v/6000;
}
type Point={y:number;z:number;L:number;R:number;hL:number;hR:number;};
export function buildPubicCartilage(r:AnatomyRig,bones:Map<string,TissueMesh>):CartilageSolid[]{
 const left=bones.get('left.osCoxae'),right=bones.get('right.osCoxae');if(!left||!right)return [];
 const f=pubicFacet(r.pelvisAnatomy),origin:Vec3=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]],cy=f.center[1]+origin[1],cz=f.center[2]+origin[2],
  hy=f.hyalineTargetMm,N=f.outline.length,RINGS=8,lc=candidates(left,cy,cz),rc=candidates(right,cy,cz);
 const sample=(y:number,z:number):Point|undefined=>{
  const L=medialRay(lc,1,y,z),R=medialRay(rc,-1,y,z);if(!L||!R||L.x-R.x<hy*2+.1)return;
  const gap=L.x-R.x;if(gap>f.discRangeMm[1]+2*hy+.60)return;
  const hL=Math.min(hy/Math.max(.40,L.normalX),gap*.20),hR=Math.min(hy/Math.max(.40,R.normalX),gap*.20);
  return {y,z,L:L.x,R:R.x,hL,hR};
 };
 const c=sample(cy,cz);if(!c)return [];
 // Source facet contour is constrained by actual emitted opposing
 // medial triangles. No disc is fabricated through the obturator
 // opening or beyond the source bony support.
 const boundary=f.outline.map(q=>{
  const y=q[0]+origin[1],z=q[1]+origin[2],D=Math.hypot(y-cy,z-cz),at=(t:number)=>sample(cy+(y-cy)*t,cz+(z-cz)*t);
  let lo=0,hi=Math.max(.1,1-.4/Math.max(1,D));
  // Keep the whole radial segment inside actual opposing cortex.
  for(let i=1;i<=10;i++){const t=hi*i/10;if(!at(t)){lo=hi*(i-1)/10;hi=t;break;}lo=t;}
  if(lo<hi)for(let k=0;k<12;k++){const m=(lo+hi)/2;if(at(m))lo=m;else hi=m;}
  return [cy+(y-cy)*lo,cz+(z-cz)*lo] as [number,number];
 });
 const points:Point[]=[c];
 for(let j=1;j<=RINGS;j++)for(const q of boundary){
  const t=j/RINGS,p=sample(cy+(q[0]-cy)*t,cz+(q[1]-cz)*t);if(!p)return [];points.push(p);
 }
 // Equal triangulated domains and common shared tissue interfaces:
 // no overlap by construction; positive oriented closed meshes.
 const indices:number[]=[];
 for(let j=0;j<N;j++)indices.push(0,1+j,1+(j+1)%N);
 for(let ring=1;ring<RINGS;ring++)for(let j=0;j<N;j++){const a=1+(ring-1)*N+j,b=1+(ring-1)*N+(j+1)%N,c=a+N,d=b+N;indices.push(a,c,d,a,d,b);}
 const n=points.length,radar=1+(RINGS-1)*N;
 const long=difference(f.points[0],f.points[2]),len=Math.hypot(long[1],long[2]),uy=long[1]/len,uz=long[2]/len,
  along=points.map(p=>(p.y-cy)*uy+(p.z-cz)*uz),across=points.map(p=>-(p.y-cy)*uz+(p.z-cz)*uy),
  span=(a:number[])=>Math.max(...a)-Math.min(...a),
  projectedArea=boundary.reduce((a,p,i)=>{const q=boundary[(i+1)%N];return a+(p[0]-cy)*(q[1]-cz)-(p[1]-cz)*(q[0]-cy);},0)/2;

 const shell=(id:string,kind:CartilageSolid['kind'],x0:(p:Point)=>number,x1:(p:Point)=>number,side?:Side):CartilageSolid=>{
  const p:number[]=[],ix:number[]=[];
  for(const fn of [x0,x1])for(const q of points)p.push(fn(q),q.y,q.z);
  for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3);ix.push(a,c,b,a+n,b+n,c+n);}
  for(let j=0;j<N;j++){const a=radar+j,b=radar+(j+1)%N;ix.push(a,b,b+n,a,b+n,a+n);}
  const mesh={positions:Float32Array.from(p),indices:Uint32Array.from(ix)};const v=volume(mesh);if(v<0)for(let i=0;i<mesh.indices.length;i+=3)[mesh.indices[i+1],mesh.indices[i+2]]=[mesh.indices[i+2],mesh.indices[i+1]];
  const thick=points.map(q=>x1(q)-x0(q)),lo=(k:number)=>Math.min(...points.map(q=>k===0?q.y:q.z)),hi=(k:number)=>Math.max(...points.map(q=>k===0?q.y:q.z));
  return {id,kind,side,boneIds:['left.osCoxae','right.osCoxae'],...mesh,source:'FAA four measured pubic symphyseal landmarks; Mazura et al. 2022 adult pubic disc dimensions; .3 mm adult hyaline historical measurement prior',
   centerline:[[0,cy,cz]],volumeMl:Math.abs(v),reference:{targetThicknessMm:kind==='fibrocartilage'?f.discTargetMm:hy,actualCenterThicknessMm:thick[0],meanEmittedThicknessMm:thick.reduce((n,x)=>n+x,0)/thick.length,
    minEmittedThicknessMm:Math.min(...thick),maxEmittedThicknessMm:Math.max(...thick),sourceFacetProjectedAreaMm2:f.projectedAreaMm2,
    actualVerticalMm:hi(0)-lo(0),actualGlobalAPMm:hi(1)-lo(1),actualFacetLongAxisMm:span(along),actualFacetShortAxisMm:span(across),actualProjectedAreaMm2:Math.abs(projectedArea),sourceDiscCraniocaudalReferenceMm:f.discCraniocaudalReferenceMm,sourceDiscAPReferenceMm:f.discAPReferenceMm,
    actualCenterJointGapMm:c.L-c.R,sourceCentralJointGapTargetMm:f.centralGapTargetMm,samplePoints:points.length}};
 };
 return [
  shell('pubic.right.hyaline','articular',q=>q.R,q=>q.R+q.hR,'right'),
  shell('pubic.disc','fibrocartilage',q=>q.R+q.hR,q=>q.L-q.hL),
  shell('pubic.left.hyaline','articular',q=>q.L-q.hL,q=>q.L,'left'),
 ];
}
