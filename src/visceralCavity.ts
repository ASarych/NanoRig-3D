// A continuous occupied abdominopelvic cavity, not separately simulated
// organs. Physical silhouette and actual obstacle surfaces are independent.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh,MuscleGeometry} from './bodySoftTissue.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import {VISCERAL_CAVITY_FIT} from './visceralCavityFit.ts';
import {sagittalProfile,naturalWaistLandmarkY,navelLandmark,buttockTapeLandmarkY,externalTorsoDepthAt} from './skinSurfaceFit.ts';
import {superiorIliacCrestY} from './bodyInverse.ts';
import {cross,difference,dot} from './postcranial.ts';
const N=64,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1);
type Pt=[number,number];
interface CavityRing {y:number;z:number;radial:number[];sourceHalfWidthMm:number;sourceHalfDepthMm:number;desired:number[];}
export interface VisceralVolume extends TissueMesh {
 id:'body.viscera';rings:CavityRing[];volumeMl:number;unconstrainedVolumeMl:number;lengthMm:number;
 sourceVolume05_50_95Ml:readonly number[];sourceLength05_50_95Mm:readonly number[];
 sourceOutOfRangeStations:number;sourceDepthFloorStations:number;maxSourceDepthRaisedMm:number;obstacleClippedRays:number;maximumClippingMm:number;
 field:(p:Vec3)=>number;frontZAt:(x:number,y:number)=>number;
}
function point(m:TissueMesh,i:number):Vec3{return [m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];}
function vol(m:TissueMesh){const o=point(m,0);let n=0;for(let i=0;i<m.indices.length;i+=3)n+=dot(difference(point(m,m.indices[i]),o),cross(difference(point(m,m.indices[i+1]),o),difference(point(m,m.indices[i+2]),o)));return n/6000;}
function loft(rings:CavityRing[],desired=false):TissueMesh{
 const p:number[]=[],i:number[]=[];for(const q of rings.slice(1,-1))for(let j=0;j<N;j++){const a=2*Math.PI*j/N,v=(desired?q.desired:q.radial)[j];p.push(v*Math.cos(a),q.y,q.z+v*Math.sin(a));}
 const count=rings.length-2;for(let k=0;k<count-1;k++)for(let j=0;j<N;j++){const a=k*N+j,b=k*N+(j+1)%N,c=a+N,d=b+N;i.push(a,b,d,a,d,c);}
 const low=p.length/3;p.push(0,rings[0].y,rings[0].z);const high=p.length/3;p.push(0,rings.at(-1)!.y,rings.at(-1)!.z);
 for(let j=0;j<N;j++){i.push(low,(j+1)%N,j);const a=(count-1)*N+j,b=(count-1)*N+(j+1)%N;i.push(high,a,b);}
 const m={positions:Float32Array.from(p),indices:Uint32Array.from(i)};if(vol(m)<0)for(let k=0;k<i.length;k+=3)[m.indices[k+1],m.indices[k+2]]=[m.indices[k+2],m.indices[k+1]];return m;
}
// Actual horizontal triangle sections computed once per station.
// Every obstacle gets an independent crossing list, not one hull over
// multiple ribs/bones/muscles.
function sections(meshes:{m:TissueMesh;id:string}[],y:number){
 const out:{id:string;segments:[Pt,Pt][]}[]=[];
 for(const {m,id}of meshes){const segments:[Pt,Pt][]=[];
  for(let i=0;i<m.indices.length;i+=3){const ids=[m.indices[i]*3,m.indices[i+1]*3,m.indices[i+2]*3],q:Pt[]=[];for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],d=m.positions[a+1]-y,e=m.positions[b+1]-y;if((d<0)===(e<0)||Math.abs(d-e)<1e-8)continue;const t=d/(d-e);q.push([mix(m.positions[a],m.positions[b],t),mix(m.positions[a+2],m.positions[b+2],t)]);}
   if(q.length===2)segments.push([q[0],q[1]]);
  }
  if(segments.length)out.push({id,segments});
 }return out;
}
function raySections(s:ReturnType<typeof sections>,cz:number,dx:number,dz:number){
 let limit=Infinity;
 for(const {segments}of s){const hits:number[]=[];for(const [a,b]of segments){const x=a[0],z=a[1]-cz,ex=b[0]-x,ez=b[1]-a[1],det=dx*ez-dz*ex;if(Math.abs(det)<1e-8)continue;const t=(x*ez-z*ex)/det,h=(x*dz-z*dx)/det;if(t>=0&&h>=-1e-6&&h<=1+1e-6)hits.push(t);}
  hits.sort((a,b)=>a-b);const unique=hits.filter((v,i)=>i===0||v-hits[i-1]>.02);if(!unique.length)continue;
  // Origin inside an obstacle is reported by a zero available ray.
  limit=Math.min(limit,unique.length%2?0:unique[0]);
 }return limit;
}
export function buildVisceralCavity(r:AnatomyRig,ext:Record<string,number>,bones:Map<string,TissueMesh>,cartilage:CartilageSolid[],lowerMuscles:MuscleGeometry[]):VisceralVolume{
 const source=VISCERAL_CAVITY_FIT[r.params.sexProfile],b=r.body,Nr=source.fits.length,
  crest=r.bodyInverse?superiorIliacCrestY(r):b.left.iliacCrest[1],waist=naturalWaistLandmarkY(r),
  // Pelvic outlet anatomically bounded by lower pubic arch and ischial
  // tuberosities (source FAA ids 423 and 399). This is the neutral
  // approximated pelvic-floor location, not a simulated diaphragm.
  low=b.pelvis[1]+(2*r.pelvisAnatomy.points[399][1]+r.pelvisAnatomy.points[423][1])/3,
  // Direct BP3D diaphragm FJ3131 apex z=1192.58mm; T9 body centre
  // 1170.522 and T8 1196.205mm. Register to the actual current
  // thoracic chain (one source shape, not a respiratory measurement).
  t9=r.vertebrae.find(q=>q.id==='T9')!.center[1],t8=r.vertebrae.find(q=>q.id==='T8')!.center[1],high=mix(t9,t8,(1192.58-1170.522)/(1196.205-1170.522)),
  hip=[ext.hipbreadth/2,ext.buttockdepth/2],w=[(ext.naturalWaistBreadth??ext.waistbreadth)/2,(ext.naturalWaistDepth??ext.waistdepth)/2],omph=[ext.waistbreadth/2,ext.waistdepth/2],ch=[ext.chestbreadth/2,externalTorsoDepthAt(r,ext,high)/2];
 // The source's measured body-section trajectory supplies the
 // intervening shape. Only independent current hip/waist/chest scales
 // are interpolated; the pelvic floor is not an invented ellipsoid.
 const sourceSize=(y:number)=>{const t=clamp((y-low)/(high-low),0,1)*(Nr-1),i=Math.min(Nr-2,Math.floor(t)),f=t-i,a=source.fits[i][1],c=source.fits[i+1][1];return [mix(a[0],c[0],f),mix(a[1],c[1],f)];};
 const sites=[{y:buttockTapeLandmarkY(r,ext.hipbreadth),value:hip},{y:waist,value:w},{y:high,value:ch}];
 if(r.bodyInverse&&Math.abs(navelLandmark(r).y-waist)>5)sites.push({y:navelLandmark(r).y,value:omph});
 const scales=sites.map(q=>{const base=sourceSize(q.y);return {y:q.y,s:q.value.map((v,j)=>v/base[j])};}).sort((a,b)=>a.y-b.y);
 const size=(y:number)=>{const base=sourceSize(y);let k=1;while(k<scales.length-1&&y>scales[k].y)k++;const a=scales[k-1],c=scales[k],f=(y-a.y)/Math.max(.1,c.y-a.y);return base.map((v,j)=>v*mix(a.s[j],c.s[j],f));};
 const obstacles=[...Array.from(bones.entries()).filter(([id])=>id==='sacrum'||id.endsWith('.osCoxae')||/^L[1-5]$|^T(?:[6-9]|1[0-2])$/.test(id)||id.includes('.rib')||id.startsWith('sternum')).map(([id,m])=>({id,m})),...cartilage.filter(q=>q.kind==='costal'||q.kind==='disc'||q.id.startsWith('pubic.')).map(m=>({id:m.id,m})),...lowerMuscles.filter(m=>['Psoas major','Iliacus','Quadratus lumborum'].includes(m.name)).map(m=>({id:m.id,m}))];
 const bins=obstacles.map(o=>{let lo=Infinity,hi=-Infinity;for(let i=1;i<o.m.positions.length;i+=3){lo=Math.min(lo,o.m.positions[i]);hi=Math.max(hi,o.m.positions[i]);}return {...o,lo,hi};});
 const steps=Math.max(24,Math.ceil((high-low)/5)),rings:CavityRing[]=[],dy=(high-low)/steps;let outOfRange=0,clipped=0,maxClip=0,depthFloorStations=0,maxDepthRaised=0;
 // Local volumetric contact is constrained by actual cortical and muscle
 // vertices as well as exact plane crossings. The axial binning is a
 // numerical sampling choice, not a biological thickness prior.
 const nearby:Vec3[][]=Array.from({length:steps+1},()=>[]),centralFront=new Float64Array(steps+1).fill(-Infinity);
 for(const o of bins)for(let i=0;i<o.m.positions.length;i+=3){
  const p:Vec3=[o.m.positions[i],o.m.positions[i+1],o.m.positions[i+2]],t=(p[1]-low)/dy;
  if(t< -4||t>steps+4)continue;
  for(let k=Math.max(0,Math.floor(t)-1);k<=Math.min(steps,Math.ceil(t)+1);k++)if(Math.abs(k-t)<=1.25)nearby[k].push(p);
  if(/^[LT]\d|^sacrum$/.test(o.id)&&Math.abs(p[0])<18)for(let k=Math.max(0,Math.floor(t)-4);k<=Math.min(steps,Math.ceil(t)+4);k++)if(Math.abs(k-t)<=3.25)centralFront[k]=Math.max(centralFront[k],p[2]);
 }
 const sourceAt=(i:number,bw:number,bd:number)=>{
  const q=source.fits[i],mean=q[1],range=q[2],models=q[3],shape=q[4],outside=bw<range[0][0]||bw>range[1][0]||bd<range[0][1]||bd>range[1][1];
  // A directly requested slender waist can be outside the paired CT
  // size domain. Preserve the source lower conditional depth instead
  // of shrinking organs below observed support. The exterior request
  // remains unchanged and any resulting conflict is explicit.
  const constrained=!!r.bodyInverse,depthModel=source.conditionalOuterDepth[i],
   slenderW=bw<range[0][0],slenderD=bd<range[0][1],
   effectiveWidth=constrained?clamp(bw,slenderW?range[0][0]*0.56:range[0][0],range[1][0]):bw,
   depthPrior=(depthModel[1]+depthModel[2]*(Math.max(effectiveWidth,range[0][0])-depthModel[0])+depthModel[3])*(slenderD?clamp(bd/Math.max(1,range[0][1]),0.56,1):1),
   effectiveDepth=constrained?clamp(slenderD?bd:mix(bd,Math.max(bd,depthPrior),0.25),slenderD?range[0][1]*0.56:range[0][1],range[1][1]):bd;
  const values=models.map((m,k)=>m[0]&&!outside?m[2]+m[3][0]*(effectiveWidth-mean[0])+m[3][1]*(effectiveDepth-mean[1]):m[1]*(k===0?effectiveWidth:k===1?effectiveDepth:1));
  return {a:Math.max(.01,values[0]),b:Math.max(.01,values[1]),offset:values[2],shape,outside,raised:Math.max(0,effectiveDepth-bd),bodyDepth:effectiveDepth};
 };
 for(let i=0;i<=steps;i++){
  const t=i/steps,y=mix(low,high,t),[bw,bd]=size(y),q=sagittalProfile(r,y),cz=q.skeletalZ+q.offset*bd*2,
   k=Math.min(Nr-2,Math.floor(t*(Nr-1))),f=t*(Nr-1)-k,a=sourceAt(k,bw,bd),c=sourceAt(k+1,bw,bd);
  if(a.outside||c.outside)outOfRange++;const raised=mix(a.raised,c.raised,f);if(raised>.01){depthFloorStations++;maxDepthRaised=Math.max(maxDepthRaised,raised);}
  const hw=mix(a.a,c.a,f),hd=mix(a.b,c.b,f),off=mix(a.offset,c.offset,f);let z=cz+off*mix(a.bodyDepth,c.bodyDepth,f);
  const sec=sections(bins.filter(o=>o.lo<=y&&o.hi>=y),y);
  // Posterior vertebral bone is not cavity contents. Move only the
  // interior coordinate origin to the actual anterior cortical side
  // if the source centre lies inside the spinal column.
  const central=sec.filter(o=>/^[LT]\d|^sacrum$/.test(o.id)).flatMap(o=>o.segments.flat()).filter(p=>Math.abs(p[0])<Math.max(12,hw*.22));
  const front=Math.max(centralFront[i],...central.map(p=>p[1]));
  if(Number.isFinite(front)&&z<front+12)z=front+12;
  const wanted=Array.from({length:N},(_,j)=>{const angle=2*Math.PI*j/N;return i===0||i===steps?0:mix(a.shape[j],c.shape[j],f)/Math.sqrt((Math.cos(angle)/hw)**2+(Math.sin(angle)/hd)**2);});
  const radial=wanted.map((v,j)=>{if(!v)return 0;const angle=2*Math.PI*j/N,lim=raySections(sec,z,Math.cos(angle),Math.sin(angle));const rr=Math.max(.1,Math.min(v,lim-.7));if(rr<v){clipped++;maxClip=Math.max(maxClip,v-rr);}return rr;});
  // A vertex between sampled planes can sit in an interpolated ring
  // even if both exact planes clear the source triangles. Bound the
  // two adjacent angular rays on both adjacent axial stations.
  for(const p of nearby[i]){
   const x=p[0],pz=p[2]-z,dist=Math.hypot(x,pz),a=((Math.atan2(pz,x)+2*Math.PI)%(2*Math.PI))*N/(2*Math.PI),j=Math.floor(a);
   for(const q of [j,(j+1)%N]){const v=Math.max(.1,dist-1.0);if(v<radial[q]){clipped++;maxClip=Math.max(maxClip,wanted[q]-v);radial[q]=v;}}
  }
  rings.push({y,z,radial,desired:wanted,sourceHalfWidthMm:hw,sourceHalfDepthMm:hd});
 }
 // Soft axial and angular continuity from numerical neighbouring
 // obstacle-supported radii; never expand beyond any actual local cap.
 for(let pass=0;pass<2;pass++){const copy=rings.map(q=>q.radial.slice());for(let i=1;i<steps;i++)for(let j=0;j<N;j++){const q=rings[i],old=copy[i][j],near=(copy[i-1][j]+copy[i+1][j]+copy[i][(j+N-1)%N]+copy[i][(j+1)%N])/4;q.radial[j]=Math.min(old,old*.75+near*.25);}}
 const mesh=loft(rings),unconstrained=loft(rings,true);
 const ringAt=(y:number)=>{const t=clamp((y-low)/(high-low),0,1)*(rings.length-1),i=Math.min(rings.length-2,Math.floor(t)),f=t-i,a=rings[i],b=rings[i+1];return {z:mix(a.z,b.z,f),rad:a.radial.map((v,j)=>mix(v,b.radial[j],f))};};
 const value=(p:Vec3)=>{const q=ringAt(p[1]),x=p[0],z=p[2]-q.z,a=((Math.atan2(z,x)+2*Math.PI)%(2*Math.PI))*N/(2*Math.PI),i=Math.floor(a),rr=mix(q.rad[i],q.rad[(i+1)%N],a-i);return Math.max(Math.hypot(x,z)-rr,low-p[1],p[1]-high);};
 const frontZAt=(x:number,y:number)=>{
  if(y<low||y>high)return -Infinity;const q=ringAt(y),points=q.rad.map((r,j)=>{const a=2*Math.PI*j/N;return [r*Math.cos(a),q.z+r*Math.sin(a)] as Pt;});let z=-Infinity;
  for(let j=0;j<N;j++){const a=points[j],b=points[(j+1)%N];if((a[0]-x)*(b[0]-x)>0||Math.abs(a[0]-b[0])<1e-8)continue;z=Math.max(z,mix(a[1],b[1],(x-a[0])/(b[0]-a[0])));}return z;
 };
 return {id:'body.viscera',...mesh,rings,volumeMl:Math.abs(vol(mesh)),unconstrainedVolumeMl:Math.abs(vol(unconstrained)),lengthMm:high-low,
  sourceVolume05_50_95Ml:source.volume,sourceLength05_50_95Mm:source.length,sourceOutOfRangeStations:outOfRange,sourceDepthFloorStations:depthFloorStations,maxSourceDepthRaisedMm:maxDepthRaised,obstacleClippedRays:clipped,maximumClippingMm:maxClip,field:value,frontZAt};
}
