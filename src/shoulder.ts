import type { AnatomyRig, AnatomyVolume, GridSpec, SexProfile, TissueLayer, Vec3 } from './anatomy.ts';
import { sternumMeshes,type SternumSpec } from './sternum.ts';
import { cross,dot,difference,move,vectorUnit } from './postcranial.ts';
import {humeralHeadTargets,capExtreme} from './humeralHead.ts';
import { SCAPULA_TARGETS,CLAVICLE_LENGTH,CLAVICLE_TARGETS } from './shoulderFit.ts';
import {ribMesh,type RibSpec} from './ribs.ts';

type Side=1|-1;
type Field=(x:number,y:number,z:number)=>number;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const add=(a:Vec3,b:Vec3)=>move(a,b,1);
const scale=(a:Vec3,k:number)=>move([0,0,0],a,k);
const avg=(p:Vec3[]):Vec3=>scale(p.reduce(add,[0,0,0]),1/p.length);
const rad=(deg:number)=>deg*Math.PI/180;
const length=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
const rotate=(p:Vec3,axis:Vec3,theta:number)=>add(add(scale(p,Math.cos(theta)),scale(cross(axis,p),Math.sin(theta))),scale(axis,dot(axis,p)*(1-Math.cos(theta))));

export const scapulaLocal=(sex:SexProfile,statureMm:number)=>{
  const q=SCAPULA_TARGETS[sex],height=clamp(statureMm,q.heightRangeMm[0],q.heightRangeMm[1]);
  return q.landmarksMm.map(p=>p.map(v=>v*height/q.meanHeightMm) as Vec3);
};

export function clavicleTargets(statureMm:number,chordOverride?:number){
  const p=CLAVICLE_LENGTH,h=clamp(statureMm,...p.heightRange);
  const chord=clamp(chordOverride??(p.lengthMean+p.slope*(h-p.heightMean)),...p.lengthRange);
  const dimensions=Object.fromEntries(Object.entries(CLAVICLE_TARGETS).map(([name,v])=>[name,v.mean+v.slope*(chord-p.lengthMean)])) as Record<keyof typeof CLAVICLE_TARGETS,number>;
  return {chord,...dimensions};
}
export interface ClavicleSpec {
  id:string;side:Side;sc:Vec3;ac:Vec3;targets:ReturnType<typeof clavicleTargets>;
  axis:Vec3;up:Vec3;anterior:Vec3;
}
export interface ScapulaSpec {
  id:string;side:Side;local:Vec3[];world:Vec3[];
  origin:Vec3;axes:[Vec3,Vec3,Vec3];glenoid:Vec3;glenoidNormal:Vec3;
}
export interface ShoulderGirdle {
  clavicle:ClavicleSpec;scapula:ScapulaSpec;humeralCenter:Vec3;humeralSupport:number;referenceGap:number;glenoidDepth:number;acReferenceGap:number;acLandmarkOffset:number;scReferenceGap:number;scRegistrationOffset:number;
  scapulaPacking?:{upwardDeg:number;anteriorTiltDeg:number;internalRotationDeg:number;initialIntrusionVertices:number;actualIntrusionVertices:number;initialMaxIntrusionMm:number;actualMaxIntrusionMm:number;sampledRibVertices:number;minFieldMarginMm:number;};
  widthCalibration?:{targetBiacromialMm:number;actualBiacromialProxyMm:number;residualMm:number;sourceChordMm:number;actualChordMm:number;retractionDeg:number;sourceChordSDMm:number;sourceRetractionSDDeg:number;bounded:boolean;};
}
/** Use upright cohort reference angles, same standing anatomical triad as
 * scapula data. Surface joint landmarks are still registration proxies. */
