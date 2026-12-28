// Caliper-conditioned long-bone dimensions. Joint center and cross-section shape are geometry priors.
import { BODY_PROFILES, BODY_FITS } from './postcranialFit.ts';
import { SHAFT_PROFILES, ULNA_SECTIONS, FIBULA_MIDSHAFT_DMAX } from './diaphysisFit.ts';
import type { SexProfile, Vec3 } from './anatomy.ts';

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
  const result:Record<PrimaryLongBoneName,BoneDimensions>={
    femur:dims(m.FML,m.FHD/2,m.FAPD/2,[m.FHD,m.FHD],[m.FMLD,m.FAPD],[m.FEB,m.FAPD]),
    humerus:dims(m.HML,m.HHD/2,m.HAPD/2,[m.HHD,m.HHD],[m.HMLD,m.HAPD],[m.HEB,m.HAPD]),
    radius:dims(m.RML,m.RAPD/2,m.RAPD/2,[m.RMLD,m.RAPD],[m.RMLD,m.RAPD],[m.RMLD,m.RAPD]),
    tibia:dims(m.TML,m.TAPD/2,m.TAPD/2,[m.TPB,m.TAPD],[m.TMLD,m.TAPD],[m.TMLD,m.TAPD]),
  };
  for(const bone of ['femur','humerus','tibia'] as const){
    const d=result[bone];
    d.shaftProfile=SHAFT_PROFILES[bone][profile].map(([ml,ap],i)=>({
      fraction:(20+15*i)/100,diameters:[ml*d.midshaftDiameters[0],ap*d.midshaftDiameters[1]]
    }));
  }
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

export function longBoneMesh(b:LongBoneSpec,steps=20) {
  if(steps<8||steps%4!==0)throw new Error('Shaft angular stations must divide four');
  const {axis,ml,ap}=boneFrame(b);
  const start=move(b.proximal,axis,-b.proximalOffset);
  const L=b.lengthMm;
  if(Math.abs(Math.hypot(...difference(b.distal,b.proximal))-jointSpan(b))>1e-6)
    throw new Error('Joint span inconsistent with osteometric shaft length '+b.id);
  const rings=[
    {s:b.proximalOffset,d:b.proximalDiameters},
    ...(b.shaftProfile??[{fraction:.5,diameters:b.midshaftDiameters}]).map(r=>({s:r.fraction*L,d:r.diameters,offset:r.offsetMl??0})),
    {s:L-b.distalOffset,d:b.distalDiameters},
  ];
  if(rings.some((ring,i)=>ring.s<=0||ring.s>=L||(i>0&&ring.s<=rings[i-1].s)))throw new Error('Invalid shaft stations '+b.id);
  const vertices:number[]=[...start],indices:number[]=[];
  for(const ring of rings){
    const center=move(move(start,axis,ring.s),ml,'offset' in ring?Number(ring.offset):0);
    for(let j=0;j<steps;j++){
      const a=2*Math.PI*j/steps;
      vertices.push(...move(move(center,ml,Math.cos(a)*ring.d[0]/2),ap,Math.sin(a)*ring.d[1]/2));
    }
  }
  const end=vertices.length/3;vertices.push(...move(start,axis,L));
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
  return {positions:new Float32Array(vertices),indices:new Uint32Array(indices),axis,ml,ap,start,midshaftVertex};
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
    const distalDiameters=shaftProfile[4].diameters.map(v=>v*(isUlna?1.1:1.35)) as [number,number];
    const {axis,ml,ap}=boneFrame(b);
    const primaryStart=move(b.proximal,axis,-b.proximalOffset);
    const x0=lateral*(b.proximalDiameters[0]/2+proximalDiameters[0]/2+2);
    const x1=lateral*(b.distalDiameters[0]/2+distalDiameters[0]/2+2);
    // Slight posterior offset is pose/registration, not an anatomical fit.
    const posterior=isUlna?-3:-5;
    const s1=b.lengthMm+(isUlna?-1:2);
    const s0=s1-Math.sqrt(L**2-(x1-x0)**2);
    const start=move(move(move(primaryStart,axis,s0),ml,x0),ap,posterior);
    const end=move(move(move(primaryStart,axis,s1),ml,x1),ap,posterior);
    const ownAxis=vectorUnit(difference(end,start));
    const proximalOffset=proximalDiameters[1]/2,distalOffset=distalDiameters[1]/2;
    const spec:LongBoneSpec={
      name,id:b.id.replace(b.name,name),lengthMm:L,proximalOffset,distalOffset,
      proximal:move(start,ownAxis,proximalOffset),distal:move(end,ownAxis,-distalOffset),
      proximalDiameters,distalDiameters,midshaftDiameters:shaftProfile[2].diameters,shaftProfile,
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
    return spec;
  });
}
