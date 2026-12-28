import type { SexProfile,Vec3 } from './anatomy.ts';
import type { RibSpec } from './ribs.ts';

export interface SternumDimensions{
  manubriumLength:number;manubriumWidth:number;bodyLength:number;
  bodyWidths:[number,number,number];manubriumThickness:[number,number];
  bodyThickness:[number,number];xiphoidLength:number;xiphoidThickness:number;angleDeg:number;
}
export interface SternumSpec{
  dimensions:SternumDimensions;
  top:Vec3;joint:Vec3;lowerJoint:Vec3;tip:Vec3;
}
export function sternumTargets(sex:SexProfile):SternumDimensions{
  // Table 1, Greek MDCT study (2025), 50 male + 50 female adults.
  return sex==='male'?
    {manubriumLength:50.50,manubriumWidth:78.01,bodyLength:108.13,bodyWidths:[28.27,31.27,35.48],
      manubriumThickness:[15.07,9.61],bodyThickness:[10.33,9.68],xiphoidLength:45.50,xiphoidThickness:8.15,angleDeg:162.83}:
    {manubriumLength:45.13,manubriumWidth:62.65,bodyLength:88.18,bodyWidths:[25.10,27.52,30.91],
      manubriumThickness:[13.49,8.62],bodyThickness:[9.38,8.93],xiphoidLength:35.98,xiphoidThickness:7.02,angleDeg:164.04};
}
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
const sub=(a:Vec3,b:Vec3):Vec3=>add(a,scale(b,-1));
const unit=(a:Vec3)=>scale(a,1/Math.hypot(...a));
const down=(angle:number):Vec3=>[0,-Math.cos(angle),Math.sin(angle)];
/** Measured local sternum geometry; body pose relative to rib endpoints is a prior,
 * not a fitted cartilage or costosternal joint location. */
export function buildSternum(sex:SexProfile,ribs:RibSpec[]):SternumSpec{
  const d=sternumTargets(sex);
  const distal=(level:number)=>ribs.find(r=>r.level===level&&r.side===1)!.centers.at(-1)!;
  const r2=distal(2),r7=distal(7);
  const angle=Math.atan2(r7[2]-r2[2],r2[1]-r7[1]);
  const mAngle=angle+Math.PI-d.angleDeg*Math.PI/180;
  const joint:Vec3=[0,r2[1]+8,r2[2]+10]; // registration proxy; cartilage positions not measured
  const top=add(joint,scale(down(mAngle),-d.manubriumLength));
  const lowerJoint=add(joint,scale(down(angle),d.bodyLength));
  const tip=add(lowerJoint,scale(down(angle),d.xiphoidLength));
  return {dimensions:d,top,joint,lowerJoint,tip};
}
type Station=[number,number,number]; // t, ML full width, AP full thickness
function sternumSegment(id:string,start:Vec3,end:Vec3,stations:Station[],sides=16,startAxis?:Vec3,endAxis?:Vec3){
  const axis=unit(sub(end,start)),ml:Vec3=[1,0,0];
  const positions:number[]=[],indices:number[]=[];
  for(const [t,w,h] of stations){
    const c=add(start,scale(sub(end,start),t)),a0=t===0&&startAxis?startAxis:t===1&&endAxis?endAxis:axis,ap:Vec3=[0,-a0[2],a0[1]];
    for(let j=0;j<sides;j++){
      const a=2*Math.PI*j/sides;
      const p=add(c,add(scale(ml,w/2*Math.cos(a)),scale(ap,h/2*Math.sin(a))));
      positions.push(...p);
    }
  }
  const n=stations.length,s=positions.length/3;positions.push(...start);const e=s+1;positions.push(...end);
  for(let j=0;j<sides;j++){
    const k=(j+1)%sides;
    indices.push(s,j,k,e,(n-1)*sides+k,(n-1)*sides+j);
    for(let i=0;i<n-1;i++){const a=i*sides+j,b=i*sides+k,c=(i+1)*sides+j,d=(i+1)*sides+k;indices.push(a,c,b,b,c,d);}
  }
  return {id,positions:new Float32Array(positions),indices:new Uint32Array(indices)};
}
export function sternumMeshes(s:SternumSpec){
  const d=s.dimensions,[w1,w2,w3]=d.bodyWidths,[mt1,mt2]=d.manubriumThickness,[t1,t2]=d.bodyThickness;
  const common=unit(add(unit(sub(s.joint,s.top)),unit(sub(s.lowerJoint,s.joint))));
  return [
    sternumSegment('sternum.manubrium',s.top,s.joint,[
      [0,d.manubriumWidth*.68,mt1],[.23,d.manubriumWidth,mt1],[.50,d.manubriumWidth*.76,mt2],[1,w1*1.18,t1],
    ],16,undefined,common),
    sternumSegment('sternum.body',s.joint,s.lowerJoint,[
      [0,w1*1.18,t1],[.18,w1,t1],[.42,w2,t1],[.67,w3,t2],[.86,w3*.91,t2],[1,w3*.65,t2],
    ],16,common),
    sternumSegment('sternum.xiphoid',s.lowerJoint,s.tip,[
      [0,w3*.5,d.xiphoidThickness],[.30,w3*.40,d.xiphoidThickness],[.8,w3*.16,d.xiphoidThickness*.52],[1,1.2,1.2],
    ]),
  ];
}
