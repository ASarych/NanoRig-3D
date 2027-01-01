// Caliper-conditioned long-bone dimensions. Joint center and cross-section shape are geometry priors.
import { BODY_PROFILES, BODY_FITS } from './postcranialFit.ts';
import { SHAFT_PROFILES, ULNA_SECTIONS, FIBULA_MIDSHAFT_DMAX } from './diaphysisFit.ts';
import type { SexProfile, Vec3 } from './anatomy.ts';
import {elbowTargets,elbowCenters,distalHumerusPatch,proximalUlnaPatch,type UlnaElbowSpec,type ElbowTargets} from './elbow.ts';
import {humeralHeadTargets,humeralShaftCenter,proximalHumerumPatch,type HumeralHeadTargets} from './humeralHead.ts';
import type {Patch} from './epiphysealPatch.ts';
import {tibialPlateauTargets,proximalTibialPatch,type TibialPlateauTargets} from './tibialPlateau.ts';
import {distalAnklePatch,type AnkleSpec} from './ankle.ts';
import {distalWristPatch,type WristSpec} from './wrist.ts';
import {hipTargets,hipLandmarks,shaftCenterAt,proximalFemurPatch,type HipTargets} from './hip.ts';

type BodyAxis = 'FBL'|'HML'|'BIB';
type BodyTarget = keyof typeof BODY_FITS;
export type PostcranialMeasurements = Record<BodyAxis|BodyTarget,number>;
type Controls = {femurLength:number; humerusLength:number; pelvicBreadth:number};
export type PrimaryLongBoneName='femur'|'tibia'|'humerus'|'radius';
export type LongBoneName=PrimaryLongBoneName|'ulna'|'fibula';
export type ShaftSection={fraction:number;diameters:[number,number];offsetMl?:number};
export interface LongBoneSpec {
  id: string;
  name: LongBoneName;
  proximal: Vec3;
  distal: Vec3;
  lengthMm: number;
  proximalOffset: number;
  distalOffset: number;
  // elliptical diameters along ML and AP axes
  proximalDiameters: [number,number];
  midshaftDiameters: [number,number];
  distalDiameters: [number,number];
  shaftProfile?:ShaftSection[];
  hip?:HipTargets;
  elbowHumerus?:ElbowTargets;
  humeralHead?:HumeralHeadTargets;
  elbowRadius?:ElbowTargets;
  elbowUlna?:UlnaElbowSpec;
  ankle?:AnkleSpec;
  tibialPlateau?:TibialPlateauTargets;
  wrist?:WristSpec;
  knee?:{condyleAP:number;condyleHeight:number;notchWidth:number;notchDepth:number;trochlearGrooveDepth:number;side?:1|-1};
}
type BoneDimensions=Omit<LongBoneSpec,'id'|'name'|'proximal'|'distal'>;

export function postcranialTargets(profile: SexProfile, q: Controls): PostcranialMeasurements {
  const [lo,mid,hi]=BODY_PROFILES[profile];
  const x=[q.femurLength,q.humerusLength,q.pelvicBreadth].map((v,i)=>{
    if(!Number.isFinite(v)||Math.abs(v)>1)throw new Error('Invalid postcranial control');
    return mid[i]+v*(v<0?mid[i]-lo[i]:hi[i]-mid[i]);
  });
  const k=profile==='male'?0:1;
  const result={FBL:x[0],HML:x[1],BIB:x[2]} as PostcranialMeasurements;
  for(const name of Object.keys(BODY_FITS) as BodyTarget[]){
    const [model,axis,xc,yc,slope]=BODY_FITS[name],center=xc[k];
    const y=String(model)==='axis'?yc[k]*x[axis]/center[axis]:yc[k]+slope.reduce<number>(
      (sum,w,i)=>sum+w*(x[i]-center[i]),0);
    if(!(y>0))throw new Error('Invalid measured bone target '+name);
    result[name]=y;
  }
  return result;
}

export function postcranialReference(profile: SexProfile) {
  return postcranialTargets(profile,{femurLength:0,humerusLength:0,pelvicBreadth:0});
}

/** Offsets turn extreme-to-extreme measurements into joint-center proxies.
 * Shaft radii used for missing articular AP dimensions are explicitly not observations. */
