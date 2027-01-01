// I7 same actual P61 native ring geometry; only local solver arithmetic.
// No anatomy generation, no mesh extraction or old full re-run.
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';import {fileURLToPath,pathToFileURL} from 'node:url';
import {solvePosteriorSkinBand} from '../../src/posteriorSkinBand.ts';
import {projectSkinBending} from '../../src/skinBending.ts';
const full=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),sha=process.argv[3]??'a8faf34dc8a37bdb8599e1a09d227b7fe1365947';
async function oldModule(name){const path=fileURLToPath(new URL('../../src/.i6-'+name+'.ts',import.meta.url));
 try{writeFileSync(path,execFileSync('git',['show',sha+':src/'+name+'.ts'],{cwd:fileURLToPath(new URL('../..',import.meta.url)),encoding:'utf8'}));return await import(pathToFileURL(path).href);}
 finally{try{unlinkSync(path);}catch{}}}
const oldBand=(await oldModule('posteriorSkinBand')).solvePosteriorSkinBand,oldBend=(await oldModule('skinBending')).projectSkinBending;
function delta(a,b){let max=0,mismatch=0,count=0;function visit(x,y){if(typeof x==='number'){count++;if(!Object.is(x,y)){mismatch++;max=Math.max(max,Math.abs(x-y));}}
 else if(x&&typeof x==='object'){for(const k of Object.keys(x))visit(x[k],y?.[k]);}else if(x!==y)mismatch++;}visit(a,b);return {count,maxMm:max,bitMismatch:mismatch,equal:JSON.stringify(a)===JSON.stringify(b)};}
const rows=[];
for(const id of ['torso','left.leg']){
 const part=full.diagnostics.rings.find(q=>q.id===id),frames=part.rings.map(q=>({p:q.p,u:q.u,v:q.v,axis:q.axis})),
  N=64,skin=part.rings.map(q=>q.radial.slice()),constraints=part.rings.map(q=>({support:q.support,nominalSAT:q.nominalSAT??q.radial.map(()=>8),skinNormal:q.skinNormal??q.radial.map(()=>1.8),minimumSAT:q.minimumSAT??q.radial.map(()=>2),lower:q.support.map((v,j)=>v+(q.skinNormal?.[j]??1.8)+(q.minimumSAT?.[j]??2))}));
 const row={id,rings:frames.length,rays:N*frames.length};
 // The exact saved skin is the reference. Force a deterministic
 // local perturbation to exercise the curvature iterations.
 const v=skin.map((r,i)=>r.map((x,j)=>Math.max(constraints[i].lower[j],x+2.5*Math.sin(i*.7)*Math.cos(j*.9)))),upper=v.map((r,i)=>r.map((x,j)=>Math.max(constraints[i].lower[j],x+5))),floor=constraints.map(q=>q.lower),a=v.map(q=>q.slice()),b=v.map(q=>q.slice()),region=id==='torso'?'femaleTorso':'femaleLeg';
 let t=performance.now();const ar=oldBend(a,skin,upper,frames,region,floor),oldMs=performance.now()-t;
 t=performance.now();const br=projectSkinBending(b,skin,upper,frames,region,floor,true),newMs=performance.now()-t;
 row.bending={oldMs,newMs,...delta({a,receipt:ar},{a:b,receipt:br})};
 if(id==='torso'){
  const waist=part.rings.find(q=>q.tag==='waistcircumference').p[1],options={range:[full.superiorIliacCrestY-60,full.body.thoraxLow[1]+55],waist:[waist-35,waist+20]};
  t=performance.now();const pa=oldBand(frames,constraints,skin,undefined,options),oldBandMs=performance.now()-t;
  t=performance.now();const pb=solvePosteriorSkinBand(frames,constraints,skin,undefined,{...options,fast:true}),newBandMs=performance.now()-t;
  row.posterior={oldMs:oldBandMs,newMs:newBandMs,...delta(pa,pb),activeNodes:pa.receipt.activeNodes,iterations:pa.receipt.iterations};
 }
 rows.push(row);
}
console.log(JSON.stringify({baselineSource:sha,rows,note:'Existing P61 torso and female leg rings/actual soft tissue arrays; bending has controlled deterministic perturbation. Exact prior source, no new anatomy or tesselation.'}));