const scapulaAngles=(sex:SexProfile):[number,number,number]=>sex==='male'?[10,10,29]:[11,7,31];
function scapulaAxes(side:Side,angles:[number,number,number]):[Vec3,Vec3,Vec3]{
 const [ur,at,ir]=angles.map(rad),x:Vec3=[1,0,0],y:Vec3=[0,1,0],z:Vec3=[0,0,1],orient=(p:Vec3)=>{const a=rotate(rotate(rotate(p,x,at),z,ur),y,-ir);return [side*a[0],a[1],a[2]] as Vec3;};return [orient(x),orient(y),orient(z)];
}
function buildShoulderAt(sex:SexProfile,side:Side,statureMm:number,sternum:SternumSpec,humeralHeadDiameter:number,chord?:number,retractionDeg=23,angles=scapulaAngles(sex)):ShoulderGirdle{
  const male=sex==='male';
  const mirror=(p:Vec3):Vec3=>[side*p[0],p[1],p[2]];
  const elevation=rad(male?8:6),retraction=rad(retractionDeg);
  const axis=mirror([Math.cos(elevation)*Math.cos(retraction),Math.sin(elevation),-Math.cos(elevation)*Math.sin(retraction)]);
  const anterior=vectorUnit(mirror([Math.sin(retraction),0,Math.cos(retraction)]));
  const up=vectorUnit(mirror([-Math.sin(elevation)*Math.cos(retraction),Math.cos(elevation),Math.sin(elevation)*Math.sin(retraction)]));
  const targets=clavicleTargets(statureMm,chord);
  // Our manubrial top is a center rather than the SC articular facet.
  // Reference the superior lateral end, not the previous fixed shoulder width.
  const referenceLength=clavicleTargets(male?1714:1570).chord;
  const scRise=(male?16.9:12.5)-referenceLength*Math.sin(elevation)/2;
  let sc:Vec3=[side*sternum.dimensions.manubriumWidth*.34,sternum.top[1]+scRise,sternum.top[2]+sternum.dimensions.manubriumThickness[0]*.25];
  let ac=move(sc,axis,targets.chord);
  const id=side===1?'left':'right';
  const clavicle:ClavicleSpec={id:id+'.clavicle',side,sc,ac,targets,axis,up,anterior};
  // Upright 4D CT, 12 healthy subjects, mean nearest SC bone
  // distance 2.2±1.1 mm. Preserve the full measured clavicular chord,
  // angles, and connected shoulder by one minimal rigid displacement.
  const scReferenceGap=2.2,scRegistrationOffset=scRegistration(sternum,clavicle,scReferenceGap);
  sc=move(sc,axis,scRegistrationOffset);ac=move(ac,axis,scRegistrationOffset);
  clavicle.sc=sc;clavicle.ac=ac;

  // Anatomical plane orientation: upward rotation about posterior/anterior axis,
  // then anterior tilt about the lateral axis, followed by internal rotation
  // about superior axis, mirrored for the right side. Cohort angles are posture priors.
  const axes=scapulaAxes(side,angles);
  const local=scapulaLocal(sex,statureMm);
  const map=(p:Vec3)=>add(add(scale(axes[0],p[0]),scale(axes[1],p[1])),scale(axes[2],p[2]));
  // #26 is the medial inner acromial angle, a dorsal AC attachment proxy.
  // The original registration put a thick scapular landmark inside
  // the clavicle's actual terminal cortex. Offset along the local
  // clavicular articular direction using actual local field contact
  // plus a source normal-AC gap; this is not an individual CT facet fit.
  const acReferenceGap=male?3.3:2.9;
  const acLandmarkOffset=acRegistrationOffset(clavicle,local,axes,acReferenceGap);
  const origin=difference(move(ac,axis,acLandmarkOffset),map(local[25]));
  const world=local.map(p=>add(origin,map(p)));
  const glenoid=avg(world.slice(14,18));
  const si=vectorUnit(difference(world[17],world[14]));
  const ap=vectorUnit(difference(world[16],world[15]));
  let n=vectorUnit(cross(si,ap));if(dot(n,axes[0])<0)n=scale(n,-1);
  // HHD is the SI anatomical-neck chord, not a curvature diameter.
  // Register the actual source-conditioned articular support against
  // the glenoid's surface normal, rather than half an unrelated chord.
  const head=humeralHeadTargets(sex,humeralHeadDiameter),arm=vectorUnit([side*78,-310,2]),ml=vectorUnit(move([1,0,0],arm,-arm[0])),armAP=vectorUnit(cross(arm,ml));
  const inward=scale(n,-1),localDirection:Vec3=[dot(inward,ml)*side,dot(inward,arm),dot(inward,armAP)];
  const humeralSupport=dot(capExtreme(head,localDirection),localDirection),referenceGap=4.5; // 175 normal radiographs, mean integral JSW 4–5mm
  const glenoidDepth=Math.max(.6,-dot(difference(world[18],glenoid),n));
  const humeralCenter=move(glenoid,n,humeralSupport+referenceGap-glenoidDepth);
  return {clavicle,scapula:{id:id+'.scapula',side,local,world,origin,axes,glenoid,glenoidNormal:n},humeralCenter,humeralSupport,referenceGap,glenoidDepth,acReferenceGap,acLandmarkOffset,scReferenceGap,scRegistrationOffset};
}

/** Match the living biacromial measurement to the actual acromial
 * landmark. Bony proxy differs from surface palpation; all residuals
 * are reported. Chord varies inside independently observed ranges;
 * retraction varies within the standing CT cohort 23±5°.
 * Yang et al. 2017 CT n50/sex, F chord SD13mm, M SD9mm.
 */