export function longBoneDimensions(m: PostcranialMeasurements,profile:SexProfile): Record<PrimaryLongBoneName,BoneDimensions> {
  const dims=(lengthMm:number,proximalOffset:number,distalOffset:number,
    proximalDiameters:[number,number],midshaftDiameters:[number,number],distalDiameters:[number,number])=>
    ({lengthMm,proximalOffset,distalOffset,proximalDiameters,midshaftDiameters,distalDiameters});
  const ref=postcranialReference(profile),k=m.FEB/ref.FEB, male=profile==='male';
  // CT sagittal condyle ellipses (90 subjects); scale transfer via measured FEB,
  // not an individual cross-study fitted regression. MRI SHIP 1043 notch data.
  const condyleAP=2*(male?32.38:28.82)*k,condyleHeight=2*(male?24.41:21.55)*k;
  const knee={condyleAP,condyleHeight,notchWidth:m.FEB*(male?.28:.29),notchDepth:(male?31.1:28)*k,
    trochlearGrooveDepth:(male?4.24:3.17)*k}; // explicitly unmeasured groove-depth shape prior
  const plateau=tibialPlateauTargets(profile,m.TPB,ref.TPB);
  const plateauAP=plateau.centralAP;
  const elbow=elbowTargets(profile,m.HEB,ref.HEB),hHead=humeralHeadTargets(profile,m.HHD);
  const result:Record<PrimaryLongBoneName,BoneDimensions>={
    femur:{...dims(m.FML,m.FHD/2,condyleHeight/2,[m.FHD,m.FHD],[m.FMLD,m.FAPD],[m.FEB,condyleAP]),knee,hip:hipTargets(profile,m.FML,m.FHD)},
    humerus:{...dims(m.HML,hHead.proximalOffset,elbow.distalOffset,[m.HHD,hHead.apDiameter],[m.HMLD,m.HAPD],[m.HEB,elbow.capDepth*2]),elbowHumerus:elbow,humeralHead:hHead},
    radius:{...dims(m.RML,elbow.radialHeight/2,m.RAPD/2,[elbow.radialMinor,elbow.radialMajor],[m.RMLD,m.RAPD],[m.RMLD,m.RAPD]),elbowRadius:elbow},
    tibia:{...dims(m.TML,m.TAPD/2+plateau.referenceY,m.TAPD/2,[m.TPB,plateauAP],[m.TMLD,m.TAPD],[m.TMLD,m.TAPD]),tibialPlateau:plateau},
  };
  for(const bone of ['femur','humerus','tibia'] as const){
    const d=result[bone];
    d.shaftProfile=SHAFT_PROFILES[bone][profile].map(([ml,ap],i): ShaftSection => ({
      fraction:(20+15*i)/100,diameters:[ml*d.midshaftDiameters[0],ap*d.midshaftDiameters[1]]
    }));
  }
  result.femur.hip!.proximalShaft=result.femur.shaftProfile![0].diameters;
  return result;
}

export const jointSpan=(d:BoneDimensions)=>d.lengthMm-d.proximalOffset-d.distalOffset;
export function vectorUnit(v:Vec3):Vec3 {
  const n=Math.hypot(...v);
  if(n<1e-9)throw new Error('Degenerate bone axis');
  return v.map(x=>x/n) as Vec3;
}
export const dot=(a:Vec3,b:Vec3)=>a.reduce((v,x,i)=>v+x*b[i],0);
export const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const move=(p:Vec3,d:Vec3,t:number)=>p.map((v,i)=>v+d[i]*t) as Vec3;
export const difference=(a:Vec3,b:Vec3)=>a.map((v,i)=>v-b[i]) as Vec3;

/** Named bone mesh: elliptical shafts and simplified articular caps, no pasted template.
 * t=0 and t=L are axial measurement extremes, t=L/2 has measured shaft diameters. */
export function boneFrame(b:LongBoneSpec){
  const axis=vectorUnit(difference(b.distal,b.proximal));
  const ref:Vec3=Math.abs(axis[0])<.9?[1,0,0]:[0,0,1];
  const ml=vectorUnit(difference(ref,move([0,0,0],axis,dot(ref,axis))));
  return {axis,ml,ap:vectorUnit(cross(axis,ml))};
}

