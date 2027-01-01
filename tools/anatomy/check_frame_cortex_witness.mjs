// Actual saved P61 lower cortical meshes and P54 humerus. No new
// anatomy: exact original arbitrary-frame section/clearance vs I11.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {boneSection,frame,ringClearance} from '../../src/bodySoftTissue.ts';
import {corticalFrameIndex} from '../../src/frameSupportIndex.ts';
import {move} from '../../src/postcranial.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),lower=load(process.argv[2]),upper=load(process.argv[3]),full=load(process.argv[4]);
const j=lower.body.left??full.body.left,body=full.body.left,
 thigh=frame(j.hip,j.knee,'left'),arm=frame(body.shoulder,body.elbow,'left');
const objects=[
 {source:lower,id:'left.femur',f:thigh,lo:0,hi:thigh.length},
 {source:lower,id:'left.osCoxae',f:thigh,lo:-130,hi:100},
 {source:lower,id:'sacrum',f:thigh,lo:-140,hi:70},
 {source:upper,id:'left.humerus',f:arm,lo:0,hi:arm.length},
];
const out=[];
for(const {source,id,f,lo,hi}of objects){
 const o=source.objects.find(q=>q.id===id);if(!o)throw Error(id);
 const a={positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)},b={...a,queryIndexed:true};
 const queries=Array.from({length:64},(_,i)=>move(move(f.a,f.axis,lo+(hi-lo)*i/63),f.lat,3*Math.sin(i*.6)));
 let t=performance.now();const before=queries.map(p=>boneSection(a,p,f)),oldSectionMs=performance.now()-t;
 t=performance.now();const after=queries.map(p=>boneSection(b,p,f)),newSectionMs=performance.now()-t;
 const clearance=m=>queries.map((p,i)=>{const ring={p:move(p,f.lat,22+3*Math.sin(i*.7)),a:12,b:18,u:f.lat,v:f.ap};return {shift:ringClearance(ring,m,f),p:ring.p};});
 t=performance.now();const c=clearance(a),oldClearanceMs=performance.now()-t;
 t=performance.now();const d=clearance(b),newClearanceMs=performance.now()-t;
 let mismatch=0,maxDelta=0,hullPoints=0;
 for(let i=0;i<before.length;i++){
  if(before[i].length!==after[i].length){mismatch++;continue;}hullPoints+=before[i].length;
  for(let k=0;k<before[i].length;k++)for(let q=0;q<2;q++){const x=before[i][k][q],y=after[i][k][q];if(!Object.is(x,y))mismatch++;maxDelta=Math.max(maxDelta,Math.abs(x-y));}
 }
 for(let i=0;i<c.length;i++)for(const [x,y]of [[c[i].shift,d[i].shift],...c[i].p.map((v,k)=>[v,d[i].p[k]])]){if(!Object.is(x,y))mismatch++;maxDelta=Math.max(maxDelta,Math.abs(x-y));}
 const index=corticalFrameIndex(b,f),triCandidates=queries.reduce((s,p)=>s+index.triangles(p).length,0),vertexCandidates=queries.reduce((s,p)=>s+index.vertices(p,8).length,0);
 out.push({id,queries:queries.length,triangles:a.indices.length/3,vertices:a.positions.length/3,hullPoints,mismatch,maxDeltaMm:maxDelta,oldSectionMs,newSectionMs,oldClearanceMs,newClearanceMs,triCandidates,bruteTriCandidates:queries.length*a.indices.length/3,vertexCandidates,bruteVertexCandidates:queries.length*a.positions.length/3,indexBytes:index.storedBytes});
}
console.log(JSON.stringify({objects:out,queries:out.reduce((s,p)=>s+p.queries,0),oldMs:out.reduce((s,p)=>s+p.oldSectionMs+p.oldClearanceMs,0),newMs:out.reduce((s,p)=>s+p.newSectionMs+p.newClearanceMs,0),mismatch:out.reduce((s,p)=>s+p.mismatch,0),maxDeltaMm:Math.max(...out.map(p=>p.maxDeltaMm)),note:'Actual stored P61 lower bones/P54 humerus, registered thigh/arm frames, 64 physical stations per bone and small off-axis offsets. Indexed first-use setup included. Same hull and clearance calculations; no new anatomy or full generation.'}));