export function buildShoulder(sex:SexProfile,side:Side,statureMm:number,sternum:SternumSpec,humeralHeadDiameter:number,targetBreadthMm?:number,widthControl=0,ribs?:RibSpec[]):ShoulderGirdle{
 const base=buildShoulderAt(sex,side,statureMm,sternum,humeralHeadDiameter);
 if(targetBreadthMm===undefined&&!widthControl)return base;
 const actual=(g:ShoulderGirdle)=>Math.abs(g.scapula.world[24][0])*2,L0=base.clavicle.targets.chord,baseline=actual(base),target=targetBreadthMm??(baseline+2*widthControl*(sex==='female'?13:9)*Math.cos(rad(23))),
  sigma=sex==='female'?13:9,angleSD=5,e=rad(sex==='male'?8:6),narrowFemale=sex==='female'&&target<325,
  Lmin=narrowFemale?Math.max(96,L0-2.8*sigma):Math.max(CLAVICLE_LENGTH.lengthRange[0],L0-1.644854*sigma),Lmax=Math.min(CLAVICLE_LENGTH.lengthRange[1],L0+1.644854*sigma),
  Rmin=23-1.644854*angleSD,Rmax=23+(narrowFemale?2.4:1.644854)*angleSD;
 const optimize=(origin:ShoulderGirdle,originRet:number)=>{
  const baseActual=actual(origin),originL=origin.clavicle.targets.chord,baseProjected=originL*Math.cos(e)*Math.cos(rad(originRet));
  let best=Infinity,ret=23,L=L0;
  for(let q=Rmin;q<=Rmax+.25;q+=.5){
   const c=Math.cos(e)*Math.cos(rad(q)),l=clamp((baseProjected+(target-baseActual)/2)/c,Lmin,Lmax),
     error=baseActual+2*(c*l-baseProjected)-target,loss=(error/2)**2+((l-L0)/sigma)**2+((q-23)/angleSD)**2;
   if(loss<best){best=loss;ret=q;L=l;}
  }return {ret,L};
 };
 let g=base,rotation=23,bestResidual=Math.abs(baseline-target);
 for(let i=0;i<3&&bestResidual>.40;i++){
  const q=optimize(g,rotation),candidate=buildShoulderAt(sex,side,statureMm,sternum,humeralHeadDiameter,q.L,q.ret),error=Math.abs(actual(candidate)-target);
  if(error>=bestResidual-.04)break;
  g=candidate;rotation=q.ret;bestResidual=error;
 }
 if(ribs?.length){
  // The scapulothoracic articulation has no direct bony joint. Vary
  // the true scapula orientation around its registered AC contact,
  // inside standing CT normal angle ranges, against actual rib meshes.
  const defaults=scapulaAngles(sex),sd=[5,5,6],local=g.scapula.local,field=scapulaField(local),
   nearMin=g.scapula.world.reduce((a,p)=>a.map((x,i)=>Math.min(x,p[i])) as Vec3,[Infinity,Infinity,Infinity]),
   nearMax=g.scapula.world.reduce((a,p)=>a.map((x,i)=>Math.max(x,p[i])) as Vec3,[-Infinity,-Infinity,-Infinity]),
   all:Vec3[]=[],sample:Vec3[]=[];
  for(const rib of ribs.filter(q=>q.side===side&&q.level<=9)){
   const mesh=ribMesh(rib);
   for(let i=0;i<mesh.positions.length/3;i++){
    const p=Array.from(mesh.positions.slice(i*3,i*3+3)) as Vec3;
    if(!p.every((x,j)=>x>=nearMin[j]-45&&x<=nearMax[j]+45))continue;
    all.push(p);if(i%3===0)sample.push(p);
   }
  }
  const evalAt=(axes:[Vec3,Vec3,Vec3],origin:Vec3,points:Vec3[])=>{
   let intr=0,worst=0,min=Infinity,deficit=0;for(const p of points){
    const d=field(...axes.map(a=>dot(difference(p,origin),a)) as Vec3);min=Math.min(min,d);
    if(d<-.5){intr++;worst=Math.max(worst,-d);}
    deficit+=Math.max(0,.75-d)**2;
   }return {intr,worst,min,deficit};
  };
  const start=evalAt(g.scapula.axes,g.scapula.origin,all);
  let angles=defaults.slice() as [number,number,number],selectedAngles=angles.slice() as [number,number,number];
  for(let cycle=0;cycle<2;cycle++){
   const pivot=move(g.clavicle.ac,g.clavicle.axis,g.acLandmarkOffset),
    receipt=(a:[number,number,number])=>{const axes=scapulaAxes(side,a),q=local[25],origin=difference(pivot,add(add(scale(axes[0],q[0]),scale(axes[1],q[1])),scale(axes[2],q[2]))),v=evalAt(axes,origin,sample);
     return 40*Math.max(0,.75-v.min)**2+v.deficit/Math.max(1,sample.length)*30+a.reduce((n,x,i)=>n+((x-defaults[i])/sd[i])**2,0);};
   let best=receipt(angles);
   for(const step of [4,2,1,.5])for(let pass=0;pass<2;pass++)for(let j=0;j<3;j++)for(const sign of [-1,1]){
    const a=angles.slice() as [number,number,number];a[j]=clamp(a[j]+sign*step,defaults[j]-1.644854*sd[j],defaults[j]+1.644854*sd[j]);const loss=receipt(a);
    if(loss<best-.0001){best=loss;angles=a;}
   }
   const candidate=buildShoulderAt(sex,side,statureMm,sternum,humeralHeadDiameter,g.clavicle.targets.chord,rotation,angles),actual=evalAt(candidate.scapula.axes,candidate.scapula.origin,all);
   if(actual.worst<=evalAt(g.scapula.axes,g.scapula.origin,all).worst+.01){g=candidate;selectedAngles=angles.slice() as [number,number,number];}else angles=selectedAngles.slice() as [number,number,number];
   if(actual.min>.5)break;
  }
  const end=evalAt(g.scapula.axes,g.scapula.origin,all);
  g.scapulaPacking={upwardDeg:selectedAngles[0],anteriorTiltDeg:selectedAngles[1],internalRotationDeg:selectedAngles[2],initialIntrusionVertices:start.intr,actualIntrusionVertices:end.intr,initialMaxIntrusionMm:start.worst,actualMaxIntrusionMm:end.worst,sampledRibVertices:all.length,minFieldMarginMm:end.min};
 }
 g.widthCalibration={targetBiacromialMm:target,actualBiacromialProxyMm:actual(g),residualMm:actual(g)-target,sourceChordMm:L0,actualChordMm:g.clavicle.targets.chord,retractionDeg:rotation,
  sourceChordSDMm:sigma,sourceRetractionSDDeg:angleSD,bounded:Math.abs(g.clavicle.targets.chord-Lmin)<.1||Math.abs(g.clavicle.targets.chord-Lmax)<.1||Math.abs(rotation-Rmin)<.25||Math.abs(rotation-Rmax)<.25};
 return g;
}

