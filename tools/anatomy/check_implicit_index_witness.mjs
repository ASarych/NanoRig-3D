// One actual geometry-only sacrum, compared to stored P54 bone geometry.
// All other comparison supports are read from stored P54, never rebuilt.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS,extractAnatomyLayer} from '../../src/anatomy.ts';
import {sampleSacrumField} from '../../src/pelvis.ts';
import {actualRingSupport} from '../../src/bodyEnvelope.ts';
import {corticalBins,cortexSectionsAt,cortexFromSections} from '../../src/abdominalWall.ts';
import {indexedTissueSurface} from '../../src/implicitSurface.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),old=load(process.argv[2]),full=load(process.argv[3]),r=solveAnatomyRig(FEMALE_90_60_90_PARAMS);
const baseline=old.objects.find(o=>o.id==='sacrum');
let t=performance.now();const s=sampleSacrumField(r,1.05),m=extractAnatomyLayer(s.volume,'bone','#ffffff',s.localEvaluate,{geometryOnly:true}),p=m.positions.slice(),o=[r.body.pelvis[0],r.body.pelvis[1],r.body.left.hip[2]];
for(let i=0;i<p.length;i+=3)p.set(s.world([p[i],p[i+1],p[i+2]]),i);
const positions=p.map((v,i)=>v+o[i%3]),buildMs=performance.now()-t;
let maxPositionDeltaMm=0,idxMismatch=0;
for(let i=0;i<positions.length;i++)maxPositionDeltaMm=Math.max(maxPositionDeltaMm,Math.abs(positions[i]-baseline.p[i]));
for(let i=0;i<m.indices.length;i++)if(m.indices[i]!==baseline.i[i])idxMismatch++;
const geometry={vertices:positions.length/3,triangles:m.indices.length/3,baselineVertices:baseline.p.length/3,baselineTriangles:baseline.i.length/3,maxPositionDeltaMm,idxMismatch,normalCount:m.normals.length,colorCount:m.colors.length,buildMs};
const meshes=old.objects.filter(o=>o.kind==='bone'&&(/^[CTL]\d+$/.test(o.id)||o.id==='sacrum'||o.id.startsWith('left.rib')||['left.osCoxae','left.scapula','left.clavicle','left.humerus'].includes(o.id))).map(o=>({id:o.id,positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}));
const rings=full.diagnostics.rings.find(q=>q.id==='torso').rings.filter(q=>q.p[1]>=880&&q.p[1]<=1340).filter((_,i)=>i%3===0),rows=rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,a:180,b:180,region:'torso'}));
const directions=Array.from({length:64},(_,i)=>[Math.cos(2*Math.PI*i/64),Math.sin(2*Math.PI*i/64)]);
t=performance.now();const legacy=rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,meshes,12)),legacyRingMs=performance.now()-t;
t=performance.now();const indexed=rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,meshes,12,true)),indexedRingMs=performance.now()-t;
const delta=legacy.flatMap((a,i)=>a.map((v,j)=>Math.abs(v-indexed[i][j])));
const obstacles=meshes.map(mesh=>({id:mesh.id,kind:'bone',mesh}));
t=performance.now();const a=corticalBins(obstacles),legacyBinMs=performance.now()-t;
for(const m of meshes)m.queryIndexed=true;
t=performance.now();const b=corticalBins(obstacles),indexedBinMs=performance.now()-t;
const query=b=>rows.map(q=>{const s=cortexSectionsAt(b,q.p[1],q.p[2]);return directions.map(([x,z])=>cortexFromSections(s,x,z));});
t=performance.now();const before=query(a),legacySectionMs=performance.now()-t;
t=performance.now();const after=query(b),indexedSectionMs=performance.now()-t;
let intervalMismatch=0,intervalCount=0,maxEndpointDeltaMm=0;
for(let i=0;i<before.length;i++)for(let j=0;j<before[i].length;j++){const a=before[i][j],b=after[i][j];if(a.length!==b.length){intervalMismatch++;continue;}for(let k=0;k<a.length;k++){intervalCount++;if(a[k][3]!==b[k][3])intervalMismatch++;maxEndpointDeltaMm=Math.max(maxEndpointDeltaMm,Math.abs(a[k][0]-b[k][0]),Math.abs(a[k][1]-b[k][1]));}}
const indexBytes=meshes.reduce((a,m)=>a+indexedTissueSurface(m).storedBytes,0);
console.log(JSON.stringify({geometry,objects:meshes.length,triangles:meshes.reduce((a,m)=>a+m.indices.length/3,0),planes:rows.length,radialRays:rows.length*64,ringMaxDeltaMm:Math.max(...delta),ringMeanDeltaMm:delta.reduce((a,b)=>a+b,0)/delta.length,intervalMismatch,intervalCount,maxEndpointDeltaMm,indexBytes,timingsMs:{legacyRingMs,indexedRingMs,legacyBinMs,indexedBinMs,legacySectionMs,indexedSectionMs},limitations:'Stored P54 bone supports, P61 native torso planes. Geometry-only sacrum generated once; baseline never rebuilt. Indexed ring time includes construction; subsequent bin time reuses it. No full exterior generated.'}));
