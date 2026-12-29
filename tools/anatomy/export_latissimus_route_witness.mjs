// Regenerate only the newly formulated distal LD route on the actual
// saved left posterior source. No bone or muscle geometry re-generated.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {HumeralSurface} from '../../src/shoulderFootprints.ts';
import {routeLatissimusTendon} from '../../src/latissimusRoute.ts';
import {buildDeltoidTerminalWitness} from '../../src/bodySoftTissue.ts';
const prior=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),side='left',mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),id='left.muscle.latissimus_dorsi';
if(prior.model!=='actual-back-local'||prior.sexProfile!=='female')throw Error('Expected actual saved left posterior witness');
const j=prior.muscleWitness.find(o=>o.id===id),h=prior.objects.find(o=>o.id==='left.humerus'),m=prior.objects.find(o=>o.id===id),reference=JSON.parse(j.reference.humeralFootprints),point=j.insertion.point;
const rig=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,sexProfile:'female',femurLength:0,adiposity:0,breastVolumeMl:0}),spec=rig.longBones.find(o=>o.id==='left.humerus'),surface=new HumeralSurface(spec,mesh(h),side),local=surface.local(point),theta=surface.radial(local).theta,area=reference.centers.LD.targetAreaMm2,longAxis=37.1*reference.axialScale;
const footprint={attachment:j.insertion,local,theta,longAxisMm:longAxis,equivalentWidthMm:4*area/(Math.PI*longAxis),areaMm2:area,actualAxisEnds:[]};
const boneNames=['left.humerus','left.scapula','left.clavicle'],muscleNames=['deltoid','teres_major','teres_minor','infraspinatus','supraspinatus','subscapularis','serratus_anterior','pectoralis_minor'];
const obstacles=prior.objects.filter(o=>o.kind==='bone'&&(boneNames.includes(o.id)||o.id.startsWith('left.rib')&&Number(o.id.split('rib')[1])<=7)||o.kind==='muscle'&&muscleNames.includes(o.id.split('.').at(-1))||o.kind==='tendon'&&o.id.startsWith('left.muscle.teres_major.')).map(o=>({id:o.id,mesh:mesh(o),kind:o.kind==='bone'?'bone':o.id.endsWith('.deltoid')?'overlying':'deep'}));
let top=-Infinity;for(let i=1;i<m.p.length;i+=3)top=Math.max(top,m.p[i]);const cap=[];for(let i=0;i<m.p.length;i+=3)if(Math.abs(m.p[i+1]-top)<.02)cap.push(m.p.slice(i,i+3));
const start=cap.reduce((a,p)=>a.map((x,k)=>x+p[k]/cap.length),[0,0,0]);
const route=routeLatissimusTendon(surface,footprint,start,cap,obstacles,reference.axialScale,reference.widthScale);
const d=prior.muscleWitness.find(o=>o.id==='left.muscle.deltoid'),deltoid=buildDeltoidTerminalWitness(rig,side,mesh(h),d.origin,d.insertion,{volume:d.targetMl,model:'unchanged source target',r2:null},[route.mesh]);
console.log(JSON.stringify({model:'actual-latissimus-route-and-overlying-deltoid-on-saved-posterior',objects:[{id:id+'.tendon0',kind:'tendon',p:Array.from(route.mesh.positions),i:Array.from(route.mesh.indices)},{id:deltoid.id,kind:'muscle',p:Array.from(deltoid.positions),i:Array.from(deltoid.indices)}],reference:route.reference,deltoid:{actualMl:deltoid.actualVolumeMl,targetMl:deltoid.volumeTargetMl},unchangedInput:{start,capPoints:cap.length,obstacles:obstacles.map(o=>o.id),attachment:point}}));
