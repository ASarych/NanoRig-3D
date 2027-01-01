// Existing actual P54 supports, P61 native torso planes, and one
// deterministic physical clipping predicate derived from those rings.
// No generation; compare previous query-only predicate to exact mask.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {actualRingSupport} from '../../src/bodyEnvelope.ts';
import {indexedTissueSurface,emptyMesh} from '../../src/implicitSurface.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),old=load(process.argv[2]),full=load(process.argv[3]);
const ids=['sacrum','left.osCoxae','left.scapula','left.clavicle','left.humerus','left.muscle.trapezius','left.muscle.latissimus_dorsi','left.muscle.rhomboid','left.muscle.levator_scapulae','left.muscle.serratus_anterior','left.muscle.quadratus_lumborum','left.muscle.supraspinatus','left.muscle.infraspinatus','left.muscle.teres_major','left.muscle.teres_minor','left.muscle.subscapularis'];
const mesh=old.objects.filter(o=>ids.includes(o.id)).map(o=>({id:o.id,positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)})),surfaces=mesh.map(indexedTissueSurface);
const rings=full.diagnostics.rings.find(q=>q.id==='torso').rings,rows=rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,a:220,b:220,region:'torso'})),
 measured=rings.map(q=>({y:q.p[1],halfWidth:Math.max(q.radial[0],q.radial[32])+12}));
let calls=0;
const predicate=p=>{
 calls++;let i=measured.findIndex(q=>q.y>=p[1]);if(i<0)i=measured.length-1;
 const a=measured[Math.max(0,i-1)],b=measured[i],t=Math.max(0,Math.min(1,(p[1]-a.y)/Math.max(.001,b.y-a.y))),
 width=a.halfWidth+(b.halfWidth-a.halfWidth)*t;
 return Math.abs(p[0])<=width;
};
// Exact I9 support wrapper semantics. Every visited triangle calls the
// original predicate on all three vertices, without a precomputed mask.
const previous=surfaces.map(s=>({...emptyMesh(),implicit:{...s,visitTriangles(f,l,h,o){s.visitTriangles((a,b,c)=>{if(predicate(a)&&predicate(b)&&predicate(c))f(a,b,c);},l,h,o);}}}));
const run=inputs=>rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,inputs,12,true,true));
let t=performance.now();const a=run(previous),oldQueryMs=performance.now()-t,oldPredicateCalls=calls;
calls=0;t=performance.now();const masked=surfaces.map(s=>({...emptyMesh(),implicit:s.subset(predicate)})),maskBuildMs=performance.now()-t,newPredicateCalls=calls;
t=performance.now();const b=run(masked),queryMs=performance.now()-t;
let max=0,mismatch=0;for(let i=0;i<a.length;i++)for(let j=0;j<a[i].length;j++){max=Math.max(max,Math.abs(a[i][j]-b[i][j]));if(!Object.is(a[i][j],b[i][j]))mismatch++;}
console.log(JSON.stringify({objects:mesh.length,vertices:mesh.reduce((n,m)=>n+m.positions.length/3,0),triangles:mesh.reduce((n,m)=>n+m.indices.length/3,0),selectedFaces:masked.reduce((n,m)=>n+m.implicit.virtualTriangles,0),planes:rows.length,rays:rows.length*64,maxDeltaMm:max,bitMismatch:mismatch,oldPredicateCalls,newPredicateCalls,oldQueryMs,maskBuildMs,queryMs,newTotalMs:maskBuildMs+queryMs,maskBytes:masked.reduce((n,m)=>n+m.implicit.storedBytes,0),note:'Actual stored P54 geometry and P61 torso planes; predicate uses a deterministic interpolated physical breadth to exercise exact clipping, not a new clinical fit. Shared base index excluded from both timings. Old I9 query-only predicate vs exact one-time mask; no geometry generation.'}));
