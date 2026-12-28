import type { AnatomyRig,AnatomyVolume,GridSpec,SexProfile,TissueLayer,Vec3 } from './anatomy.ts';
import { bodyHeight,type VertebraSpec } from './spine.ts';

type Field=(x:number,y:number,z:number)=>number;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const blend=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const ellipse=(x:number,z:number,rx:number,rz:number)=>(Math.hypot(x/rx,z/rz)-1)*Math.min(rx,rz);
const ellipsoid=(x:number,y:number,z:number,rx:number,ry:number,rz:number)=>(Math.hypot(x/rx,y/ry,z/rz)-1)*Math.min(rx,ry,rz);
const union=(a:number,b:number,k=.65)=>{const t=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-k*t*t/4;};

export function atlasTargets(sex:SexProfile){
  // Gebauer et al. (41 donors), outer dimensions and lateral masses, mm.
  const geom=sex==='male'?{width:82.8,depth:49.6,posteriorArchWidth:9.8,posteriorArchHeight:4.6,massLength:18.3,massWidth:15.2,massHeight:11.8}:
    {width:74.2,depth:44.8,posteriorArchWidth:8.9,posteriorArchHeight:4.1,massLength:17.6,massWidth:13.9,massHeight:11.3};
  // Kelly et al. (541 complete rings), measured calipers, not magnified radiographs.
  const canalML=sex==='male'?29:27.4,canalAP=sex==='male'?31.8:29.8;
  // Ventral CT 6.43 mm to dens anterior surface minus ADI 1.3 mm.
  const frontArchWall=6.43-1.3;
  // Posterior wall at midline follows remaining reported AP envelope.
  const backArchWall=geom.depth-canalAP-frontArchWall;
  // Şengül C1 bilateral inner/outer distance; Thai foramen AP mean (107).
  return {...geom,canalML,canalAP,frontArchWall,backArchWall,frontArchHeight:13.89,
    transverseCenter:(48.6+59.5)/4,transverseML:(59.5-48.6)/2,transverseAP:(6.91+7.03)/2};
}
export function axisTargets(sex:SexProfile,c3:VertebraSpec){
  return {
    // Şengül group geometry, Kelly sex-specific canal and AP dens diameter.
    bodyHeight:22.1,bodyUpperWidth:15.79,bodyDepth:14.93,
    // Independent direct inferior-face measurements (Singla et al. 2015).
    // The adjacent C3 endplate does not magically acquire identical dimensions.
    bodyLowerWidth:17.7,bodyLowerDepth:15.42,
    adjacentC3Width:c3.dimensions.EPWu,adjacentC3Depth:c3.dimensions.EPDu,
    canalAP:sex==='male'?19.5:18.1,canalML:sex==='male'?23.5:22.7,
    densHeight:14.5,densWidth:11.02,densDepth:sex==='male'?11.7:10.4,densTilt:9.7,
    transverseSpan:54.6,transverseML:(6.45+6.25)/2,transverseAP:(5.8+5.68)/2,
    facetOutside:21.5,facetAP:17.5,facetML:14,facetLowerAP:11.6,facetLowerML:9.5,pedicleWidth:9.5
  };
}
export interface AtlasSpec {id:'C1';center:Vec3;dimensions:ReturnType<typeof atlasTargets>}
export interface AxisSpec {id:'C2';center:Vec3;dimensions:ReturnType<typeof axisTargets>;facetZ:number;densTip:Vec3}
export interface SkullBaseSpec {
  fmLength:number;fmWidth:number;fmCenterZ:number;
  condyleLength:number;condyleWidth:number;condyleHeight:number;
  condyleCenterX:number;condyleCenterY:number;condyleCenterZ:number;condyleAngle:number;
}
export interface CraniovertebralSpec {
  atlas:AtlasSpec;axis:AxisSpec;headOrigin:Vec3;skullBase:SkullBaseSpec;
  adI:number;bdi:number;aoI:number;aaI:number;
}
export function buildCraniovertebral(sex:SexProfile,c3:VertebraSpec,basion:Vec3):CraniovertebralSpec{
  const a=atlasTargets(sex),b=axisTargets(sex,c3);
  const adI=1.3,bdi=5.7,aoI=.6,aaI=.6; // Rojas 2007, 200 CT; 2010 76 CT.
  const h=b.bodyHeight/2;
  const center2:Vec3=[c3.center[0],c3.center[1]+bodyHeight(c3.dimensions)/2+4.94+h,c3.center[2]];
  const tan=Math.tan(b.densTilt*Math.PI/180);
  // Dens AP centerline tilts posteriorly. The atlas ring embraces the dens;
  // measured anterior interval is not an inter-vertebral translation guess.
  const densTip:Vec3=[center2[0],center2[1]+h+b.densHeight,center2[2]-tan*b.densHeight];
  const y1=center2[1]+h+aaI+a.massHeight/2;
  const densFront=center2[2]-tan*(y1-center2[1]-h)+b.densDepth/2;
  const center1:Vec3=[center2[0],y1,densFront+adI-a.canalAP/2];
  const axis:AxisSpec={id:'C2',center:center2,dimensions:b,facetZ:center1[2]-center2[2],densTip};
  const atlas:AtlasSpec={id:'C1',center:center1,dimensions:a};
  // Basion--dens is an observed length; vertical rest direction is a pose prior.
  const headOrigin:Vec3=[densTip[0]-basion[0],densTip[1]+bdi-basion[1],densTip[2]-basion[2]];
  // Jordanian primary CT (500 adults), FM and bilateral condylar calipers.
  // Height from 71-skull anatomical class, angle from 304 condyles.
  const male=sex==='male',fmLength=male?36.1:35.4,fmWidth=male?30.7:29.3;
  const condyleLength=male?23.6:21.2,condyleWidth=male?12:11.6,condyleHeight=9;
  const condyleAngle=34.35*Math.PI/180;
  const maxBicondylar=male?52.1:47.5;
  const xHalf=Math.hypot(condyleLength/2*Math.sin(condyleAngle),condyleWidth/2*Math.cos(condyleAngle));
  const condyleCenterX=maxBicondylar/2-xHalf;
  const condyleBottom=center1[1]+a.massHeight/2+aoI;
  const skullBase:SkullBaseSpec={fmLength,fmWidth,fmCenterZ:basion[2]-fmLength/2,
    condyleLength,condyleWidth,condyleHeight,condyleCenterX,condyleCenterY:condyleBottom-headOrigin[1]+condyleHeight/2,
    condyleCenterZ:basion[2]-condyleLength*Math.cos(condyleAngle)/2,condyleAngle};
  return {atlas,axis,headOrigin,skullBase,adI,bdi,aoI,aaI};
}

