// Independent posterior thoracolumbar fascial support over actual
// paraspinal anatomy. Clinical L3 transverse US thickness is local;
// the rest of the modeled lumbar extent remains a geometric prior.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import type {TissueMesh,MuscleGeometry} from './bodySoftTissue.ts';
import {corticalBins,cortexSectionsAt,cortexFromSections,shell,type RadialObstacle,type RadialSheetNode} from './abdominalWall.ts';
import {cross,difference,dot} from './postcranial.ts';
type Side='left'|'right';
export interface BackFascia extends TissueMesh {id:string;name:string;side:Side;source:string;nominalThicknessMm:number;volumeMl:number;reference:Record<string,number|string>;}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const point=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
function volume(m:TissueMesh){const o=point(m,0);let v=0;for(let i=0;i<m.indices.length;i+=3)v+=dot(difference(point(m,m.indices[i]),o),cross(difference(point(m,m.indices[i+1]),o),difference(point(m,m.indices[i+2]),o)));return Math.abs(v/6000);}
export function buildPosteriorLumbarFascia(r:AnatomyRig,side:Side,bones:Map<string,TissueMesh>,deep:MuscleGeometry[],cartilage:CartilageSolid[]):BackFascia{
 const sign=side==='left'?1:-1,thickness=1.65,N=25,levels=['L5','L4','L3','L2','L1','T12'],sac=bones.get('sacrum')!;
 let lo=Infinity,hi=-Infinity;for(let i=1;i<sac.positions.length;i+=3){lo=Math.min(lo,sac.positions[i]);hi=Math.max(hi,sac.positions[i]);}
 const start=lo+(hi-lo)*.25,end=r.vertebrae.find(v=>v.id==='T12')!.center[1],stations=Math.max(3,Math.ceil((end-start)/8)),
  anchors=[{y:start,z:r.body.left.hip[2]},...levels.map(id=>{const q=r.vertebrae.find(v=>v.id===id)!;return {y:q.center[1],z:q.center[2]};})];
 const cortex:RadialObstacle[]=[...[...bones.entries()].filter(([id])=>id==='sacrum'||id===side+'.osCoxae'||levels.includes(id)).map(([id,mesh])=>({id,mesh,kind:'bone' as const})),...cartilage.filter(m=>m.kind==='disc'&&levels.some(id=>m.id.startsWith(id+'.'))).map(mesh=>({id:mesh.id,mesh,kind:'bone' as const})),...deep.filter(m=>m.name==='Multifidus'||m.name==='Erector spinae'||m.name==='Quadratus lumborum').map(mesh=>({id:mesh.id,mesh,kind:'deep' as const}))];
 const bins=corticalBins(cortex),rows:RadialSheetNode[][]=[];
 for(let i=0;i<=stations;i++){
  const y=mix(start,end,i/stations);let a=1;while(a<anchors.length-1&&y>anchors[a].y)a++;
  const p=anchors[a-1],q=anchors[a],z=mix(p.z,q.z,clamp((y-p.y)/Math.max(.001,q.y-p.y),0,1));
  // Lateral raphe registration from actual generated paraspinal
  // outer boundary, not an independent waist-size multiplier.
  const sections=cortexSectionsAt(bins,y,z);let angle=-Math.PI/3,best=-Infinity;
  for(let j=0;j<=40;j++){
   const t=-Math.PI/2+j/40*Math.PI/2,dx=Math.cos(t)*sign,dz=Math.sin(t),h=cortexFromSections(sections,dx,dz).filter(v=>v[2]==='deep'&&(v[3]?.endsWith('.erector_spinae')||v[3]?.endsWith('.multifidus')));
   const v=Math.max(0,...h.map(x=>x[1])),x=v*Math.cos(t);if(v>0&&x>best){best=x;angle=t;}
  }
  angle=clamp(angle,-Math.PI/2+.25,-.055);
  const row:RadialSheetNode[]=[];
  for(let j=0;j<N;j++){
   const t=mix(-Math.PI/2,angle,j/(N-1)),dx=Math.cos(t)*sign,dz=Math.sin(t),q=cortexFromSections(sections,dx,dz),
    raw=Math.max(1,...q.map(v=>v[1]))+.10;
   row.push({inner:raw,prior:raw,thickness,cell:{y,z,dx,dz,metric:1,sourceY:y,sourceAngle:t,cortex:q}});
  }rows.push(row);
 }
 const at=(i:number,j:number)=>{const q=rows[i][j],c=q.cell;return [c.dx*q.inner,c.y,c.z+c.dz*q.inner] as Vec3;};
 // Numerically relaxed tension over the hard actual tissue domain.
 // Neutral geometric membrane, not a claimed measured Young modulus.
 for(let pass=0;pass<18;pass++)for(let i=1;i<rows.length-1;i++)for(let j=1;j<N-1;j++){
  const q=rows[i][j],c=q.cell,d:Vec3=[c.dx,0,c.dz],project=(p:Vec3)=>dot(difference(p,[0,c.y,c.z]),d),
   axial=(project(at(i-1,j))+project(at(i+1,j)))*.5,angular=(rows[i][j-1].inner+rows[i][j+1].inner)*.5,
   a=Math.max(1,rows[i+1][j].cell.y-rows[i-1][j].cell.y)/2,b=Math.max(1,q.inner*Math.abs(rows[i][j+1].cell.sourceAngle-rows[i][j-1].cell.sourceAngle)/2),
   L=Math.sqrt(Math.max(1,q.inner)*thickness),wa=(L/a)**2,wb=(L/b)**2,w=(q.prior+wa*axial+wb*angular)/(1+wa+wb);
  q.inner=Math.max(q.prior,mix(q.inner,w,.7));
 }
 for(let i=0;i<rows.length;i++)for(let j=0;j<N;j++){
  const q=rows[i][j],A=difference(at(Math.min(rows.length-1,i+1),j),at(Math.max(0,i-1),j)),B=difference(at(i,Math.min(N-1,j+1)),at(i,Math.max(0,j-1))),
   n=cross(A,B),c=Math.max(.45,Math.abs(dot(n,[q.cell.dx,0,q.cell.dz]))/Math.max(.001,Math.hypot(...n)));
  q.thickness=thickness/c;
 }
 const mesh=shell(rows);
 return {id:side+'.fascia.thoracolumbar.posterior',name:'Posterior thoracolumbar fascia',side,...mesh,volumeMl:volume(mesh),nominalThicknessMm:thickness,
  source:'Pirri et al. 2023 healthy 46 L3 transverse US 1.65 ± .45 mm, doi:10.3390/diagnostics13081436',
  reference:{stations:rows.length,rays:N,lumbarExtentMm:end-start,maxMembraneBridgeMm:Math.max(...rows.flatMap(row=>row.map(q=>q.inner-q.prior))),thicknessProtocol:'measured L3 transverse thickness, conservative constant lumbar extent prior, actual normal thickness correction'}};
}