export function longBoneMesh(b:LongBoneSpec,steps=20,proximalDetail=true) {
  if(steps<8||steps%4!==0)throw new Error('Shaft angular stations must divide four');
  const {axis,ml,ap}=boneFrame(b);
  const start=move(b.proximal,axis,-b.proximalOffset);
  const L=b.lengthMm;
  const hip=b.hip?hipLandmarks(b.hip,jointSpan(b)):undefined;
  const hipSide=b.id.startsWith('right.')?-1:1;
  if(Math.abs(Math.hypot(...difference(b.distal,b.proximal))-jointSpan(b))>1e-6)
    throw new Error('Joint span inconsistent with osteometric shaft length '+b.id);
  const rings=[
    {s:b.name==="tibia"?.001:b.proximalOffset,d:b.proximalDiameters},
    ...(b.shaftProfile??[{fraction:.5,diameters:b.midshaftDiameters}]).map(r=>({s:r.fraction*L,d:r.diameters,offset:r.offsetMl??0})),
    {s:L-b.distalOffset,d:b.distalDiameters},
  ];
  if(b.knee){
    const B=b.distalOffset,W=b.distalDiameters[0],A=b.distalDiameters[1];
    const shoulder=[.90,.55,.25].map(t=>({s:L-B-B*t,d:[W*(.67+.33*Math.sqrt(1-t*t)),A*Math.sqrt(1-t*t)] as [number,number]}));
    rings.splice(rings.length-1,0,...shoulder);
  }
  if(b.name==='tibia'){
    // Broad proximal neck beneath the flat plateau, before the first actual
    // diaphyseal station. Local shape ratios are explicit unmeasured priors.
    rings.splice(1,0,{s:b.proximalOffset*.75,d:b.proximalDiameters.map((d,i)=>d*(i===0?.94:.96)) as [number,number]},
      {s:b.proximalOffset*1.5,d:b.proximalDiameters.map((d,i)=>d*(i===0?.78:.87)) as [number,number]});
  }
  if(rings.some((ring,i)=>ring.s<=0||ring.s>=L||(i>0&&ring.s<=rings[i-1].s)))throw new Error('Invalid shaft stations '+b.id);
  // The radial articular dish is a genuine concavity, followed by an
  // independently measured cylindrical head and narrower neck.
  if(b.elbowRadius){
    const t=b.elbowRadius,head=t.radialHeight;
    rings.splice(0,1,...[.20,.40,.60,.80,1].map(r=>({s:t.radialDishDepth*(1-r*r),d:[t.radialDishMinor*r,t.radialDishMajor*r] as [number,number]})),
      {s:0,d:b.proximalDiameters.map(v=>v*.965) as [number,number]},
      {s:head*.08,d:b.proximalDiameters},{s:head*.22,d:b.proximalDiameters},{s:head*.76,d:b.proximalDiameters.map(v=>v*.98) as [number,number]},
      {s:head*.90,d:b.proximalDiameters.map(v=>v*.91) as [number,number]},
      {s:head,d:[t.radialNeck*1.08,t.radialNeck*1.08]},{s:head+t.radialNeckLength*.14,d:[t.radialNeck,t.radialNeck]},
      {s:head+t.radialNeckLength*.85,d:[t.radialNeck,t.radialNeck]});
  }
  const vertices:number[]=[...move(start,axis,b.elbowRadius?.radialDishDepth??0)],indices:number[]=[];
  // A posterior recess and anterior trochlear sulcus in the actual distal
  // epiphysis. The silhouette is a procedural section, not a clinical fit.
  let distalRim:[number,number][]|undefined;
  if(b.knee){
    const k=b.knee,W=b.distalDiameters[0],A=k.condyleAP/2;
    distalRim=Array.from({length:steps},(_,j)=>{
      const a=2*Math.PI*j/steps,x=W/2*Math.cos(a),z=Math.sin(a);
      return [x,Math.sign(z)*A*Math.abs(z)**.35] as [number,number];
    });
    // Preserve observed gross AP extent outside the groove/notch.
    for(const sign of [-1,1]){
      const base=Math.max(...distalRim.map(p=>sign*p[1]*(Math.abs(p[0])>k.notchWidth*.70?1:0)));
      for(const p of distalRim)if(sign*p[1]>0)p[1]=Math.min(A,Math.abs(p[1])*A/base)*sign;
    }
    for(const p of distalRim){
      if(p[1]<0)p[1]+=k.notchDepth*Math.max(0,1-(p[0]/(k.notchWidth*.70))**2);
      else{
        // Anterior groove position: small lateral shift, depth a shape prior.
        const groove=(k.side??1)*W*.035;
        p[1]-=k.trochlearGrooveDepth*Math.exp(-(((p[0]-groove)/(W*.13))**2))*Math.min(1,p[1]/A);
      }
    }
  }
  for(const ring of rings){
    let center=move(move(start,axis,ring.s),ml,'offset' in ring?Number(ring.offset):0);
    if(b.humeralHead&&ring.s>b.proximalOffset&&ring.s<L-b.distalOffset){
      const c=humeralShaftCenter(b.humeralHead,L,ring.s-b.proximalOffset);
      center=move(move(center,ml,c[0]*hipSide),ap,c[2]);
    }
    if(hip&&ring.s>b.proximalOffset&&ring.s<L-b.distalOffset){
      const c=shaftCenterAt(hip,jointSpan(b),ring.s-b.proximalOffset);
      center=move(move(center,ml,c[0]*hipSide),ap,c[2]);
    }
    for(let j=0;j<steps;j++){
      const a=2*Math.PI*j/steps;
      const shape=b.knee&&ring.s>L-b.distalOffset*2-1;
      const p=shape?[distalRim![j][0]*ring.d[0]/b.distalDiameters[0],distalRim![j][1]*ring.d[1]/b.distalDiameters[1]]:
        [Math.cos(a)*ring.d[0]/2,Math.sin(a)*ring.d[1]/2];
      vertices.push(...move(move(center,ml,p[0]),ap,p[1]));
    }
  }
  let capCenter=move(start,axis,L);
  if(b.knee&&distalRim){
    const W=b.distalDiameters[0],k=b.knee,A=k.condyleAP/2,B=k.condyleHeight/2;
    // Build two rounded weight-bearing lobes with an open posterior notch.
    const sections=Array.from({length:10},(_,i)=>(10-i)/11);
    const height=(x:number,z:number,r:number)=>{
      // Lateral mask depresses the central intercondylar strip, much more
      // posteriorly than at the anterior trochlear bridge.
      const lobes=Math.min(1,Math.abs(x)/(k.notchWidth*.65));
      const bridge=.38+.44*Math.max(0,z/A);
      return Math.sqrt(Math.max(0,1-r*r))*(bridge+(1-bridge)*lobes);
    };
    const normalization=Math.max(...sections.flatMap(r=>distalRim!.map(([x,z])=>height(x*r,z*r,r))));
    const center=move(start,axis,L-b.distalOffset);
    for(const r of sections){
      for(const [x,z] of distalRim){
        const u=x*r,v=z*r,axial=B*height(u,v,r)/normalization;
        vertices.push(...move(move(move(center,ml,u),ap,v),axis,axial));
      }
      rings.push({s:L-b.distalOffset,d:b.distalDiameters});
    }
    capCenter=move(center,axis,B*height(0,0,0)/normalization);
  }
  const end=vertices.length/3;vertices.push(...capCenter);
  for(let j=0;j<steps;j++){
    const k=(j+1)%steps;
    indices.push(0,1+k,1+j);
    for(let i=0;i<rings.length-1;i++){
      const a=1+i*steps+j,c=1+i*steps+k,b=a+steps,d=c+steps;
      indices.push(a,c,b,c,d,b);
    }
    const a=1+(rings.length-1)*steps+j,c=1+(rings.length-1)*steps+k;
    indices.push(a,c,end);
  }
  const midshaftVertex=1+steps*rings.findIndex(r=>Math.abs(r.s-L/2)<1e-6);
  const shaftVertices=(b.shaftProfile??[{fraction:.5}]).map(r=>1+steps*rings.findIndex(s=>Math.abs(s.s-r.fraction*L)<1e-6));
  const distalRimVertex=1+steps*(b.knee?rings.findIndex(r=>r.s===L-b.distalOffset):rings.length-1);
  const stitchProximal=(sourceVertices:number[],sourceIndices:number[],sourceDistalRim:number,patch:Patch,localCenter:Vec3,dims:[number,number],origin:Vec3)=>{
    const first=shaftVertices[0],pc=patch.positions.length/3,merged:number[]=[],tris:number[]=[];
    const angle=(v:number)=>{
      const x=(patch.positions[3*v]-localCenter[0])*hipSide/dims[0],z=(patch.positions[3*v+2]-localCenter[2])/dims[1];
      return (Math.atan2(z,x)+Math.PI*2)%(Math.PI*2);
    };
    for(let i=0;i<patch.positions.length;i+=3){
      const p=move(move(move(origin,ml,patch.positions[i]*hipSide),axis,patch.positions[i+1]),ap,patch.positions[i+2]);merged.push(...p);
    }
    for(let i=0;i<patch.indices.length;i+=3){
      const a=patch.indices[i],c=patch.indices[i+1],d=patch.indices[i+2];
      if(hipSide===1)tris.push(a,d,c);else tris.push(a,c,d);
    }
    merged.push(...sourceVertices.slice(first*3));
    for(let i=0;i<sourceIndices.length;i+=3)if(sourceIndices[i]>=first&&sourceIndices[i+1]>=first&&sourceIndices[i+2]>=first)
      tris.push(sourceIndices[i]-first+pc,sourceIndices[i+1]-first+pc,sourceIndices[i+2]-first+pc);
    const rim=[...patch.boundary].sort((a,b)=>angle(a)-angle(b)),nb=rim.length;
    let i=0,j=0;
    while(i<nb||j<steps){
      const nextB=i<nb?angle(rim[(i+1)%nb])+(i+1===nb?Math.PI*2:0):Infinity;
      const nextS=j<steps?2*Math.PI*(j+1)/steps:Infinity;
      const v=rim[i%nb],w=pc+j%steps;
      if(nextB<=nextS){tris.push(v,rim[(i+1)%nb],w);i++;}
      else{tris.push(v,pc+(j+1)%steps,w);j++;}
    }
    const adjust=(v:number)=>pc+v-first;
    return {positions:new Float32Array(merged),indices:new Uint32Array(tris),axis,ml,ap,start,midshaftVertex:adjust(midshaftVertex),
      shaftVertices:shaftVertices.map(adjust),distalRimVertex:adjust(sourceDistalRim)};
  };
  if((hip||(b.elbowUlna&&!b.wrist))&&proximalDetail){
    const cutY=(b.shaftProfile?.[0].fraction??.5)*L-(hip?b.proximalOffset:0)-1,dims=b.shaftProfile?.[0].diameters??b.midshaftDiameters;
    const patch=hip?proximalFemurPatch(hip,jointSpan(b),cutY,dims):proximalUlnaPatch(b.elbowUlna!,cutY,dims);
    const localCenter:Vec3=hip?shaftCenterAt(hip,jointSpan(b),cutY):[b.elbowUlna!.cutX,cutY,0];
    return stitchProximal(vertices,indices,distalRimVertex,patch,localCenter,dims,hip?b.proximal:start);
  }
  if(b.elbowHumerus||b.ankle||b.wrist){
    const last=shaftVertices.at(-1)!,pc=last+steps,section=b.shaftProfile?.at(-1)??{fraction:.5,diameters:b.midshaftDiameters,offsetMl:0},cutY=L-b.distalOffset-section.fraction*L-1,dims=section.diameters;
    // Distal surface patch is canonical lateral/proximal/anterior. Join
    // it to the 80% shaft ring; preserve all five measured stations.
    const side=b.id.startsWith('right.')?-1:1;
    const xCut=(section.offsetMl??0)*side;
    const footAxes=(v:Vec3):Vec3=>[v[0]*side,v[1],v[2]];
    const tf={offset:footAxes(difference(b.distal,b.ankle?.origin??b.distal)),
      axes:[footAxes(move([0,0,0],ml,side)),footAxes(move([0,0,0],axis,-1)),footAxes(ap)] as [Vec3,Vec3,Vec3]};
    const patch=b.elbowHumerus?distalHumerusPatch(b.elbowHumerus,cutY,dims):b.ankle?distalAnklePatch(b.ankle,b.name as 'tibia'|'fibula',tf,cutY,dims,xCut,b.distalOffset):distalWristPatch(b.wrist!,b.name as 'radius'|'ulna',cutY,dims,xCut);
    const merged=vertices.slice(0,pc*3),tris:number[]=[];
    for(let i=0;i<indices.length;i+=3)if(indices[i]<pc&&indices[i+1]<pc&&indices[i+2]<pc)tris.push(indices[i],indices[i+1],indices[i+2]);
    for(let i=0;i<patch.positions.length;i+=3){
      merged.push(...move(move(move(b.distal,ml,patch.positions[i]*side),axis,-patch.positions[i+1]),ap,patch.positions[i+2]));
    }
    for(let i=0;i<patch.indices.length;i+=3){
      const a=pc+patch.indices[i],c=pc+patch.indices[i+1],d=pc+patch.indices[i+2];
      if(side===1)tris.push(a,c,d);else tris.push(a,d,c);
    }
    const angle=(v:number)=>(Math.atan2(patch.positions[3*v+2]/dims[1],side*(patch.positions[3*v]-xCut)/dims[0])+2*Math.PI)%(2*Math.PI);
    const rim=[...patch.boundary].sort((a,b)=>angle(a)-angle(b)),n=rim.length;
    let i=0,j=0;
    while(i<n||j<steps){
      const nextB=i<n?angle(rim[(i+1)%n])+(i+1===n?2*Math.PI:0):Infinity,nextS=j<steps?2*Math.PI*(j+1)/steps:Infinity;
      const v=pc+rim[i%n],w=last+j%steps;
      if(nextB<=nextS){tris.push(v,w,pc+rim[(i+1)%n]);i++;}
      else{tris.push(v,w,last+(j+1)%steps);j++;}
    }
    if(b.elbowUlna&&proximalDetail){
      const cutY=.2*L-1,dims=b.shaftProfile![0].diameters;
      return stitchProximal(merged,tris,pc,proximalUlnaPatch(b.elbowUlna,cutY,dims),[b.elbowUlna.cutX,cutY,0],dims,start);
    }
    if(b.tibialPlateau&&proximalDetail){
      const cutY=.2*L-1,dims=b.shaftProfile![0].diameters;
      return stitchProximal(merged,tris,pc,proximalTibialPatch(b.tibialPlateau,cutY,dims),[0,cutY,0],dims,start);
    }
    if(b.humeralHead&&proximalDetail){
      const cutY=.2*L-b.proximalOffset-1,dims=b.shaftProfile![0].diameters,head=b.humeralHead;
      return stitchProximal(merged,tris,pc,proximalHumerumPatch(head,L,cutY,dims),humeralShaftCenter(head,L,cutY),dims,b.proximal);
    }
    return {positions:new Float32Array(merged),indices:new Uint32Array(tris),axis,ml,ap,start,midshaftVertex,shaftVertices,distalRimVertex:pc};
  }
    return {positions:new Float32Array(vertices),indices:new Uint32Array(indices),axis,ml,ap,start,midshaftVertex,shaftVertices,distalRimVertex};
}