/** True separate ring with central and two transverse foramina; no vertebral body. */
export function atlasField(d:ReturnType<typeof atlasTargets>):Field{
  const front=d.canalAP/2+d.frontArchWall,back=-d.canalAP/2-d.backArchWall;
  const oc=(front+back)/2,or=(front-back)/2,inner=d.canalML/2;
  const massX=inner+d.massWidth/2,ox=massX+d.massWidth/2;
  const tip=d.width/2;
  const tf=d.transverseCenter;
  return (x,y,z)=>{
    const ax=Math.abs(x),a=blend((z+d.canalAP*.1)/(d.canalAP*.6));
    const ringHeight=d.posteriorArchHeight+(d.frontArchHeight-d.posteriorArchHeight)*a;
    const ringCenterY=(ringHeight-d.posteriorArchHeight)*.20;
    let bone=Math.max(ellipse(x,z-oc,ox,or),Math.abs(y-ringCenterY)-ringHeight/2);
    bone=union(bone,ellipsoid(ax-massX,y,z,d.massWidth/2,d.massHeight/2,d.massLength/2));
    // Bilateral transverse processes are solid ring supports, not detached spheres.
    const px=(massX+tip)/2,pr=(tip-massX)/2;
    bone=union(bone,ellipsoid(ax-px,y,z,pr,Math.max(3,d.posteriorArchHeight/2+1),d.transverseAP/2+3));
    // Exact geometric fields for three independent axial apertures.
    const lumen=ellipse(x,z,inner,d.canalAP/2);
    const transverse=ellipse(ax-tf,z,d.transverseML/2,d.transverseAP/2);
    return Math.max(bone,-lumen,-transverse);
  };
}
function densRadius(t:number){return t<=.72?1:Math.sqrt(Math.max(0,1-((t-.72)/.28)**2));}
export function axisField(spec:AxisSpec):Field{
  const d=spec.dimensions,h=d.bodyHeight/2,canalZ=-d.bodyDepth/2-d.canalAP/2;
  const canalML=d.canalML/2,canalAP=d.canalAP/2;
  const facetX=d.facetOutside-d.facetML/2,tfX=d.transverseSpan/2-d.transverseML/2-2.5;
  const tfZ=spec.facetZ;
  const tilt=Math.tan(d.densTilt*Math.PI/180);
  return (x,y,z)=>{
    const ax=Math.abs(x),r=blend((y+h)/(2*h));
    const bw=(d.bodyLowerWidth+(d.bodyUpperWidth-d.bodyLowerWidth)*r)/2;
    const bd=(d.bodyLowerDepth+(d.bodyDepth-d.bodyLowerDepth)*r)/2;
    let b=Math.max(ellipse(x,z,bw,bd),Math.abs(y)-h);
    // Thick posterior ring/pedicle, separate facets and bifid spine.
    b=union(b,Math.max(ellipse(x,z-canalZ,canalML+d.pedicleWidth*.45,canalAP+4.8),Math.abs(y+2)-5.7));
    b=union(b,ellipsoid(ax-facetX,y-(h-4),z-spec.facetZ,d.facetML/2,4,d.facetAP/2));
    // Continuous pars region joining the lateral facets to the body and pedicle.
    b=union(b,ellipsoid(ax-(facetX-3.0),y-(h-8.0),z-spec.facetZ,9.0,7.2,d.facetAP/2),1.8);
    b=union(b,ellipsoid(ax-(canalML+3),y+(h-1),z-(canalZ-3),d.facetLowerML/2,4,d.facetLowerAP/2));
    // Distinct lateral loops. Vertical bore is a simplification of the real oblique axis.
    const tx=(facetX+d.transverseSpan/2)/2,tw=(d.transverseSpan/2-facetX)/2;
    b=union(b,ellipsoid(ax-tx,y-(h-9),z-tfZ,tw,5.8,d.transverseAP/2+4.5),1.7);
    b=union(b,ellipsoid(ax-3.5,y+5,z-(canalZ-canalAP-7.0),4.7,4.8,9.0),1.5);
    // Dens fused to axis body (not another mesh joint). End tip height exact.
    const t=(y-h)/d.densHeight;
    if(t>=-0.2&&t<=1.01){
      const q=clamp(t,0,1),f=Math.max(.025,densRadius(q)),z0=-tilt*d.densHeight*q;
      const den=Math.max(ellipse(x,z-z0,d.densWidth/2*f,d.densDepth/2*f),h-3-y,y-h-d.densHeight);
      b=union(b,den,.4);
    }
    return Math.max(b,-ellipse(x,z-canalZ,canalML,canalAP),
      -ellipse(ax-tfX,z-tfZ,d.transverseML/2,d.transverseAP/2));
  };
}

