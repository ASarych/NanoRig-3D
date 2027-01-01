// One solved skeletal registration only. Read saved P61 ring profiles;
// compare exact original per-ray constants against prepared I9 profile.
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';import {fileURLToPath,pathToFileURL} from 'node:url';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS} from '../../src/anatomy.ts';
import {externalTargets} from '../../src/bodySoftTissue.ts';
import {prepareSagittalProfile,prepareExternalTorsoDepthAt,ringConstraint} from '../../src/skinSurfaceFit.ts';
import {fitDirectGirths} from '../../src/bodyGirthFit.ts';
import {UPPER_MUSCLE_PROFILES} from '../../src/upperMuscleProfiles.ts';
import {TRUNK_SHEET_FIT} from '../../src/trunkMuscleFit.ts';
import {ABDOMINAL_WALL_FIT} from '../../src/abdominalWallFit.ts';
const full=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),sha=process.argv[3]??'a78fad3dd7f7f51012f36df68ebfa22bc0d08f36';
async function oldModule(name){const p=fileURLToPath(new URL('../../src/.i8-'+name+'.ts',import.meta.url));
 try{writeFileSync(p,execFileSync('git',['show',sha+':src/'+name+'.ts'],{cwd:fileURLToPath(new URL('../..',import.meta.url)),encoding:'utf8'}));return await import(pathToFileURL(p).href);}
 finally{try{unlinkSync(p);}catch{}}}
const old=await oldModule('skinSurfaceFit'),oldGirth=(await oldModule('bodyGirthFit')).fitDirectGirths;
let t=performance.now();const r=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,sexProfile:'female',femurLength:0,adiposity:0,breastVolumeMl:0}),e=externalTargets(r),rigMs=performance.now()-t;
const rings=full.diagnostics.rings.find(q=>q.id==='torso').rings,ys=rings.flatMap(q=>Array.from({length:64},(_,j)=>q.p[1]+(j-31.5)*.19));
function cmp(a,b){let count=0,mismatch=0,max=0;function run(x,y){if(typeof x==='number'){count++;if(!Object.is(x,y)){mismatch++;max=Math.max(max,Math.abs(x-y));}}
 else if(x&&typeof x==='object')for(const k of Object.keys(x))run(x[k],y?.[k]);else if(x!==y)mismatch++;}run(a,b);return {count,bitMismatch:mismatch,maxMm:max,exact:JSON.stringify(a)===JSON.stringify(b)};}
t=performance.now();const a=ys.map(y=>[old.sagittalProfile(r,y),old.externalTorsoDepthAt(r,e,y)]),oldMs=performance.now()-t;
t=performance.now();const sag=prepareSagittalProfile(r),dep=prepareExternalTorsoDepthAt(r,e),b=ys.map(y=>[sag(y),dep(y)]),newMs=performance.now()-t;
const constraints=rings.filter((_,i)=>i%6===0).map(q=>{const st={p:q.p,a:(q.radial[0]+q.radial[32])/2,b:(q.radial[16]+q.radial[48])/2,region:'torso'};return [old.ringConstraint(r,st,'torso',undefined,q.support,64),ringConstraint(r,st,'torso',undefined,q.support,64)];});
const constraintDelta=cmp(constraints.map(q=>q[0]),constraints.map(q=>q[1]));
const pelvic=full.diagnostics.rings.find(q=>q.id==='pelvic.chart').rings,frames=pelvic.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis})),tags=pelvic.map(q=>q.tag),
 cs=pelvic.map(q=>({target:q.radial.slice(),support:q.support,nominalSAT:q.nominalSAT??q.radial.map(()=>8),skinNormal:q.skinNormal??q.radial.map(()=>1.8),minimumSAT:q.minimumSAT??q.radial.map(()=>2),lower:q.support.map((v,j)=>v+(q.skinNormal?.[j]??1.8)+(q.minimumSAT?.[j]??2)),navelTarget:0})),
 initial=pelvic.map(q=>({skin:q.radial.slice(),fat:q.radial.map((v,j)=>v-(q.skinNormal?.[j]??1.8)),inner:q.support.slice(),fatMeanMm:q.fatMm??8,skinMeanMm:q.skinMm??1.8,maxSupportResidualMm:0}));
t=performance.now();const x=oldGirth(r,structuredClone(cs),frames,tags,structuredClone(initial),true),girthOldMs=performance.now()-t;
t=performance.now();const y=fitDirectGirths(r,structuredClone(cs),frames,tags,structuredClone(initial),true),girthNewMs=performance.now()-t;
const upper=2*['Pectoralis major','Trapezius'].reduce((n,k)=>n+UPPER_MUSCLE_PROFILES.torso[k].rows.reduce((a,row)=>a+row[3].length,0),0),trunk=2*['Serratus anterior','Latissimus dorsi'].reduce((n,k)=>n+TRUNK_SHEET_FIT[k].rows.length,0),
 spans=Object.values(ABDOMINAL_WALL_FIT.layers),lo=Math.min(...spans.map(q=>q[0][0])),hi=Math.max(...spans.map(q=>q.at(-1)[0])),abd=2*(Math.ceil((hi-lo)/7)+1)*65;
console.log(JSON.stringify({rigMs,queries:ys.length,oldMs,newMs,profileDelta:cmp(a,b),constraintDelta,girthDelta:cmp(x,y),girthOldMs,girthNewMs,sourceCallBudget:{upperRays:upper,trunkRowsApprox:trunk,abdominalRays:abd,totalApprox:upper+trunk+abd},note:'Exact existing P61 profile input, skeleton registration only. Profile constants tested on 4416 source-height-like queries; fixed torso constraint samples and constructed one pelvic numerical girth fit. No anatomy mesh generation. Call budget from source row counts; latissimus truncation makes trunk approximate. Do not claim full-workflow timing from microbench.'}));
