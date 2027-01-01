// Independent source-conditioned cartilage and fibrocartilage solids.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {buildArticularCartilage} from './articularCartilage.ts';
import {buildPubicCartilage} from './pubicCartilage.ts';
import {COSTAL_SHAPE,COSTAL_MOMENTS,MENISCUS_REFERENCE} from './cartilageFit.ts';
import {dot,cross,difference,vectorUnit,move,boneFrame} from './postcranial.ts';
import {ribSection,type RibSpec} from './ribs.ts';
import {sternumMeshes} from './sternum.ts';
import {vertebralEndplates} from './spine.ts';
import {plateauHalfAP} from './tibialPlateau.ts';
type Side='left'|'right';
export interface CartilageSolid extends TissueMesh {
 id:string;kind:'costal'|'disc'|'articular'|'meniscus'|'fibrocartilage'|'laryngeal';
 side?:Side;boneIds:string[];source:string;
 centerline:Vec3[];volumeMl:number;reference?:Record<string,number|string>;
}
const add=(a:Vec3,b:Vec3)=>move(a,b,1),scale=(a:Vec3,t:number)=>move([0,0,0],a,t),lerp=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t);
const norm=(p:Vec3)=>Math.hypot(...p),dist=(a:Vec3,b:Vec3)=>norm(difference(a,b));
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const unit=(v:Vec3)=>norm(v)<1e-8?[0,1,0] as Vec3:vectorUnit(v);
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
function volume(m:TissueMesh){
 const o=pt(m,0);let v=0;
 for(let i=0;i<m.indices.length;i+=3){const a=difference(pt(m,m.indices[i]),o),b=difference(pt(m,m.indices[i+1]),o),c=difference(pt(m,m.indices[i+2]),o);v+=dot(a,cross(b,c));}
 return v/6000;
}
function oriented(p:number[],ix:number[]):TissueMesh{
 const m={positions:new Float32Array(p),indices:new Uint32Array(ix)};
 if(volume(m)<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
 return m;
}
function wrap(id:string,kind:CartilageSolid['kind'],mesh:TissueMesh,boneIds:string[],centerline:Vec3[],source:string,side?:Side,reference?:CartilageSolid['reference']):CartilageSolid{
 return {id,kind,...mesh,boneIds,centerline,source,side,reference,volumeMl:Math.abs(volume(mesh))};
}
type Ring={p:Vec3;u:Vec3;v:Vec3;a:number;b:number};
function ringSolid(rings:Ring[],n=24):TissueMesh{
 const p:number[]=[],ix:number[]=[];
 for(const r of rings)for(let j=0;j<n;j++){const a=2*Math.PI*j/n;p.push(...add(r.p,add(scale(r.u,r.a*Math.cos(a)),scale(r.v,r.b*Math.sin(a)))));}
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n;ix.push(a,b,d,a,d,c);}
 const lo=p.length/3;p.push(...rings[0].p);const hi=p.length/3;p.push(...rings.at(-1)!.p);
 for(let j=0;j<n;j++){ix.push(lo,(j+1)%n,j);ix.push(hi,(rings.length-1)*n+j,(rings.length-1)*n+(j+1)%n);}
 return oriented(p,ix);
}
function areaMomentRadii(ap:number,si:number):[number,number]{
 // Coordinates: b along SI, a along AP; I_AP=pi*a*b^3/4.
 const q=Math.sqrt(ap/si),a=(4*si/(Math.PI*q))**.25;
 return [a*q,a];
}
function stationFrames(path:Vec3[],radii:[number,number][],startAxis?:Vec3,endAxis?:Vec3):Ring[]{
 return path.map((p,i)=>{
  const tangent=i===0&&startAxis?startAxis:i===path.length-1&&endAxis?endAxis:unit(difference(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]));
  let u=unit(difference([0,1,0],scale(tangent,tangent[1]))),v=unit(cross(tangent,u));
  if(v[2]<0)v=scale(v,-1);
  return {p,u,v,a:radii[i][0],b:radii[i][1]};
 });
}
function nearestSurface(m:TissueMesh,p:Vec3,side:number){
 let best=Infinity,q=p;
 for(let i=0;i<m.positions.length/3;i++){const a=pt(m,i);if(a[0]*side<0)continue;const d=dist(a,p);if(d<best){best=d;q=a;}}
 return q;
}
function sternumTarget(r:AnatomyRig,level:number,s:1|-1){
 const q=COSTAL_SHAPE[level-1],part=q[0],t=q[1],st=r.sternum,d=st.dimensions;
 const p=part===0?lerp(st.top,st.joint,t):lerp(st.joint,st.lowerJoint,t);
 const mesh=sternumMeshes(st)[part],w=part===0?d.manubriumWidth*.5:d.bodyWidths[1]*.5;
 const contact=nearestSurface(mesh,add(p,[s*w,0,0]),s);
 let normal:Vec3=[0,0,0];
 for(let i=0;i<mesh.indices.length;i+=3){
  const a=pt(mesh,mesh.indices[i]),b=pt(mesh,mesh.indices[i+1]),c=pt(mesh,mesh.indices[i+2]);
  if(Math.min(dist(a,contact),dist(b,contact),dist(c,contact))<.001)normal=add(normal,cross(difference(b,a),difference(c,a)));
 }
 normal=unit(normal);if(normal[0]*s<0)normal=scale(normal,-1);
 if(Math.abs(normal[0])<.25)normal=[s,0,0];
 return {point:contact,id:mesh.id,fraction:t,normal};
}
// Adult lower-arch anatomical variation, Patel et al. 30 cadavers
// (PMID 37982795): free terminal eighth 45%, ninth 60%, tenth 52%.
// The three settings are selectable topologies, not probabilities of
// combinations. Hwang (25933152) measured tenth curved and straight
// lengths; Yeo (36877627) gives independent ninth/tenth cross sections.
const LOWER_COSTAL=[
 {level:8,arc:89.5,sd:19.9,source:'PMID 24046275, age-20 CT endpoint transfer; adjacent atlas section prior',sections:undefined},
 {level:9,arc:99.1,sd:25.,source:'PMID 36877627, cadaver cartilage length proxy and three SI/AP sections',sections:[[11.8,8.4],[9,6.4],[2.5,2.4]]},
 {level:10,arc:69.6,sd:21.,source:'PMID 25933152 adult curved length; PMID 36877627 cadaver sections',sections:[[9.9,7],[7.1,5.1],[2.7,2.3]]}
] as const;
function lowerCostal(rb:RibSpec,parent:CartilageSolid,lastRings:Ring[]|undefined,attachment:number,side:Side){
 const level=rb.level,s=rb.side,ref=LOWER_COSTAL[level-8],p0=rb.centers.at(-1)!,t0=unit(difference(p0,rb.centers.at(-2)!)),joined=attachment>.5||(attachment>=-.5&&level===8);
 const n=24,arcOf=(ps:Vec3[])=>ps.slice(1).reduce((a,p,i)=>a+dist(p,ps[i]),0),pAt=(a:Vec3,b:Vec3,c:Vec3,d:Vec3,t:number)=>add(add(scale(a,(1-t)**3),scale(b,3*t*(1-t)**2)),add(scale(c,3*t*t*(1-t)),scale(d,t**3)));
 const [rw,rh]=ribSection(level,1),source7=COSTAL_SHAPE[6][5],source7Mid=source7[4];
 const radii:[number,number][]=Array.from({length:n+1},(_,i)=>{
  const t=i/n,src=ref.sections,blend=clamp(t/.20,0,1);
  let v:[number,number];
  if(src){const j=t<=.5?0:1,k=2*t-j;v=[(src[j][0]+(src[j+1][0]-src[j][0])*k)/2,(src[j][1]+(src[j+1][1]-src[j][1])*k)/2];}
  else {const d=source7[Math.min(source7.length-1,Math.round(t*(source7.length-1)))],z=Math.sqrt(rw*rh/(4*source7Mid[3]*source7Mid[4])),tip=clamp((t-.7)/.3,0,1);
   v=[(d[3]*z*(1-tip)+1.5*tip),(d[4]*z*(1-tip)+1.3*tip)];}
  return [rh/2*(1-blend)+v[0]*blend,rw/2*(1-blend)+v[1]*blend];
 });
 // Source tenth mean arc/chord determines a circular bend angle;
 // use only the dimensionless curvature as a prior for 8/9.
 let lo=.001,hi=Math.PI;for(let i=0;i<35;i++){const a=(lo+hi)/2;if(a/(2*Math.sin(a/2))<69.6/64.1)lo=a;else hi=a;}
 const theta=(lo+hi)/2,priorN=unit(difference([-s,1,0],scale(t0,dot([-s,1,0],t0)))),perp=unit(cross(t0,priorN));
 const other=lastRings??[],clearance=(ps:Vec3[],allowTerminal:boolean)=>ps.reduce((cost,p,i)=>{
  if(i<2)return cost;
  const radius=Math.max(...radii[i]),endRelax=allowTerminal?clamp((n-i)/4,0,1):1;
  const min=other.reduce((d,r)=>Math.min(d,dist(p,r.p)-Math.max(r.a,r.b)*.85),Infinity);
  const deficit=Math.max(0,radius+.45-min)*endRelax,midline=Math.max(0,radius+1-p[0]*s);
  return cost+(deficit**2+midline**2)/n;
 },0);
 let best:Vec3[]|undefined,bestCost=Infinity,endAxis:Vec3|undefined,contactIndex=-1;
 if(joined&&other.length){
  // Register to a real parent ring, then choose its feasible facing
  // surface and handle lengths. The source length is optimized, not
  // imposed on incompatible skeletal endpoints.
  for(let j=2;j<other.length-2;j++){
   const q=other[j],towards=difference(p0,q.p),a=dot(towards,q.u),b=dot(towards,q.v),den=Math.max(.001,Math.hypot(a*q.a,b*q.b)),
     normal=unit(add(scale(q.u,a*q.a*q.a/den),scale(q.v,b*q.b*q.b/den))),end=add(q.p,add(scale(q.u,a*q.a*q.a/den),scale(q.v,b*q.b*q.b/den))),chord=dist(p0,end);
   if(chord<8)continue;
   for(const h0 of [.25,.40,.55])for(const h1 of [.20,.33,.46]){
    const ps=Array.from({length:n+1},(_,k)=>pAt(p0,move(p0,t0,chord*h0),move(end,normal,chord*h1),end,k/n)),arc=arcOf(ps),bend=clearance(ps,true),loss=(arc-ref.arc)**2/ref.sd**2+4*bend/(Math.max(...radii[0])**2)+Math.max(0,(j/(other.length-1)-.92))*5;
    if(loss<bestCost){best=ps;bestCost=loss;endAxis=scale(normal,-1);contactIndex=j;}
   }
  }
 }
 if(!best){
  for(let j=-8;j<=8;j++){
   const angle=j*Math.PI/36,normal=add(scale(priorN,Math.cos(angle)),scale(perp,Math.sin(angle))),radius=ref.arc/theta,
    ps=Array.from({length:n+1},(_,i)=>{const a=theta*i/n;return add(p0,add(scale(t0,radius*Math.sin(a)),scale(normal,radius*(1-Math.cos(a)))));}),
    end=ps[n],loss=clearance(ps,false)*4/(Math.max(...radii[0])**2)+Math.max(0,(end[0]-p0[0])*s)**2/100+Math.max(0,p0[1]-end[1])**2/100+.10*(angle/(Math.PI/4))**2;
   if(loss<bestCost){best=ps;bestCost=loss;}
  }
 }
 const path=best!,rings=stationFrames(path,radii,t0,endAxis);rings[0].u=unit(difference(rb.normal,scale(t0,dot(rb.normal,t0))));rings[0].v=unit(cross(rb.normal,t0));
 const mode=contactIndex>=0?'terminal joined':'free terminal',mesh=ringSolid(rings);
 return {rings,solid:wrap(side+'.costalCartilage'+level,'costal',mesh,[rb.id,...(contactIndex>=0?[parent.id]:[])],path,ref.source+'; adult topology PMID 37982795',side,
  {level,attachmentMode:mode,sourceArcMm:ref.arc,sourceArcSDMm:ref.sd,actualArcMm:arcOf(path),actualChordMm:dist(p0,path[n]),midlineArcRatio:arcOf(path)/dist(p0,path[n]),midSIHalfMm:radii[n/2][0],midAPHalfMm:radii[n/2][1],terminalSIHalfMm:radii[n][0],terminalAPHalfMm:radii[n][1],parentContactIndex:contactIndex,contactPackingObjective:bestCost,interchondralBodyConnection:'not reconstructed without observed local joint geometry'})};
}
export function costal(r:AnatomyRig):CartilageSolid[]{
 const out:CartilageSolid[]=[];
 for(const s of [-1,1] as const){
  const side=s===1?'left':'right';let prev:CartilageSolid|undefined,previousRings:Ring[]|undefined;
  for(let level=1;level<=10;level++){
   const rb=r.ribs.find(b=>b.side===s&&b.level===level)!,p0=rb.centers.at(-1)!,t0=unit(difference(p0,rb.centers.at(-2)!));
   if(level>=8){const q=lowerCostal(rb,prev!,previousRings,r.params.costalArchAttachment,side);prev=q.solid;previousRings=q.rings;out.push(prev);continue;}
   const ref=COSTAL_SHAPE[level-1],q=sternumTarget(r,level,s),endNormal=q.normal,bone2=q.id,source='BodyParts3D 4.0 bilateral numerical profile; Goh area moments where available',rawRef=ref[3],section=ref[5],ratio=ref[3]/ref[2],p1=move(q.point,endNormal,level===2?.26:.12);
   const chord=dist(p0,p1),axis=unit(difference(p1,p0)),up=unit(difference([0,1,0],scale(axis,axis[1])));let ap=unit(cross(axis,up));if(ap[2]<0)ap=scale(ap,-1);
   const j=Math.max(0,Math.min(3,level-3)),mom=COSTAL_MOMENTS[r.params.sexProfile][j],targetRadii=areaMomentRadii(mom[0],mom[1]);
   const mid=section[4],profile:readonly (readonly number[])[]=section.flatMap((row,i)=>i===section.length-1?[row]:[row,row.map((v,j)=>(v+section[i+1][j])*.5)]),maleRadii=areaMomentRadii(COSTAL_MOMENTS.male[j][0],COSTAL_MOMENTS.male[j][1]);
   const measured=level>=3&&level<=6,shapeFactor=level<=7?1:Math.sqrt(ribSection(level,1)[0]*ribSection(level,1)[1]/(4*mid[3]*mid[4]));
   // Do not multiply an already broad seventh-arch cross section by
   // the elderly sixth-rib absolute thickness. Use the actual atlas
   // SI and AP extents separately, with adjacent cohort sex ratios.
   const si0=measured?targetRadii[0]:mid[3]*targetRadii[0]/maleRadii[0]*shapeFactor;
   const ap0=measured?targetRadii[1]:mid[4]*targetRadii[1]/maleRadii[1]*shapeFactor;
   const path:Vec3[]=[p0],radii:[number,number][]=[];
   const [rw,rh]=ribSection(level,1);
   // At the common costochondral ring use the actual bony dimensions;
   // later rings turn into independently measured cartilage geometry.
   radii.push([rh/2,rw/2]);
   const bonyArc=rb.centers.slice(1).reduce((n,p,i)=>n+dist(p,rb.centers[i]),0);
   const control=level>=4&&level<=6?[[288.9,52.9],[303.2,69.2],[309.4,99.1]][level-4]:undefined;
   const conditioned=control?bonyArc*control[1]/control[0]:undefined;
   const makePath=(shape:number):Vec3[]=>[p0,...profile.map(row=>{
    const [t,u,v]=row;
    let p=add(lerp(p0,p1,t),add(scale(up,u*chord*shape),scale(ap,v*chord*shape)));
    if(t<.12)p=lerp(move(p0,t0,chord*t),p,t/.12);
    // Approach the actual contact along its inward surface normal.
    if(t>.84)p=lerp(p,move(p1,endNormal,chord*(1-t)),(t-.84)/.16);
    return p;
   }),p1];
   const arcOf=(q:Vec3[])=>q.slice(1).reduce((n,p,i)=>n+dist(q[i],p),0);
   let shape=level<=7?1:.65;
   if(conditioned!==undefined){
    let lo=0,hi=1.2;
    if(conditioned<=arcOf(makePath(0)))shape=0;
    else if(conditioned>=arcOf(makePath(hi)))shape=hi;
    else {for(let k=0;k<24;k++){const t=(lo+hi)/2;if(arcOf(makePath(t))<conditioned)lo=t;else hi=t;}shape=(lo+hi)/2;}
   }
   path.splice(0,path.length,...makePath(shape));
   const adjacent=level<=7?[level-1,level+1].filter(k=>k>=1&&k<=7).map(k=>dist(p1,sternumTarget(r,k,s).point)):[12];
   const endSI=Math.min(si0*.48,Math.min(...adjacent)*.34),endAP=Math.min(ap0*.48,3.0);
   for(const row of profile){
    const [t,u,v,a,b]=row,blend=clamp(t/.23,0,1),aa=si0*a/mid[3],bb=ap0*b/mid[4];
    const nearEnd=clamp((t-.65)/.35,0,1);
    const rsi=rh/2*(1-blend)+aa*blend,rap=rw/2*(1-blend)+bb*blend;
    radii.push([rsi*(1-nearEnd)+endSI*nearEnd,rap*(1-nearEnd)+endAP*nearEnd]);
   }
   radii.push(level>=8?[Math.max(.5,endSI*.40),Math.max(.4,endAP*.40)]:[Math.max(.8,endSI),Math.max(.7,endAP)]);
   // At the sternal or costal-arch join the contact disk is tangential
   // to the lateral surface; the final narrow ring is a registration
   // prior, not a reconstructed joint facet.
   const endAxis=scale(endNormal,-1);
   let rings=stationFrames(path,radii,t0,endAxis);
   // The source length control can request a nearly straight fifth
   // costal cartilage even though its solved bony/sterna endpoints
   // put that path through the fourth. Constrain only its free interior
   // stations against the superior actual ring geometry. No bone moves.
   let packingShift=0;
   if(previousRings&&level>=2&&level<=7)for(let pass=0;pass<6;pass++){
    const upper=previousRings;
    for(let i=1;i<rings.length-1;i++){
     const r=rings[i];let u:Ring|undefined;
     for(let j=1;j<upper.length;j++){
      const a=upper[j-1],b=upper[j];if((r.p[0]-a.p[0])*(r.p[0]-b.p[0])>0||Math.abs(b.p[0]-a.p[0])<1e-5)continue;
      const t=clamp((r.p[0]-a.p[0])/(b.p[0]-a.p[0]),0,1);
      u={p:lerp(a.p,b.p,t),u:unit(lerp(a.u,b.u,t)),v:unit(lerp(a.v,b.v,t)),a:a.a+(b.a-a.a)*t,b:a.b+(b.b-a.b)*t};break;
     }
     if(!u)continue;
     const hz=(q:Ring)=>Math.hypot(q.u[2]*q.a,q.v[2]*q.b);
     const hy=(q:Ring)=>Math.hypot(q.u[1]*q.a,q.v[1]*q.b);
     const z=dist([0,0,r.p[2]],[0,0,u.p[2]])/(hz(r)+hz(u)+.15);
     if(z>=1)continue;
     const gap=(hy(r)+hy(u)+1.55)*Math.sqrt(1-z*z),push=Math.max(0,r.p[1]-u.p[1]+gap);
     if(push>0){path[i]=add(path[i],[0,-Math.min(push,4),0]);packingShift+=Math.min(push,4);}
    }
    rings=stationFrames(path,radii,t0,endAxis);
   }
   previousRings=rings;
   rings[0].u=unit(difference(rb.normal,scale(t0,dot(rb.normal,t0))));rings[0].v=unit(cross(rb.normal,t0));
   const m=ringSolid(rings);
   let localSurfacePackingMm=0,locallyAdjustedVertices=0;
   // Preserve the already solved ring contacts, and constrain the free
   // inferior cartilage surface against actual triangular superior
   // cartilage. This is a unilateral packing constraint, not global
   // cartilage scaling or a modification of the source bony endpoints.
   if(prev&&level<=7)for(let i=24;i<(rings.length-1)*24;i++){
    const q=pt(m,i);let ceiling=Infinity;
    for(let k=0;k<prev.indices.length;k+=3){
     const a=pt(prev,prev.indices[k]),b=pt(prev,prev.indices[k+1]),c=pt(prev,prev.indices[k+2]);
     if(q[0]<Math.min(a[0],b[0],c[0])||q[0]>Math.max(a[0],b[0],c[0])||q[2]<Math.min(a[2],b[2],c[2])||q[2]>Math.max(a[2],b[2],c[2]))continue;
     const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],det=dx*ez-dz*ex;
     if(Math.abs(det)<1e-8)continue;
     const u=((q[0]-a[0])*ez-(q[2]-a[2])*ex)/det,v=(dx*(q[2]-a[2])-dz*(q[0]-a[0]))/det;
     if(u>=0&&v>=0&&u+v<=1)ceiling=Math.min(ceiling,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));
    }
    if(Number.isFinite(ceiling)&&q[1]>ceiling-.45){const d=q[1]-ceiling+.45;m.positions[i*3+1]-=d;localSurfacePackingMm=Math.max(localSurfacePackingMm,d);locallyAdjustedVertices++;}
   }
   const arc=path.slice(1).reduce((n,p,i)=>n+dist(path[i],p),0);
   const receipt={level,actualChordMm:chord,actualArcMm:arc,sourceArcMm:rawRef??'not measured',midlineArcRatio:ratio,
    sourceMomentAP:mom[0],sourceMomentSI:mom[1],midSIHalfMm:si0,midAPHalfMm:ap0,
    controlCostalArcMm:control?.[1]??'not measured',controlRatioTargetArcMm:conditioned??'not measured',
    chordOverTargetMm:conditioned===undefined?'not measured':Math.max(0,chord-conditioned),curvatureMultiplier:shape,packingShiftMm:packingShift,localSurfacePackingMm,locallyAdjustedVertices,
    thicknessModel:measured?'direct level-by-sex ellipse area moment':'single atlas SI/AP dimensions with adjacent sex ratio; lower arch radius prior'};
   prev=wrap(side+'.costalCartilage'+level,'costal',m,[rb.id,bone2],path,source,side,receipt);out.push(prev);
  }
 }
 return out;
}
interface Plate {p:Vec3;ap:Vec3;normal:Vec3;width:number;depth:number;id:string;}
function discSolid(a:Plate,b:Plate){
 const rings:Ring[]=[];
 for(const t of [0,.18,.48,.82,1]){
  const ap=unit(lerp(a.ap,b.ap,t)),n=unit(lerp(a.normal,b.normal,t));
  const p=add(lerp(a.p,b.p,t),scale(n,t===0?.06:t===1?-.06:0));
  // Endplate footprint derives independently on both bones. A small
  // halfway fullness is an explicit annulus shape prior.
  const w=(a.width+(b.width-a.width)*t)*(.94+.025*Math.sin(Math.PI*t));
  const d=(a.depth+(b.depth-a.depth)*t)*(.94+.025*Math.sin(Math.PI*t));
  rings.push({p,u:[1,0,0],v:ap,a:w/2,b:d/2});
 }
 return ringSolid(rings,40);
}
function discs(r:AnatomyRig):CartilageSolid[]{
 const out:CartilageSolid[]=[],v=r.vertebrae;
 const first=v[0],reg=first.discRegistration!,p0=reg.below,prev:Plate={p:p0,ap:reg.ap,normal:reg.normal,width:Math.min(48,first.dimensions.EPWl),depth:reg.chord,id:'sacrum'};
 let lower=prev;
 for(const b of v){
  const p=vertebralEndplates(b),upper:Plate={p:p.lower,ap:p.lowerAP,normal:p.lowerNormal,width:b.dimensions.EPWl,depth:b.dimensions.EPDl,id:b.id};
  const m=discSolid(lower,upper),gap=dot(difference(upper.p,lower.p),lower.normal);
  out.push(wrap(b.id+'.discBelow','disc',m,[lower.id,upper.id],[lower.p,upper.p],'measured source-conditioned endplate dimensions and disc separation; annulus geometry prior',undefined,{centerGapMm:gap,referenceGapMm:b.discBelowMm,lowerWidthMm:lower.width,upperWidthMm:upper.width}));
  lower={p:p.upper,ap:p.upperAP,normal:p.upperNormal,width:b.dimensions.EPWu,depth:b.dimensions.EPDu,id:b.id};
 }
 const axis=r.craniovertebral.axis,d=axis.dimensions,upper:Plate={p:add(axis.center,[0,-d.bodyHeight/2,0]),ap:[0,0,1],normal:[0,1,0],width:d.bodyLowerWidth,depth:d.bodyLowerDepth,id:'C2'};
 out.push(wrap('C2.discBelow','disc',discSolid(lower,upper),[lower.id,upper.id],[lower.p,upper.p],'C2/C3 measured inferior endplate and cervical 4.94 mm interval',undefined,{centerGapMm:dist(lower.p,upper.p),referenceGapMm:4.94}));
 return out;
}
// Four-corner sections form a truly hollow, watertight ring or an
// open plate with closed end faces. No airway lumen is filled.
function closedStrip(rows:Vec3[][],loop=false):TissueMesh{
 const p=rows.flat(2),ix:number[]=[];
 for(let j=0;j<rows.length-(loop?0:1);j++)for(let k=0;k<4;k++){
  const a=j*4+k,b=j*4+(k+1)%4,c=((j+1)%rows.length)*4+k,d=((j+1)%rows.length)*4+(k+1)%4;ix.push(a,b,d,a,d,c);
 }
 if(!loop){const n=(rows.length-1)*4;ix.push(0,2,1,0,3,2,n,n+1,n+2,n,n+2,n+3);}
 return oriented(p,ix);
}
function airway(r:AnatomyRig):CartilageSolid[]{
 const male=r.params.sexProfile==='male',h=r.hyoid,top=h.center[1]-h.bodyHeight/2-10.2,
 height=male?30.27:22.6,bottom=top-height,angle=(male?72.6:84.87)*Math.PI/180,
 width=male?37.8:34.7,lamina=male?33.9:29.45,ap=male?31.4:25.2,th=4.15;
 // The aggregate CT lamina length, AP span and breadth are not an
 // exactly consistent triangle. Hold breadth/AP (external support),
 // compare effective chord and included angle to independent means.
 const front=h.bodyFront-1.5,half=width/2,rows:Vec3[][]=[];
 for(let i=0;i<=32;i++){
  const t=(i-16)/16,u=Math.abs(t),x=t*half,z=front-ap*u;
  const upper=top-(1-u)*3.5+Math.sin(Math.PI*u)*2,lower=bottom+u*u*3;
  const n=unit([Math.sign(t)*ap,0,half]),a:Vec3=[x,lower,z],b:Vec3=[x,upper,z];
  rows.push([move(a,n,-th/2),move(b,n,-th/2),move(b,n,th/2),move(a,n,th/2)]);
 }
 const out=[wrap('larynx.thyroid','laryngeal',closedStrip(rows),['hyoid'],[[0,bottom,front],[0,top,front]],'Jain & Dhall 60 CT; 22 cadavers thickness; 80 cadavers thyroid midline height',undefined,{widthMm:width,APMm:ap,heightMm:height,thicknessMm:th,targetLaminaLengthMm:lamina,derivedLaminaChordMm:Math.hypot(half,ap),targetAngleDeg:angle*180/Math.PI,derivedAngleDeg:Math.atan2(half,ap)*360/Math.PI,thyrohyoidIntervalMm:10.2})];
 const a=(male?25:21.2)/2,b=(male?23.6:22.8)/2,ai=(male?16.8:13.3)/2,bi=(male?17.6:16.1)/2,
  crFrontTop=bottom-(male?11.1:10.3),crY=crFrontTop-6.54,crZ=front-7-b;
 const ringRows:Vec3[][]=[];
 for(let i=0;i<48;i++){
  const q=2*Math.PI*i/48,c=Math.cos(q),si=Math.sin(q),height=6.54+(21.45-6.54)*((1-c)/2)**2;
  ringRows.push([[ai*si,crY,crZ+bi*c],[ai*si,crY+height,crZ+bi*c],[a*si,crY+height,crZ+b*c],[a*si,crY,crZ+b*c]]);
 }
 out.push(wrap('larynx.cricoid','laryngeal',closedStrip(ringRows,true),['larynx.thyroid'],[[0,crY,crZ]],'Jain & Dhall CT outer/inner diameters; 50 adult cricoid arch and posterior heights; 126 CT membrane length',undefined,{outerWidthMm:a*2,outerAPMm:b*2,innerWidthMm:ai*2,innerAPMm:bi*2,anteriorHeightMm:6.54,posteriorHeightMm:21.45,membraneMm:male?11.1:10.3}));
 // Leaf-shaped elastic epiglottis: measured length/width/thickness,
 // placement behind thyroid is an explicitly uncalibrated anatomical prior.
 const ep:Ring[]=[],epLo=bottom+height*.5,epZ=front-14;
 for(let j=0;j<=12;j++){
  const t=j/12,wide=Math.max(.8,11.1*Math.sin(Math.PI*t)**.7),thin=Math.max(.4,1.3*Math.sin(Math.PI*t)**.5);
  ep.push({p:[0,epLo+29.1*t,epZ-16*Math.sin(Math.PI*t/2)],u:[1,0,0],v:[0,0,1],a:wide,b:thin});
 }
 out.push(wrap('larynx.epiglottis','laryngeal',ringSolid(ep,32),['larynx.thyroid'],ep.map(q=>q.p),'22 embalmed adult cadavers: length 29.1, width 22.2, thickness 2.6; placement/leaf shape prior',undefined,{lengthMm:29.1,widthMm:22.2,thicknessMm:2.6}));
 // 19 observed mean rings, 103.8-mm mean chain length. The independently
 // measured 4.53 and 1.38 mm do not simultaneously sum to that length.
 // Keep measured relative inter-ring vs body heights; solve common pitch.
 const total=male?105.1:98.3,num=19,ratio=4.53/(4.53+1.38),pitch=total/num,rh=pitch*ratio;
 for(let j=0;j<num;j++){
  const y=crY-1.38-j*pitch-rh/2,z=crZ;const v:Vec3[][]=[];
  const xR=8.655,zR=8.635,th=1.83;
  for(let i=0;i<=36;i++){
   // Open posterior cartilage; posterior membranous airway wall not cartilage.
   const q=-.79*Math.PI+1.58*Math.PI*i/36,c=Math.cos(q),s=Math.sin(q);
   v.push([[xR*s,y-rh/2,z+zR*c],[xR*s,y+rh/2,z+zR*c],[(xR+th)*s,y+rh/2,z+(zR+th)*c],[(xR+th)*s,y-rh/2,z+(zR+th)*c]]);
  }
  out.push(wrap('trachea.ring'+(j+1),'laryngeal',closedStrip(v),j?['trachea.ring'+j]:['larynx.cricoid'],[[0,y,z]],'Premakumar 2018 ten cadavers, 19±3 rings; sex-specific CT airway length Kamel 2009; posterior angle and trajectory prior',undefined,{chainLengthMm:total,pitchMm:pitch,ringHeightMm:rh,interRingMm:pitch-rh,innerWidthMm:2*xR,innerAPMm:2*zR,thicknessMm:th}));
 }
 return out;
}
// Source numeric crescent domains, registered to the real tibial
// cartilage and constrained by actual femoral cortical/cartilage rays.
function menisci(r:AnatomyRig,bones:Map<string,TissueMesh>,articular:CartilageSolid[]):CartilageSolid[]{
 const out:CartilageSolid[]=[];
 for(const side of ['left','right'] as const){
  const id=side+'.tibia',fid=side+'.femur',tb=r.longBones.find(b=>b.id===id)!,plate=tb.tibialPlateau!,f=boneFrame(tb),origin=move(tb.proximal,f.axis,-tb.proximalOffset),up=scale(f.axis,-1);
  const local=(p:Vec3):Vec3=>{const d=difference(p,origin);return [dot(d,f.ml),dot(d,f.ap),dot(d,up)];};
  const world=(x:number,z:number,y:number)=>add(origin,add(scale(f.ml,x),add(scale(f.ap,z),scale(up,y))));
  type Triangle=[Vec3,Vec3,Vec3];
  const collect=(ms:TissueMesh[])=>{
   const q:Triangle[]=[];
   for(const m of ms){const ps=Array.from({length:m.positions.length/3},(_,i)=>local(pt(m,i)));
    for(let i=0;i<m.indices.length;i+=3){const a=ps[m.indices[i]],b=ps[m.indices[i+1]],c=ps[m.indices[i+2]];
     if([a,b,c].every(p=>Math.abs(p[2])>60))continue;q.push([a,b,c]);}}
   return q;
  };
  const under=collect([bones.get(id)!,...articular.filter(m=>m.id.startsWith(side+'.knee.tibia.'))]),
   over=collect([bones.get(fid)!,...articular.filter(m=>m.id.startsWith(side+'.knee.femur.'))]);
  const index=(ts:Triangle[])=>{
   const buckets=new Map<string,Triangle[]>(),step=4;
   for(const q of ts){const a=q.map(p=>p[0]),b=q.map(p=>p[1]);
    for(let x=Math.floor(Math.min(...a)/step);x<=Math.floor(Math.max(...a)/step);x++)for(let z=Math.floor(Math.min(...b)/step);z<=Math.floor(Math.max(...b)/step);z++){
     const k=x+':'+z,l=buckets.get(k)??[];l.push(q);buckets.set(k,l);}}
   return (x:number,z:number)=>{
    const hits:number[]=[];
    for(const [a,b,c] of buckets.get(Math.floor(x/step)+':'+Math.floor(z/step))??[]){
     const dx=b[0]-a[0],dz=b[1]-a[1],ex=c[0]-a[0],ez=c[1]-a[1],det=dx*ez-dz*ex;
     if(Math.abs(det)<1e-8)continue;
     const u=((x-a[0])*ez-(z-a[1])*ex)/det,v=(dx*(z-a[1])-dz*(x-a[0]))/det;
     if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7)hits.push(a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]));
    }return hits;
   };
  };
  const belowAt=index(under),aboveAt=index(over);
  const sx=plate.width/MENISCUS_REFERENCE.plateauReferenceWidthAPMm[0],sgn=side==='left'?-1:1;
  for(const kind of ['medial','lateral'] as const){
   const source=MENISCUS_REFERENCE.domains[kind],zScale=(kind==='medial'?plate.medialAP:plate.lateralAP)/MENISCUS_REFERENCE.plateauReferenceWidthAPMm[1],rows:Vec3[][][]=[],path:Vec3[]=[];
   const sourceSign=kind==='medial'?1:-1,midX=source.centerMm[0]*sx*sgn,midZ=source.centerMm[1]*zScale;
   let limited=0,maxHeight=0,minGap=Infinity;
   const dense=source.angularRows.flatMap((row,i)=>i===source.angularRows.length-1?[Array.from(row)]:[Array.from(row),...[.25,.5,.75].map(t=>row.map((v,j)=>v+(source.angularRows[i+1][j]-v)*t))]);
   const radial=7;
   for(const [theta,ri,ro,h] of dense){
    const pointAt=(rad:number,target:number)=>{
     let x=(source.centerMm[0]+sourceSign*rad*Math.cos(theta))*sx*sgn,z=(source.centerMm[1]+rad*Math.sin(theta))*zScale;
     const bound=(q:number,b:number)=>Math.sign(q)*(Math.abs(q)<=b*.82?Math.abs(q):b*.82+b*.18*(1-Math.exp(-(Math.abs(q)-b*.82)/(b*.18))));
     x=bound(x,plate.width*.475);z=bound(z,plateauHalfAP(plate,x)*.94);
     let below=belowAt(x,z);
     for(let k=0;k<8&&!below.length;k++){x=midX+(x-midX)*.88;z=midZ+(z-midZ)*.88;below=belowAt(x,z);}
     if(!below.length)return;
     // The measured height belongs to the outer periphery. Both
     // tissue interfaces are constrained at every radial station.
     const y=Math.max(...below)+.23,above=aboveAt(x,z).filter(v=>v>y+.02),clearance=above.length?Math.min(...above)-y-.22:Infinity;
     if(clearance<.09)return;
     const height=Math.max(.08,Math.min(target,clearance));if(height+1e-6<target)limited++;
     maxHeight=Math.max(maxHeight,height);if(Number.isFinite(clearance))minGap=Math.min(minGap,clearance);
     return [world(x,z,y),world(x,z,y+height)] as [Vec3,Vec3];
    };
    const station=Array.from({length:radial},(_,i)=>{const t=i/(radial-1);return pointAt(ri+(ro-ri)*t,Math.max(.18,h*(.18+.82*t)));});
    if(station.some(p=>!p)||dist(station[0]![0],station.at(-1)![0])<.12)continue;
    rows.push(station as Vec3[][]);path.push(station[Math.floor(radial/2)]![0]);
   }
   if(rows.length<4)continue;
   const pos:number[]=[],tris:number[]=[];for(const row of rows)for(const pair of row)pos.push(...pair[0],...pair[1]);
   const indexOf=(i:number,j:number,k:number)=>(i*radial+j)*2+k;
   const quad=(a:number,b:number,c:number,d:number,reverse=false)=>{if(reverse)tris.push(a,d,c,a,c,b);else tris.push(a,b,c,a,c,d);};
   for(let i=0;i<rows.length-1;i++)for(let j=0;j<radial-1;j++)for(const k of [0,1])quad(indexOf(i,j,k),indexOf(i+1,j,k),indexOf(i+1,j+1,k),indexOf(i,j+1,k),k===0);
   for(let i=0;i<rows.length-1;i++)for(const j of [0,radial-1])quad(indexOf(i,j,0),indexOf(i+1,j,0),indexOf(i+1,j,1),indexOf(i,j,1),j!==0);
   for(let j=0;j<radial-1;j++)for(const i of [0,rows.length-1])quad(indexOf(i,j,0),indexOf(i,j+1,0),indexOf(i,j+1,1),indexOf(i,j,1),i===0);
   const m=oriented(pos,tris),ref={sourceVolumeMl:source.volumeMl,conditionedWidthScale:sx,conditionedAPScale:zScale,sourceStations:source.angularRows.length,emittedStations:rows.length,radialStations:radial,clearanceLimitedVertices:limited,maxHeightMm:maxHeight,minCandidateGapMm:Number.isFinite(minGap)?minGap:'no opposing ray'};
   out.push(wrap(side+'.knee.meniscus.'+kind,'meniscus',m,[id,fid,...articular.filter(m=>m.id.startsWith(side+'.knee.')).map(m=>m.id)],path,'UM CC BY 4.0 two individual donor numerical outlines; actual tibial and femoral ray clearance; linear wedge prior',side,ref));
  }
 }return out;
}
const cache=new WeakMap<AnatomyRig,CartilageSolid[]>();
const supportCache=new WeakMap<AnatomyRig,CartilageSolid[]>();
export function buildBodyCartilage(r:AnatomyRig,bones?:Map<string,TissueMesh>,timings?:Record<string,number>,supportOnly=false):CartilageSolid[]{
 const mapCache=supportOnly?supportCache:cache;
 const old=mapCache.get(r);if(old&&bones)return old;
 let t=performance.now();const mark=(k:string)=>{if(timings){timings['cartilage.'+k]=performance.now()-t;t=performance.now();}};
 const art=!supportOnly&&bones?buildArticularCartilage(r,bones,undefined,timings):[];mark('articular');
 const c=costal(r);mark('costal');const d=discs(r);mark('discs');const a=airway(r);mark('airway');
 const pub=bones?buildPubicCartilage(r,bones):[];mark('pubic');const men=!supportOnly&&bones?menisci(r,bones,art):[];mark('menisci');
 const out=[...c,...d,...a,...art,...pub,...men];if(bones)mapCache.set(r,out);return out;
}
