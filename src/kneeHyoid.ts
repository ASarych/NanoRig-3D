// Source-dimensioned anatomy with procedural surface priors. See KNEE_HYOID.md.
import type {SexProfile,Vec3} from './anatomy.ts';
import {boneFrame,cross,difference,dot,longBoneMesh,move,vectorUnit,type LongBoneSpec} from './postcranial.ts';
import type {VertebraSpec} from './spine.ts';

export interface PatellaSpec {
  id:string; side:1|-1; width:number;height:number;thickness:number;
  articularLength:number; ridgeFromMedial:number; lateralOffset:number;
  bpi:number; gap:number; center:Vec3; lateral:Vec3; superior:Vec3; anterior:Vec3;
  inferiorArticular:Vec3; tibialPlateau:Vec3;
}
type Mesh={positions:Float32Array;indices:Uint32Array};
const scale=(a:Vec3,s:number):Vec3=>a.map(v=>v*s) as Vec3;
const at=(m:Mesh,i:number):Vec3=>Array.from(m.positions.slice(i*3,i*3+3)) as Vec3;
function outward(p:number[],idx:number[]):Mesh {
  let v=0;
  for(let i=0;i<idx.length;i+=3){
    const a=p.slice(idx[i]*3,idx[i]*3+3) as Vec3,b=p.slice(idx[i+1]*3,idx[i+1]*3+3) as Vec3,c=p.slice(idx[i+2]*3,idx[i+2]*3+3) as Vec3;
    v+=dot(a,cross(b,c));
  }
  if(v<0)for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  return {positions:new Float32Array(p),indices:new Uint32Array(idx)};
}

/** Patellar width/height/thickness sex cohort means (409 knees), conditioned
 * by FEB ratio as a transparent cross-cohort size prior; no paired fit. */
export function buildPatella(sex:SexProfile,side:1|-1,femur:LongBoneSpec,tibia:LongBoneSpec,refFEB:number):PatellaSpec {
  const male=sex==='male',FEB=femur.distalDiameters[0],ratio=FEB/refFEB;
  const width=(male?47.68:41.44)*ratio,height=(male?47:41.21)*ratio,thickness=(male?23.25:20.41)*ratio;
  const articularLength=height*32.9/44.6; // MRI 172 knees; whole length != facet
  const ridgeFromMedial=width*.43, lateralOffset=FEB*.08, bpi=.80,gap=3.53;
  const ff=boneFrame(femur),tf=boneFrame(tibia),lateral=scale(ff.ml,side),superior=scale(ff.axis,-1),anterior=ff.ap;
  const femurSurface=longBoneMesh(femur,20,false);
  let front=-Infinity;
  for(let i=0;i<femurSurface.positions.length/3;i++){
    const d=difference(at(femurSurface,i),femur.distal);
    if(dot(d,ff.axis)>-femur.knee!.condyleHeight*1.2)front=Math.max(front,dot(d,anterior));
  }
  // Use the actual tibial proximal surface, not the virtual knee pivot.
  const tibialPlateau=move(tibia.proximal,tf.axis,-tibia.proximalOffset+(tibia.tibialPlateau?.referenceY??0));
  let center=move(move(femur.distal,lateral,lateralOffset),anterior,front+gap+thickness/2);
  // Inferior facet landmark is distinct from the lower non-articular apex.
  const inferiorY=height/2-articularLength,artR=-2*inferiorY/height;
  // A real posterior crest vertex, not a floating joint point.
  const inferiorX=(ridgeFromMedial-width/2)*(1-artR),inferiorZ=-thickness/2*Math.sqrt(1-artR*artR);
  const infer=(p:Vec3)=>move(move(move(p,lateral,inferiorX),superior,inferiorY),anterior,inferiorZ);
  const inferior0=infer(center);
  const target=bpi*articularLength,up=scale(tf.axis,-1);
  center=move(center,superior,(target-dot(difference(inferior0,tibialPlateau),up))/dot(superior,up));
  const inferiorArticular=infer(center);
  return {id:(side===1?'left':'right')+'.patella',side,width,height,thickness,articularLength,ridgeFromMedial,lateralOffset,bpi,gap,center,lateral,superior,anterior,inferiorArticular,tibialPlateau};
}

/** Rounded triangular patella with a convex anterior cortex and distinct
 * asymmetric posterior facet ridge. The outline and local curvature are priors. */
