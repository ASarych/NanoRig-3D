// Analytic domain fixture plus exact existing P52 witness-point ray masks.
// Does not call solveAnatomyRig/buildUpperBackWitness or generate a human.
import assert from 'node:assert/strict';
import fs from 'node:fs';import {gunzipSync} from 'node:zlib';
import {corticalBins,cortexSectionsAt,cortexProtectedIntervals} from '../../src/abdominalWall.ts';
import {refineBackCorticalDomain,subtractProtectedBand} from '../../src/backCorticalDomain.ts';
import {multiIntervalBackMesh} from '../../src/backRadialMesh.ts';
const angles=Array.from({length:9},(_,i)=>-.4+i*.1),frames=[0,10,20].map(y=>angles.map(a=>({y,z:0,dx:Math.cos(a),dz:Math.sin(a)}))),
 raw=frames.map(row=>row.map(()=>[[20,40]])),mask=frames.map(row=>row.map(()=>[[26,33]]));
function topology(m){
 const n=m.positions.length/3,p=Int32Array.from({length:n},(_,i)=>i),root=i=>{while(p[i]!==i){p[i]=p[p[i]];i=p[i]}return i},e=new Map();
 for(let i=0;i<m.indices.length;i+=3){const [a,b,c]=m.indices.slice(i,i+3);p[root(b)]=root(a);p[root(c)]=root(a);for(const [u,v]of [[a,b],[b,c],[c,a]]){const q=Math.min(u,v)*n+Math.max(u,v);e.set(q,(e.get(q)??0)+1)}}
 return {vertices:n,triangles:m.indices.length/3,components:new Set(Array.from(p,(_,i)=>root(i))).size,nonTwoIncidentEdges:[...e.values()].filter(q=>q!==2).length};
}
const m=multiIntervalBackMesh(frames,raw,1,.9,mask),topo=topology(m);
let insideCore=0;for(let i=0;i<m.positions.length;i+=3){const r=Math.hypot(m.positions[i],m.positions[i+2]);if(r>26.25&&r<32.75)insideCore++}
assert.equal(topo.components,2);assert.equal(topo.nonTwoIncidentEdges,0);assert.equal(insideCore,0);
assert.deepEqual(subtractProtectedBand([20,40],[[26,33]]),[[20,26],[33,40]]);
// Tiny rectangular obstacle only between original y=0 and y=10.
const cube={positions:Float32Array.from([27,3,-8,35,3,-8,35,7,-8,27,7,-8,27,3,8,35,3,8,35,7,8,27,7,8]),
 indices:Uint32Array.from([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5])};
const bins=corticalBins([{id:'analytic-cube',mesh:cube,kind:'bone'}]),grid=frames.map(row=>row.map(()=>[{part:0,inner:20,outer:45,sourceLo:20,sourceHi:45}]));
const a=refineBackCorticalDomain(frames,grid,bins,1),b=refineBackCorticalDomain(frames,grid,bins,1,a.cache);
const center=a.frames[0].reduce((best,q,i,row)=>Math.abs(q.dz)<Math.abs(row[best].dz)?i:best,0);
const middle=a.frames.flatMap((row,i)=>row[0].y>3&&row[0].y<7?[{y:row[0].y,mask:a.masks[0][i][center]}]:[]);
assert(middle.some(q=>q.mask.some(([lo,hi])=>lo<30&&hi>30)));assert.equal(b.receipt.newCortexEvaluations,0);assert.deepEqual(a.masks,b.masks);
const terminalCube={positions:Float32Array.from(cube.positions,(v,i)=>v+(i%3===1?13:0)),indices:cube.indices},terminalGrid=grid.map((row,i)=>i===grid.length-1?row.map(()=>[]):row),
 terminal=refineBackCorticalDomain(frames,terminalGrid,corticalBins([{id:'analytic-terminal',mesh:terminalCube,kind:'bone'}]),1),
 last=terminal.frames.length-1,tc=terminal.frames[last].reduce((best,q,i,row)=>Math.abs(q.dz)<Math.abs(row[best].dz)?i:best,0);
assert.equal(terminal.rays[0][last][tc].length,0);assert(terminal.masks[0][last][tc].some(([lo,hi])=>lo<30&&hi>30));
const result={analyticProtectedMesh:{...topo,verticesInsideProtectedCore:insideCore},betweenStationObstacle:{first:a.receipt,second:b.receipt,middle},terminalPadding:{y:terminal.frames[last][tc].y,rawRays:terminal.rays[0][last][tc],actualMask:terminal.masks[0][last][tc]}};
if(process.argv.length>4){
 const j=JSON.parse(gunzipSync(fs.readFileSync(process.argv[2])).toString()),r=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),d=JSON.parse(fs.readFileSync(process.argv[4],'utf8')),
  centers=Object.values(r.levels).map(v=>v.center).sort((a,b)=>a[1]-b[1]),zAt=y=>{let i=1;while(i<centers.length-1&&y>centers[i][1])i++;const a=centers[i-1],b=centers[i];return a[2]+(b[2]-a[2])*(y-a[1])/(b[1]-a[1]);};
 result.actualP52OldPoints=[];
 for(const id of ['L4','L5']){
  const p=d.pairs[id+'/multifidus'].muscleVerticesInsideBone.hits[0].pointMm,ob=j.objects.find(q=>q.id===id),
   bins=corticalBins([{id,kind:'bone',mesh:{positions:Float32Array.from(ob.p),indices:Uint32Array.from(ob.i)}}]),
   z=zAt(p[1]),rr=Math.hypot(p[0],p[2]-z),m=cortexProtectedIntervals(cortexSectionsAt(bins,p[1],z,true),p[0]/rr,(p[2]-z)/rr),protectedBy=m.filter(([a,b])=>rr>a&&rr<b);
  assert(protectedBy.length>0);result.actualP52OldPoints.push({bone:id,pointMm:p,radiusMm:rr,actualProtectedIntervals:protectedBy,priorDepthMm:d.pairs[id+'/multifidus'].muscleVerticesInsideBone.hits[0].depthMm});
 }
}
console.log(JSON.stringify(result,null,2));