// Exact triangle-distance witness for the small sternal surface.
// A field value is not Euclidean distance, and over-separated the
// original SC registration by >3 mm. Sign comes from independent
// ray parity on the actual closed manubrial triangle surface.
const scRegistrationCache=new Map<string,number>();
function scRegistration(sternum:SternumSpec,c:ClavicleSpec,gap:number){
  // The neutral bilateral sternum and clavicle targets have no measured
  // side asymmetry. Solve in one canonical left frame and reflect the
  // result; opposite triangulation diagonals must not introduce a
  // numerical whole-arm length or position asymmetry.
  if(c.side===-1){
    const mirror=(v:Vec3):Vec3=>[-v[0],v[1],v[2]];
    return scRegistration(sternum,{...c,side:1,sc:mirror(c.sc),ac:mirror(c.ac),
      axis:mirror(c.axis),up:mirror(c.up),anterior:mirror(c.anterior)},gap);
  }
  const key=JSON.stringify([c.side,c.targets,c.axis,c.up,c.anterior,sternum.dimensions,
    difference(c.sc,sternum.top),difference(sternum.joint,sternum.top),gap],(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v);
  const cached=scRegistrationCache.get(key);if(cached!==undefined)return cached;
  const m=clavicleMesh(c,32,20),pts:Vec3[]=[];
  for(let i=0;i<m.positions.length;i+=3){
    const p=Array.from(m.positions.slice(i,i+3)) as Vec3;
    if(dot(difference(p,c.sc),c.axis)<40)pts.push(p);
  }
  const man=sternumMeshes(sternum)[0],verts=Array.from({length:man.positions.length/3},(_,i)=>Array.from(man.positions.slice(i*3,i*3+3)) as Vec3);
  const ray:Vec3=[1,.019,.031];
  const triangles:{ax:number;ay:number;az:number;bx:number;by:number;bz:number;dx:number;dy:number;dz:number;ex:number;ey:number;ez:number;gx:number;gy:number;gz:number;nx:number;ny:number;nz:number;ee:number;gg:number;eg:number;nn:number;hx:number;hy:number;hz:number;det:number;minX:number;maxX:number;minY:number;maxY:number;minZ:number;maxZ:number}[]=[];
  for(let i=0;i<man.indices.length;i+=3){
    const [a,b,d]=Array.from(man.indices.slice(i,i+3),j=>verts[j]),e=difference(b,a),g=difference(d,a),n=cross(e,g);
    const ee=dot(e,e),gg=dot(g,g),eg=dot(e,g),nn=dot(n,n),h=cross(ray,g),det=dot(e,h);
    triangles.push({
      ax:a[0],ay:a[1],az:a[2],bx:b[0],by:b[1],bz:b[2],dx:d[0],dy:d[1],dz:d[2],
      ex:e[0],ey:e[1],ez:e[2],gx:g[0],gy:g[1],gz:g[2],nx:n[0],ny:n[1],nz:n[2],
      ee,gg,eg,nn,hx:h[0],hy:h[1],hz:h[2],det,
      minX:Math.min(a[0],b[0],d[0]),maxX:Math.max(a[0],b[0],d[0]),
      minY:Math.min(a[1],b[1],d[1]),maxY:Math.max(a[1],b[1],d[1]),
      minZ:Math.min(a[2],b[2],d[2]),maxZ:Math.max(a[2],b[2],d[2]),
    });
  }
  const seg2=(px:number,py:number,pz:number,ax:number,ay:number,az:number,bx:number,by:number,bz:number)=>{
    const vx=bx-ax,vy=by-ay,vz=bz-az,rx=px-ax,ry=py-ay,rz=pz-az;
    const t=clamp((rx*vx+ry*vy+rz*vz)/(vx*vx+vy*vy+vz*vz),0,1);
    const qx=rx-vx*t,qy=ry-vy*t,qz=rz-vz*t;
    return qx*qx+qy*qy+qz*qz;
  };
  const signed=(px:number,py:number,pz:number)=>{
    let best=Infinity,hits=0;
    for(let ti=0;ti<triangles.length;ti++){
      const tr=triangles[ti];
      // Fast lower-bound AABB distance check before exact triangle distance
      const cx=px<tr.minX?tr.minX-px:px>tr.maxX?px-tr.maxX:0;
      const cy=py<tr.minY?tr.minY-py:py>tr.maxY?py-tr.maxY:0;
      const cz=pz<tr.minZ?tr.minZ-pz:pz>tr.maxZ?pz-tr.maxZ:0;
      if(cx*cx+cy*cy+cz*cz<best){
        const rx=px-tr.ax,ry=py-tr.ay,rz=pz-tr.az,den=tr.ee*tr.gg-tr.eg*tr.eg;
        const re=rx*tr.ex+ry*tr.ey+rz*tr.ez,rg=rx*tr.gx+ry*tr.gy+rz*tr.gz;
        const u=(re*tr.gg-rg*tr.eg)/den,v=(rg*tr.ee-re*tr.eg)/den;
        if(u>=0&&v>=0&&u+v<=1){
          const rn=rx*tr.nx+ry*tr.ny+rz*tr.nz;
          const d2=rn*rn/tr.nn;
          if(d2<best)best=d2;
        }else{
          const d1=seg2(px,py,pz,tr.ax,tr.ay,tr.az,tr.bx,tr.by,tr.bz);
          const d2=seg2(px,py,pz,tr.bx,tr.by,tr.bz,tr.dx,tr.dy,tr.dz);
          const d3=seg2(px,py,pz,tr.dx,tr.dy,tr.dz,tr.ax,tr.ay,tr.az);
          const m=d1<d2?(d1<d3?d1:d3):(d2<d3?d2:d3);
          if(m<best)best=m;
        }
      }
      if(Math.abs(tr.det)>1e-9&&px<=tr.maxX+1e-6){
        const rx=px-tr.ax,ry=py-tr.ay,rz=pz-tr.az;
        const ru=(rx*tr.hx+ry*tr.hy+rz*tr.hz)/tr.det;
        if(ru>=0&&ru<=1){
          const qx=ry*tr.ez-rz*tr.ey,qy=rz*tr.ex-rx*tr.ez,qz=rx*tr.ey-ry*tr.ex;
          const rv=(ray[0]*qx+ray[1]*qy+ray[2]*qz)/tr.det;
          if(rv>=0&&ru+rv<=1){
            const t=(tr.gx*qx+tr.gy*qy+tr.gz*qz)/tr.det;
            if(t>1e-6)hits++;
          }
        }
      }
    }
    return (hits%2?-1:1)*Math.sqrt(best);
  };
  const feasible=(s:number)=>{
    for(let i=0;i<pts.length;i++){
      const p=pts[i];
      if(signed(p[0]+c.axis[0]*s,p[1]+c.axis[1]*s,p[2]+c.axis[2]*s)<gap)return false;
    }
    return true;
  };
  let lo=0,hi=0;
  if(!feasible(0)){
    while(hi<20&&!feasible(hi))hi++;
    if(hi===20&&!feasible(hi))throw new Error('SC registration outside bounded neighborhood');
    lo=hi-1;for(let j=0;j<15;j++){const m=(lo+hi)/2;if(feasible(m))hi=m;else lo=m;}
  }
  scRegistrationCache.set(key,hi);if(scRegistrationCache.size>64)scRegistrationCache.delete(scRegistrationCache.keys().next().value!);
  return hi;
}

// Cache geometry-only source profiles, never a person's actual world
// pose. Measure the required lateral separation against the existing
// acromial field along a directional contact ray. The candidate is not
// a universal offset or an arbitrarily padded shoulder width.
const acOffsetCache=new Map<string,number>();
function acRegistrationOffset(c:ClavicleSpec,local:Vec3[],axes:[Vec3,Vec3,Vec3],gap:number){
  if(c.side===-1){
    const mirror=(v:Vec3):Vec3=>[-v[0],v[1],v[2]];
    const mAxes:[Vec3,Vec3,Vec3]=[mirror(axes[0]),mirror(axes[1]),mirror(axes[2])];
    return acRegistrationOffset({...c,side:1,sc:mirror(c.sc),ac:mirror(c.ac),axis:mirror(c.axis),up:mirror(c.up),anterior:mirror(c.anterior)},local,mAxes,gap);
  }
  const key=JSON.stringify([c.side,local,c.targets,c.axis,c.up,c.anterior,axes,gap],(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v),old=acOffsetCache.get(key);
  if(old!==undefined)return old;
  const field=scapulaField(local),m=clavicleMesh(c,32,16),a=axes.map(v=>dot(v,c.axis)) as Vec3;
  const pts:Vec3[]=[];
  for(let i=0;i<m.positions.length;i+=3){
    const p=difference(Array.from(m.positions.slice(i,i+3)) as Vec3,c.ac);
    if(dot(p,c.axis)>-.4*c.targets.chord)pts.push(add(local[25],axes.map(v=>dot(v,p)) as Vec3));
  }
  const curve=clavicleCenterline(c);
  for(let f=.6;f<=1.001;f+=.025){
    const p=difference(curve.position(Math.min(f,1)),c.ac);pts.push(add(local[25],axes.map(v=>dot(v,p)) as Vec3));
  }
  let support=0;
  for(const p of pts){
    // Search only the small joint neighborhood. Determine the last
    // actual field intersection, not a presumed point clearance.
    let last=-1;
    for(let s=0;s<=24;s+=1.2)if(field(p[0]-a[0]*s,p[1]-a[1]*s,p[2]-a[2]*s)<0)last=s;
    if(last>=0){
      if(last>=23.9)throw new Error('AC registration outside bounded source neighborhood');
      let lo=last,hi=last+1.2;
      for(let k=0;k<12;k++){const mm=(lo+hi)/2;if(field(p[0]-a[0]*mm,p[1]-a[1]*mm,p[2]-a[2]*mm)<0)lo=mm;else hi=mm;}
      support=Math.max(support,(lo+hi)/2);
    }
  }
  const offset=Math.max(support+gap,Math.max(2.8,length(local[2],local[6])*.022)+gap);
  acOffsetCache.set(key,offset);
  if(acOffsetCache.size>48)acOffsetCache.delete(acOffsetCache.keys().next().value!);
  return offset;
}

export function clavicleCenterline(c:ClavicleSpec){
  const d=c.targets,rm=d.medialRadius,rl=d.lateralRadius,L=d.chord;
  // Two opposite circular arcs, sharing identical tangent at the inflection.
  const angle=Math.asin(L/(2*(rm+rl))),split=2*rm*Math.sin(angle);
  const position=(t:number):Vec3=>{
    const x=t*L,med=x<=split,R=med?rm:rl,base=med?0:split;
    const a=Math.asin(clamp((x-base)/R-Math.sin(angle),-1,1));
    const z=(med?1:-1)*R*(Math.cos(a)-Math.cos(angle));
    return add(move(c.sc,c.axis,x),scale(c.anterior,z));
  };
  return {position,arcLength:2*angle*(rm+rl),inflection:split/L,angle};
}

export function clavicleMesh(c:ClavicleSpec,steps=64,sides=20){
  const curve=clavicleCenterline(c),d=c.targets;
  // Apparent dimensions measured in the chord coordinate system. Other
  // section shapes and the relative station of the widest section are priors.
  const stations=[[0,d.maxWidth*.75,d.maxHeight*.85],[.08,d.maxWidth*.85,d.maxHeight],
    [.25,d.midWidth*1.18,d.midHeight*1.28],[.5,d.midWidth,d.midHeight],
    [.75,d.midWidth*1.25,d.midHeight*.85],[.92,d.maxWidth,d.midHeight*.75],[1,d.maxWidth*.86,d.midHeight*.64]];
  const dims=(t:number)=>{
    const i=stations.findIndex(s=>s[0]>=t);
    if(i<=0)return stations[0].slice(1);
    const a=stations[i-1],b=stations[i],u=(t-a[0])/(b[0]-a[0]);
    const f=u*u*(3-2*u);
    return [a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];
  };
  const positions:number[]=[],indices:number[]=[];
  // Force all measured extrema and middle station into geometric sampling.
  const ts=[...new Set([...Array.from({length:steps+1},(_,i)=>i/steps),...stations.map(s=>s[0])])].sort((a,b)=>a-b);
  const midVertex=ts.indexOf(.5)*sides;
  for(const t of ts){
    const pos=curve.position(t),[w,h]=dims(t);
    for(let j=0;j<sides;j++){
      const a=2*Math.PI*j/sides;
      positions.push(...move(move(pos,c.anterior,w/2*Math.cos(a)),c.up,h/2*Math.sin(a)));
    }
  }
  const start=positions.length/3;positions.push(...c.sc);const end=start+1;positions.push(...c.ac);
  for(let j=0;j<sides;j++){
    const k=(j+1)%sides;
    indices.push(start,k,j,end,(ts.length-1)*sides+j,(ts.length-1)*sides+k);
    for(let i=0;i<ts.length-1;i++){
      const a=i*sides+j,b=i*sides+k,cc=(i+1)*sides+j,dd=(i+1)*sides+k;
      indices.push(a,b,cc,b,dd,cc);
    }
  }
  // The two reflected local frames require opposite winding.
  if(dot(cross(c.anterior,c.up),c.axis)<0)for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  return {id:c.id,positions:new Float32Array(positions),indices:new Uint32Array(indices),midVertex,curve};
}

function link(a:Vec3,b:Vec3,r0:number,r1=r0):Field{
  const v=difference(b,a),den=dot(v,v);
  return (x,y,z)=>{
    const ax=x-a[0],ay=y-a[1],az=z-a[2],t=clamp((ax*v[0]+ay*v[1]+az*v[2])/den,0,1);
    return Math.hypot(ax-t*v[0],ay-t*v[1],az-t*v[2])-(r0+(r1-r0)*t);
  };
}
function thickTriangle(a:Vec3,b:Vec3,c:Vec3,half:number):Field{
  const ax=a[0],ay=a[1],az=a[2];
  const ux=b[0]-ax,uy=b[1]-ay,uz=b[2]-az;
  const vx=c[0]-ax,vy=c[1]-ay,vz=c[2]-az;
  const d00=ux*ux+uy*uy+uz*uz,d01=ux*vx+uy*vy+uz*vz,d11=vx*vx+vy*vy+vz*vz,den=d00*d11-d01*d01;
  const n=vectorUnit(cross([ux,uy,uz],[vx,vy,vz]));
  const nx=n[0],ny=n[1],nz=n[2];
  const e0=link(a,b,half),e1=link(b,c,half),e2=link(c,a,half);
  return (x,y,z)=>{
    const px=x-ax,py=y-ay,pz=z-az;
    const d20=px*ux+py*uy+pz*uz,d21=px*vx+py*vy+pz*vz;
    const s=(d11*d20-d01*d21)/den,t=(d00*d21-d01*d20)/den;
    if(s>=0&&t>=0&&s+t<=1)return Math.abs(px*nx+py*ny+pz*nz)-half;
    const v0=e0(x,y,z),v1=e1(x,y,z),v2=e2(x,y,z);
    return v0<v1?(v0<v2?v0:v2):(v1<v2?v1:v2);
  };
}
function convexHullField(points:Vec3[],border=0):Field{
  const planes:{n:Vec3;d:number}[]=[];
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)for(let k=j+1;k<points.length;k++){
    const raw=cross(difference(points[j],points[i]),difference(points[k],points[i]));
    if(Math.hypot(...raw)<1e-6)continue;
    let n=vectorUnit(raw),d=dot(n,points[i]);
    let distances=points.map(p=>dot(n,p)-d);
    if(distances.every(v=>v>=-1e-7)){n=scale(n,-1);d=-d;distances=distances.map(v=>-v);}
    if(distances.every(v=>v<=1e-7)&&!planes.some(p=>Math.abs(p.d-d)<1e-6&&dot(p.n,n)>1-1e-7))planes.push({n,d});
  }
  if(!planes.length)throw new Error('Degenerate anatomical hull');
  return (x,y,z)=>{
    let value=-Infinity;
    for(const p of planes)value=Math.max(value,p.n[0]*x+p.n[1]*y+p.n[2]*z-p.d-border);
    return value;
  };
}
export function scapulaField(p:Vec3[]):Field{
  if(p.length!==29)throw new Error('Scapula landmark count');
  const P=(i:number)=>p[i-1],parts:Field[]=[];
  const span=length(P(3),P(7));
  // Thin curved blade directly constructed from numerical anatomy landmarks.
  // Thickness and intermediate fossa depression not available in landmark data.
  const blade=[1,2,3,4,5,6,7,8,9,12,14];
  const center=avg([P(5),P(7),P(14)]);center[2]+=span*.035;
  const half=Math.max(2.2,span*.014);
  for(let i=0;i<blade.length;i++)
    parts.push(thickTriangle(P(blade[i]),P(blade[(i+1)%blade.length]),center,half));
  const bladeCount=parts.length;
  for(const [a,b,c] of [[5,11,10],[5,10,14],[11,10,14],[10,14,28],[14,28,25],[28,25,26],
    [25,26,27],[26,27,29],[28,26,29]]){
    parts.push(thickTriangle(P(a),P(b),P(c),Math.max(2.8,span*.022)));
  }
  parts.push(link(P(5),P(11),half+1),link(P(11),P(14),half+2),
    thickTriangle(P(12),P(13),P(14),span*.045));
  parts.push(thickTriangle(P(5),P(10),P(2),span*.038),thickTriangle(P(10),P(14),P(1),span*.038),thickTriangle(P(10),P(1),P(2),span*.038));
  const ridgeCount=parts.length;
  // Coracoid originates on the superior blade and turns anteriorly.
  const cb=avg([P(21),P(24)]),ct=avg([P(22),P(23)]);
  parts.push(link(P(1),cb,span*.035),link(cb,P(20),length(P(21),P(24))/2),
    link(P(20),ct,length(P(22),P(23))/2),link(P(22),P(23),span*.025));
  // Glenoid rim and concavity driven by the measured superior/inferior,
  // anterior/posterior landmarks and shallow central landmark.
  const g=avg(p.slice(14,18));
  const si=vectorUnit(difference(P(18),P(15))),ar=vectorUnit(difference(P(17),P(16)));
  const ap=vectorUnit(move(ar,si,-dot(ar,si)));
  let n=vectorUnit(cross(si,ap));if(n[0]<0)n=scale(n,-1);
  const ry=length(P(18),P(15))/2,rz=length(P(17),P(16))/2;
  const depth=Math.max(0.6,-dot(difference(P(19),g),n));
  const back=span*.048;
  let neck:Field;
  {
    const rim:Vec3[]=[],deep:Vec3[]=[];
    for(let i=0;i<16;i++){
      const a=2*Math.PI*i/16,q=add(add(g,scale(si,ry*Math.cos(a))),scale(ap,rz*Math.sin(a)));
      rim.push(q);deep.push(move(q,n,-back));
    }
    neck=convexHullField([P(1),P(12),P(13),P(14),P(20),P(21),P(24),...rim,...deep],1.0);
  }
  // The neck hull includes the full rim and its back support; no separate overlapping cup.
  const range=(a:number,b:number,x:number,y:number,z:number)=>{let d=Infinity;for(let i=a;i<b;i++)d=Math.min(d,parts[i](x,y,z));return d;};
  const join=(a:number,b:number,k:number)=>{const u=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-u*u*k/4;};
  return (x,y,z)=>{
    let d=range(0,bladeCount,x,y,z);
    if(ridgeCount>bladeCount)d=join(d,range(bladeCount,ridgeCount,x,y,z),6);
    if(parts.length>ridgeCount)d=join(d,range(ridgeCount,parts.length,x,y,z),3);
    d=join(d,neck(x,y,z),7);
    const q:Vec3=[x-g[0],y-g[1],z-g[2]],rho=Math.hypot(dot(q,si)/ry,dot(q,ap)/rz),dn=dot(q,n);
    const cut=Math.min(dn+depth*Math.max(0,1-rho*rho),(1-rho)*Math.min(ry,rz));
    return Math.max(d,cut);
  };
}
export function sampleScapula(rig:AnatomyRig,spec:ScapulaSpec,step=2.1):{volume:AnatomyVolume;evaluate:Field}{
  const p=spec.local,evaluate=scapulaField(p);
  const lo=(i:number)=>Math.floor((Math.min(...p.map(q=>q[i]))-14)/step)*step;
  const hi=(i:number)=>Math.ceil((Math.max(...p.map(q=>q[i]))+14)/step)*step;
  const grid:GridSpec={minX:lo(0),maxX:hi(0),minY:lo(1),maxY:hi(1),minZ:lo(2),maxZ:hi(2),step};
  const nx=Math.round((grid.maxX-grid.minX)/step)+1,ny=Math.round((grid.maxY-grid.minY)/step)+1,nz=Math.round((grid.maxZ-grid.minZ)/step)+1;
  const field=new Float32Array(nx*ny*nz);let i=0;
  for(let ix=0;ix<nx;ix++)for(let iy=0;iy<ny;iy++)for(let iz=0;iz<nz;iz++)
    field[i++]=evaluate(grid.minX+ix*step,grid.minY+iy*step,grid.minZ+iz*step);
  return {volume:{rig,grid,nx,ny,nz,fields:{bone:field} as Record<TissueLayer,Float32Array>},evaluate};
}
export const scapulaWorld=(s:ScapulaSpec,p:Vec3)=>add(s.origin,add(add(scale(s.axes[0],p[0]),scale(s.axes[1],p[1])),scale(s.axes[2],p[2])));
