// Neutral gross lower-pelvic soft-tissue support; no genital-specific
// surfaces. Source HRA female pelvis/skin numeric contour is registered
// to current actual anterior pubic cortex, hip and living crotch.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import {PELVIC_FRONT as F} from './pelvicFrontFit.ts';
import {pubicFacet} from './pelvicJointGeometry.ts';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1),smooth=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t);};
interface Chart {actualPubicY:number;actualPubicZ:number;hipY:number;hipZ:number;crotchY:number;scaleZ:number;scaleX:number;sourceRows:typeof F.rows}
const cache=new WeakMap<AnatomyRig,Chart>();
function chart(r:AnatomyRig):Chart|undefined{
 if(r.params.sexProfile!=='female'||!r.bodyInverse)return;const old=cache.get(r);if(old)return old;
 const b=r.body,hipY=b.left.hip[1],hipZ=b.left.hip[2],p=pubicFacet(r.pelvisAnatomy).points.reduce((a,c)=>c[2]>a[2]?c:a),
  actualPubicY=hipY+p[1],actualPubicZ=hipZ+p[2],q=r.bodyInverse.predicted,crotchY=b.left.trochanter[1]+q.crotchheight-q.trochanterionheight,
  scaleZ=(actualPubicZ-hipZ)/(F.sourcePubicAnteriorZ-F.sourceHipZ),
  // Source HRA hip tape-level breadth 419.2227mm. Independent living
  // gross pad-width cohort mean 113.8±12.4mm (normal BMI, Seleem 2023).
  // The smallest allowed gross width is within two source SD.
  scaleX=clamp(q.hipbreadth/419.22265053456852,(113.8-2*12.4)/113.8,1.25);
 const out={actualPubicY,actualPubicZ,hipY,hipZ,crotchY,scaleZ,scaleX,sourceRows:F.rows};cache.set(r,out);return out;
}
function mappedY(c:Chart,y:number){
 if(y<=c.actualPubicY)return mix(F.sourceCrotchY,F.sourcePubicAnteriorY,(y-c.crotchY)/Math.max(1,c.actualPubicY-c.crotchY));
 if(y<=c.hipY)return mix(F.sourcePubicAnteriorY,F.sourceHipY,(y-c.actualPubicY)/Math.max(1,c.hipY-c.actualPubicY));
 return F.sourceHipY+(y-c.hipY)/Math.max(.5,c.scaleZ);
}
function sourceZ(c:Chart,sy:number,x:number){
 const rows=c.sourceRows;let i=1;while(i<rows.length-1&&sy>rows[i][0])i++;
 const u=rows[i-1],v=rows[i],t=(sy-u[0])/Math.max(.001,v[0]-u[0]),q=clamp(Math.abs(x)/c.scaleX/10,0,6),j=Math.min(5,Math.floor(q)),w=q-j;
 const at=(row:readonly number[])=>{
  // Gross central non-specific contour: at/near the crotch average
  // the first 20 mm across the midline rather than reconstructing
  // a small reference cleft/anatomical detail.
  const v0=sy<-35?(row[0]+row[1]+row[2])/3:row[0],a=j===0?v0:row[j];
  return mix(a,row[j+1],w);
 };
 return F.sourceHipZ+(mix(at(u[1]),at(v[1]),t)-F.sourceHipZ);
}
/** Anatomical target radius for a ray on the anterior lower pelvis.
 * Only central rays are affected. As hips/landmarks move, the source
 * contour and lower bound move with them, rather than sculpting skin.
 */
export function pubicFrontRay(r:AnatomyRig,p:Vec3,angle:number,radius:number){
 const c=chart(r);if(!c||Math.sin(angle)<.35||p[1]<c.crotchY+3)return;
 const sy=mappedY(c,p[1]);if(sy<F.rows[0][0]||sy>85)return;
 const side=Math.cos(angle),front=Math.sin(angle),wid=60*c.scaleX;
 const zAt=(v:number)=>c.hipZ+(sourceZ(c,sy,p[0]+v*side)-F.sourceHipZ)*c.scaleZ;
 // Intersect the independently measured anterior chart with this
 // existing physical ring ray. The result is an EXTERIOR target,
 // not an extra fixed millimetre displacement from an existing mesh.
 let lo=0,hi=Math.max(radius+100,150);
 for(let i=0;i<24;i++){const v=(lo+hi)/2;if(p[2]+v*front<zAt(v))lo=v;else hi=v;}
 const target=(lo+hi)/2,x=Math.abs(p[0]+target*side),wx=1-smooth((x-wid*.62)/Math.max(1,wid*.38)),wy=smooth((p[1]-c.crotchY-3)/14)*(1-smooth((sy-32)/52)),weight=wx*wy;
 if(weight<.005||x>wid||!Number.isFinite(target))return;
 const px=p[0]+target*side,graph=(x:number,y:number)=>c.hipZ+(sourceZ(c,mappedY(c,y),x)-F.sourceHipZ)*c.scaleZ,
  dx=(graph(px+2,p[1])-graph(px-2,p[1]))/4,dy=(graph(px,p[1]+2)-graph(px,p[1]-2))/4,
  normalCosine=clamp(Math.abs(front-dx*side)/Math.hypot(dx,dy,1),.45,1);
 return {radiusMm:target,weight,sourceYmm:sy,actualPubicY:c.actualPubicY,actualPubicZ:c.actualPubicZ,normalCosine};
}
