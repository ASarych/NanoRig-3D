// One local actual membrane chart differential. Fixed P56 stored
// pelvic ring support outside the changed left posterior region;
// exact new P61 left muscle/bone surfaces inside it. Not full skin.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {pelvicExactSupport,glutealCoverageWeights,solvePelvicSurfaceChart} from '../../src/pelvicSurface.ts';
import {surfaceLandmarks} from '../../src/skinSurfaceFit.ts';
import {superiorIliacCrestY} from '../../src/bodyInverse.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),a=load(process.argv[2]),b=load(process.argv[3]),r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,glutealDevelopment:0});
const native=a.diagnostics.rings.find(q=>q.id==='pelvic.chart').rings,parts=a.diagnostics.rings.filter(q=>q.id==='torso'||q.id==='left.leg').map(q=>({...q,rings:q.rings.map(x=>({...x,skin:x.radial}))})),
 N=native[0].support.length,lo=surfaceLandmarks(r,b.external.hipbreadth).crotchY,hi=superiorIliacCrestY(r),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const fixed=b.objects.filter(x=>x.kind!=='glute'),mesh=o=>({id:o.id,mesh:{positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}}),objects=[],levels=[];
const vec=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),point=(q,j,key)=>{const t=2*Math.PI*(j%N)/N,rad=q[key][j%N];return [q.p[0]+rad*Math.cos(t),q.p[1],q.p[2]+rad*Math.sin(t)];};
function patch(rows,key,id,level){const p=[],i=[],A=N/4+1,start=3*N/4;for(const q of rows)for(let j=start;j<=N;j++)p.push(...point(q,j,key));for(let k=0;k<rows.length-1;k++)for(let j=0;j<A-1;j++){const a=k*A+j,b=a+1,c=a+A,d=c+1;i.push(a,b,d,a,d,c);}return {id,kind:key,level,p,i};}
for(const level of [0,1]){
 const coordinate=b.witness.find(w=>w.level===level).coordinate,rr={...r,params:{...r.params,glutealDevelopment:coordinate}},local=b.objects.filter(x=>x.kind==='glute'&&x.level===level),g=local.filter(x=>x.id.endsWith('gluteus_maximus')).map(mesh),gExact=pelvicExactSupport(g),allExact=pelvicExactSupport([...fixed,...local].map(mesh));
 // The saved chart has exactly the old bilateral support at each
 // native y. Replace only the local left outer posterior region by
 // known actual geometry, and feather to the saved unmodified region.
 const chart=solvePelvicSurfaceChart(rr,b.external,parts,g,(y,cz,raw,glute)=>{
  const old=native.find(q=>Math.abs(q.p[1]-y)<1e-5);if(!old||Math.abs(old.p[2]-cz)>1e-4)throw Error('P56 native pelvic chart frame changed');
  const local=allExact(y,cz),weights=glutealCoverageWeights(rr,y,local,glute,lo,hi);
  return old.support.map((v,j)=>{if(glute[j]<=0||Math.sin(2*Math.PI*j/N)>=0||Math.cos(2*Math.PI*j/N)<0)return v;const w=smooth(weights[j]/.75);return Math.max(local[j],v+(local[j]-v)*w);});
 });
 const rows=chart.rings,metrics=[];
 for(let k=0;k<rows.length;k++){
  const q=rows[k],glute=gExact(q.p[1],q.p[2]),weights=glutealCoverageWeights(rr,q.p[1],q.support,glute,lo,hi),data=[];
  for(let j=0;j<N;j++){
   const t=2*Math.PI*j/N,d=[Math.cos(t),0,Math.sin(t)],ax=vec(point(rows[Math.min(rows.length-1,k+1)],j,'skin'),point(rows[Math.max(0,k-1)],j,'skin')),around=vec(point(q,(j+1)%N,'skin'),point(q,(j+N-1)%N,'skin')),normal=cross(ax,around),c=Math.max(.45,Math.abs(dot(normal,d))/Math.max(1e-9,Math.hypot(...normal)));
   data.push({j,weight:weights[j],normalSATMm:(q.fat[j]-q.inner[j])*c,normalCutisMm:(q.skin[j]-q.fat[j])*c,nominalSATMm:q.nominalSAT[j],minimumSATMm:q.minimumSAT[j],actualGluteSupportMm:glute[j],allSupportMm:q.support[j],skinR:q.skin[j],fatR:q.fat[j],innerR:q.inner[j],actualZmm:point(q,j,'skin')[2]});
  }
  metrics.push({y:q.p[1],cz:q.p[2],rays:data});
 }
 objects.push(patch(rows,'skin','left.posterior.skin-chart',level),patch(rows,'fat','left.posterior.fat-chart',level),...local.filter(x=>x.id.endsWith('gluteus_maximus')));
 levels.push({level,coordinate,receipt:chart.receipt,rows:metrics});
}
const A=levels[0],B=levels[1],joint=A.rows.flatMap((q,k)=>q.rays.map((a,j)=>({a,b:B.rows[k].rays[j],y:q.y}))).filter(q=>q.a.weight>=.8&&q.b.weight>=.8),mean=(xs,f)=>xs.reduce((s,x)=>s+f(x),0)/Math.max(1,xs.length);
const diff={commonStrongRays:joint.length,nominalSATMaxDeltaMm:Math.max(0,...joint.map(q=>Math.abs(q.b.nominalSATMm-q.a.nominalSATMm))),neutralMeanActualNormalSATMm:mean(joint,q=>q.a.normalSATMm),developedMeanActualNormalSATMm:mean(joint,q=>q.b.normalSATMm),maxAddedPosteriorSkinProjectionMm:Math.max(0,...joint.map(q=>q.a.actualZmm-q.b.actualZmm)),meanAddedPosteriorSkinProjectionMm:mean(joint,q=>q.a.actualZmm-q.b.actualZmm),maxPhysicalSATDeficitMm:Math.max(0,...levels.flatMap(v=>v.rows.flatMap(q=>q.rays.filter(x=>x.weight>=.5).map(x=>x.minimumSATMm-x.normalSATMm))))};
console.log(JSON.stringify({model:'P60 local actual posterior skin chart, P61 glute development',objects,levels,differential:diff,limitations:'One-side changed actual tissues and saved P56 support elsewhere. Actual chart, not unified skin mesh or complete hip tape.'}));
