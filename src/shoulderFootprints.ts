import {angularBin,forAngularBins} from './angularSupport.ts';
// Independent actual humeral tendon-footprint centers, registered to
// the generated cortical geometry, not a common generic insertion.
import type {Vec3} from './anatomy.ts';
import type {TissueMesh,MuscleAttachment} from './bodySoftTissue.ts';
import {boneFrame, type LongBoneSpec,dot,difference,move,cross} from './postcranial.ts';
import {humeralHeadField,humeralShaftCenter,humeralTuberosities} from './humeralHead.ts';
type Name='LD'|'TM'|'PM';type Side='left'|'right';
const source={
 LD:{length:37.1,area:113.2,lt:47.5,gt:50.0,deltoid:58.5,edge:.6,side:1},
 TM:{length:35.7,area:131.5,lt:58.8,gt:61.1,deltoid:49.4,edge:6.2,side:1},
 PM:{length:46.0,area:148.4,lt:61.5,gt:61.0,deltoid:43.5,edge:.8,side:-1}
}as const;
const names=['LD','TM','PM'] as const,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),norm=(v:Vec3)=>Math.hypot(...v),dist=(a:Vec3,b:Vec3)=>norm(difference(a,b)),wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const unit=(a:Vec3)=>move([0,0,0],a,1/Math.max(1e-8,norm(a)));
type Segment=[number,number,number,number];
/** Numerical actual triangle section queries in the canonical current
 * humeral frame. The medial groove reference continues distally as
 * an explicit anatomical prior where the generated bony excavation
 * ends; all returned attachment points lie on actual cortex. */