export function patellaMesh(s:PatellaSpec):Mesh {
  const n=48,positions:number[]=[],indices:number[]=[];
  const artR=2*s.articularLength/s.height-1;
  const radii=[...Array.from({length:11},(_,i)=>(11-i)/12),artR].sort((a,b)=>b-a);
  const rings=radii.length+1;
  const w=s.width,h=s.height,t=s.thickness;
  // Parameterize actual articular ridge at 43% across from medial edge.
  const ridgeX=s.ridgeFromMedial-w/2;
  const contour=(theta:number)=>{
    const y=Math.sin(theta),x=Math.cos(theta)*(y<0?1+.48*y:1);
    return [w*x/2,h*y/2] as [number,number];
  };
  const write=(x:number,y:number,z:number)=>positions.push(...move(move(move(s.center,s.lateral,x),s.superior,y),s.anterior,z));
  for(let j=0;j<n;j++){
    const [x,y]=contour(2*Math.PI*j/n);write(x,y,0);
  }
  for(const sign of [1,-1]){
    const first=positions.length/3;
    for(let a=1;a<rings;a++){
      const r=radii[a-1];
      for(let j=0;j<n;j++){
        const [x0,y0]=contour(2*Math.PI*j/n);
        const pivot=sign<0?ridgeX:0,x=x0*r+(1-r)*pivot,y=y0*r;
        // Both surfaces approach the shared rim. The posterior median crest
        // falls sharply into unequal-width facets; anterior convexity is softer.
        const crest=ridgeX*(1-Math.abs(2*y/h));
        const facet=Math.max(0,Math.min(1,(y-(h/2-s.articularLength))/2+.5));
        const relief=Math.max(.30,1-.5*Math.abs(x-crest)/(x<crest?s.ridgeFromMedial:w-s.ridgeFromMedial));
        const shape=sign>0?Math.sqrt(1-r*r):Math.sqrt(1-r*r)*(1-facet*(1-relief));
        write(x,y,sign*t/2*shape);
      }
    }
    const pole=positions.length/3;write(sign<0?ridgeX:0,0,sign*t/2);
    for(let j=0;j<n;j++){
      const k=(j+1)%n;
      for(let a=0;a<rings-1;a++){
        const outer=a===0?0:first+(a-1)*n,inner=first+a*n;
        const tris=[outer+j,outer+k,inner+j,outer+k,inner+k,inner+j];
        if(sign<0)for(let k=0;k<tris.length;k+=3)[tris[k+1],tris[k+2]]=[tris[k+2],tris[k+1]];
        indices.push(...tris);
      }
      const q=first+(rings-2)*n;
      if(sign<0)indices.push(q+j,pole,q+k);else indices.push(q+j,q+k,pole);
    }
  }
  return outward(positions,indices);
}

export interface HyoidSpec {
  id:'hyoid'; center:Vec3; vertebralLevel:'C3';
  apLength:number;bodyWidth:number;bodyHeight:number;bodyDepth:number;lesserSpan:number;
  greaterLength:number;greaterHeight:number;tipSpan:number;hornAngle:number;vertebralGap:number;
  hornRootWidth:number;hornRootHeight:number;hornTipWidth:number;hornTipHeight:number;
  vertebralAnterior:number;bodyFront:number;tipCenterZ:number;rootHalf:number;rootZ:number;
}
/** CT hyoid sex cohort measurements from Dursun et al. (216 neck CTs).
 * The floating bone references the anterior C3 body without fake articulation. */
export function buildHyoid(sex:SexProfile,c3:VertebraSpec):HyoidSpec {
  const male=sex==='male',apLength=male?39.01:34.08,bodyWidth=male?25.08:20.73,bodyHeight=male?10.18:9.70,
    bodyDepth=male?6.99:5.80,lesserSpan=male?26.33:22.35, // Egyptian 360 CTs (300 source + 60 validation), different cohort
    greaterLength=male?(29.64+29.34)/2:(26.90+26.52)/2,
    greaterHeight=male?(8.68+8.55)/2:(7.38+7.51)/2,
    tipSpan=male?42.45:37.52,hornAngle=male?36.42:38.27,vertebralGap=male?4.78:4.34;
  // Keven 51 young adults: lower/upper horn end widths and lengths, used
  // as local section proxies; no CT transverse station coordinates.
  const hornRootWidth=male?4.93:3.53,hornRootHeight=male?7.51:5.45,hornTipWidth=2.78,hornTipHeight=male?3.03:2.94;
  const vertebralAnterior=c3.center[2]+(c3.dimensions.EPDu+c3.dimensions.EPDl)/4;
  // Source geometry: superior-view horn length/angle, endpoint midpoint span.
  const a=hornAngle*Math.PI/360,rootHalf=tipSpan/2-greaterLength*Math.sin(a);
  const tipCenterZ=vertebralAnterior+vertebralGap,rootZ=tipCenterZ+greaterLength*Math.cos(a);
  return {id:'hyoid',center:[c3.center[0],c3.center[1],tipCenterZ+apLength-bodyDepth/2],vertebralLevel:'C3',apLength,bodyWidth,bodyHeight,bodyDepth,lesserSpan,greaterLength,greaterHeight,tipSpan,hornAngle,vertebralGap,hornRootWidth,hornRootHeight,hornTipWidth,hornTipHeight,vertebralAnterior,bodyFront:tipCenterZ+apLength,tipCenterZ,rootHalf,rootZ};
}

