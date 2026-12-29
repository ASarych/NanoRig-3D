// Focused differential witness for a translated physical multi-interval
// chart. This is an analytic fixture, not an anatomical validation.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {multiIntervalBackMesh} from '../../src/backRadialMesh.ts';
const radii=[20,45,30],angles=Array.from({length:9},(_,i)=>-1.4+i*.1),
 frames=radii.map((_,i)=>angles.map(t=>({y:10*i,z:0,dx:Math.cos(t),dz:Math.sin(t)}))),
 rays=(bands)=>radii.map(r=>angles.map(()=>bands===1?[[r,r+4]]:[[r,r+4],[r+14,r+17]]));
function measure(m){
 const p=m.positions,f=m.indices,n=p.length/3,pa=Int32Array.from({length:n},(_,i)=>i),edges=new Map(),root=i=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i]}return i};
 for(let i=0;i<f.length;i+=3){const a=f[i],b=f[i+1],c=f[i+2];pa[root(b)]=root(a);pa[root(c)]=root(a);for(const [u,v]of [[a,b],[b,c],[c,a]]){const k=Math.min(u,v)*n+Math.max(u,v);edges.set(k,(edges.get(k)??0)+1)}}
 const section=y=>{let seg=0;for(let i=0;i<f.length;i+=3){const q=[p[f[i]*3+1],p[f[i+1]*3+1],p[f[i+2]*3+1]];if(Math.min(...q)<y&&Math.max(...q)>=y)seg++}return seg};
 return {vertices:n,triangles:f.length/3,components:new Set(Array.from(pa,(_,i)=>root(i))).size,nonTwoIncidentEdges:[...edges.values()].filter(q=>q!==2).length,midplaneTriangleSegments:[section(5.01),section(15.01)]};
}
const current=[1,2].map(n=>({bands:n,...measure(multiIntervalBackMesh(frames,rays(n),1))}));
for(const x of current){assert.equal(x.components,x.bands);assert.equal(x.nonTwoIncidentEdges,0);assert(x.midplaneTriangleSegments.every(q=>q>0))}
const prev=process.argv[2]?await import(pathToFileURL(process.argv[2]).href):null;
console.log(JSON.stringify({current,prior:prev?[1,2].map(n=>({bands:n,...measure(prev.multiIntervalBackMesh(frames,rays(n),1))})):null},null,2));