export class HumeralSurface {
 readonly sign:number;readonly f:ReturnType<typeof boneFrame>;readonly t:NonNullable<LongBoneSpec['humeralHead']>;readonly L:number;
 readonly localPositions:Float32Array;readonly triangles:Uint32Array;
 readonly sectionCache=new Map<number,Segment[]>();readonly grooveAngle:number;
 readonly spec:LongBoneSpec;readonly mesh:TissueMesh;
 readonly fast:boolean;readonly axialIndex?:Map<number,Uint32Array>;
 private readonly angularCache=new WeakMap<Segment[],{queries:number;bins?:Segment[][]}>();
 constructor(spec:LongBoneSpec,mesh:TissueMesh,side:Side){
  this.spec=spec;this.mesh=mesh;this.fast=!!mesh.queryIndexed;
  this.sign=side==='left'?1:-1;this.f=boneFrame(spec);this.t=spec.humeralHead!;this.L=spec.lengthMm;this.localPositions=new Float32Array(mesh.positions.length);this.triangles=mesh.indices;
  for(let i=0;i<mesh.positions.length;i+=3)this.localPositions.set(this.local([mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2]]),i);
  if(this.fast){const bins=new Map<number,number[]>(),p=this.localPositions,ix=this.triangles;
   for(let i=0;i<ix.length;i+=3){const a=p[ix[i]*3+1],b=p[ix[i+1]*3+1],c=p[ix[i+2]*3+1];
    for(let j=Math.floor(Math.min(a,b,c)/4);j<=Math.floor(Math.max(a,b,c)/4);j++){const q=bins.get(j)??[];q.push(i);bins.set(j,q);}}
   this.axialIndex=new Map([...bins].map(([k,v])=>[k,Uint32Array.from(v)]));
  }
  const dims=spec.shaftProfile?.[0].diameters??spec.midshaftDiameters,cut=.2*this.L-spec.proximalOffset-1,w:{floor:Vec3;rim:Vec3}[]=[];
  humeralHeadField(this.t,this.L,cut,dims,w);const a=w[0].rim,c=this.center(a[1]);this.grooveAngle=Math.atan2(a[2]-c[2],a[0]-c[0]);
 }
 local(p:Vec3):Vec3{const d=difference(p,this.spec.proximal);return [dot(d,this.f.ml)*this.sign,dot(d,this.f.axis),dot(d,this.f.ap)];}
 world(p:Vec3):Vec3{return move(move(move(this.spec.proximal,this.f.ml,this.sign*p[0]),this.f.axis,p[1]),this.f.ap,p[2]);}
 vectorWorld(p:Vec3):Vec3{return move(move(move([0,0,0],this.f.ml,this.sign*p[0]),this.f.axis,p[1]),this.f.ap,p[2]);}
 center(y:number):Vec3{return humeralShaftCenter(this.t,this.L,y);}
 section(y:number){
  const old=this.sectionCache.get(y);if(old){if(this.fast){this.sectionCache.delete(y);this.sectionCache.set(y,old);}return old;}
  const p=this.localPositions,ix=this.triangles,out:Segment[]=[],c=this.center(y);
  const face=(i:number)=>{const ids=[ix[i]*3,ix[i+1]*3,ix[i+2]*3],h:number[][]=[];
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],d=p[a+1]-y,e=p[b+1]-y;if((d<0)===(e<0)||d===e)continue;const t=d/(d-e);h.push([p[a]+(p[b]-p[a])*t-c[0],p[a+2]+(p[b+2]-p[a+2])*t-c[2]]);}
   if(h.length===2)out.push([h[0][0],h[0][1],h[1][0],h[1][1]]);
  };
  if(this.axialIndex){for(const i of this.axialIndex.get(Math.floor(y/4))??[])face(i);}
  else for(let i=0;i<ix.length;i+=3)face(i);
  this.sectionCache.set(y,out);if(this.fast&&this.sectionCache.size>512)this.sectionCache.delete(this.sectionCache.keys().next().value!);return out;
 }
 radius(y:number,theta:number){
  const x=Math.cos(theta),z=Math.sin(theta),section=this.section(y);let r=0,segs=section;
  if(this.fast){let q=this.angularCache.get(section);if(!q){q={queries:0};this.angularCache.set(section,q);}
   if(++q.queries>=2){
    if(!q.bins){q.bins=Array.from({length:64},()=>[] as Segment[]);for(const s of section)forAngularBins(s[0],s[1],s[2],s[3],64,1e-6,j=>q!.bins![j].push(s));}
    segs=q.bins[angularBin(x,z,64)];
   }
  }
  for(const [a,b,c,d]of segs){const u=c-a,v=d-b,det=x*v-z*u;if(Math.abs(det)<1e-9)continue;const q=(a*v-b*u)/det,t=(a*z-b*x)/det;if(q>r&&t>=-1e-6&&t<=1+1e-6)r=q;}
  return r;
 }
 localPoint(y:number,theta:number):Vec3{const c=this.center(y),r=this.radius(y,theta);return [c[0]+r*Math.cos(theta),y,c[2]+r*Math.sin(theta)];}
 radial(p:Vec3){const c=this.center(p[1]),x=p[0]-c[0],z=p[2]-c[2];return {y:p[1],theta:Math.atan2(z,x),r:Math.hypot(x,z)};}
 feature(p:Vec3){const a=this.radial(p);return this.localPoint(a.y,a.theta);}
}
function bary(p:Vec3,a:Vec3,b:Vec3,c:Vec3){
 const u=difference(b,a),v=difference(c,a),w=difference(p,a),uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),wu=dot(w,u),wv=dot(w,v),D=uu*vv-uv*uv;
 if(D<1e-12)return;const x=(wu*vv-wv*uv)/D,y=(wv*uu-wu*uv)/D,q=move(move(a,u,x),v,y);return {weights:[1-x-y,x,y],point:q,distance:dist(p,q)};
}
/** Add a cortical surface sample by a topology-preserving triangle
 * subdivision. Exact attachment vertices remain available to the
 * existing rig contract without moving any bone surface. */
