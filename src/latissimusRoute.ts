// Source-measured distal latissimus route in the actual humeral frame.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {difference,dot,cross,move} from './postcranial.ts';
import {corticalBins,cortexSectionsAt,cortexProtectedIntervals,type RadialObstacle} from './abdominalWall.ts';
import {HumeralSurface,type ShoulderFootprint} from './shoulderFootprints.ts';
import {SHOULDER_TERMINAL_SOURCE as SOURCE} from './shoulderTerminalSource.ts';
const norm=(v:Vec3)=>Math.hypot(...v),unit=(v:Vec3)=>move([0,0,0],v,1/Math.max(.000001,norm(v))),dist=(a:Vec3,b:Vec3)=>norm(difference(a,b)),mix=(a:number,b:number,t:number)=>a+(b-a)*t,clamp=(a:number,l:number,h:number)=>Math.max(l,Math.min(h,a)),smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t);},wrap=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const interpolate=(a:Vec3,b:Vec3,t:number)=>a.map((v,i)=>mix(v,b[i],t)) as Vec3;
type Descriptor={remainingMm:number;axialMm:number;thetaRad:number;offsetMm:number;offsetRatio:number;widthAxisHumeralFrame:readonly number[];widthMm:number;thicknessMm:number;};
function descriptor(rem:number):Descriptor{
 const rows:Descriptor[]=[...SOURCE.latissimus.rows,{remainingMm:0,axialMm:0,thetaRad:0,offsetMm:0,offsetRatio:0,widthAxisHumeralFrame:[1,0,0],widthMm:37.1,thicknessMm:3.9}];
 let i=1;while(i<rows.length-1&&rem<rows[i].remainingMm)i++;
 const a=rows[i-1],b=rows[i],t=clamp((a.remainingMm-rem)/Math.max(.001,a.remainingMm-b.remainingMm),0,1);
 return {remainingMm:rem,axialMm:mix(a.axialMm,b.axialMm,t),thetaRad:mix(a.thetaRad,b.thetaRad,t),offsetMm:mix(a.offsetMm,b.offsetMm,t),offsetRatio:mix(a.offsetRatio,b.offsetRatio,t),widthAxisHumeralFrame:a.widthAxisHumeralFrame.map((v,j)=>mix(v,b.widthAxisHumeralFrame[j],t)),widthMm:mix(a.widthMm,b.widthMm,t),thicknessMm:mix(a.thicknessMm,b.thicknessMm,t)};
}
function solid(rings:Vec3[][],endShell?:(fraction:number,j:number)=>Vec3,endCenter?:Vec3):TissueMesh{
 const n=rings[0].length,p=rings.flat(2),ix:number[]=[];
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n;ix.push(a,b,c,a,c,d);}
 const cap=(i:number,end:boolean)=>{
  let rim=Array.from({length:n},(_,j)=>i*n+j);
  if(end&&endShell)for(const f of [.67,.33]){
   const inner=Array.from({length:n},(_,j)=>{const at=p.length/3;p.push(...endShell(f,j));return at;});
   for(let j=0;j<n;j++){const k=(j+1)%n;ix.push(inner[j],rim[j],rim[k],inner[j],rim[k],inner[k]);}rim=inner;
  }
  const c:Vec3=end&&endCenter?endCenter:[0,0,0];
  if(!(end&&endCenter))for(const v of rings[i])for(let j=0;j<3;j++)c[j]+=v[j]/n;
  const a=p.length/3;p.push(...c);for(let j=0;j<n;j++)if(end)ix.push(a,rim[j],rim[(j+1)%n]);else ix.push(a,rim[(j+1)%n],rim[j]);
 };
 cap(0,false);cap(rings.length-1,true);let v=0;for(let i=0;i<ix.length;i+=3){const a=p.slice(ix[i]*3,ix[i]*3+3)as Vec3,b=p.slice(ix[i+1]*3,ix[i+1]*3+3)as Vec3,c=p.slice(ix[i+2]*3,ix[i+2]*3+3)as Vec3;v+=dot(a,cross(b,c));}
 if(v<0)for(let k=0;k<ix.length;k+=3)[ix[k+1],ix[k+2]]=[ix[k+2],ix[k+1]];
 return {positions:Float32Array.from(p),indices:Uint32Array.from(ix)};
}
export function routeLatissimusTendon(surface:HumeralSurface,footprint:ShoulderFootprint,start:Vec3,bellyPoints:Vec3[],obstacles:RadialObstacle[],axialScale:number,widthScale:number){
 const h=footprint.local,polarPoint=(y:number,theta:number,r:number):Vec3=>{const c=surface.center(y);return surface.world([c[0]+r*Math.cos(theta),y,c[2]+r*Math.sin(theta)]);};
 // Actual world meshes registered into a cylindrical humeral chart.
 const fast=surface.fast||obstacles.some(o=>o.mesh.queryIndexed);
 const localObstacles=obstacles.map(o=>{
  const p=new Float32Array(o.mesh.positions.length);for(let i=0;i<p.length;i+=3){const q=surface.local([o.mesh.positions[i],o.mesh.positions[i+1],o.mesh.positions[i+2]]),c=surface.center(q[1]);p.set([q[0]-c[0],q[1],q[2]-c[2]],i);}
  return {...o,mesh:{positions:p,indices:o.mesh.indices,queryIndexed:fast||undefined}};
 });
 const bins=corticalBins(localObstacles),sections=new Map<number,ReturnType<typeof cortexSectionsAt>>(),at=(y:number)=>{
  // A half-millimetre chart cache is a numerical acceleration prior;
  // independent emitted-triangle contact is still required.
  const k=Math.round(y*2)/2;let q=sections.get(k);if(!q){q=cortexSectionsAt(bins,k,0,true);sections.set(k,q);}return q;
 };
 const sampleCount=26,sourceWidth=33/Math.max(...SOURCE.latissimus.rows.map(q=>q.widthMm)),longAxis=surface.f.axis;
 const nominal=(src:Descriptor)=>{const y=h[1]+src.axialMm*axialScale,theta=footprint.theta+src.thetaRad;
  return polarPoint(y,theta,surface.radius(y,theta)+Math.max(0,src.offsetMm*widthScale));};
 const sourceStart=nominal(descriptor(73)),startShift=difference(start,sourceStart),end=footprint.attachment.point;
 const rows=Array.from({length:sampleCount},(_,i)=>{
  const f=i/(sampleCount-1),rem=73*(1-f),src=descriptor(rem),raw=nominal(src),point=i===0?start:i===sampleCount-1?end:move(raw,startShift,1-f),
   chord=interpolate(start,end,f);return {rem,src,point,chord};
 });
 const desired=rows.map(q=>q.point),direction=(i:number,points:Vec3[])=>unit(difference(points[Math.min(points.length-1,i+1)],points[Math.max(0,i-1)]));
 const widthAxis=(i:number,axis:Vec3)=>{
  const src=rows[i].src.widthAxisHumeralFrame,a=surface.vectorWorld([src[1],src[0],src[2]]),end=smooth((15-rows[i].rem)/15),v=interpolate(a,longAxis,end),u=difference(v,move([0,0,0],axis,dot(v,axis)));
  if(norm(u)<1e-5)return unit(difference(surface.f.ml,move([0,0,0],axis,dot(surface.f.ml,axis))));return unit(u);
 };
 const u0=widthAxis(0,direction(0,desired)),v0=unit(cross(direction(0,desired),u0)),
  span=(a:Vec3)=>{const q=bellyPoints.map(p=>dot(difference(p,start),a));return q.length?Math.max(...q)-Math.min(...q):0;},
  capWidth=span(u0),capThickness=span(v0);
 // The horizontal muscle-sheet cap is not a tendon-normal section.
 // Preserve the measured terminal ribbon section and report the broad
 // belly cap separately; do not inflate the tendon to the cap's span.
 const sizes=rows.map(q=>{const endWeight=smooth((15-q.rem)/15),w=mix(q.src.widthMm*sourceWidth*widthScale,footprint.longAxisMm,endWeight),t=mix(q.src.thicknessMm*widthScale,footprint.equivalentWidthMm,endWeight);return {width:w,thickness:t};});
 const startWidth=sizes[0].width,startThick=sizes[0].thickness;
 function violation(world:Vec3){
  const p=surface.local(world),a=surface.radial(p),blocked=cortexProtectedIntervals(at(p[1]),Math.cos(a.theta),Math.sin(a.theta));let v=0;
  for(const [lo,hi]of blocked)if(a.r>lo&&a.r<hi)v=Math.max(v,Math.min(a.r-lo,hi-a.r));return v;
 }
 type Candidate={p:Vec3;score:number;residual:number};
 const candidates:Candidate[][]=[[{p:start,score:0,residual:0}]];
 for(let i=1;i<rows.length-1;i++){
  const q=rows[i],a=surface.radial(surface.local(q.point)),c=surface.radial(surface.local(q.chord)),th=sizes[i].thickness*.5,wide=sizes[i].width*.5,tangent=direction(i,desired),u=widthAxis(i,tangent),v=unit(cross(tangent,u)),
   options:Candidate[]=[],seen=new Set<string>();
  const evaluate=(p:Vec3)=>{
   const key=p.map(v=>Math.round(v*2)).join(':');if(seen.has(key))return;seen.add(key);
   if(dist(p,q.point)>42||dist(p,q.chord)>44)return;
   const probes=[p,...Array.from({length:8},(_,j)=>{const t=2*Math.PI*j/8;return move(move(p,u,wide*Math.cos(t)),v,th*Math.sin(t));})],
    residual=Math.max(...probes.map(violation)),score=.10*dist(p,q.point)**2+.07*dist(p,q.chord)**2+70*residual*residual;
   options.push({p,score,residual});
  };
  // Source and direct guide are both seeds. Use actual free radial
  // interval candidates, but do not impose a false global deltoid
  // ceiling at the distant flank before the tendon reaches the arm.
  for(const y of [a.y,(a.y+c.y)*.5,c.y])for(const center of [a.theta,c.theta])for(const shift of [0,-.14,.14,-.28,.28,-.45,.45]){
   const theta=center+shift,obs=cortexProtectedIntervals(at(y),Math.cos(theta),Math.sin(theta)),lo=surface.radius(y,theta)+th+.15,
    expanded=obs.map(([x,z])=>[Math.max(0,x-th),z+th]),rad=[a.r,c.r,(a.r+c.r)*.5,lo,...expanded.flatMap(([x,z])=>[x-.15,z+.15])];
   for(const r of rad.filter(r=>r>=lo-1e-6&&expanded.every(([x,z])=>r<=x||r>=z)).sort((x,z)=>Math.min(Math.abs(x-a.r),Math.abs(x-c.r))-Math.min(Math.abs(z-a.r),Math.abs(z-c.r))).slice(0,3))evaluate(polarPoint(y,theta,r));
  }
  evaluate(q.point);evaluate(q.chord);
  options.sort((a,b)=>a.score-b.score);candidates.push(options.slice(0,44));if(!options.length)throw Error('No finite shoulder route station '+i);
 }
 candidates.push([{p:end,score:0,residual:0}]);
 // Joint route solution. The old independent station picks could jump
 // 23–41mm in one step. Penalize actual step length and direction on
 // the layered graph, not just per-station radial fit.
 const sourceLength=73*axialScale,expected=Math.max(dist(start,end),sourceLength)/(sampleCount-1),score:number[][]=[[0]],pre:number[][]=[[-1]];
 for(let i=1;i<candidates.length;i++){
  const a=candidates[i-1],b=candidates[i],dd=difference(desired[i],desired[i-1]),guide=norm(dd)>1e-5?unit(dd):direction(i,desired),row:number[]=[],links:number[]=[];
  for(let j=0;j<b.length;j++){
   let best=Infinity,kbest=-1;
   for(let k=0;k<a.length;k++){
    const delta=difference(b[j].p,a[k].p),length=norm(delta),dir=length>1e-6?unit(delta):guide,
     jump=Math.max(0,length-expected*1.65),pace=length-expected,reverse=Math.max(0,-dot(dir,guide)),
     old=pre[i-1][k],turn=old>=0?1-clamp(dot(dir,unit(difference(a[k].p,candidates[i-2][old].p))),-1,1):0,
     cost=score[i-1][k]+b[j].score+.65*pace*pace+18*jump*jump+8*reverse*reverse+6*turn*turn;
    if(cost<best){best=cost;kbest=k;}
   }row.push(best);links.push(kbest);
  }score.push(row);pre.push(links);
 }
 const chosen:number[]=Array(candidates.length);chosen[chosen.length-1]=0;for(let i=chosen.length-1;i>0;i--)chosen[i-1]=pre[i][chosen[i]];
 const solved=chosen.map((j,i)=>candidates[i][j].p),maxMove=Math.max(...solved.map((p,i)=>dist(p,desired[i]))),maxStep=Math.max(...solved.slice(1).map((p,i)=>dist(p,solved[i])));
 let unresolved=0,maxResidual=0;for(let i=1;i<chosen.length-1;i++){const v=candidates[i][chosen[i]].residual;if(v>.1)unresolved++;maxResidual=Math.max(maxResidual,v);}
 const N=32,footprintRing=(fraction:number,j:number)=>{
  const a=2*Math.PI*j/N,y=h[1]+footprint.longAxisMm*.5*fraction*Math.cos(a),base=Math.max(2,surface.radius(y,footprint.theta)),theta=footprint.theta+footprint.equivalentWidthMm*.5*fraction*Math.sin(a)/base;
  return polarPoint(y,theta,surface.radius(y,theta)+.12*fraction);
 };
 const rings:Vec3[][]=[];let lastU:Vec3|undefined;
 for(let i=0;i<solved.length;i++){
  if(i===solved.length-1){
   // Flattened elongated attachment to the actual cortical surface.
   // Surface-radial .08-mm numerical margin, center on actual cortex.
   rings.push(Array.from({length:N},(_,j)=>footprintRing(1,j)));
   continue;
  }
  const axis=direction(i,solved);let u=widthAxis(i,axis);if(lastU&&dot(lastU,u)<0)u=move([0,0,0],u,-1);lastU=u;
  const v=unit(cross(axis,u)),a=sizes[i].width*.5,b=sizes[i].thickness*.5;
  rings.push(Array.from({length:N},(_,j)=>{const t=2*Math.PI*j/N;return move(move(solved[i],u,a*Math.cos(t)),v,b*Math.sin(t));}));
 }
 // Terminal normal rings can be oblique to the cortex. Subdivide
 // their physical edges at <=2mm and evaluate the actual cortical
 // radial support on each generated point. This is a source boundary
 // constraint, not a post-export mesh clip or inward bone movement.
 let liftCount=0,maxCorticalLift=0;
 const constrained=(p:Vec3)=>{const local=surface.local(p),a=surface.radial(local),floor=surface.radius(a.y,a.theta)+.45;
  if(a.r>=floor||floor<.5)return p;const q=polarPoint(a.y,a.theta,floor);liftCount++;maxCorticalLift=Math.max(maxCorticalLift,dist(p,q));return q;};
 const dense:Vec3[][]=[];
 for(let i=0;i<rings.length-1;i++){
  const a=rings[i],b=rings[i+1],count=Math.max(1,Math.ceil(Math.max(...a.map((p,j)=>dist(p,b[j])))/2));
  for(let k=0;k<count;k++)dense.push(a.map((p,j)=>constrained(interpolate(p,b[j],k/count))));
 }
 dense.push(rings.at(-1)!); // actual cortical footprint; attached cap is intentional
 const mesh=solid(dense,footprintRing,footprint.attachment.point),length=solved.slice(1).reduce((n,p,i)=>n+dist(p,solved[i]),0);
 return {mesh,reference:{source:'BP3D donor actual terminal normal cross sections + Goldberg tendon 73mm & width33mm + Moatshe separate cortical footprint',
  actualRouteLengthMm:length,sourceLengthScaledMm:73*axialScale,stationCount:solved.length,unresolvedStations:unresolved,maxSampledRadialConflictMm:maxResidual,maxPathShiftMm:maxMove,actualBellyJunctionWidthMm:startWidth,actualBellyJunctionThicknessMm:startThick,actualHorizontalBellyCapWidthMm:capWidth,actualHorizontalBellyCapThicknessMm:capThickness,maxRouteStepMm:maxStep,routeCandidateCount:candidates.reduce((n,q)=>n+q.length,0),terminalResolvedRings:dense.length,terminalAngularSamples:N,corticalConstrainedNodes:liftCount,maxCorticalLiftMm:maxCorticalLift,footprintAreaTargetMm2:footprint.areaMm2,footprintLongAxisMm:footprint.longAxisMm}};
}
