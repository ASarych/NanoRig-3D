// Same stored P54 triangles and actual P61 radial planes. No anatomy
// regeneration, compare I2 indexed query (angular disabled) vs I3.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {actualRingSupport} from '../../src/bodyEnvelope.ts';
import {corticalBins,cortexSectionsAt,cortexFromSections,cortexProtectedIntervals} from '../../src/abdominalWall.ts';
import {indexedTissueSurface} from '../../src/implicitSurface.ts';
import {forAngularBins,angularBin} from '../../src/angularSupport.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),old=load(process.argv[2]),full=load(process.argv[3]);
const meshes=old.objects.filter(o=>o.kind==='bone'||['left.muscle.multifidus','left.muscle.erector_spinae','left.muscle.quadratus_lumborum','left.muscle.serratus_anterior'].includes(o.id)).map(o=>({id:o.id,positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i),queryIndexed:true,kind:o.kind==='bone'?'bone':'deep'}));
const rings=full.diagnostics.rings.find(q=>q.id==='torso').rings.filter(q=>q.p[1]>=880&&q.p[1]<=1340).filter((_,i)=>i%3===0),rows=rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,a:180,b:180,region:'torso'}));
const dirs=Array.from({length:64},(_,i)=>[Math.cos(2*Math.PI*i/64),Math.sin(2*Math.PI*i/64)]);
for(const m of meshes)indexedTissueSurface(m); // shared I2/I3 immutable index, no measured rebuild.
let t=performance.now();const ra=rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,meshes,12,true,false)),ringI2Ms=performance.now()-t;
t=performance.now();const rb=rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,meshes,12,true,true)),ringI3Ms=performance.now()-t;
let ringMaxDelta=0;for(let i=0;i<ra.length;i++)for(let j=0;j<ra[i].length;j++)ringMaxDelta=Math.max(ringMaxDelta,Math.abs(ra[i][j]-rb[i][j]));
const bins=corticalBins(meshes.map(mesh=>({mesh,kind:mesh.kind,id:mesh.id})));
const query=(memoize,protectedMode)=>rows.map(q=>dirs.map(([x,z])=>{
 const sections=cortexSectionsAt(bins,q.p[1],q.p[2],protectedMode,memoize);
 return protectedMode?cortexProtectedIntervals(sections,x,z):cortexFromSections(sections,x,z);
}));
t=performance.now();const ca=query(false,false),cortexI2Ms=performance.now()-t;
t=performance.now();const cb=query(true,false),cortexI3Ms=performance.now()-t;
t=performance.now();const pa=query(false,true),protectedI2Ms=performance.now()-t;
t=performance.now();const pb=query(true,true),protectedI3Ms=performance.now()-t;
let intervalMismatch=0,intervalCount=0,maxEndpointDelta=0;
for(const [before,after]of [[ca,cb],[pa,pb]])for(let i=0;i<before.length;i++)for(let j=0;j<before[i].length;j++){const a=before[i][j],b=after[i][j];if(a.length!==b.length){intervalMismatch++;continue;}for(let k=0;k<a.length;k++){intervalCount++;if(a[k][2]!==b[k][2]||a[k][3]!==b[k][3])intervalMismatch++;maxEndpointDelta=Math.max(maxEndpointDelta,Math.abs(a[k][0]-b[k][0]),Math.abs(a[k][1]-b[k][1]));}}
// Near-origin, antipodal, near-ray endpoint, degenerate and arbitrary
// directions exercise only the conservative classifier, not anatomy.
let seed=9;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
const stress=[[0,0,9,0],[5,0,-5,0],[1e-11,1e-11,4,8],[-9,-1e-9,-8,1e-9],[1,1,1,1]];
for(let i=0;i<256;i++)stress.push(Array.from({length:4},()=>200*(rng()-.5)));
let angularMiss=0,testedHits=0;
for(const [x,z,bx,bz]of stress)for(const eps of [0,1e-7]){
 const set=new Set();forAngularBins(x,z,bx,bz,64,eps,j=>set.add(j));
 for(let i=0;i<192;i++){const th=i<64?Math.PI*2*i/64:Math.PI*2*rng(),u=Math.cos(th),v=Math.sin(th),dx=bx-x,dz=bz-z,det=u*dz-v*dx;if(Math.abs(det)<1e-9)continue;const r=(x*dz-z*dx)/det,h=(x*v-z*u)/det;
 if(r>=0&&h>=-eps&&h<=1+eps){testedHits++;if(!set.has(angularBin(u,v,64)))angularMiss++;}}
}
console.log(JSON.stringify({objects:meshes.length,triangles:meshes.reduce((a,m)=>a+m.indices.length/3,0),planes:rows.length,rayCount:rows.length*64,ringMaxDelta,intervalMismatch,intervalCount,maxEndpointDelta,angularStressHits:testedHits,angularMiss,timingsMs:{ringI2Ms,ringI3Ms,cortexI2Ms,cortexI3Ms,protectedI2Ms,protectedI3Ms},scope:'I2/I3 same saved indexed mesh, same planes; no geometry regenerated. Repeated 64 rays per plane models cortexAt loops; workloads for which y varies by ray retain exact query and have less reuse.'}));