/** Register actual radial proximal pole to the lateral capitellum.
 * Forearm mean joint centre remains distinct from the hinge centre. */
export function radialRegistration(humerus:LongBoneSpec,foreAxis:Vec3,radialOffset:number){
  const t=humerus.elbowHumerus!,f=boneFrame(humerus),side=humerus.id.startsWith('left.')?1:-1,c=elbowCenters(t).capitellum;
  const center=move(move(move(humerus.distal,f.ml,c[0]*side),f.axis,-c[1]),f.ap,c[2]);
  const support=Math.hypot(t.capWidth/2*dot(foreAxis,f.ml),t.capHeight/2*dot(foreAxis,f.axis),t.capDepth*dot(foreAxis,f.ap));
  const head=move(center,foreAxis,support+t.radialGap+radialOffset-t.radialDishDepth);
  return {center,head,support};
}
/** Convert canonical left hip landmarks into native rest coordinates. */
export function femurHipWorld(b:LongBoneSpec,p:Vec3):Vec3{
  const {axis,ml,ap}=boneFrame(b),side=b.id.startsWith('right.')?-1:1;
  return move(move(move(b.proximal,ml,p[0]*side),axis,p[1]),ap,p[2]);
}

/** Project actual condylar surface on distal tibial axis; the plateau begins
 * at a measured bony joint-space distance, rather than overlapping point caps. */
