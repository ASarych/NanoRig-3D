// Caliper-conditioned long-bone dimensions. Joint center and cross-section shape are geometry priors.
import { BODY_PROFILES, BODY_FITS } from './postcranialFit.ts';
import type { SexProfile, Vec3 } from './anatomy.ts';

type BodyAxis = 'FBL'|'HML'|'BIB';
type BodyTarget = keyof typeof BODY_FITS;
export type PostcranialMeasurements = Record<BodyAxis|BodyTarget,number>;
type Controls = {femurLength:number; humerusLength:number; pelvicBreadth:number};
export type LongBoneName='femur'|'tibia'|'humerus'|'radius';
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
export function longBoneDimensions(m: PostcranialMeasurements): Record<LongBoneName,BoneDimensions> {
  const dims=(lengthMm:number,proximalOffset:number,distalOffset:number,
    proximalDiameters:[number,number],midshaftDiameters:[number,number],distalDiameters:[number,number])=>
    ({lengthMm,proximalOffset,distalOffset,proximalDiameters,midshaftDiameters,distalDiameters});
  return {
    femur:dims(m.FML,m.FHD/2,m.FAPD/2,[m.FHD,m.FHD],[m.FMLD,m.FAPD],[m.FEB,m.FAPD]),
    humerus:dims(m.HML,m.HHD/2,m.HAPD/2,[m.HHD,m.HHD],[m.HMLD,m.HAPD],[m.HEB,m.HAPD]),
    radius:dims(m.RML,m.RAPD/2,m.RAPD/2,[m.RMLD,m.RAPD],[m.RMLD,m.RAPD],[m.RMLD,m.RAPD]),
    tibia:dims(m.TML,m.TAPD/2,m.TAPD/2,[m.TPB,m.TAPD],[m.TMLD,m.TAPD],[m.TMLD,m.TAPD]),
  };
}

export const jointSpan=(d:BoneDimensions)=>d.lengthMm-d.proximalOffset-d.distalOffset;
export function vectorUnit(v:Vec3):Vec3 {
  const n=Math.hypot(...v);
  if(n<1e-9)throw new Error('Degenerate bone axis');
  return v.map(x=>x/n) as Vec3;
}
const dot=(a:Vec3,b:Vec3)=>a.reduce((v,x,i)=>v+x*b[i],0);
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const move=(p:Vec3,d:Vec3,t:number)=>p.map((v,i)=>v+d[i]*t) as Vec3;
export const difference=(a:Vec3,b:Vec3)=>a.map((v,i)=>v-b[i]) as Vec3;

/** Named bone mesh: elliptical shafts and simplified articular caps, no pasted template.
 * t=0 and t=L are axial measurement extremes, t=L/2 has measured shaft diameters. */
export function longBoneMesh(b:LongBoneSpec,steps=20) {
  const axis=vectorUnit(difference(b.distal,b.proximal));
  const ref:Vec3=Math.abs(axis[0])<.9?[1,0,0]:[0,0,1];
  const ml=vectorUnit(difference(ref,move([0,0,0],axis,dot(ref,axis))));
  const ap=vectorUnit(cross(axis,ml));
  const start=move(b.proximal,axis,-b.proximalOffset);
  const L=b.lengthMm;
  if(Math.abs(Math.hypot(...difference(b.distal,b.proximal))-jointSpan(b))>1e-6)
    throw new Error('Joint span inconsistent with osteometric shaft length '+b.id);
  const rings=[
    {s:b.proximalOffset,d:b.proximalDiameters},
    {s:L/2,d:b.midshaftDiameters},
    {s:L-b.distalOffset,d:b.distalDiameters},
  ];
  const vertices:number[]=[...start],indices:number[]=[];
  for(const ring of rings){
    const center=move(start,axis,ring.s);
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
  return {positions:new Float32Array(vertices),indices:new Uint32Array(indices),axis,ml,ap,start};
}
