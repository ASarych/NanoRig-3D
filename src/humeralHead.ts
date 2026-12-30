// Source-conditioned medial humeral articular cap, anatomical neck,
// tuberosities and bicipital groove. Canonical X lateral, Y distal, Z anterior.
import type {SexProfile,Vec3} from './anatomy.ts';
import {openPatch,type Patch} from './epiphysealPatch.ts';

const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(p:Vec3,s:number):Vec3=>[p[0]*s,p[1]*s,p[2]*s];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(p:Vec3)=>Math.hypot(...p);
const unit=(p:Vec3)=>scale(p,1/norm(p));
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const rad=(a:number)=>a*Math.PI/180;
const ell=(x:number,y:number,z:number,rx:number,ry:number,rz:number)=>(Math.hypot(x/rx,y/ry,z/rz)-1)*Math.min(rx,ry,rz);
const smin=(a:number,b:number,k:number)=>{const h=Math.max(0,k-Math.abs(a-b));return Math.min(a,b)-h*h/(4*k);};

export interface HumeralHeadTargets{
  siDiameter:number;apDiameter:number;siRadius:number;apRadius:number;thickness:number;apThicknessReference:number;
  neckShaftAngle:number;retroversion:number;medialOffset:number;posteriorOffset:number;
  gtWidth:number;gtHeight:number;gtThickness:number;gtSuperiorGap:number;gtProjection:number;ltProjection:number;
  grooveDepth:number;grooveLength:number;grooveAngle:number;grooveWidth:number;
  proximalOffset:number;top:Vec3;normal:Vec3;si:Vec3;ap:Vec3;neckPlane:number;
}

/** HHD is the osteometric SI chord of the anatomical neck, NOT twice
 * curvature radius. Zhang 2023 80 CT, Tables 1 and 4, forward Pearson
 * OLS from measured DHH(cHHP) means, SDs and correlations. */
export function humeralHeadTargets(sex:SexProfile,HHD:number):HumeralHeadTargets{
  const male=sex==='male',x=HHD-44.83,k=HHD/44.83,sexK=HHD/(male?47.88:41.46);
  const forward=(mean:number,sd:number,r:number)=>mean+r*sd/3.92*x;
  const siRadius=forward(23.36,2.08,.968),apRadius=forward(21.81,1.88,.880);
  const apDiameter=forward(41.77,3.44,.913),thickness=forward(17.55,1.84,.763),apThicknessReference=forward(16.52,1.92,.656);
  const neckShaftAngle=137.69,retroversion=19.9; // separate CT cohort definitions
  const normal:Vec3=[-Math.sin(rad(neckShaftAngle))*Math.cos(rad(retroversion)),Math.cos(rad(neckShaftAngle)),-Math.sin(rad(neckShaftAngle))*Math.sin(rad(retroversion))];
  const si=unit(sub([0,1,0],scale(normal,normal[1]))),p=unit(cross(si,normal)),ap=p[2]>0?p:scale(p,-1);
  const grooveDepth=(male?5.34:4.58)*sexK,grooveAngle=89.35;
  const t:HumeralHeadTargets={siDiameter:HHD,apDiameter,siRadius,apRadius,thickness,apThicknessReference,neckShaftAngle,retroversion,
    medialOffset:7.34,posteriorOffset:.08,gtWidth:31.39*k,gtHeight:27.11*k,gtThickness:11.45*k,gtSuperiorGap:8,
    gtProjection:(male?14.93:13.38)*sexK,ltProjection:(male?9.43:8.31)*sexK,
    grooveDepth,grooveLength:31.28*k,grooveAngle,grooveWidth:2*grooveDepth*Math.tan(rad(grooveAngle/2)),
    proximalOffset:0,top:[0,0,0],normal,si,ap,neckPlane:siRadius-thickness};
  t.top=capExtreme(t,[0,-1,0]);t.proximalOffset=-t.top[1];return t;
}

/** Surface is not a scaled sphere: independent SI and AP neck chords,
 * cap thickness and pole curvatures are all respected. A quartic sag
 * matches each local plane's quadratic curvature at the pole. */
