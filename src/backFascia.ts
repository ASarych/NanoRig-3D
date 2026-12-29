// Independent posterior thoracolumbar fascial support over actual
// paraspinal anatomy. Clinical L3 transverse US thickness is local;
// the rest of the modeled lumbar extent remains a geometric prior.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import type {TissueMesh,MuscleGeometry} from './bodySoftTissue.ts';
import {corticalBins,cortexSectionsAt,shell,type RadialObstacle} from './abdominalWall.ts';
import {solvePosteriorFascialDomain} from './backFascialDomain.ts';
import {cross,difference,dot} from './postcranial.ts';
type Side='left'|'right';
export interface BackFascia extends TissueMesh {id:string;name:string;side:Side;source:string;nominalThicknessMm:number;volumeMl:number;reference:Record<string,number|string>;}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const point=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
function volume(m:TissueMesh){const o=point(m,0);let v=0;for(let i=0;i<m.indices.length;i+=3)v+=dot(difference(point(m,m.indices[i]),o),cross(difference(point(m,m.indices[i+1]),o),difference(point(m,m.indices[i+2]),o)));return Math.abs(v/6000);}
export function buildPosteriorLumbarFascia(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,deep:MuscleGeometry[],cartilage:CartilageSolid[]):BackFascia{
 const sign=side==='left'?1:-1,thickness=1.65,levels=['L5','L4','L3','L2','L1','T12'],sac=bones.get('sacrum')!;
 let lo=Infinity,hi=-Infinity;for(let i=1;i<sac.positions.length;i+=3){lo=Math.min(lo,sac.positions[i]);hi=Math.max(hi,sac.positions[i]);}
 const start=lo+(hi-lo)*.25,end=r.vertebrae.find(v=>v.id==='T12')!.center[1],stations=Math.max(3,Math.ceil((end-start)/2.15)),
  spine=levels.map(id=>r.vertebrae.find(v=>v.id===id)!);
 const cortex:RadialObstacle[]=[...[...bones.entries()].filter(([id])=>id==='sacrum'||id===side+'.osCoxae'||id===side+'.rib12'||levels.includes(id)).map(([id,mesh])=>({id,mesh,kind:'bone' as const})),...cartilage.filter(m=>m.kind==='disc'&&levels.some(id=>m.id.startsWith(id+'.'))).map(mesh=>({id:mesh.id,mesh,kind:'bone' as const})),...deep.filter(m=>m.name==='Multifidus'||m.name==='Erector spinae'||m.name==='Quadratus lumborum').map(mesh=>({id:mesh.id,mesh,kind:'deep' as const}))];
 // Physical spinous process tips from the actual generated cortex.
 // The medial fascial/ligament line spans the interspinous gaps rather
 // than sagging to the vertebral body on an empty horizontal ray.
 const spinousTip=(m:TissueMesh)=>{let a:Vec3=[0,0,Infinity];for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i],y=m.positions[i+1],z=m.positions[i+2];if(Math.abs(x)<2.5&&z<a[2])a=[x,y,z];}if(!Number.isFinite(a[2]))throw Error('No actual spinous tip');return a;};
 let sacral:Vec3=[0,start,Infinity];for(let i=0;i<sac.positions.length;i+=3){const x=sac.positions[i],y=sac.positions[i+1],z=sac.positions[i+2];if(Math.abs(x)<2.5&&Math.abs(y-start)<4&&z<sacral[2])sacral=[x,y,z];}
 if(!Number.isFinite(sacral[2]))sacral=spinousTip(sac);
 const medial=[sacral,...levels.map(id=>spinousTip(bones.get(id)!))].sort((a,b)=>a[1]-b[1]);
 const medialDepth=(y:number)=>{let i=1;while(i<medial.length-1&&y>medial[i][1])i++;const a=medial[i-1],b=medial[i];return -mix(a[2],b[2],clamp((y-a[1])/Math.max(.001,b[1]-a[1]),0,1))+.22;};
 const psis=r.pelvisAnatomy.psis,psisY=r.body[side].hip[1]+psis[1],psisX=psis[0],
  spacing=spine.slice(1).map((v,i)=>Math.abs(v.center[1]-spine[i].center[1])).sort((a,b)=>a-b),length=spacing[Math.floor(spacing.length/2)]*.5,
  bins=corticalBins(cortex),source=Array.from({length:stations+1},(_,i)=>{const y=mix(start,end,i/stations);return {y,sections:cortexSectionsAt(bins,y,0,true),medialAnchorDepthMm:medialDepth(y),anchorWidthMm:Math.abs(y-psisY)<=length*.5?psisX:undefined};});
 const solved=solvePosteriorFascialDomain(source,sign,thickness,length),mesh=shell(solved.nodes);
 return {id:side+'.fascia.thoracolumbar.posterior',name:'Posterior thoracolumbar fascia',side,...mesh,volumeMl:volume(mesh),nominalThicknessMm:thickness,
  source:'Pirri et al. 2023 healthy 46 L3 transverse US 1.65 ± .45 mm doi:10.3390/diagnostics13081436; Schuenke et al. 2012 cadaver/MRI continuous PRS doi:10.1111/j.1469-7580.2012.01517.x; Barker and Briggs 1999 no segmental macroscopic thickening doi:10.1097/00007632-199909010-00002',
  reference:{...solved.reference,lumbarExtentMm:end-start,medialActualSpinousTipCount:medial.length-1,sourcePSISxMm:psisX,sourcePSISyMm:psisY,thicknessProtocol:'measured local L3 transverse thickness; constant elsewhere prior; posterior-only shared sheath, medial interspinous bridge, slack-aware true support; no clinical stiffness claim'}};
}
