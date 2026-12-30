import fs from 'node:fs';
import {packRadialCompartments} from '../../src/muscleCompartment.ts';
import {measuredMuscleSectionAxes,muscleSectionPoint} from '../../src/muscleSection.ts';
const p=JSON.parse(fs.readFileSync('docs/anatomy/um-profiles.json')),q=JSON.parse(fs.readFileSync('docs/anatomy/um-exact-sections.json'));
const groups={thigh:['Adductor Brevis','Adductor Longus','Adductor Magnus','Bicep Femoris Longhead','Bicep Femoris Shorthead','Gracilis','Pectineus','Rectus Femoris','Sartorius','Semimembranosus','Semitendinosus','Vastus Intermedius','Vastus Lateralis','Vastus Medialis'],calf:['Extensor Digitorum Longus','Flexor Digitorum Longus','Flexor Hallucis Longus','Gastrocnemius Lateral','Gastrocnemius Medial','Peroneus Longus','Popliteus','Soleus','Tibialis Anterior','Tibialis Posterior']};
const N=32,angles=Array.from({length:N},(_,i)=>2*Math.PI*i/N),mix=(a,b,t)=>a+(b-a)*t;
const trainingRatio=id=>id.startsWith('Vastus')||id==='Rectus Femoris'?3069/2364:id.startsWith('Bicep')||id.startsWith('Semi')?1184/903:id.startsWith('Adductor')?1511/1189:1;
function sample(id,t,trained){
 const source=p.targets[id].stations,data=q.targets[id];if(t<source[0][0]||t>source.at(-1)[0])return;
 let i=1;while(i<source.length-1&&t>source[i][0])i++;
 const read=k=>{const a=source[k],b=data[k];return b?.outlineFactor?{center:b.centerMm,area:b.areaMm2,aspect:b.aspect,outline:b.outlineFactor}:{center:a.slice(1,3),area:a[4],aspect:a[3],outline:Array(N).fill(1)};};
 const a=read(i-1),b=read(i),u=(t-source[i-1][0])/(source[i][0]-source[i-1][0]),area=mix(a.area,b.area,u),aspect=mix(a.aspect,b.aspect,u),outline=a.outline.map((x,j)=>mix(x,b.outline[j],u)),target=area*(trained?trainingRatio(id):1),
 [A,B]=measuredMuscleSectionAxes(target,aspect,outline),radii=angles.map(th=>Math.hypot(...muscleSectionPoint(A,B,th,outline)));
 return {id,center:a.center.map((x,j)=>mix(x,b.center[j],u)),radii,targetAreaMm2:target};
}
function measure(c){
 const pts=c.map(q=>angles.map((t,j)=>[q.center[0]+q.radii[j]*Math.cos(t),q.center[1]+q.radii[j]*Math.sin(t)]));
 const all=pts.flat(),lo=[Math.floor(Math.min(...all.map(z=>z[0]))),Math.floor(Math.min(...all.map(z=>z[1])))],hi=[Math.ceil(Math.max(...all.map(z=>z[0]))),Math.ceil(Math.max(...all.map(z=>z[1])))];
 const inside=(x,y,p)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
 let occupied=0,multiple=0;
 for(let x=lo[0]+.5;x<hi[0];x++)for(let y=lo[1]+.5;y<hi[1];y++){let n=0;for(const p of pts)if(inside(x,y,p))n++;if(n)occupied++;if(n>1)multiple++;}
 return {occupiedMm2:occupied,multipleMm2:multiple,fraction:multiple/Math.max(1,occupied)};
}
const out=[];
for(const [region,names] of Object.entries(groups))for(const trained of region==='thigh'?[false,true]:[false])for(const t of [.2,.4,.6,.8]){
 const input=names.map(id=>sample(id,t,trained)).filter(Boolean);if(input.length<2)continue;
 const a=measure(input);for(const [method,pack] of [['radial',packRadialCompartments],...(trained?[['radial-centres',x=>{const g=Math.sqrt(x.reduce((s,q)=>s+q.targetAreaMm2,0)/x.reduce((s,q)=>s+q.targetAreaMm2/trainingRatio(q.id),0));return packRadialCompartments(x.map(q=>({...q,center:q.center.map(v=>v*g)})));}]]:[])]){const b=pack(input),c=measure(b.sections),r=b.sections.flatMap((q,i)=>q.radii.map((v,j)=>v-input[i].radii[j]));out.push({method,region,trained,t,muscles:input.length,initial:a,packed:c,envelopeScale:b.envelopeScale,maxAreaRelativeResidual:b.maxAreaRelativeResidual,iterations:b.iterations,centerConflicts:b.centerConflictPairs,maxRadialChange:Math.max(...b.sections.map(q=>q.maxRadialRelativeChange)),rmsChangeMm:Math.sqrt(r.reduce((s,x)=>s+x*x,0)/r.length),maxChangeMm:Math.max(...r.map(Math.abs))});}
}
console.log(JSON.stringify(out,null,2));
