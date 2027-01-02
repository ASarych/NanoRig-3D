// Open female atlas shape only; absolute girths from the current person.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {BodyExternalTargets} from './bodySoftTissue.ts';
import {FEMALE_LEG_REFERENCE as F} from './femaleLegFit.ts';
type Side='left'|'right';
type SourceRow=readonly [number,number,number,number,number,number,readonly number[]];
type Region='hip'|'thigh'|'calf';
const mix=(a:number,b:number,t:number)=>a+(b-a)*t,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),smooth=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const rows:readonly SourceRow[]=F.rows;
const source=rows.map((r,i)=>({r,coord:r[0]+(F.segments[i]==='calf'?1:0)})).sort((a,b)=>a.coord-b.coord);
const a=source.reduce((p,q)=>q.coord<.45&&q.r[5]>p.r[5]?q:p,source[0]);
const supraFraction=(F.hipY-F.patellaSuperiorY)/(F.hipY-F.kneeY);
const b=source.reduce((p,q)=>Math.abs(q.coord-supraFraction)<Math.abs(p.coord-supraFraction)?q:p,source[0]);
const c=source.filter(q=>q.coord>1.12&&q.coord<1.65).reduce((p,q)=>q.r[5]>p.r[5]?q:p);
const d=source.filter(q=>q.coord>1.75&&q.coord<2).reduce((p,q)=>q.r[5]<p.r[5]?q:p);
export const femaleLegLandmarks={upperThighFraction:a.coord,suprapatellarFraction:b.coord,calfPeakFraction:c.coord-1,ankleMinimumFraction:d.coord-1};
function interpolate(u:number){
 let i=1;while(i<source.length-1&&u>source[i].coord)i++;
 const x=source[i-1],y=source[i],t=clamp((u-x.coord)/Math.max(.0001,y.coord-x.coord),0,1);
 return [u,mix(x.r[1],y.r[1],t),mix(x.r[2],y.r[2],t),mix(x.r[3],y.r[3],t),mix(x.r[4],y.r[4],t),mix(x.r[5],y.r[5],t),x.r[6].map((q,j)=>mix(q,y.r[6][j],t))] as [number,number,number,number,number,number,number[]];
}
function sourceCoord(r:AnatomyRig,s:Side,p:Vec3){
 const j=r.body[s],pTop=r.patellae[s].center[1]+r.patellae[s].height/2,actualLower=(j.hip[1]-pTop)/Math.max(1,j.hip[1]-j.knee[1]);
 if(p[1]>=j.knee[1]){const f=(j.hip[1]-p[1])/Math.max(1,j.hip[1]-j.knee[1]);return f<=actualLower?f*b.coord/Math.max(.01,actualLower):b.coord+(f-actualLower)*(1-b.coord)/Math.max(.01,1-actualLower);}
 return 1+(j.knee[1]-p[1])/Math.max(1,j.knee[1]-j.ankle[1]);
}
export function femaleLegOffset(r:AnatomyRig,s:Side,p:Vec3,A:number,B:number):[number,number]{const u=sourceCoord(r,s,p),q=interpolate(u),sign=s==='left'?1:-1,t=smooth((u-a.coord+.16)/.16);return [sign*q[3]*A*t,q[4]*B*t];}
export function femaleLegStations(r:AnatomyRig,s:Side,e:BodyExternalTargets){
 const j=r.body[s],pat=r.patellae[s],sup=pat.center[1]+pat.height/2,lower=(j.hip[1]-sup)/Math.max(1,j.hip[1]-j.knee[1]);
 const control=[{coord:a.coord,scale:e.thighcircumference/a.r[5],tag:'thighcircumference'},{coord:b.coord,scale:e.lowerthighcircumference/b.r[5],tag:'lowerthighcircumference'},{coord:c.coord,scale:e.calfcircumference/c.r[5],tag:'calfcircumference'},{coord:d.coord,scale:e.anklecircumference/d.r[5],tag:'anklecircumference'}];
 const scale=(u:number)=>{let i=1;while(i<control.length-1&&u>control[i].coord)i++;const x=control[i-1],y=control[i];return mix(x.scale,y.scale,smooth((u-x.coord)/(y.coord-x.coord)));};
 const point=(u:number):Vec3=>{if(u<=1){const f=u<=b.coord?u*lower/b.coord:lower+(u-b.coord)*(1-lower)/(1-b.coord);return j.hip.map((x,i)=>mix(x,j.knee[i],f)) as Vec3;}return j.knee.map((x,i)=>mix(x,j.ankle[i],u-1)) as Vec3;};
 const coords=Array.from(new Set([a.coord,...source.filter((q,i)=>i%3===0&&q.coord>=a.coord).map(q=>q.coord),1,...control.map(q=>q.coord),2,2.045,2.085])).filter(q=>q<=2.09).sort((x,y)=>x-y);
 const output=coords.map(u=>{const q=interpolate(u),k=scale(u),region:Region=u<1?'thigh':'calf',tag=control.find(v=>Math.abs(u-v.coord)<1e-7)?.tag,radialShape=s==='left'?q[6]:q[6].map((_,i)=>q[6][(q[6].length/2-i+q[6].length)%q[6].length]);const kneeThin=smooth(1-Math.abs(u-.985)/.12),ankleThin=smooth((u-1.72)/.16);const heelFlare=smooth((u-2.01)/.075);return {p:point(u),a:q[1]*k*(1+0.04*heelFlare),b:q[2]*k*(1+0.08*heelFlare),radialShape,region,tag,fatScale:1-.45*kneeThin-.35*ankleThin*(1-kneeThin)};});
 const base=output[0],top:Vec3=[mix(j.hip[0],j.trochanter[0],.2),j.hip[1]+10,mix(j.hip[2],j.trochanter[2],.2)];
 return [{...base,p:top,a:base.a*.85,b:base.b*.85,region:'hip' as Region,tag:undefined,fatScale:.72},...output];
}
