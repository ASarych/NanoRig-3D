// Neutral preview garments, separate from skin and anatomic layers.
// No explicit genital geometry. Front panel ease is controlled by the
// measurable whole anterior crotch arc, not an inferred genital size.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import type {BodyEnvelope,UnifiedBodyEnvelope} from './bodyEnvelope.ts';
import {navelLandmark} from './skinSurfaceFit.ts';
import {difference,cross,dot,vectorUnit,move} from './postcranial.ts';
import {mammaryLocalHeight} from './mammarySkin.ts';
export interface GarmentMesh extends TissueMesh {id:string;frontEaseMm?:number;sourceFrontArcMm?:number;uncoveredArcMm?:number;}
const p=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
function normals(m:TissueMesh){const n=new Float64Array(m.positions.length);for(let i=0;i<m.indices.length;i+=3){const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2],q=cross(difference(p(m,b),p(m,a)),difference(p(m,c),p(m,a)));for(const j of [a,b,c])for(let k=0;k<3;k++)n[3*j+k]+=q[k];}return n;}
export function buildModestyGarments(r:AnatomyRig,e:BodyEnvelope,u:UnifiedBodyEnvelope):GarmentMesh[]{
 const m=u.skin,n=normals(m),torso=e.parts.find(q=>q.id==='torso')!,navel=navelLandmark(r),low=e.landmarks.crotchY,
 top=navel.y-24,end=low-93,center=low+43,half=50;
 // Numeric source arc is a body-surface measurement near the pelvis.
 // A broad, modest clothing panel is fitted, with a documented cap;
 // it is not a measurement of any individual external sex organ.
 const curve=torso.rings.filter(q=>q.p[1]<=navel.y+.1).map(q=>[q.p[1],q.p[2]+q.skin[q.skin.length/4]] as [number,number]);
 const baseRing=torso.rings[0];curve.unshift([low,baseRing.p[2]]);
 const bump=(y:number)=>Math.max(0,1-((y-center)/half)**2)**2;
 const arc=(amplitude:number)=>curve.slice(1).reduce((a,q,i)=>a+Math.hypot(q[0]-curve[i][0],q[1]+amplitude*bump(q[0])-curve[i][1]-amplitude*bump(curve[i][0])),0);
 const target=e.landmarks.frontCrotchArcMm;let ease=0,best=Math.abs(arc(0)-target);
 for(let j=1;j<=36;j++){const a=j*.5,err=Math.abs(arc(a)-target);if(err<best){best=err;ease=a;}}
 const make=(id:string,select:(q:Vec3)=>boolean,pad:(q:Vec3)=>number):GarmentMesh=>{
  const pos:number[]=[],indices:number[]=[],map=new Map<number,number>();
  const vertex=(i:number)=>{let k=map.get(i);if(k!==undefined)return k;const q=p(m,i),raw:Vec3=[n[3*i],n[3*i+1],n[3*i+2]],unit=Math.hypot(...raw)>1e-8?vectorUnit(raw):[0,0,1] as Vec3;
   let base=q,localLift:Vec3=[0,0,0];
   // Fabric bridges the small projecting anatomical detail rather
   // than reproducing its relief. The broader breast volume remains
   // the actual tissue-conditioned silhouette beneath it.
   if(id==='garment.neutralTop')for(const d of u.mammarySkin){
    const v=difference(q,d.center),radius=Math.hypot(dot(v,d.u),dot(v,d.v)),width=d.areolaRadiusMm+9;
    if(radius<width&&Math.abs(dot(v,d.normal))<d.projectionMm+15){
     base=move(q,d.normal,-mammaryLocalHeight(d,radius));
     const lift=d.projectionMm*Math.max(0,1-(radius/width)**2)**2;
     localLift=move(localLift,d.normal,lift);
    }
   }
   const grad=base.map((_,axis)=>{const a=base.slice() as Vec3,b=base.slice() as Vec3;a[axis]+=2;b[axis]-=2;return u.baseSkinField(a)-u.baseSkinField(b);}) as Vec3;
   const outward=Math.hypot(...grad)>1e-6?vectorUnit(grad):unit,v=move(move(base,outward,3.0),localLift,1),extra=pad(q);v[2]+=extra;
   const d=u.skinField(v);if(d<1.5){const adjusted=move(v,outward,1.5-d);v[0]=adjusted[0];v[1]=adjusted[1];v[2]=adjusted[2];}k=pos.length/3;pos.push(...v);map.set(i,k);return k;};
  for(let i=0;i<m.indices.length;i+=3){const ids=[m.indices[i],m.indices[i+1],m.indices[i+2]],vs=ids.map(j=>p(m,j)),q=vs[0].map((x,j)=>(x+vs[1][j]+vs[2][j])/3) as Vec3;if(select(q)&&u.binding(q).filter(x=>/Arm|forearm|hand|shoulder/.test(x[0])).reduce((n,x)=>n+x[1],0)<.40)indices.push(...ids.map(vertex));}
  return {id,positions:new Float32Array(pos),indices:new Uint32Array(indices)};
 };
 const zMid=torso.rings.reduce((a,b)=>Math.abs(b.p[1]-center)<Math.abs(a.p[1]-center)?b:a).p[2];
 const shorts=make('garment.neutralShorts',q=>q[1]>=end&&q[1]<=top&&Math.abs(q[0])<e.sourceTargets.hipbreadth*.65+18,q=>q[2]>zMid?ease*bump(q[1])*Math.max(0,1-(q[0]/65)**2)**2:0);
 shorts.frontEaseMm=ease;shorts.sourceFrontArcMm=target;shorts.uncoveredArcMm=arc(0);const out=[shorts];
 if(e.mammary){const low=e.mammary.y-e.mammary.radiusMm-10,high=r.body.thoraxTop[1]-25;
  out.push(make('garment.neutralTop',q=>q[1]>=low&&q[1]<=high&&Math.abs(q[0])<e.sourceTargets.chestbreadth*.65+14,()=>0));}
 return out;
}

/** Cosmetic coverage on the original triangles only. No displaced
 * vertices, fabric thickness, crease, or supplementary mesh.
 */
export function bodyColorMask(r:AnatomyRig,e:BodyEnvelope,u:UnifiedBodyEnvelope){
 const m=u.skin,out=new Uint8Array(m.indices.length/3),navel=navelLandmark(r),crotch=e.landmarks.crotchY;
 const shortLow=crotch-93,shortHigh=navel.y-24,topLow=e.mammary?e.mammary.y-e.mammary.radiusMm-10:Infinity,topHigh=r.body.thoraxTop[1]-25;
 for(let i=0;i<m.indices.length;i+=3){const vs=[p(m,m.indices[i]),p(m,m.indices[i+1]),p(m,m.indices[i+2])],q=vs[0].map((x,j)=>(x+vs[1][j]+vs[2][j])/3) as Vec3;
  const shorts=q[1]>=shortLow&&q[1]<=shortHigh&&Math.abs(q[0])<e.sourceTargets.hipbreadth*.65+18,
   top=q[1]>=topLow&&q[1]<=topHigh&&Math.abs(q[0])<e.sourceTargets.chestbreadth*.65+14;
  if((shorts||top)&&u.binding(q).filter(x=>/Arm|forearm|hand|shoulder/.test(x[0])).reduce((n,x)=>n+x[1],0)<.40)out[i/3]=1;
 }
 return out;
}
