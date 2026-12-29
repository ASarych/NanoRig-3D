// Rebuild only generated internal anatomy, not the full skin mesh.
import {FEMALE_90_60_90_PARAMS,solveAnatomyRig} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
import {femaleLegStations} from '../../src/femaleLegProfile.ts';
const rig=solveAnatomyRig(FEMALE_90_60_90_PARAMS),soft=buildBodySoftTissue(rig);
const routes=soft.muscles.filter(m=>m.reference?.tendonRoute||m.reference?.patellarTendonLengthMm).flatMap(m=>m.tendonMeshes.slice(m.reference?.patellarTendonLengthMm?-1:1).map((t,i)=>({id:m.id+'.route'+i,points:Array.from(t.positions)})));
const station=femaleLegStations(rig,'left',soft.externalTargets).find(q=>q.tag==='calfcircumference'),y=station.p[1];
function extents(m,y){let n=0,lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];const p=m.positions,i=m.indices;
 for(let k=0;k<i.length;k+=3)for(let t=0;t<3;t++){const a=i[k+t]*3,b=i[k+(t+1)%3]*3,d=p[a+1]-y,e=p[b+1]-y;if((d<0)===(e<0)||Math.abs(d-e)<1e-9)continue;const u=d/(d-e),q=[p[a]+(p[b]-p[a])*u,p[a+2]+(p[b+2]-p[a+2])*u];for(let j=0;j<2;j++){lo[j]=Math.min(lo[j],q[j]);hi[j]=Math.max(hi[j],q[j]);}n++;}return n?{n,lo,hi}:undefined;}
const groups=Object.fromEntries(['thigh','calf','hip'].map(k=>{const m=soft.muscles.filter(q=>q.side==='left'&&q.region===k);return [k,{volumeTargetMl:m.reduce((v,q)=>v+q.volumeTargetMl,0),actualVolumeMl:m.reduce((v,q)=>v+q.actualVolumeMl,0),muscles:m.map(q=>({id:q.id,targetMl:q.volumeTargetMl,actualMl:q.actualVolumeMl,shiftMm:q.maxBellyShiftMm,calfTapeExtents:extents(q,y)}))}]}));
console.log(JSON.stringify({routes,groups,calfStation:{y,sourceTargetMm:soft.externalTargets.calfcircumference},composition:rig.bodyInverse?.composition}));
