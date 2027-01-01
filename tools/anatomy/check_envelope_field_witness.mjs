// Exact previous committed field evaluator vs I4 on stored native
// P61 rings. No anatomical geometry generation or tessellation.
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';import {fileURLToPath,pathToFileURL} from 'node:url';
import {prepareEnvelopeFieldProbe} from '../../src/bodyEnvelope.ts';
const p61=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),sha=process.argv[3]??'23bf68787a8d32214f6885694a04a11ccb2f521b',
 path=fileURLToPath(new URL('../../src/.i3-field-witness.ts',import.meta.url));
let baseline;
try{
 const old=execFileSync('git',['show',sha+':src/bodyEnvelope.ts'],{cwd:fileURLToPath(new URL('../..',import.meta.url)),encoding:'utf8'});
 writeFileSync(path,old+'\nexport function baselineFieldProbe(part:EnvelopePart){const f=partField(part);return (p:Vec3,skinOnly=true)=>fieldsAt(f,...p,skinOnly);}\n');
 baseline=(await import(pathToFileURL(path).href)).baselineFieldProbe;
}finally{try{unlinkSync(path);}catch{}}
const all=[],out=[];
for(const q of p61.diagnostics.rings){
 const id=q.id,region=id==='torso'?'torso':id==='pelvic.chart'?'hip':id.endsWith('.foot')?'foot':id.endsWith('.arm')?'upperArm':'thigh';
 const rings=q.rings.map(r=>({...r,skin:r.radial,inner:r.support,fat:r.radial.map((v,j)=>Math.max(r.support[j],v-(r.skinMm??1.8)))}));
 const part={id,region,rings,skinMesh:{},fatMesh:{},horizontalSections:id.endsWith('.leg')||id==='pelvic.chart',sagittalSections:id.endsWith('.foot')},
  a=baseline(part),b=prepareEnvelopeFieldProbe(part,true),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const r of rings){const radius=Math.max(...r.skin)+8;for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],r.p[j]-radius);hi[j]=Math.max(hi[j],r.p[j]+radius);}}
 // Fixed grid at physical resolution, deterministically sub-sample
 // only x/z axes to bound work, keep real repeated y/z planes.
 const step=5,counts=lo.map((v,j)=>Math.round((hi[j]-v)/step)+1),stride=Math.max(1,Math.ceil(Math.sqrt(counts[0]*counts[1]*counts[2]/65000)));
 const points=[];
 for(let i=0;i<counts[0];i+=stride)for(let j=0;j<counts[1];j++)for(let k=0;k<counts[2];k+=stride)points.push([lo[0]+i*step,lo[1]+j*step,lo[2]+k*step]);
 let t=performance.now();const before=points.map(p=>a(p,true)[0]),oldMs=performance.now()-t;
 t=performance.now();const after=points.map(p=>b(p,true)[0]),newMs=performance.now()-t;
 let max=0,mismatch=0,signMismatch=0;
 for(let i=0;i<before.length;i++){max=Math.max(max,Math.abs(before[i]-after[i]));if(!Object.is(before[i],after[i]))mismatch++;if((before[i]<0)!==(after[i]<0))signMismatch++;}
 let fallbackMax=0,fallbackMismatch=0;
 for(let i=0;i<points.length;i+=Math.max(1,Math.floor(points.length/250))){const x=a(points[i],false),y=b(points[i],false);for(let k=0;k<3;k++){fallbackMax=Math.max(fallbackMax,Math.abs(x[k]-y[k]));if(!Object.is(x[k],y[k]))fallbackMismatch++;}}
 out.push({id,points:points.length,oldMs,newMs,maxDeltaMm:max,bitMismatch:mismatch,signMismatch,fallbackMaxMm:fallbackMax,fallbackMismatch});
}
console.log(JSON.stringify({baselineSource:sha,parts:out,totalPoints:out.reduce((n,p)=>n+p.points,0),oldMs:out.reduce((n,p)=>n+p.oldMs,0),newMs:out.reduce((n,p)=>n+p.newMs,0),maxDeltaMm:Math.max(...out.map(p=>p.maxDeltaMm)),bitMismatch:out.reduce((n,p)=>n+p.bitMismatch,0),signMismatch:out.reduce((n,p)=>n+p.signMismatch,0),note:'Stored actual P61 skin ring radii and frames. Auxiliary all-layer fallback uses constructed fat/inner radius arrays only to check arithmetic, not anatomy measurement. Previous I3 exact source loaded in ephemeral module and removed. No geometry generated.'}));
