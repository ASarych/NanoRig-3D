// Causal witnesses on actual anatomy, not synthetic reference rings.
// One generated skeleton/muscle set is reused for isolated skin and
// cartilage surface perturbations. The perturbation is a geometric QA
// stress only, not an asserted clinical variation or a new UI input.
import {solveAnatomyRig} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
import {buildBodyEnvelope} from '../../src/bodyEnvelope.ts';
const r=solveAnatomyRig({sexProfile:'male'}),soft=buildBodySoftTissue(r),e=buildBodyEnvelope(r,soft),torso=e.parts.find(p=>p.id==='torso');
const point=(m,i)=>Array.from(m.positions.slice(i*3,i*3+3));
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const nearest=p=>torso.rings.reduce((a,b)=>Math.abs(p[1]-b.p[1])<Math.abs(p[1]-a.p[1])?b:a);
const ringRadius=(q,p)=>{const a=(Math.atan2(p[2]-q.p[2],p[0]-q.p[0])+2*Math.PI)%(2*Math.PI),f=a*q.skin.length/(2*Math.PI),j=Math.floor(f),t=f-j;return q.skin[j]+(q.skin[(j+1)%q.skin.length]-q.skin[j])*t;};
let peak,margin=Infinity;
for(const m of soft.cartilageMeshes.filter(x=>x.id==='left.costalCartilage6'||x.id==='left.costalCartilage7'))for(let i=0;i<m.positions.length/3;i++){
 const p=point(m,i),q=nearest(p),rad=Math.hypot(p[0]-q.p[0],p[2]-q.p[2]),marg=ringRadius(q,p)-rad;
 if(marg<margin){margin=marg;peak=p;}
}
if(!peak)throw Error('Missing actual costal surfaces');
const station=nearest(peak),direction=[peak[0]-station.p[0],0,peak[2]-station.p[2]],len=Math.hypot(...direction),unit=direction.map(x=>x/len),amount=Math.min(28,Math.max(8,margin+7));
const perturbed=soft.cartilageMeshes.map(m=>{
 if(!['left.costalCartilage6','left.costalCartilage7'].includes(m.id))return m;
 const positions=new Float32Array(m.positions);for(let i=0;i<positions.length;i+=3){const p=Array.from(positions.slice(i,i+3)),d=dist(p,peak),w=Math.max(0,1-(d/40)**2)**2;for(let k=0;k<3;k++)positions[i+k]+=unit[k]*amount*w;}
 return {...m,positions};
});
const changed=buildBodyEnvelope(r,{...soft,cartilageMeshes:perturbed}),newTorso=changed.parts.find(p=>p.id==='torso');
const surface=(q,j)=>{const a=2*Math.PI*j/q.skin.length;return q.p.map((v,k)=>v+q.u[k]*q.skin[j]*Math.cos(a)+q.v[k]*q.skin[j]*Math.sin(a));};
const stats={near:{n:0,sum:0,max:0},far:{n:0,sum:0,max:0},middle:{n:0,sum:0,max:0}};
for(let i=0;i<torso.rings.length;i++)for(let j=0;j<torso.rings[i].skin.length;j++){
 const a=surface(torso.rings[i],j),b=surface(newTorso.rings[i],j),d=dist(a,b),where=dist(a,peak)<90?'near':dist(a,peak)>210?'far':'middle',q=stats[where];q.n++;q.sum+=d;q.max=Math.max(q.max,d);
}
const adiposeRig=solveAnatomyRig({sexProfile:'male',adiposity:1}),adipose=buildBodyEnvelope(adiposeRig,soft);
const site=e.parts.find(p=>p.id==='torso').rings.find(q=>q.tag==='waistcircumference'),newSite=adipose.parts.find(p=>p.id==='torso').rings.find(q=>q.tag==='waistcircumference');
const output={origin:'actual generated cartilage6/7 and same source bone/muscle set',cartilagePerturbation:{pointMm:peak,baselineSkinRadialMarginMm:margin,displacementMm:amount,localRadiusMm:40,stats:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,{samples:v.n,meanMm:v.sum/Math.max(1,v.n),maxMm:v.max}]))},adiposity:{q0Girth:e.girths.waistcircumference,q1Girth:adipose.girths.waistcircumference,q0LocalSATMm:site.nominalSAT[site.nominalSAT.length/4],q1LocalSATMm:newSite.nominalSAT[newSite.nominalSAT.length/4],q0SkinNormalMm:site.skinNormal[site.skinNormal.length/4],q1SkinNormalMm:newSite.skinNormal[newSite.skinNormal.length/4],allGirthChanges:Object.fromEntries(Object.entries(e.girths).map(([k,v])=>[k,adipose.girths[k]-v]))}};
console.log(JSON.stringify(output));