/** One U-shaped manifold bone, with tapered bilateral greater horns and
 * paired superior lesser-horn prominences. Cross-section AP dimensions and
 * lesser horn size are explicit shape priors; endpoints are measured. */
export function hyoidMesh(s:HyoidSpec):Mesh {
  const n=24,vertices:number[]=[],indices:number[]=[];
  // Generate the centerline from the right tip through the body to left tip.
  // Body front is an observed AP distance; body thickness is a shape prior.
  const front=s.bodyFront-s.bodyDepth/2;
  const path:{p:Vec3;rx:number;ry:number;lesser:number}[]=[];
  const half=[...Array.from({length:7},(_,i)=>i*.4/6),...Array.from({length:12},(_,i)=>.4+.6*(i+1)/12)];
  const positions=[...half.slice(1).reverse().map(v=>-v),...half];
  for(const u of positions){
    const side=u<0?-1:1,a=Math.abs(u);
    let x:number,z:number,y=0,rx:number,ry:number,lesser=0;
    if(a<=.40){
      const f=a/.40;x=side*s.rootHalf*f;
      z=front+(s.rootZ-front)*f*f;
      rx=s.bodyDepth/2+(s.hornRootWidth-s.bodyDepth)/2*f;
      // The body height is largest centrally; right/left greater horns flare posteriorly.
      ry=s.bodyHeight/2+(s.hornRootHeight-s.bodyHeight)/2*f;
      lesser=2.0*Math.exp(-(((f-.98)/.14)**2));
    }else{
      const f=(a-.40)/.60;
      x=side*(s.rootHalf+(s.tipSpan/2-s.rootHalf)*f);
      z=s.rootZ+(s.tipCenterZ-s.rootZ)*f;
      // Measured terminal sections and a curved narrower shaft. Mid-horn
      // shape, curvature and lesser-horn height are construction priors.
      y=s.greaterHeight*(-.17*Math.sin(Math.PI*f)+.22*f*f);
      const g=(1-.33*Math.sin(Math.PI*f));
      rx=(s.hornRootWidth*(1-f)+s.hornTipWidth*f)*g/2;
      ry=(s.hornRootHeight*(1-f)+s.hornTipHeight*f)*g/2;
      lesser=2.0*Math.exp(-((f/.12)**2));
    }
    path.push({p:[s.center[0]+x,s.center[1]+y,z],rx,ry,lesser});
  }
  // Exact caps at measured horn end center points; taper end rings to caps.
  vertices.push(...path[0].p);
  for(let k=1;k<path.length-1;k++){
    const v=path[k],a=path[k-1].p,b=path[k+1].p;
    const tangent=vectorUnit(difference(b,a)),horizontal=vectorUnit(cross([0,1,0],tangent)),vertical=vectorUnit(cross(tangent,horizontal));
    for(let j=0;j<n;j++){
      const theta=2*Math.PI*j/n,low=Math.sin(theta),projection=Math.max(0,low)**8*v.lesser;
      const p=move(move(v.p,horizontal,v.rx*Math.cos(theta)),vertical,v.ry*low+projection);
      if(Math.abs(positions[k])===.4&&low>0){
        // Lesser horn apex ML separation anchors from the independent CT cohort.
        const side=p[0]>0?1:-1;
        p[0]+=Math.max(0,low)**8*(side*s.lesserSpan/2-p[0]);
      }
      vertices.push(...p);
    }
  }
  const end=vertices.length/3;vertices.push(...path[path.length-1].p);
  for(let j=0;j<n;j++){
    const k=(j+1)%n;indices.push(0,1+k,1+j);
    for(let a=0;a<path.length-3;a++){
      const i=1+a*n;indices.push(i+j,i+k,i+j+n,i+k,i+k+n,i+j+n);
    }
    const i=1+(path.length-3)*n;indices.push(i+j,i+k,end);
  }
  return outward(vertices,indices);
}