export function tibialRegistration(femur:LongBoneSpec,tibialAxis:Vec3,sex:SexProfile,tibiaProximalOffset:number,plateauReferenceY=0){
  const mesh=longBoneMesh(femur,20,false),origin=femur.distal;
  let far=-Infinity;
  for(let i=0;i<mesh.positions.length;i+=3){
    const p:[number,number,number]=[mesh.positions[i]-origin[0],mesh.positions[i+1]-origin[1],mesh.positions[i+2]-origin[2]];
    far=Math.max(far,dot(p,tibialAxis));
  }
  // 119 healthy radiographic subjects, sex-specific medial minimum JSW.
  const gap=sex==='male'?5.7:4.8;
  return {surfaceProjection:far,gap,offset:far+gap+tibiaProximalOffset-plateauReferenceY};
}

// Historical direct adult radius-to-ulna regression and CT-based fibula ratio.
// Numeric source and independent side-specific comparison: DIAPHYSIS.md.
export const ulnaLength=(radiusLength:number)=>23.7922+.981*radiusLength;
export const fibulaLength=(tibiaLength:number)=>393/400*tibiaLength;

function ulnaProfile(L:number,profile:SexProfile):ShaftSection[]{
  const k=profile==='male'?0:1;
  const predict=(key:keyof typeof ULNA_SECTIONS)=>{
    const [,xc,yc,w]=ULNA_SECTIONS[key];
    return yc[k]+w[0]*(L-xc[k][0]);
  };
  return ([20,35,50,65,80] as const).map(st=>({
    fraction:st/100,diameters:[predict(`ml${st}`),predict(`ap${st}`)]
  }));
}

