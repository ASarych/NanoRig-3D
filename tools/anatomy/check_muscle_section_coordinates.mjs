// One targeted actual numeric source check, independent of full body.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {muscleSectionPoint,measuredMuscleSectionAxes} from '../../src/muscleSection.ts';
const src=JSON.parse(fs.readFileSync(new URL('../../docs/anatomy/um-exact-sections.json',import.meta.url)));
const trunk=JSON.parse(fs.readFileSync(new URL('../../docs/anatomy/trunk-muscle-sections.json',import.meta.url)));
const area=p=>Math.abs(p.reduce((s,v,j)=>{const q=p[(j+1)%p.length];return s+v[0]*q[1]-v[1]*q[0];},0))/2;
const quantile=(x,q)=>{const a=[...x].sort((a,b)=>a-b),k=(a.length-1)*q,i=Math.floor(k);return a[i]+(a[Math.ceil(k)]-a[i])*(k-i);};
const stats=x=>({median:quantile(x,.5),p95:quantile(x,.95),max:Math.max(...x)});
function check(groups){
 const errors=[],angleErrors=[],priorAreaErrors=[],priorRayErrors=[];
 for(const rows of groups)for(const q of rows){
  const o=q.outlineFactor;if(!o)continue;
  const n=o.length,ang=o.map((_,j)=>2*Math.PI*j/n),a0=Math.sqrt(q.areaMm2*q.aspect/Math.PI),b0=Math.sqrt(q.areaMm2/(q.aspect*Math.PI));
  const prev=ang.map((t,j)=>[a0*Math.cos(t)*o[j],b0*Math.sin(t)*o[j]]),[a,b]=measuredMuscleSectionAxes(q.areaMm2,q.aspect,o),now=ang.map(t=>muscleSectionPoint(a,b,t,o));
  errors.push(Math.abs(area(now)/q.areaMm2-1));priorAreaErrors.push(Math.abs(area(prev)/q.areaMm2-1));
  angleErrors.push(Math.max(...prev.map((p,j)=>Math.abs(((Math.atan2(p[1],p[0])-ang[j]+3*Math.PI)%(2*Math.PI))-Math.PI)))*180/Math.PI);
  const oldScale=Math.sqrt(q.areaMm2/area(prev));const poly=prev.map(p=>p.map(x=>x*oldScale));
  const radiusAt=t=>{const dx=Math.cos(t),dy=Math.sin(t);let best=0;for(let k=0;k<n;k++){const p=poly[k],b=poly[(k+1)%n],ex=b[0]-p[0],ey=b[1]-p[1],det=dx*ey-dy*ex;if(Math.abs(det)<1e-10)continue;const r=(p[0]*ey-p[1]*ex)/det,h=(p[0]*dy-p[1]*dx)/det;if(r>=0&&h>=-1e-8&&h<=1+1e-8)best=Math.max(best,r);}return best;};
  let d2=0,r2=0;for(let j=0;j<n;j++){const p=now[j],r=Math.hypot(...p),c=Math.cos(ang[j]),s=Math.sin(ang[j]);assert.ok(Math.abs(p[0]*s-p[1]*c)<1e-7);d2+=(radiusAt(ang[j])-r)**2;r2+=r*r;}
  priorRayErrors.push(Math.sqrt(d2/r2));
 }
 assert.ok(Math.max(...errors)<1e-10);
 return {sections:errors.length,priorAngleErrorDegrees:stats(angleErrors),priorAreaRelativeError:stats(priorAreaErrors),priorAreaNormalizedRayNRMSE:stats(priorRayErrors),correctedAreaRelativeError:stats(errors)};
}
const lower=check(Object.values(src.targets)),upper=check(Object.values(trunk.targets).map(q=>q.sections??[]));
assert.ok(lower.sections===379&&upper.sections===58);
console.log(JSON.stringify({lower,upper},null,2));
