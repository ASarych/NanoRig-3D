import { PELVIC_REFERENCE } from './pelvisFit.ts';
import {acetabularRim,stitchAcetabularCup,type AcetabularRim} from './acetabularRim.ts';
import {pubicFacet,sacroiliacFacet} from './pelvicJointGeometry.ts';
import { sacralNeuralGeometry,sacralEnvelope } from './sacralNeural.ts';
import { vertebraField,vertebraLocal } from './spine.ts';
import { extractAnatomyLayer,type SexProfile,type Vec3,type AnatomyRig,type GridSpec,type AnatomyVolume,type TissueLayer } from './anatomy.ts';
import type { PostcranialMeasurements } from './postcranial.ts';

export interface PelvisAnchors {
  sex:SexProfile;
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
  superiorHeightMm:number;
  upperAxialScale:number;
  acetabulum:AcetabularRim;
}
type Field=(x:number,y:number,z:number)=>number;
const d=(a:Vec3,b:Vec3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

/** The reference is in ASIS-midpoint frame; map anatomical dimensions before generation.
 * Optional upper iliac height is a separate measured external-landmark
 * registration prior bounded by independent female source geometry. */
export function pelvisAnchors(profile:SexProfile,m:PostcranialMeasurements,version=0,inclination=0,superiorHeightMm?:number):PelvisAnchors {
  const r=PELVIC_REFERENCE[profile==='male'?'mediumMale':'smallFemale'];
  const sx=m.BIB/r.dimensionsMm.BIB;
  const crestIds=[330,333,336,339,342,345,348,351,354,357,360] as const,
   refSuperior=Math.max(...crestIds.map(id=>r.points[String(id) as keyof typeof r.points][1]-r.hip[1])),upperAxialScale=superiorHeightMm===undefined?1:superiorHeightMm/refSuperior,
   axisY=(y:number)=>{const h=y-r.hip[1];return h>0?h*upperAxialScale:h;};
  const dx=(r.asis[0]-r.psis[0])*sx,dy=axisY(r.asis[1])-axisY(r.psis[1]);
  const dep2=m.IBL*m.IBL-dx*dx-dy*dy;
  if(!(dep2>0))throw new Error('Pelvic breadth and blade length violate Euclidean geometry');
  const sz=Math.sqrt(dep2)/Math.abs(r.asis[2]-r.psis[2]);
  const local=(p:readonly number[]):Vec3=>[p[0]*sx,axisY(p[1]),(p[2]-r.hip[2])*sz];
  const points=Object.fromEntries(Object.entries(r.points).map(([id,p])=>[id,local(p)]));
  const hip=local(r.hip),socketRadius=Math.max(m.AcH/2,m.FHD/2+4.19);
  return {sex:profile,points,asis:local(r.asis),psis:local(r.psis),hip,
    crest:local(r.points[String(r.dimensionsMm.crestId) as keyof typeof r.points]),
    sacralBody:points[291],bib:m.BIB,ibl:m.IBL,socketHeight:m.AcH,headRadius:m.FHD/2,superiorHeightMm:refSuperior*upperAxialScale,upperAxialScale,
    // 223 normal adult pelvis radiographs: apical JSW mean 4.19 mm.
    // Independent AcH remains the rim-height target; radius sets deeper
    // spherical cavity, not scaling the pelvis or the head.
    socketRadius,acetabulum:acetabularRim(profile,points,hip,m.AcH,socketRadius,version,inclination)};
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
  const outer=sagittalContour(rim),hole=sagittalContour([441,417,420,411,429].map(i=>q[i])),pubis=pubicFacet(p);
  const surface=(y:number,z:number)=>Math.max(Math.min(outer(y,z),pubis.distance(y,z)),-hole(y,z));
  const cortex=[330,333,339,342,351,357,363,366,369,372,375,378,381,384,390,393,402,399,
    414,423,426,183,432,435,444,492,489,486,498,501,504,507,510,513,516].map(i=>q[i]);
  const hip=p.hip,cavity=p.socketHeight/2,sacrum=sacralEnvelope(p);
  // 288 asymptomatic pelvic CTs: younger adult mean SIJ gap 2.3 mm.
  // Joint-space width is not purely transverse. A sampled Euclidean
  // offset of the generated lateral sacral cortex gives the medial
  // iliac surface target without moving the H-point or sacral contour.
  const sjGap=2.3,si=sacroiliacFacet(p);
  const offsets:[number,number,number][]=[[0,0,sjGap]];
  for(const fraction of [.55,.88])for(let j=0;j<8;j++){
    const a=2*Math.PI*j/8,r=sjGap*fraction;
    offsets.push([r*Math.cos(a),r*Math.sin(a),Math.sqrt(sjGap*sjGap-r*r)]);
  }
  const jointMedial=(y:number,z:number)=>{
    let x=0;for(const [dy,dz,dx] of offsets){const s=sacrum.lateralExtent(y+dy,z+dz);if(s>0)x=Math.max(x,s+dx);}
    return x;
  };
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
    let lateral=Math.max(r,baseLat+gate*(hip[0]-depth-baseLat));
    let medial=Math.max(0,Math.min(baseMed,lateral-2*r));
    // Actual four FAA pubic symphyseal landmarks define the separate
    // medial bony facet. Its measured curved profile is recentered to
    // the measured interpubic disc/hyaline thickness, not x=0 contact.
    const pubicDistance=pubis.distance(y,z);
    if(pubicDistance<8&&medial<28){
      const t=Math.max(0,Math.min(1,1-Math.max(0,pubicDistance)/8)),w=t*t*(3-2*t),target=pubis.medialX(y,z);
      medial=medial*(1-w)+target*w;
      lateral=Math.max(lateral,medial+2*r);
    }
    // Only the adjacent posterior iliac cortex is altered. Away from
    // the real sacral sagittal support, this term is identically zero.
    if(medial<75&&y>Math.min(p.points[312][1],p.points[249][1])-8&&
      y<Math.max(p.points[210][1],p.points[213][1])+12&&z<Math.max(p.points[177][2],p.points[210][2])+8){
      const joint=jointMedial(y,z),d=si.distance(y,z);
      if(d<4&&joint>0){const a=Math.max(0,Math.min(1,1-Math.max(0,d)/4));medial=medial*(1-a)+joint*a;}
      medial=Math.max(medial,joint);
      lateral=Math.max(lateral,medial+2*r);
    }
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
  const n=points.length,positions=new Float32Array(n*6);
  for(let i=0;i<n;i++){
    const [y,z]=points[i], [hi,lo]=xBounds(y,z);
    positions.set([hi,y,z],i*3);positions.set([lo,y,z],(n+i)*3);
  }
  // A true 3-D cup is generated in a local numerical chart, not
  // the single sagittal X-axis projection used for the old cavity.
  // The surrounding legacy clearance field is retained as a
  // conservative cortical bound while the oriented rim, dome and
  // transition are independently generated and stitched.
  const result=stitchAcetabularCup(p.acetabulum,points,front,positions,surface,2*r,step,p.headRadius);
  if(!result)throw new Error('Acetabular orientation cannot be stitched inside this pelvic contour without closing an anatomical boundary');
  if(side<0){
   for(let i=0;i<result.positions.length;i+=3)result.positions[i]*=-1;
   for(let i=0;i<result.indices.length;i+=3)[result.indices[i+1],result.indices[i+2]]=[result.indices[i+2],result.indices[i+1]];
   for(const q of [...result.acetabularWitness.rimPoints,result.acetabularWitness.domePoint])q[0]*=-1;
  }
  return result;
}

/** Actual parametric sacral envelope and branched neural spaces. */
export function sacrumOuterField(p:PelvisAnchors):Field{return sacralEnvelope(p).outer;}
export function sacrumField(p:PelvisAnchors):Field{return sacralNeuralGeometry(p,p.sex).field;}

/** Sample in a rigid intrinsic frame aligned with the neural passage
 * heights; this avoids oblique-grid aliasing of narrow cortical bridges.
 * The emitted physical points are transformed by an orthonormal frame,
 * not a mesh deformation. */
export function sampleSacrumField(rig:AnatomyRig,step=1.05){
  const p=rig.pelvisAnatomy,env=sacralEnvelope(p),g=sacralNeuralGeometry(p,p.sex);
  const l5=rig.vertebrae.find(b=>b.id==='L5')!,vf=vertebraField(l5.dimensions,l5.id);
  const origin:Vec3=[rig.body.pelvis[0],rig.body.pelvis[1],rig.body.left.hip[2]];
  // At the two dorsal S1 facet regions, generate a reciprocal surface
  // from the independently positioned L5 inferior facets. 3-D CT
  // asymptomatic L5/S1 mean facet space 1.63±.41 mm.
  const facetGap=1.63,posteriorBody=env.L(216)[2];
  const evaluateLocal:Field=(x,s,v)=>{
    const base=g.localField(x,s,v),window=Math.min(v-posteriorBody-1.5,14-s,Math.abs(x)-6.5);
    if(window<=0||base>4)return base;
    const q=env.world([x,s,v]),w=q.map((x,i)=>x+origin[i]) as Vec3;
    return Math.max(base,Math.min(window,facetGap-vf(...vertebraLocal(l5,w))));
  };
  const evaluate:Field=(x,y,z)=>evaluateLocal(...env.local([x,y,z]));
  const sacral=[177,210,213,216,234,240,243,246,249,252,255,291,294,297,300,303,306,309,312,315,318,261,264,267,270,273,276,279,282].map(i=>env.local(p.points[i]));
  const margin=5,bounds=(a:number,b:number)=>[Math.floor((a-margin)/step)*step,Math.ceil((b+margin)/step)*step];
  const w=Math.max(...sacral.map(v=>Math.abs(v[0])));
  const [minX,maxX]=bounds(-w,w),[minY,maxY]=bounds(Math.min(...sacral.map(v=>v[1])),Math.max(...sacral.map(v=>v[1])));
  const [minZ,maxZ]=bounds(Math.min(...sacral.map(v=>v[2])),Math.max(...sacral.map(v=>v[2]))+4);
  const grid:GridSpec={minX,maxX,minY,maxY,minZ,maxZ,step};
  const nx=Math.round((maxX-minX)/step)+1,ny=Math.round((maxY-minY)/step)+1,nz=Math.round((maxZ-minZ)/step)+1;
  const field=new Float32Array(nx*ny*nz);let pos=0;
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)field[pos++]=evaluateLocal(minX+x*step,minY+y*step,minZ+z*step);
  const fields={bone:field} as Record<TissueLayer,Float32Array>;
  const volume:AnatomyVolume={rig,grid,nx,ny,nz,fields};
  return {volume,evaluate,localEvaluate:evaluateLocal,world:env.world};
}
const sacrumMeshCache=new WeakMap<AnatomyRig,{positions:Float32Array;indices:Uint32Array;evaluate:Field}>();
export function sacrumMesh(rig:AnatomyRig,step=1.05,geometryOnly=false){
  if(step===1.05){const cached=sacrumMeshCache.get(rig);if(cached)return cached;}
  const s=sampleSacrumField(rig,step),m=extractAnatomyLayer(s.volume,'bone','#ffffff',s.localEvaluate,{geometryOnly}),positions=m.positions.slice();
  for(let i=0;i<positions.length;i+=3)positions.set(s.world([positions[i],positions[i+1],positions[i+2]]),i);
  const mesh={positions,indices:m.indices,evaluate:s.evaluate};if(step===1.05)sacrumMeshCache.set(rig,mesh);return mesh;
}