export function headCapPoint(t:HumeralHeadTargets,r:number,a:number):Vec3{
  const x=r*Math.cos(a)*t.siDiameter/2,z=r*Math.sin(a)*t.apDiameter/2;
  const C=(Math.cos(a)*t.siDiameter/2)**2/(2*t.siRadius)+(Math.sin(a)*t.apDiameter/2)**2/(2*t.apRadius);
  const h=t.neckPlane+t.thickness-C*r*r-(t.thickness-C)*r**4;
  return add(scale(t.normal,h),add(scale(t.si,x),scale(t.ap,z)));
}
export function capExtreme(t:HumeralHeadTargets,d:Vec3):Vec3{
  let r=0,a=0,best=headCapPoint(t,r,a),v=dot(best,d);
  for(let i=0;i<=20;i++)for(let j=0;j<48;j++){
    const rr=i/20,aa=j*2*Math.PI/48,q=headCapPoint(t,rr,aa),k=dot(q,d);
    if(k>v){v=k;best=q;r=rr;a=aa;}
  }
  let dr=.05,da=2*Math.PI/48;
  for(let i=0;i<12;i++){
    let rr=r,aa=a;
    for(const u of [-1,0,1])for(const w of [-1,0,1]){
      const r1=clamp(r+u*dr,0,1),a1=a+w*da,q=headCapPoint(t,r1,a1),k=dot(q,d);
      if(k>v){v=k;best=q;rr=r1;aa=a1;}
    }
    r=rr;a=aa;dr*=.5;da*=.5;
  }
  return best;
}
export function humeralShaftCenter(t:HumeralHeadTargets,L:number,y:number):Vec3{
  const f=clamp(1-y/(.8*L-t.proximalOffset),0,1);
  return [t.medialOffset*f,y,t.posteriorOffset*f];
}
export function humeralTuberosities(t:HumeralHeadTargets){
  // The superior GT cannot be buried inside the offset metaphysis.
  // Solve exposed lateral placement from the actual proximal shaft
  // radius; keep the measured height/gap and lobe dimensions.
  const gx=Math.max(t.medialOffset+t.gtProjection*.45,t.medialOffset+t.siDiameter/2*.63+.4),gy=-t.proximalOffset+t.gtSuperiorGap+t.gtHeight/2,gz=-t.gtThickness*.28;
  const lx=t.medialOffset-t.ltProjection*.35,ly=gy+3,lz=t.ltProjection*.85;
  return {gt:[gx,gy,gz] as Vec3,lt:[lx,ly,lz] as Vec3,gtTop:[gx,gy-t.gtHeight/2,gz] as Vec3,ltTip:[lx,ly,lz+t.ltProjection*.75] as Vec3};
}
export function humeralHeadField(t:HumeralHeadTargets,L:number,cutY:number,cutDims:[number,number],witness?:{floor:Vec3;rim:Vec3}[]){
  const a=t.siDiameter/2,b=t.apDiameter/2,normal=t.normal,si=t.si,ap=t.ap;
  const landmarks=humeralTuberosities(t),[gx,gy,gz]=landmarks.gt,[lx,ly,lz]=landmarks.lt;
  const upperY=t.neckPlane*normal[1];
  const base=(x:number,y:number,z:number)=>{
    const p:Vec3=[x,y,z],u=dot(p,si)/a,v=dot(p,ap)/b,r=Math.hypot(u,v),theta=Math.atan2(v,u),h=dot(p,normal);
    const C=(Math.cos(theta)*a)**2/(2*t.siRadius)+(Math.sin(theta)*b)**2/(2*t.apRadius);
    const dome=t.neckPlane+t.thickness-C*r*r-(t.thickness-C)*r**4;
    const back=5,neckRadius=1-.12*clamp((t.neckPlane-h)/back,0,1);
    const head=Math.max(h-dome,t.neckPlane-back-h,(r-neckRadius)*Math.min(a,b));
    const center=humeralShaftCenter(t,L,y),p0=clamp((y-8)/(cutY-8),0,1),w=p0*p0*(3-2*p0);
    const rx=mix(a*.63,cutDims[0]/2,w),rz=mix(b*.59,cutDims[1]/2,w);
    const shaft=(Math.hypot((x-center[0])/rx,(z-center[2])/rz)-1)*Math.min(rx,rz);
    // Metaphysis terminates behind the articular neck plane; actual
    // cap dimensions and curvature cannot be changed by a blended lobe.
    const neck=Math.max(shaft,upperY-12-y,h-(t.neckPlane+1));
    const gt=ell(x-gx,y-gy,z-gz,t.gtThickness/2,t.gtHeight/2,t.gtWidth/2);
    const lt=ell(x-lx,y-ly,z-lz,t.ltProjection*.70,t.gtHeight*.33,t.ltProjection*.75);
    let f=smin(smin(neck,gt,2),lt,2);
    f=Math.max(f,h-(t.neckPlane+.8));
    f=smin(head,f,1.0);
    if(h>t.neckPlane+1)f=head;
    if(y>cutY-3)f=mix(f,shaft,clamp((y-cutY+3)/3,0,1));
    return Math.max(f,-y-t.proximalOffset);
  };
  // Bicipital groove: actual elongated anterior excavation, independently
  // dimensioned depth and cross-section opening angle. Center follows
  // the anatomically offset shaft, not the arbitrary object origin.
  const grooveY=gy+t.grooveLength*.22;
  const grooveX=t.medialOffset+t.gtProjection*.08;
  let low=0,high=t.gtWidth+20;
  for(let i=0;i<40;i++){const m=(low+high)/2;if(base(grooveX,grooveY,m)<0)low=m;else high=m;}
  const surface=(low+high)/2,depth=t.grooveDepth,gz0=surface+depth*.25;
  witness?.push({rim:[grooveX,grooveY,surface],floor:[grooveX,grooveY,surface-depth]});
  return (x:number,y:number,z:number)=>{
    const f=base(x,y,z);
    const groove=-ell(x-grooveX,y-grooveY,z-gz0,t.grooveWidth/(2*Math.sqrt(.96)),t.grooveLength/2,depth*1.25);
    return Math.max(f,groove);
  };
}
const patches=new Map<string,Patch>();
export function proximalHumerumPatch(t:HumeralHeadTargets,L:number,cutY:number,cutDims:[number,number],step=1.6):Patch{
  const key=JSON.stringify([t,L,cutY,cutDims,step]),cached=patches.get(key);
  if(cached){patches.delete(key);patches.set(key,cached);return cached;}
  const field=humeralHeadField(t,L,cutY,cutDims),xmin=Math.floor((-t.siRadius-8)/step)*step,xmax=Math.ceil((t.medialOffset+t.gtProjection+t.gtThickness+8)/step)*step,
    zmin=Math.floor((-t.apDiameter/2-10)/step)*step,zmax=Math.ceil((t.apDiameter/2+t.ltProjection+8)/step)*step,
    ny=Math.ceil((cutY+t.proximalOffset+4)/step)+1,nx=Math.round((xmax-xmin)/step)+1,nz=Math.round((zmax-zmin)/step)+1;
  const {positions:p,indices,boundary}=openPatch(field,[xmin,cutY-(ny-1)*step,zmin],[nx,ny,nz],step);
  const c=humeralShaftCenter(t,L,cutY);
  for(const v of boundary){const angle=Math.atan2((p[3*v+2]-c[2])/cutDims[1],(p[3*v]-c[0])/cutDims[0]);p[3*v]=c[0]+cutDims[0]/2*Math.cos(angle);p[3*v+1]=cutY;p[3*v+2]=c[2]+cutDims[1]/2*Math.sin(angle);}
  const point=(v:number):Vec3=>[p[v*3],p[v*3+1],p[v*3+2]];
  // The osteometric axial extreme is the analytically optimized
  // superior articular point. Other unblended head surface anchors
  // are independently checked against actual vertices.
  let at=0,err=Infinity;
  for(let v=0;v<p.length/3;v++){const e=norm(sub(point(v),t.top));if(e<err){err=e;at=v;}}
  if(err>step*1.8)throw new Error('Humeral articular top missing '+err);
  p.splice(at*3,3,...t.top);
  const result={positions:new Float32Array(p),indices:new Uint32Array(indices),boundary};
  patches.set(key,result);if(patches.size>8)patches.delete(patches.keys().next().value!);
  return result;
}
