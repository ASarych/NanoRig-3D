// Numeric single-reference exterior chart. No skin mesh or donor pose
// is copied; current foot dimensions and bone supports are independent.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import {FEMALE_FOOT_REFERENCE as F} from './femaleFootFit.ts';
type Side='left'|'right';
type Row=readonly [number,number,number,number,number,readonly number[]];
const rows:readonly Row[]=F.rows;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1);
const piece=(x:number,knots:readonly(readonly [number,number])[])=>{let i=1;while(i<knots.length-1&&x>knots[i][0])i++;const a=knots[i-1],b=knots[i];return mix(a[1],b[1],(x-a[0])/Math.max(.001,b[0]-a[0]));};
export function measuredFemaleFootStations(r:AnatomyRig,s:Side,rearZ:number){
 const f=r.feet[s],b=r.body[s],ext=f.targets.external,sign=s==='left'?1:-1,
  ballZ=f.head[0][2],ballX=f.head[2][0],sourceHeel=rows.find(q=>q[0]===F.heelWidthRefZ)!,sourceBall=rows.at(-1)!,
  widthHeel=ext.heelbreadth/F.heelWidthMm,widthBall=ext.footbreadthhorizontal/F.ballWidthMm,
  heightScale=b.ankle[1]/Math.max(1,F.ankleProxyMm[1]-F.sourceGroundY);
 const zmap=(z:number)=>piece(z,[[F.sourceRearZ,rearZ],[F.ankleProxyMm[2],b.ankle[2]],[F.ballWidthRefZ,ballZ]]);
 const sourceX=(z:number)=>piece(z,[[F.heelWidthRefZ,sourceHeel[1]],[F.ankleProxyMm[2],F.ankleProxyMm[0]],[F.ballWidthRefZ,sourceBall[1]]]);
 const currentX=(z:number)=>piece(z,[[F.heelWidthRefZ,f.heel[0]],[F.ankleProxyMm[2],b.ankle[0]],[F.ballWidthRefZ,ballX]]);
 return rows.map(q=>{
  const [z,cx,cy,A,B,shape]=q,k=piece(z,[[F.heelWidthRefZ,widthHeel],[F.ballWidthRefZ,widthBall]]),
   floor=piece(z,[[F.heelWidthRefZ,F.heelFloorY],[F.ballWidthRefZ,F.ballFloorY]]),
   // Source sole reference removes donor overall tilt. Real current
   // bone/plantar tissues can override this independent outer prior.
   p:Vec3=[currentX(z)+sign*(cx-sourceX(z))*k,(cy-floor)*heightScale,zmap(z)],
   axisFrame:[Vec3,Vec3,Vec3]=[[0,0,1],[1,0,0],[0,1,0]],
   radialShape=Array.from(shape,(_,i)=>shape[s==='left'?i:(shape.length/2-i+shape.length)%shape.length]);
  return {p,a:A*k,b:B*heightScale,region:'foot' as const,axisFrame,radialShape};
 });
}
