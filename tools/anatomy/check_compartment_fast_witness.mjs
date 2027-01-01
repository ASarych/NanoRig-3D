// Actual P61 saved femoral and thigh muscle section polygons. Reuse
// those shapes as numerical input to I11/I12 packer, not a new body.
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {frame,boneSection,tissueSectionLoops} from '../../src/bodySoftTissue.ts';
import {packRadialCompartments} from '../../src/muscleCompartment.ts';
import {move} from '../../src/postcranial.ts';
const j=JSON.parse(gunzipSync(readFileSync(process.argv[2]))),full=JSON.parse(gunzipSync(readFileSync(process.argv[3]))),
 b=j.body.left??full.body.left,f=frame(b.hip,b.knee,'left'),N=32;
const mesh=o=>({positions:Float32Array.from(o.p),indices:Uint32Array.from(o.i)}),femur=mesh(j.objects.find(o=>o.id==='left.femur')),
 names=['rectus_femoris','vastus_medialis','sartorius','adductor_magnus','adductor_longus','adductor_brevis','gracilis','pectineus','biceps_femoris_long_head','biceps_femoris_short_head','semimembranosus','semitendinosus'],
 direct=['vastus_intermedius','vastus_lateralis'],
 objects=[...names,...direct].flatMap(n=>{const o=j.objects.find(q=>q.id==='left.muscle.'+n);return o?[{id:n,mesh:mesh(o)}]:[];});
const signed=p=>p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-a[1]*b[0];},0),
 centroid=p=>{const s=signed(p);let x=0,y=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],d=a[0]*b[1]-a[1]*b[0];x+=(a[0]+b[0])*d;y+=(a[1]+b[1])*d;}return [x/(3*s),y/(3*s)];},
 area=r=>r.reduce((a,v,i)=>a+v*r[(i+1)%N],0)*Math.sin(2*Math.PI/N)*.5;
const radius=(p,c,d)=>{let r=0;for(let i=0;i<p.length;i++){const a=[p[i][0]-c[0],p[i][1]-c[1]],e=[p[(i+1)%p.length][0]-p[i][0],p[(i+1)%p.length][1]-p[i][1]],den=d[0]*e[1]-d[1]*e[0];if(Math.abs(den)<1e-10)continue;const t=(a[0]*e[1]-a[1]*e[0])/den,h=(a[0]*d[1]-a[1]*d[0])/den;if(t>0&&h>=0&&h<=1)r=Math.max(r,t);}return Math.max(.001,r);};
const dirs=Array.from({length:N},(_,i)=>[Math.cos(2*Math.PI*i/N),Math.sin(2*Math.PI*i/N)]);
function compare(a,b){let numbers=0,mismatch=0,max=0;function v(x,y){if(typeof x==='number'){numbers++;if(!Object.is(x,y)){mismatch++;max=Math.max(max,Math.abs(x-y));}}else if(x&&typeof x==='object')for(const k of Object.keys(x))v(x[k],y?.[k]);else if(x!==y)mismatch++;}v(a,b);return {numbers,mismatch,maxDelta:max,equal:JSON.stringify(a)===JSON.stringify(b)};}
const rows=[];
for(const fraction of [.22,.40,.60,.78]){
 const p=move(f.a,f.axis,f.length*fraction),obstacles=[{id:'femur',polygon:boneSection(femur,p,f),clearanceMm:.8}],input=[];
 for(const o of objects){
  const loops=tissueSectionLoops(o.mesh,p,f).filter(q=>Math.abs(signed(q))>1);if(!loops.length)continue;
  if(direct.includes(o.id)){for(const q of loops)obstacles.push({id:o.id,polygon:q,kind:'tissue',clearanceMm:.25});continue;}
  const q=loops.sort((a,b)=>Math.abs(signed(b))-Math.abs(signed(a)))[0],c=centroid(q),rad=dirs.map(d=>radius(q,c,d)),target=area(rad)*1.04;
  input.push({id:o.id,center:c,radii:rad.map(v=>v*.85),targetAreaMm2:target});
 }
 if(input.length<2)throw Error('Not enough actual tissue sections: '+fraction);
 let t=performance.now();const a=packRadialCompartments(input,obstacles),oldMs=performance.now()-t;
 t=performance.now();const z=packRadialCompartments(input,obstacles,{fast:true}),newMs=performance.now()-t;
 rows.push({fraction,muscles:input.length,obstacles:obstacles.length,iterations:a.iterations,centerConflicts:a.centerConflictPairs.length,obstacleConflicts:a.obstacleCenterConflicts.length,oldMs,newMs,comparison:compare(a,z)});
}
console.log(JSON.stringify({rows,oldMs:rows.reduce((s,q)=>s+q.oldMs,0),newMs:rows.reduce((s,q)=>s+q.newMs,0),mismatch:rows.reduce((s,q)=>s+q.comparison.mismatch,0),note:'Four actual P61 thigh sections and their measured nonconvex tissue/cortical loops. Controlled numerical source radial prior×.85 and area target×1.04 to exercise the unchanged packing iterations. Not a new anatomical specimen, no geometry generation.'}));
