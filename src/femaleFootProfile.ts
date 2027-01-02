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
 const baseStations=rows.map(q=>{
  const [z,cx,cy,A,B,shape]=q,k=piece(z,[[F.heelWidthRefZ,widthHeel],[F.ballWidthRefZ,widthBall]]),
   floor=piece(z,[[F.heelWidthRefZ,F.heelFloorY],[F.ballWidthRefZ,F.ballFloorY]]),
   // Source sole reference removes donor overall tilt. Real current
   // bone/plantar tissues can override this independent outer prior.
   p:Vec3=[currentX(z)+sign*(cx-sourceX(z))*k,(cy-floor)*heightScale,zmap(z)],
   axisFrame:[Vec3,Vec3,Vec3]=[[0,0,1],[1,0,0],[0,1,0]],
   // The HRA foot reference was clipped flat at ankleCutY, producing a
   // horizontal ceiling overhang behind the Achilles tendon. Round upper
   // posterior rays smoothly behind the ankle proxy so leg and heel join
   // without a step, and soften the dorsal edge right before the ball.
   rearClip=clamp((F.ankleProxyMm[2]-8-z)/36,0,1),
   ballFade=clamp((z-(F.ballWidthRefZ-14))/14,0,1),
   radialShape=Array.from(shape,(_,i)=>{
    const raw=shape[s==='left'?i:(shape.length/2-i+shape.length)%shape.length];
    const ang=2*Math.PI*i/shape.length,up=Math.sin(ang);
    let v=raw;
    if(rearClip>0&&up>0.25){
     const cap=1.02+0.04*(1-rearClip);
     const excess=Math.max(0,v-cap);
     v-=excess*rearClip*clamp((up-0.25)/0.45,0,1);
    }
    if(ballFade>0&&up>0.15){
     v*=1-0.09*ballFade*clamp((up-0.15)/0.65,0,1);
    }
    return v;
   });
  return {p,a:A*k,b:B*heightScale,region:'foot' as const,axisFrame,radialShape};
 });
 // Taper the forefoot past the ball station down to the proximal toe web so
 // the dorsum slopes smoothly into the toes instead of ending in a vertical wall.
 const last=baseStations.at(-1)!,proxToes=f.bones.filter(x=>x.kind==='proximal');
 if(proxToes.length){
  const toeRootZ=Math.max(ballZ+8,proxToes.reduce((sum,x)=>sum+x.start[2],0)/proxToes.length+1);
  const toeRootY=proxToes.reduce((sum,x)=>sum+x.start[1],0)/proxToes.length;
  const soleY=Math.max(1,last.p[1]-last.b*0.92);
  const bridge=(frac:number,aScale:number,bScale:number)=>{
   const nb=Math.max(6.2,last.b*bScale);
   const ny=mix(last.p[1],Math.max(soleY+nb*0.94,toeRootY+nb*0.18),frac);
   const nz=mix(ballZ,toeRootZ,frac);
   return {p:[last.p[0],ny,nz] as Vec3,a:last.a*aScale,b:nb,region:'foot' as const,axisFrame:last.axisFrame,radialShape:last.radialShape.map((v,i)=>mix(v,1,frac*0.45)*(Math.sin(2*Math.PI*i/last.radialShape.length)>0?1-0.10*frac:1))};
  };
  baseStations.push(bridge(0.52,0.93,0.74),bridge(1.0,0.83,0.48));
 }
 return baseStations;
}
