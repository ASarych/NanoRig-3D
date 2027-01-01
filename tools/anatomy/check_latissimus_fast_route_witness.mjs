// One actual saved left humeral/rotator cuff/body wall obstacle set
// and the real emitted LD muscle-cap points. Same footprint and route
// old vs new query machinery, no muscle or full body regeneration.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {frame} from '../../src/bodySoftTissue.ts';
import {shoulderMuscleFootprints} from '../../src/shoulderFootprints.ts';
import {routeLatissimusTendon} from '../../src/latissimusRoute.ts';
import {difference,move} from '../../src/postcranial.ts';
const stored=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,sexProfile:'female',femurLength:0,adiposity:0,breastVolumeMl:0}),
 spec=r.longBones.find(q=>q.id==='left.humerus'),j=r.body.left,sh=frame(j.shoulder,j.elbow,'left'),
 mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),
 bone=mesh(stored.objects.find(o=>o.id==='left.humerus')),add=(a,b)=>move(a,b,1),mul=(a,t)=>move([0,0,0],a,t),
 target=add(move(sh.a,difference(sh.b,sh.a),.48),add(mul(sh.lat,25),mul(sh.ap,0)));
let nearest=target,best=Infinity;for(let i=0;i<bone.positions.length;i+=3){const q=[bone.positions[i],bone.positions[i+1],bone.positions[i+2]],d=Math.hypot(...difference(target,q));if(d<best){best=d;nearest=q;}}
const deltoid={bone:'left.humerus',point:nearest},
 ld=stored.objects.find(o=>o.id==='left.muscle.latissimus_dorsi'),pts=ld.p,capY=pts.filter((_,i)=>i%3===1).reduce((n,v)=>Math.max(n,v),-Infinity),cap=[];
for(let i=0;i<pts.length;i+=3)if(Math.abs(pts[i+1]-capY)<.02)cap.push([pts[i],pts[i+1],pts[i+2]]);
if(cap.length<2)throw Error('No actual saved belly cap');
const start=cap.reduce((p,q)=>add(p,mul(q,1/cap.length)),[0,0,0]),
 bones=['left.scapula','left.clavicle',...Array.from({length:7},(_,i)=>'left.rib'+(i+1))],
 muscles=['deltoid','teres_major','teres_minor','infraspinatus','supraspinatus','subscapularis','serratus_anterior','pectoralis_minor'],
 all=stored.objects.filter(o=>bones.includes(o.id)||muscles.includes(o.id.replace('left.muscle.',''))||o.id.startsWith('left.muscle.teres_major.tendon')).map(o=>({id:o.id,kind:bones.includes(o.id)?'bone':o.id==='left.muscle.deltoid'?'overlying':'deep',mesh:mesh(o)}));
const run=fast=>{
 let t=performance.now();const f=shoulderMuscleFootprints(spec,{...bone,queryIndexed:fast},'left',deltoid),footprintMs=performance.now()-t,
  obstacle=[{id:'left.humerus',kind:'bone',mesh:{...f.mesh,queryIndexed:fast}},...all.map(q=>({...q,mesh:{...q.mesh,queryIndexed:fast}}))];
 t=performance.now();const route=routeLatissimusTendon(f.surface,f.footprints.LD,start,cap,obstacle,f.reference.axialScale,f.reference.widthScale),routeMs=performance.now()-t;
 return {f,route,footprintMs,routeMs};
};
const a=run(false),b=run(true);
function compare(x,y){let pm=0,im=0,max=0;if(x.positions.length!==y.positions.length||x.indices.length!==y.indices.length)return {topologyMismatch:true,vertices:[x.positions.length/3,y.positions.length/3],triangles:[x.indices.length/3,y.indices.length/3]};
 for(let i=0;i<x.positions.length;i++){if(!Object.is(x.positions[i],y.positions[i]))pm++;max=Math.max(max,Math.abs(x.positions[i]-y.positions[i]));}for(let i=0;i<x.indices.length;i++)if(x.indices[i]!==y.indices[i])im++;
 return {vertices:x.positions.length/3,triangles:x.indices.length/3,positionMismatch:pm,indexMismatch:im,maxDeltaMm:max};}
console.log(JSON.stringify({obstacles:all.length+1,bellyCapPoints:cap.length,oldFootprintMs:a.footprintMs,newFootprintMs:b.footprintMs,oldRouteMs:a.routeMs,newRouteMs:b.routeMs,
 footprintMesh:compare(a.f.mesh,b.f.mesh),footprintReferenceEqual:JSON.stringify(a.f.reference)===JSON.stringify(b.f.reference),footprintCentersEqual:JSON.stringify(a.f.footprints)===JSON.stringify(b.f.footprints),
 routeMesh:compare(a.route.mesh,b.route.mesh),routeReferenceEqual:JSON.stringify(a.route.reference)===JSON.stringify(b.route.reference),oldRouteReference:a.route.reference,newRouteReference:b.route.reference,
 sectionCacheEntries:[a.f.surface.sectionCache.size,b.f.surface.sectionCache.size],note:'Actual saved P54 humeral cortex/rotator cuff/obstacles and LD belly cap, same registered P61 rig. Only the local footprint and distal tendon are evaluated once per path, no regenerated skeletal/muscle/full model.'}));
