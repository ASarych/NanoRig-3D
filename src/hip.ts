// Proximal femur measurements and procedural connected surface.
// Local frame: +X lateral (left canonical), +Y distal, +Z anterior.
import type {SexProfile,Vec3} from './anatomy.ts';

export interface HipTargets {
  sourceLength:number; headDiameter:number; offset:number; anteversion:number; neckShaftAngle:number;
  gtDistance:number; ltDistance:number; gtLtDistance:number; fossaDistance:number;
  gtHeight:number; ltAxialReference:number; neckAP:number;neckSI:number;
  gtSize:[number,number];ltSize:[number,number];foveaSI:number;foveaAP:number;foveaDepth:number;foveaUpperAngle:number;foveaPosteriorFraction:number;proximalShaft?:[number,number];
}
export interface HipLandmarks {
  targets:HipTargets; shaftAxis:Vec3; shaftNormal:Vec3; shaftPosterior:Vec3; neckAxis:Vec3;
  neckBase:Vec3; neckIsthmus:Vec3; gt:Vec3;lt:Vec3;fossa:Vec3;
  actualAnteversion:number;ltAxial:number;foveaDirection:Vec3;foveaAxes:[Vec3,Vec3];
}
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec3,k:number):Vec3=>[a[0]*k,a[1]*k,a[2]*k];
const norm=(a:Vec3)=>Math.hypot(...a);
const unit=(a:Vec3):Vec3=>mul(a,1/norm(a));
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clip=(v:number,l:number,h:number)=>Math.max(l,Math.min(h,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const rad=(d:number)=>d*Math.PI/180;

/** Published sex/length forward regression (195 independent CT femora,
 * Table 5 doi:10.1002/jeo2.71001). Female observed means anchor intercept
 * through OLS group-mean identity; displayed source coefficients rounded.
 * NSA kept at direct mean since neither length nor sex association supported. */
export function hipTargets(sex:SexProfile,L:number,FHD:number):HipTargets {
  const m=sex==='male'?1:0,x=L-390.86;
  const forward=(mean:number,bSex:number,bLength:number)=>mean+bSex*m+bLength*x;
  const offset=forward(32.20,1.33,.045),anteversion=forward(16.03,-3.21,-.070);
  const gtDistance=forward(48.04,2.89,.054),fossaDistance=forward(40.61,3.11,.045),
    ltDistance=forward(57.57,3.11,.061),gtLtDistance=forward(60.54,3.85,.101);
  // 169 healthy CTs Soodmand 2019: forward OLS from measured r and SD.
  const ltAxialReference=54.37+.75*5.14/29.62*(L-439.22);
  // 96 dry adult femora (PMC9532221 Tables 1/2): OUTER caliper
  // neck thickness (AP) and diameter (SI), paired FHD correlation.
  // Kulkarni CT neck widths are ENDOSTEAL, not external diameters.
  const neckAP=27.61+.250*2.71/3.25*(FHD-41.59),neckSI=29.45+.498*3.33/3.25*(FHD-41.59);
  const k=FHD/46.29;
  return {sourceLength:L,headDiameter:FHD,offset,anteversion,neckShaftAngle:130.10,
    gtDistance,ltDistance,gtLtDistance,fossaDistance,gtHeight:7.44,ltAxialReference,neckAP,neckSI,
    gtSize:[45.27*k,38.66*k],ltSize:[24.89*k,17.78*k],
    // Ceynowa 107 independent CT hips: sex-specific Acar indices and
    // upper-border angle relative to neck axis, not population pose.
    foveaSI:FHD*(m?.2246:.2433),foveaAP:FHD*(m?.2698:.2864),
    foveaDepth:2.95+.213*.75/3.25*(FHD-41.59), // 96 dry femora correlation
    foveaUpperAngle:m?12.23:6.53,foveaPosteriorFraction:m?.7176:.7666};
}

/** Reconstruct the head–shaft line and 3D GT/LT triangle from independent
 * osteometric quantities. Anatomical shaft differs from mechanical head–
 * knee axis. Solve direction from transverse anteversion, not guessed pose. */
export function hipLandmarks(t:HipTargets,span:number):HipLandmarks {
  const alpha=Math.asin(t.offset/span),theta=rad(180-t.neckShaftAngle);
  // The construction gives exact neck projection angle in the
  // transverse mechanical frame; neck/shaft angle is exact in 3D.
  const u:Vec3=[Math.cos(rad(t.anteversion)),0,-Math.sin(rad(t.anteversion))];
  const s:Vec3=add([0,Math.cos(alpha),0],mul(u,-Math.sin(alpha)));
  const n:Vec3=add([0,Math.sin(alpha),0],mul(u,Math.cos(alpha)));
  const p=unit(cross(s,n)); // approximately posterior, sign below normalized
  const posterior:Vec3=p[2]<0?p:mul(p,-1);
  const neck=unit(add(mul(n,Math.sin(theta)),mul(s,Math.cos(theta))));
  const neckBase=mul(neck,t.offset/Math.sin(theta));
  const neckIsthmus=mul(neck,t.headDiameter*.5+(norm(neckBase)-t.headDiameter*.5)*.25);
  const gH=t.gtHeight,gR=Math.sqrt(t.gtDistance**2-gH**2);
  const gt=add(mul(n,gR),mul(s,-gH));
  // Sphere intersection: |LT| = dLT, |LT-GT| = dGT-LT.
  // Choose the remaining rotational DOF by the independent axial reference,
  // retaining posterior sign. If inconsistent, clamp to feasible triangle.
  const gu=unit(gt),e=unit(add(mul(n,gH),mul(s,gR)));
  const projection=(t.gtDistance**2+t.ltDistance**2-t.gtLtDistance**2)/(2*t.gtDistance);
  const radius=Math.sqrt(t.ltDistance**2-projection**2);
  const cosMax=Math.sqrt(1-Math.min(.99,6/radius)**2); // posterior prominence prior
  let cosPsi=clip((t.ltAxialReference-dot(gu,s)*projection)/(radius*dot(e,s)),0,cosMax);
  const candidate=(c:number)=>add(mul(gu,projection),add(mul(e,radius*c),mul(posterior,radius*Math.sqrt(1-c*c))));
  if(t.proximalShaft){
    const cutY=.2*t.sourceLength-t.headDiameter/2-1,shaftStart=neckBase[1]-3;
    const clearance=(c:number)=>{
      const q=candidate(c),center=add([0,span,0],mul(s,(q[1]-span)/s[1])),d=sub(q,center),D=Math.hypot(d[0],d[2]);
      const flare=1+.25*clip((cutY-q[1])/(cutY-shaftStart),0,1),rx=t.proximalShaft![0]*flare/2,rz=t.proximalShaft![1]*flare/2;
      const surface=D/Math.hypot(d[0]/rx,d[2]/rz);
      return D-surface;
    };
    // The independently fitted axial reference can conflict with the
    // landmark triangle and measured shaft. Use the nearest posterior
    // triangle rotation that places LT outside cortex. Actual distance
    // targets remain exact; explicit axial reference residual.
    if(clearance(cosPsi)<1.5){
      let lo=0,hi=cosPsi;
      if(clearance(lo)>=1.5)for(let k=0;k<40;k++){const mid=(lo+hi)/2;if(clearance(mid)>=1.5)lo=mid;else hi=mid;}
      cosPsi=lo;
    }
  }
  const lt=candidate(cosPsi);
  // DF is posteromedial to the GT; reference 22 mm below GT tip from
  // cadaveric external obturator landmark mapping. Exact independent ED.
  const fS=22-gH,fP=-0.18*t.fossaDistance,fN=Math.sqrt(Math.max(1,t.fossaDistance**2-fS*fS-fP*fP));
  const fossa=add(mul(n,fN),add(mul(s,fS),mul(posterior,-fP)));
  const medial=mul(neck,-1),down=unit(sub([0,1,0],mul(medial,medial[1]))),R=t.headDiameter/2;
  const lower=rad(t.foveaUpperAngle)+Math.asin(t.foveaSI/(2*R));
  const semico=unit(add(mul(medial,Math.cos(lower)),mul(down,Math.sin(lower))));
  const back=unit(sub(posterior,mul(semico,dot(posterior,semico))));
  const pa=Math.asin((t.foveaPosteriorFraction-.5)*t.foveaAP/R);
  const foveaDirection=unit(add(mul(semico,Math.cos(pa)),mul(back,Math.sin(pa))));
  const foveaSI=unit(sub(down,mul(foveaDirection,dot(down,foveaDirection))));
  const foveaAP=unit(cross(foveaDirection,foveaSI));
  return {targets:t,shaftAxis:s,shaftNormal:n,shaftPosterior:posterior,neckAxis:neck,neckBase,neckIsthmus,gt,lt,fossa,
    actualAnteversion:Math.atan2(-neck[2],neck[0])*180/Math.PI,ltAxial:dot(lt,s),foveaDirection,foveaAxes:[foveaSI,foveaAP]};
}

export function shaftCenterAt(h:HipLandmarks,span:number,y:number):Vec3{
  const k=(y-span)/h.shaftAxis[1];
  return add([0,span,0],mul(h.shaftAxis,k));
}
type Field=(x:number,y:number,z:number)=>number;
function ellipsoid(center:Vec3,ux:Vec3,uy:Vec3,uz:Vec3,rx:number,ry:number,rz:number):Field{
  return (x,y,z)=>{
    const px=x-center[0],py=y-center[1],pz=z-center[2];
    return (Math.hypot((px*ux[0]+py*ux[1]+pz*ux[2])/rx,
      (px*uy[0]+py*uy[1]+pz*uy[2])/ry,(px*uz[0]+py*uz[1]+pz*uz[2])/rz)-1)*Math.min(rx,ry,rz);
  };
}
const smoothMin=(a:number,b:number,k:number)=>{const t=Math.max(0,k-Math.abs(a-b));return Math.min(a,b)-t*t/(4*k);};

export function proximalFemurField(h:HipLandmarks,span:number,cutY:number,cutDims:[number,number]):Field {
  const t=h.targets,R=t.headDiameter/2,n=h.shaftNormal,s=h.shaftAxis,p=h.shaftPosterior;
  const neck=h.neckAxis,neckLength=norm(h.neckBase),ap=unit(sub([0,0,1],mul(neck,neck[2]))),si=unit(cross(neck,ap));
  const neckStart=R*.40,neckEnd=neckLength;
  const neckField:Field=(x,y,z)=>{
    const ax=x*neck[0]+y*neck[1]+z*neck[2],a=clip(ax,neckStart,neckEnd);
    const taper=1+.18*clip((a-norm(h.neckIsthmus))/(neckEnd-norm(h.neckIsthmus)),0,1);
    const rx=t.neckAP/2*taper,ry=t.neckSI/2*taper;
    return (Math.hypot((x*ap[0]+y*ap[1]+z*ap[2])/rx,(x*si[0]+y*si[1]+z*si[2])/ry,(ax-a)/Math.min(rx,ry))-1)*Math.min(rx,ry);
  };
  // GT cap is an anchored prominence, not a second disconnected sphere.
  // Dry specimen maximum height/depth quantify gross trochanter extent;
  // ML thickness is a geometry prior from the shaft section.
  const gtH=t.gtSize[0]/2,gtDepth=t.gtSize[1]/2,gtML=cutDims[0]*.39;
  const gt=ellipsoid(add(h.gt,mul(s,gtH)),n,s,p,gtML,gtH,gtDepth);
  const ltCenterLine=shaftCenterAt(h,span,h.lt[1]),ltOut=unit(sub(h.lt,ltCenterLine));
  const ltRad=t.ltSize[1]*.39,ltLong=t.ltSize[0]/2,ltTan=t.ltSize[1]/2;
  const ltSide=unit(cross(s,ltOut)),ltUp=unit(cross(ltOut,ltSide));
  const lt=ellipsoid(sub(h.lt,mul(ltOut,ltRad)),ltOut,ltUp,ltSide,ltRad,ltLong,ltTan);
  const fossaOut=unit(add(mul(n,-1),mul(p,.8))),fossaR=5;
  const fossaCenter=add(h.fossa,mul(fossaOut,fossaR));
  const shaftStart=h.neckBase[1]-3;
  return (x,y,z)=>{
    const shaft=shaftCenterAt(h,span,y);
    const u=clip((cutY-y)/Math.max(1,cutY-shaftStart),0,1),w=1+.25*u;
    const d0=(Math.hypot((x-shaft[0])/(cutDims[0]*w/2),(z-shaft[2])/(cutDims[1]*w/2))-1)*Math.min(cutDims[0],cutDims[1])*w/2;
    const shaftField=Math.max(d0,shaftStart-y);
    const len=Math.hypot(x,y,z);
    let f=len-R;
    if(len>1e-8){
      const q:Vec3=[x/len,y/len,z/len];
      if(dot(q,h.foveaDirection)>0){
        const u=dot(q,h.foveaAxes[0])*R/(t.foveaSI/2),v=dot(q,h.foveaAxes[1])*R/(t.foveaAP/2);
        // Smooth oval depression, exact central depth, no through opening.
        f+=t.foveaDepth*Math.max(0,1-u*u-v*v)**2;
      }
    }
    f=smoothMin(f,neckField(x,y,z),.75);
    f=smoothMin(f,gt(x,y,z),1.4);
    f=smoothMin(f,lt(x,y,z),1.4);
    f=smoothMin(f,shaftField,1.6);
    f=Math.max(f,-(Math.hypot(x-fossaCenter[0],y-fossaCenter[1],z-fossaCenter[2])-fossaR));
    // Distal seam ends in exact ellipse; suppress any residual lobe
    // inflation only in last 3mm, not the bony dimensions elsewhere.
    if(y>cutY-3){const k=clip((y-(cutY-3))/3,0,1);f=mix(f,d0,k);}
    return f;
  };
}

type Patch={positions:Float32Array;indices:Uint32Array;boundary:number[]};
const CORNERS:Vec3[]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
// Kuhn decomposition consistent across grid cells, six tetrahedra.
const TETS=[[0,1,2,6],[0,1,5,6],[0,4,5,6],[0,4,7,6],[0,3,7,6],[0,3,2,6]];
/** Open implicit proximal surface. A single distal boundary loop is
 * stitched into the measured shaft; no cap/overlaid disconnected mesh.
 * Vertices are deduplicated by exact grid-edge identity. */
const patchCache=new Map<string,Patch>();
export function proximalFemurPatch(h:HipLandmarks,span:number,cutY:number,cutDims:[number,number],step=1.75):Patch {
  // Local shape is independent of the world rest pose or left/right side.
  // Reuse only exact input signatures; bounded cache keeps the engine compact.
  const key=JSON.stringify([h.targets,span,cutY,cutDims,step]);
  const cached=patchCache.get(key);if(cached){patchCache.delete(key);patchCache.set(key,cached);return cached;}
  const result=buildProximalPatch(h,span,cutY,cutDims,step);
  patchCache.set(key,result);if(patchCache.size>6)patchCache.delete(patchCache.keys().next().value!);
  return result;
}
function buildProximalPatch(h:HipLandmarks,span:number,cutY:number,cutDims:[number,number],step:number):Patch {
  const field=proximalFemurField(h,span,cutY,cutDims),R=h.targets.headDiameter/2;
  const minX=Math.floor((-R-3)/step)*step,maxX=Math.ceil((h.gt[0]+h.targets.gtSize[1]/2+5)/step)*step;
  const minZ=Math.floor((Math.min(h.gt[2],h.lt[2],0)-h.targets.gtSize[1]/2-8)/step)*step;
  const maxZ=Math.ceil((R+8)/step)*step;
  const ny=Math.ceil((cutY+R+4)/step)+1,minY=cutY-(ny-1)*step;
  const nx=Math.round((maxX-minX)/step)+1,nz=Math.round((maxZ-minZ)/step)+1,sy=nz,sx=ny*nz,N=nx*ny*nz;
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
  if(boundaryEdges.length<8||next.size!==boundaryEdges.length)throw new Error('Proximal femur invalid seam');
  const start=boundaryEdges[0].a,boundary=[start];let at=next.get(start)!;
  while(at!==start&&boundary.length<=boundaryEdges.length){boundary.push(at);at=next.get(at)!;}
  if(boundary.length!==boundaryEdges.length||at!==start)throw new Error('Proximal femur multiple boundary loops');
  // Project seam vertices on exact analytic shaft section. Preserve the
  // implicit region's topology. Interior mesh is never globally rescaled.
  const center=shaftCenterAt(h,span,cutY);
  for(const v of boundary){
    const a=Math.atan2((pts[3*v+2]-center[2])/cutDims[1],(pts[3*v]-center[0])/cutDims[0]);
    pts[3*v]=center[0]+cutDims[0]/2*Math.cos(a);pts[3*v+1]=cutY;pts[3*v+2]=center[2]+cutDims[1]/2*Math.sin(a);
  }
  // Exact physical head extent: project an actual nearest cortical vertex
  // to the analytic sphere pole, after verifying local sampling error.
  const pole:Vec3=[0,-R,0];let closest=-1,err=Infinity;
  for(let v=0;v<n;v++){const e=norm(sub(point(v),pole));if(e<err){err=e;closest=v;}}
  if(err>step*1.5)throw new Error('Femoral head pole missing');
  pts.splice(closest*3,3,...pole);
  return {positions:new Float32Array(pts),indices:new Uint32Array(tri),boundary};
}
