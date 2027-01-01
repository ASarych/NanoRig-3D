// One actual implicit left-back tissue, then identical field queries with
// and without the new bounded row packets. Saved P54/P61 reference;
// no detailed or full generation.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {buildBackLayers} from '../../src/backLayers.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),old=load(process.argv[2]),full=load(process.argv[3]),r=solveAnatomyRig(FEMALE_90_60_90_PARAMS);
const mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),
 isBone=id=>/^[CTL]\d+$/.test(id)||id==='sacrum'||id.startsWith('left.rib')||['left.humerus','left.scapula','left.clavicle','left.osCoxae'].includes(id),
 bones=new Map(old.objects.filter(o=>o.kind==='bone'&&isBone(o.id)).map(o=>[o.id,mesh(o)])),
 cartilage=old.objects.filter(o=>o.kind==='bone'&&!isBone(o.id)).map(o=>({id:o.id,...mesh(o),kind:o.id.endsWith('discBelow')?'disc':o.id.includes('costalCartilage')?'costal':'articular',side:'left',boneIds:o.id.includes('shoulder')?['left.scapula','left.humerus']:[]})),
 names=['Quadratus lumborum','Serratus anterior','Supraspinatus','Infraspinatus','Teres minor','Subscapularis','Teres major'],
 otherDeep=names.map(name=>{const id='left.muscle.'+name.toLowerCase().replaceAll(' ','_'),o=old.objects.find(q=>q.id===id);if(!o)throw Error(id);return {id,name,...mesh(o)};}),
 groups=['Multifidus','Erector spinae','Rhomboid','Levator scapulae'],reference=Object.fromEntries(groups.map(name=>[name,full.diagnostics.muscles.sourceTrunk.find(q=>q.name===name)])),
 targets=Object.fromEntries(groups.map(name=>[name,{volume:reference[name].targetMl,model:'Saved exact P61 target',r2:null}])),origins=Object.fromEntries(groups.map(name=>[name,reference[name].origin])),insertions=Object.fromEntries(groups.map(name=>[name,reference[name].insertion]));
let t=performance.now();const derived=buildBackLayers(r,'left',bones,cartilage,otherDeep,targets,origins,insertions,true),implicitBuildMs=performance.now()-t;

const current=derived.filter(m=>m.implicit);
const planes=full.diagnostics.rings.find(q=>q.id==='torso').rings.filter(q=>q.p[1]>=880&&q.p[1]<=1340).filter((_,i)=>i%3===0);
const queries=planes.flatMap(q=>[0,.06,.12,.18,.27,.36,.45,.54].map(v=>q.p[1]+v));
const receipts=[];
for(const m of current){
 const q=m.implicit,run=cacheRows=>queries.map(y=>{const data=[];q.visitTriangles((a,b,c)=>{data.push(...a,...b,...c);},y,y,false,cacheRows);return Float32Array.from(data);});
 let t=performance.now();const before=run(false),uncachedMs=performance.now()-t;
 t=performance.now();const after=run(true),cachedMs=performance.now()-t;
 let max=0,mismatch=0,faces=0,coordinateCount=0;
 for(let i=0;i<before.length;i++){
  const a=before[i],b=after[i];if(a.length!==b.length){mismatch++;continue;}faces+=a.length/9;coordinateCount+=a.length;
  for(let j=0;j<a.length;j++){max=Math.max(max,Math.abs(a[j]-b[j]));if(!Object.is(a[j],b[j]))mismatch++;}
 }
 receipts.push({id:m.id,queries:queries.length,facesCompared:faces,coordinateCount,maxMm:max,bitMismatch:mismatch,uncachedMs,cachedMs,cache:m.implicit.queryCacheStats(),baselineMl:reference[m.name].actualMl,actualMl:m.actualVolumeMl,storedFieldBytes:m.implicit.storedBytes,virtualTriangles:m.implicit.virtualTriangles,materializedTriangles:m.indices.length/3});
}
console.log(JSON.stringify({model:'actual left P61-equivalent implicit back, same field cached/uncached',implicitBuildMs,queries:queries.length,receipts,limitations:'Each native P61 plane has eight distinct sub-mm query offsets to model irregular lateral registration within one lattice row. No claim the full workflow repeats all these queries at this cadence. Bounded transient query faces are not global internal mesh; cache budget reported separately from stored field payload.'}));