export function sampleUpperCervical(rig:AnatomyRig,spec:AtlasSpec|AxisSpec,step=.95):{volume:AnatomyVolume;evaluate:Field}{
  const atlas=spec.id==='C1',evaluate=atlas?atlasField(spec.dimensions):axisField(spec);
  const x=atlas?spec.dimensions.width/2+5:spec.dimensions.transverseSpan/2+5;
  const lowY=atlas?-12:-22,highY=atlas?16:spec.dimensions.bodyHeight/2+spec.dimensions.densHeight+5;
  const lowZ=atlas?-spec.dimensions.depth/2-12:-58,highZ=atlas?spec.dimensions.depth/2+6:26;
  const grid:GridSpec={minX:Math.floor(-x/step)*step,maxX:Math.ceil(x/step)*step,
    minY:Math.floor(lowY/step)*step,maxY:Math.ceil(highY/step)*step,
    minZ:Math.floor(lowZ/step)*step,maxZ:Math.ceil(highZ/step)*step,step};
  const nx=Math.round((grid.maxX-grid.minX)/step)+1,ny=Math.round((grid.maxY-grid.minY)/step)+1,nz=Math.round((grid.maxZ-grid.minZ)/step)+1;
  const field=new Float32Array(nx*ny*nz);let n=0;
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++)
    field[n++]=evaluate(grid.minX+i*step,grid.minY+j*step,grid.minZ+k*step);
  return {volume:{rig,grid,nx,ny,nz,fields:{bone:field} as Record<TissueLayer,Float32Array>},evaluate};
}

/** Shape of FM in its measured AP/ML basal plane, width peaks posteriorly.
 * Axial profile is a missing anatomical degree of freedom, not a regression. */
export function foramenMagnumField(x:number,y:number,z:number,d:SkullBaseSpec,basionY:number){
  const t=(z-(d.fmCenterZ-d.fmLength/2))/d.fmLength;
  const width=d.fmWidth/2*Math.sin(Math.PI*Math.pow(clamp(t,0,1),Math.log(.5)/Math.log(.4)));
  return Math.max(Math.abs(x)-width,-t*d.fmLength,(t-1)*d.fmLength,y-basionY-30);
}
export function condyleField(x:number,y:number,z:number,d:SkullBaseSpec){
  const dx=Math.abs(x)-d.condyleCenterX,dz=z-d.condyleCenterZ,c=Math.cos(d.condyleAngle),s=Math.sin(d.condyleAngle);
  // Long axes converge anterior-medially.
  const w=dx*c+dz*s,l=-dx*s+dz*c;
  return ellipsoid(w,y-d.condyleCenterY,l,d.condyleWidth/2,d.condyleHeight/2,d.condyleLength/2);
}