function insertSurfaceSample(mesh:TissueMesh,target:Vec3){
 const p=Array.from(mesh.positions),ix=Array.from(mesh.indices),pt=(i:number):Vec3=>[p[i*3],p[i*3+1],p[i*3+2]];
 for(let i=0;i<p.length/3;i++)if(dist(pt(i),target)<.001)return {mesh,point:pt(i),added:0};
 let best:{face:number;weights:number[];point:Vec3;distance:number}|undefined;
 for(let i=0;i<ix.length;i+=3){const a=pt(ix[i]),b=pt(ix[i+1]),c=pt(ix[i+2]);if(target.some((x,j)=>x<Math.min(a[j],b[j],c[j])-.02||x>Math.max(a[j],b[j],c[j])+.02))continue;
  const q=bary(target,a,b,c);if(q&&q.weights.every(x=>x>=-1e-5)&&(!best||q.distance<best.distance))best={face:i,...q};
 }
 if(!best||best.distance>.02){let id=0,d=Infinity;for(let i=0;i<p.length/3;i++){const q=dist(target,pt(i));if(q<d){d=q;id=i;}}return {mesh,point:pt(id),added:0};}
 const tri=ix.slice(best.face,best.face+3),edgeIndex=best.weights.findIndex(x=>x<1e-4),newId=p.length/3;
 let point=best.point,edge:[number,number]|undefined;
 if(edgeIndex>=0){edge=[tri[(edgeIndex+1)%3],tri[(edgeIndex+2)%3]];const a=pt(edge[0]),b=pt(edge[1]),v=difference(b,a),t=clamp(dot(difference(point,a),v)/Math.max(1e-9,dot(v,v)),0,1);point=move(a,v,t);if(t<1e-4||t>1-1e-4)return {mesh,point:pt(t<.5?edge[0]:edge[1]),added:0};}
 p.push(...Float32Array.from(point));const out:number[]=[];
 for(let i=0;i<ix.length;i+=3){const a=ix[i],b=ix[i+1],c=ix[i+2],t=[a,b,c];
  if(edge){let split=false;for(let j=0;j<3;j++){const u=t[j],v=t[(j+1)%3],w=t[(j+2)%3];if((u===edge[0]&&v===edge[1])||(u===edge[1]&&v===edge[0])){out.push(u,newId,w,newId,v,w);split=true;break;}}if(!split)out.push(a,b,c);}
  else if(i===best.face)out.push(a,b,newId,b,c,newId,c,a,newId);else out.push(a,b,c);
 }
 return {mesh:{positions:Float32Array.from(p),indices:Uint32Array.from(out)},point:pt(newId),added:1};
}
export interface ShoulderFootprint {attachment:MuscleAttachment;local:Vec3;theta:number;longAxisMm:number;equivalentWidthMm:number;areaMm2:number;actualAxisEnds:Vec3[];}
export function shoulderMuscleFootprints(spec:LongBoneSpec,mesh:TissueMesh,side:Side,deltoid:MuscleAttachment){
 const surface=new HumeralSurface(spec,mesh,side),features=humeralTuberosities(surface.t),lt=surface.feature(features.lt),gt=surface.feature(features.gt),delt=surface.local(deltoid.point),
  axialRaw=dist(gt,delt)/101,axial=clamp(axialRaw,.78,1.28),widthRaw=surface.t.grooveWidth/9.2,width=clamp(widthRaw,.72,1.3),pairScale=Math.sqrt(axial*width);
 type Candidate={local:Vec3;y:number;theta:number;score:number};
 const candidates={} as Record<Name,Candidate[]>,dimensions={} as Record<Name,{length:number;area:number;w:number;offset:number}>;
 for(const name of names){
  const a=source[name],length=a.length*axial,area=a.area*axial*width,w=4*area/(Math.PI*length),offset=name==='LD'?surface.t.grooveWidth/2-a.edge*width-w*.5: a.side*(surface.t.grooveWidth/2+a.edge*width+w*.5);
  dimensions[name]={length,area,w,offset};const rows:Candidate[]=[];
  for(let y=Math.max(lt[1]+8,lt[1]+a.lt*axial-22);y<=Math.min(surface.L-spec.distalOffset-12,lt[1]+a.lt*axial+16);y+=1){
   for(let k=-22;k<=22;k++){
    const theta=surface.grooveAngle+k*.045,local=surface.localPoint(y,theta),rr=surface.radial(local).r;if(rr<2)continue;
    const dx=wrap(theta-surface.grooveAngle)*rr-offset;
    const score=((dist(local,lt)-a.lt*axial)/4)**2+((dist(local,gt)-a.gt*axial)/4.5)**2+((dist(local,delt)-a.deltoid*axial)/6)**2+(dx/2.4)**2;
    rows.push({local,y,theta,score});
   }
  }
  rows.sort((a,b)=>a.score-b.score);candidates[name]=rows.slice(0,45);if(!rows.length)throw Error('No actual humeral cortex footprint candidates '+name);
 }
 let best:{LD:Candidate;TM:Candidate;PM:Candidate;score:number}|undefined;
 for(const LD of candidates.LD)for(const TM of candidates.TM)for(const PM of candidates.PM){
  if(!(wrap(TM.theta-surface.grooveAngle)>wrap(LD.theta-surface.grooveAngle)&&wrap(LD.theta-surface.grooveAngle)>wrap(PM.theta-surface.grooveAngle)&&TM.y>LD.y))continue;
  const score=LD.score+TM.score+PM.score+((dist(LD.local,TM.local)-15.7*pairScale)/4)**2+((dist(PM.local,LD.local)-17.8*pairScale)/5.6)**2+((dist(PM.local,TM.local)-16.4*pairScale)/3.8)**2+((TM.y-LD.y-11.4*axial)/7.3)**2;
  if(!best||score<best.score)best={LD,TM,PM,score};
 }
 const ordered=!!best;best??={LD:candidates.LD[0],TM:candidates.TM[0],PM:candidates.PM[0],score:Infinity};
 const out={} as Record<Name,ShoulderFootprint>;let actualMesh=mesh,added=0;
 for(const name of names){
  const q=best[name],d=dimensions[name],sample=insertSurfaceSample(actualMesh,surface.world(q.local));actualMesh=sample.mesh;added+=sample.added;
  const local=surface.local(sample.point),theta=surface.radial(local).theta,ends=[local[1]-d.length/2,local[1]+d.length/2].map(y=>surface.world(surface.localPoint(y,theta)));
  out[name]={attachment:{bone:spec.id,point:sample.point},local,theta,longAxisMm:d.length,equivalentWidthMm:d.w,areaMm2:d.area,actualAxisEnds:ends};
 }
 const reference={source:'Moatshe et al. 2018 n10 shoulders Table2/3/4, Dancker 2017 n28 sides older cohort longitudinal offset, actual generated cortical triangles; local distal groove axis continuation prior',
  ordered,axialScale:axial,rawAxialScale:axialRaw,widthScale:width,rawWidthScale:widthRaw,insertedSurfaceVertices:added,
  centers:Object.fromEntries(names.map(name=>[name,{actualPoint:out[name].attachment.point,LTmm:dist(out[name].local,lt),GTmm:dist(out[name].local,gt),deltoidMm:dist(out[name].local,delt),actualLongAxisMm:dist(...out[name].actualAxisEnds as [Vec3,Vec3]),targetAreaMm2:out[name].areaMm2}]) ),
  centerDistancesMm:{LD_TM:dist(out.LD.local,out.TM.local),LD_PM:dist(out.LD.local,out.PM.local),TM_PM:dist(out.TM.local,out.PM.local)},targetPairScale:pairScale};
 return {mesh:actualMesh,surface,footprints:out,reference};
}
