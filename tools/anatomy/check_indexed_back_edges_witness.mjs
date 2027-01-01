// One actual I16 left back formula from saved P54 cortex and P61
// target parameters, no detailed/full regeneration.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {buildBackLayers} from '../../src/backLayers.ts';
import {corticalBins,cortexSectionsAt,cortexFromSections} from '../../src/abdominalWall.ts';
import {actualRingSupport} from '../../src/bodyEnvelope.ts';
const load=p=>JSON.parse(gunzipSync(readFileSync(p))),old=load(process.argv[2]),full=load(process.argv[3]),r=solveAnatomyRig(FEMALE_90_60_90_PARAMS);
const mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),
 isBone=id=>/^[CTL]\d+$/.test(id)||id==='sacrum'||id.startsWith('left.rib')||['left.humerus','left.scapula','left.clavicle','left.osCoxae'].includes(id),
 bones=new Map(old.objects.filter(o=>o.kind==='bone'&&isBone(o.id)).map(o=>[o.id,mesh(o)])),
 cartilage=old.objects.filter(o=>o.kind==='bone'&&!isBone(o.id)).map(o=>({id:o.id,...mesh(o),kind:o.id.endsWith('discBelow')?'disc':o.id.includes('costalCartilage')?'costal':'articular',side:'left',boneIds:o.id.includes('shoulder')?['left.scapula','left.humerus']:[]})),
 names=['Quadratus lumborum','Serratus anterior','Supraspinatus','Infraspinatus','Teres minor','Subscapularis','Teres major'],
 otherDeep=names.map(name=>{const id='left.muscle.'+name.toLowerCase().replaceAll(' ','_'),o=old.objects.find(q=>q.id===id);if(!o)throw Error(id);return {id,name,...mesh(o)};}),
 groups=['Multifidus','Erector spinae','Rhomboid','Levator scapulae'],reference=Object.fromEntries(groups.map(name=>[name,full.diagnostics.muscles.sourceTrunk.find(q=>q.name===name)])),
 targets=Object.fromEntries(groups.map(name=>[name,{volume:reference[name].targetMl,model:'Saved exact P61 target',r2:null}])),origins=Object.fromEntries(groups.map(name=>[name,reference[name].origin])),insertions=Object.fromEntries(groups.map(name=>[name,reference[name].insertion]));
const phaseTimings={};let t=performance.now();const derived=buildBackLayers(r,'left',bones,cartilage,otherDeep,targets,origins,insertions,true,phaseTimings),implicitBuildMs=performance.now()-t;
const current=derived.filter(m=>m.implicit),past=current.map(m=>{const o=old.objects.find(q=>q.id===m.id);return {...mesh(o),id:o.id};});
const volume=current.map((m,i)=>({id:m.id,baselineMl:reference[m.name].actualMl,actualMl:m.actualVolumeMl,volumeDeltaMl:m.actualVolumeMl-reference[m.name].actualMl,baselineTriangles:past[i].indices.length/3,virtualTriangles:m.implicit.virtualTriangles,materializedTriangles:m.indices.length/3,typedStoredBytes:m.implicit.storedBytes,savedMeshBufferBytes:past[i].positions.byteLength+past[i].indices.byteLength,lumbarReference:JSON.parse(reference[m.name].reference.lumbarMRI).actualMl,lumbarActual:JSON.parse(m.reference.lumbarMRI).actualMl}));
const allRings=full.diagnostics.rings.find(q=>q.id==='torso').rings,selected=allRings.filter(q=>q.p[1]>=880&&q.p[1]<=1340).filter((_,i)=>i%3===0),directions=Array.from({length:64},(_,i)=>[Math.cos(2*Math.PI*i/64),Math.sin(2*Math.PI*i/64)]);
const rows=selected.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis,a:180,b:180,region:'torso'}));
t=performance.now();const beforeRing=rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,past,12)),detailedRingMs=performance.now()-t;
t=performance.now();const afterRing=rows.map(q=>actualRingSupport(q,q.axis,q.u,q.v,current,12)),implicitRingMs=performance.now()-t;
const ringDelta=beforeRing.flatMap((q,i)=>q.map((v,j)=>Math.abs(v-afterRing[i][j])));
t=performance.now();const oldBins=corticalBins(past.map(mesh=>({id:mesh.id,kind:'deep',mesh}))),detailedBinMs=performance.now()-t;
t=performance.now();const newBins=corticalBins(current.map(mesh=>({id:mesh.id,kind:'deep',mesh}))),implicitBinMs=performance.now()-t;
const query=b=>rows.map(q=>{const s=cortexSectionsAt(b,q.p[1],q.p[2]);return directions.map(([x,z])=>cortexFromSections(s,x,z));});
t=performance.now();const before=query(oldBins),detailedSectionMs=performance.now()-t;
t=performance.now();const after=query(newBins),implicitSectionMs=performance.now()-t;
let intervalMismatch=0,maxEndpointDeltaMm=0,intervalCount=0;
for(let i=0;i<before.length;i++)for(let j=0;j<before[i].length;j++){const a=before[i][j],b=after[i][j];if(a.length!==b.length){intervalMismatch++;continue;}for(let k=0;k<a.length;k++){intervalCount++;if(a[k][3]!==b[k][3])intervalMismatch++;maxEndpointDeltaMm=Math.max(maxEndpointDeltaMm,Math.abs(a[k][0]-b[k][0]),Math.abs(a[k][1]-b[k][1]));}}
const domain=current.map(m=>({id:m.id,exact:JSON.stringify(JSON.parse(m.reference.continuousCorticalDomain))===JSON.stringify(JSON.parse(reference[m.name].reference.continuousCorticalDomain)),actual:JSON.parse(m.reference.continuousCorticalDomain)}));
console.log(JSON.stringify({model:'actual I19 left P61-equivalent implicit back, saved detailed reference',phaseTimings,domain,rowStats:current.map(m=>({id:m.id,...m.implicit.queryCacheStats?.()})),volume,selectedPlanes:rows.length,radialRays:rows.length*64,ringMaxDeltaMm:Math.max(...ringDelta),ringMeanDeltaMm:ringDelta.reduce((a,b)=>a+b,0)/ringDelta.length,intervalMismatch,intervalCount,maxEndpointDeltaMm,timingsMs:{implicitBuildMs,detailedRingMs,implicitRingMs,detailedBinMs,implicitBinMs,detailedSectionMs,implicitSectionMs},limitations:'No detailed regeneration, therefore build-time A/B not measured. Saved P54 triangles and P61 actual volumes; same anatomical inputs and original lattice. No full exterior generated.'}));
