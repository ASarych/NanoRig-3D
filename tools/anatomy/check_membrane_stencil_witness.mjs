// Same registered actual P61 source rings and fixed numerical bounds.
// Compare exact previous I5 solver source vs optimized I6 arithmetic.
// No skeleton, muscle, volume or external mesh generation.
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';import {fileURLToPath,pathToFileURL} from 'node:url';
import {solveSkinRings} from '../../src/skinSurfaceFit.ts';
import {solveAbsoluteSkinMembrane} from '../../src/absoluteSkinMembrane.ts';
const full=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),sha=process.argv[3]??'91f80e98310c85ae90c233857c62388f35257590';
async function oldModule(name){
 const path=fileURLToPath(new URL('../../src/.i5-'+name+'.ts',import.meta.url));
 try{const s=execFileSync('git',['show',sha+':src/'+name+'.ts'],{cwd:fileURLToPath(new URL('../..',import.meta.url)),encoding:'utf8'});writeFileSync(path,s);return await import(pathToFileURL(path).href);}
 finally{try{unlinkSync(path);}catch{}}
}
const oldSkin=(await oldModule('skinSurfaceFit')).solveSkinRings,oldAbsolute=(await oldModule('absoluteSkinMembrane')).solveAbsoluteSkinMembrane;
function compare(a,b){let max=0,mismatch=0,numbers=0;
 function visit(x,y){if(typeof x==='number'){numbers++;if(!Object.is(x,y)){mismatch++;max=Math.max(max,Math.abs(x-y));}}
 else if(x&&typeof x==='object'){for(const k of Object.keys(x))visit(x[k],y?.[k]);}
 else if(x!==y)mismatch++;}
 visit(a,b);return {numbers,maxDelta:max,bitMismatch:mismatch,serializedEqual:JSON.stringify(a)===JSON.stringify(b)};
}
const rows=[];
for(const part of full.diagnostics.rings){
 const id=part.id,torso=id==='torso',hip=id==='pelvic.chart',leg=id.endsWith('.leg'),arm=id.endsWith('.arm'),N=64,frames=part.rings.map(r=>({p:r.p,u:r.u,v:r.v,axis:r.axis})),
  waist=part.rings.find(q=>q.tag==='waistcircumference')?.p[1]??full.body.lumbar[1],region=torso?'femaleTorso':leg?'femaleLeg':arm?'arm':undefined;
 const constraints=part.rings.map((r,i)=>{
  const sat=r.nominalSAT??r.radial.map(()=>8),skin=r.skinNormal??r.radial.map(()=>1.8),minimum=r.minimumSAT??sat.map(v=>Math.max(.12,v*.3)),
    target=r.radial.map((v,j)=>Math.max(1,v+2.5*Math.sin((i+1)*.31)*Math.cos(j*2*Math.PI/N))),
    lower=r.support.map((v,j)=>Math.max(1,v+minimum[j]+skin[j])),
    upper=target.map((v,j)=>j%11===0?Math.max(lower[j],v+5):Infinity);
  return {target,support:r.support,nominalSAT:sat,minimumSAT:minimum,skinNormal:skin,lower,upper,navelTarget:0,slopeLimit:.27,tensionScale:1,curvatureRegion:region,
   ...(torso?{posteriorBandRange:[full.superiorIliacCrestY-60,full.body.thoraxLow[1]+55],posteriorWaistRange:[waist-35,waist+20]}:{})};
 });
 let t=performance.now();const a=oldSkin(constraints,frames.map(f=>f.p),N),oldInitMs=performance.now()-t;
 t=performance.now();const b=solveSkinRings(constraints,frames.map(f=>f.p),N,{fast:true}),newInitMs=performance.now()-t;
 const aInit=compare(a,b);
 t=performance.now();const x=oldAbsolute(constraints,frames,a,{direct:!arm}),oldAbsoluteMs=performance.now()-t;
 t=performance.now();const y=solveAbsoluteSkinMembrane(constraints,frames,b,{direct:!arm,fast:true}),newAbsoluteMs=performance.now()-t;
 rows.push({id,rings:frames.length,rays:N*frames.length,initial:aInit,absolute:compare(x,y),oldInitMs,newInitMs,oldAbsoluteMs,newAbsoluteMs});
}
console.log(JSON.stringify({baselineSource:sha,rows,oldInitMs:rows.reduce((n,r)=>n+r.oldInitMs,0),newInitMs:rows.reduce((n,r)=>n+r.newInitMs,0),oldAbsoluteMs:rows.reduce((n,r)=>n+r.oldAbsoluteMs,0),newAbsoluteMs:rows.reduce((n,r)=>n+r.newAbsoluteMs,0),note:'Actual saved P61 physical rings and measured support/SAT/skin arrays; target and upper bounds are constructed deterministic numerical perturbations to exercise identical solvers, not a regenerated specimen. Old I5 source loaded transiently; no full or inner geometry.'}));