// Outside the measured midshaft the fibula section dimensions are shape priors.
// The big axis of the midshaft ellipse is the observed maximum caliper diameter,
// not a measured anatomical ML axis; its orientation remains a prior.
const fibulaProfile=():ShaftSection[]=>[.2,.35,.5,.65,.8].map((fraction,i)=>{
  const d=FIBULA_MIDSHAFT_DMAX*[1.1,1.03,1,.96,1.06][i];
  return {fraction,diameters:[d*.8,d]};
});

function shaftML(b:LongBoneSpec,f:number){
  const sections=[{fraction:0,diameters:b.proximalDiameters},
    ...(b.shaftProfile??[{fraction:.5,diameters:b.midshaftDiameters}]),{fraction:1,diameters:b.distalDiameters}];
  const x=Math.max(0,Math.min(1,f));
  const j=sections.findIndex(s=>s.fraction>=x);
  if(j<=0)return sections[0].diameters[0];
  const a=sections[j-1],c=sections[j],t=(x-a.fraction)/(c.fraction-a.fraction);
  return a.diameters[0]*(1-t)+c.diameters[0]*t;
}

/** Paired bones share the existing rest forearm or calf, not a new joint chain.
 * Length targets are calibrated; the placement, epiphyseal shapes, resting
 * clearances and lack of radio-ulnar rotation are explicitly geometry priors. */
export function companionLongBones(bones:LongBoneSpec[],profile:SexProfile):LongBoneSpec[]{
  return bones.filter(b=>b.name==='radius'||b.name==='tibia').map(b=>{
    const isUlna=b.name==='radius',name=isUlna?'ulna':'fibula';
    const side=b.id.startsWith('left.')?1:-1, lateral=isUlna?-side:side;
    const L=isUlna?ulnaLength(b.lengthMm):fibulaLength(b.lengthMm);
    const shaftProfile=isUlna?ulnaProfile(L,profile):fibulaProfile();
    // Neither terminal section is claimed to be an osteometric measurement.
    const proximalDiameters=shaftProfile[0].diameters.map(v=>v*(isUlna?1.25:1.4)) as [number,number];
    const distalDiameters=(isUlna&&b.wrist?[b.wrist.t.ulnaML,b.wrist.t.ulnaAP]:!isUlna&&b.ankle?[b.ankle.t.fibML,b.ankle.t.fibAP]:shaftProfile[4].diameters.map(v=>v*(isUlna?1.1:1.35))) as [number,number];
    const {axis,ml,ap}=boneFrame(b);
    const primaryStart=move(b.proximal,axis,-b.proximalOffset);
    const x0=lateral*(b.proximalDiameters[0]/2+proximalDiameters[0]/2+2);
    const x1=lateral*(isUlna&&b.wrist?-b.wrist.t.volar[0]+distalDiameters[0]/2+.905+b.wrist.t.headX:(!isUlna&&b.ankle?b.ankle.t.talusWidth/2:b.distalDiameters[0]/2)+distalDiameters[0]/2+(isUlna?2:2.13));
    // Slight posterior offset is pose/registration, not an anatomical fit.
    const posterior=isUlna?-3:-5;
    const s1=b.lengthMm+(isUlna?(b.wrist?-b.distalOffset-b.wrist.t.volar[1]+b.wrist.t.uvReference+b.wrist.t.styloidLength:-1):b.ankle?b.ankle.t.lateralTip-b.ankle.t.medialTip:2);
    const s0=s1-Math.sqrt(L**2-(x1-x0)**2);
    const start=move(move(move(primaryStart,axis,s0),ml,x0),ap,posterior);
    const end=move(move(move(primaryStart,axis,s1),ml,x1),ap,posterior);
    const ownAxis=vectorUnit(difference(end,start));
    const proximalOffset=proximalDiameters[1]/2,distalOffset=isUlna&&b.wrist?b.wrist.t.ulnaOffset:(!isUlna&&b.ankle?b.ankle.t.fibHeight:distalDiameters[1])/2;
    const spec:LongBoneSpec={
      name,id:b.id.replace(b.name,name),lengthMm:L,proximalOffset,distalOffset,
      proximal:move(start,ownAxis,proximalOffset),distal:move(end,ownAxis,-distalOffset),
      proximalDiameters,distalDiameters,midshaftDiameters:shaftProfile[2].diameters,shaftProfile,
      ...(!isUlna&&b.ankle?{ankle:b.ankle}:{}),
    };
    // Shift shaft rings toward the adjacent bone rather than maintaining the
    // proximal (plateau-sized) separation over the full length. This is a
    // rest-placement construction, not CT-derived bowing or collision solving.
    const ownMl=boneFrame(spec).ml;
    for(const section of shaftProfile){
      const f=section.fraction;
      const p=(s0+f*(s1-s0))/b.lengthMm;
      const primaryWidth=shaftML(b,p);
      const target=lateral*(primaryWidth/2+section.diameters[0]/2+2);
      const current=x0+(x1-x0)*f;
      section.offsetMl=(target-current)/dot(ownMl,ml);
    }
    if(isUlna&&b.wrist){
      const uf=boneFrame(spec),radAxes:[Vec3,Vec3,Vec3]=[move([0,0,0],ml,side),move([0,0,0],axis,-1),ap],
        ulnaAxes:[Vec3,Vec3,Vec3]=[move([0,0,0],uf.ml,side),move([0,0,0],uf.axis,-1),uf.ap];
      spec.wrist={t:b.wrist.t,radiusCut:b.lengthMm/2-b.distalOffset-1,radiusDims:b.midshaftDiameters,
        radiusTransform:{offset:radAxes.map(a=>dot(difference(spec.distal,b.distal),a)) as Vec3,
          axes:ulnaAxes.map(a=>radAxes.map(c=>dot(a,c)) as Vec3) as [Vec3,Vec3,Vec3]}};
    }
    if(isUlna&&b.elbowRadius){
      const hum=bones.find(h=>h.id===b.id.replace('radius','humerus'))!,hf=boneFrame(hum),uf=boneFrame(spec),tf=elbowCenters(hum.elbowHumerus!);
      const sourceAxes:[Vec3,Vec3,Vec3]=[move([0,0,0],uf.ml,side),uf.axis,uf.ap];
      const humAxes:[Vec3,Vec3,Vec3]=[move([0,0,0],hf.ml,side),move([0,0,0],hf.axis,-1),hf.ap];
      const radAxes:[Vec3,Vec3,Vec3]=[move([0,0,0],ml,side),axis,ap];
      const transform=(origin:Vec3,axes:[Vec3,Vec3,Vec3])=>({
        offset:axes.map(a=>dot(difference(start,origin),a)) as Vec3,
        axes:sourceAxes.map(a=>axes.map(c=>dot(a,c)) as Vec3) as [Vec3,Vec3,Vec3]
      });
      const grooveWorld=move(move(hum.distal,hf.ml,tf.groove*side),hf.ap,hum.elbowHumerus!.anteriorOffset);
      const hCut=hum.lengthMm-hum.distalOffset-hum.shaftProfile!.at(-1)!.fraction*hum.lengthMm-1;
      spec.elbowUlna={t:hum.elbowHumerus!,length:L,hTransform:transform(hum.distal,humAxes),
        rTransform:transform(primaryStart,radAxes),groove:sourceAxes.map(a=>dot(difference(grooveWorld,start),a)) as Vec3,
        hCut,hDims:hum.shaftProfile!.at(-1)!.diameters,cutX:(shaftProfile[0].offsetMl??0)*side};
    }
    return spec;
  });
}
