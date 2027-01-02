// Independent physical hand tissue / skin section inputs. The fitted source
// shell is never copied: numeric source widths, depths and asymmetry only.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import type {HandBone,HandSpec} from './hand.ts';
import {handWorld} from './hand.ts';
import {HAND_SKIN_REFERENCE as R} from './handSkinFit.ts';
import {cross,difference,dot,move,vectorUnit} from './postcranial.ts';
import {DISTAL_FIT} from './distalFit.ts';
import {HAND_WEB} from './handWebFit.ts';
type Side='left'|'right';
const mul=(a:Vec3,t:number)=>move([0,0,0],a,t),add=(a:Vec3,b:Vec3)=>move(a,b,1),mix=(a:number,b:number,t:number)=>a+(b-a)*t,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const lerp=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t),mid=(b:HandBone)=>lerp(b.start,b.end,.5);
const local=(h:HandSpec,p:Vec3)=>h.frame.map(a=>dot(difference(p,h.origin),a)) as Vec3;
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
const ellipse=(a:number,b:number,t:number)=>1/Math.sqrt((Math.cos(t)/a)**2+(Math.sin(t)/b)**2);
const perimeter=(a:number,b:number,q:readonly number[])=>{
 let n=0;const p=q.map((z,j)=>{const t=j*2*Math.PI/q.length,r=ellipse(a,b,t)*z;return [r*Math.cos(t),r*Math.sin(t)]});
 for(let i=0;i<p.length;i++)n+=Math.hypot(p[i][0]-p[(i+1)%p.length][0],p[i][1]-p[(i+1)%p.length][1]);return n;
};
export interface HandSkinStation {p:Vec3;a:number;b:number;region:'hand';radialShape?:number[];axisFrame?:[Vec3,Vec3,Vec3];}
export interface HandIntrinsic extends TissueMesh {id:string;name:string;side:Side;sourceVolumeMl:number;targetVolumeMl:number;actualVolumeMl:number;origin:Vec3;insertion:Vec3;attachmentBones:string[];measurement:string;}
function fitDistal(r:AnatomyRig,key:'handcircumference'|'wristcircumference'){
 const f=DISTAL_FIT[r.params.sexProfile],q=f.values[key],h=clamp(r.anthropometryStatureMm,f.heightRange[0],f.heightRange[1]);
 return clamp(q[0]+q[1]*(h-f.heightMean),q[2],q[3]);
}
function boneBy(h:HandSpec,id:string){return h.bones.find(b=>b.id.endsWith('.'+id))!;}
function capCenter(h:HandSpec){return local(h,mid(boneBy(h,'capitate')));}
function mri(r:AnatomyRig,s:Side){
 const h=r.hands[s],cap=boneBy(h,'capitate').lengthMm,q=R.mri[r.params.sexProfile];
 return {cap,thenarMuscleMm:cap*q[1],thenarSkinMm:cap*q[2],hypothenarSkinMm:cap*q[3]};
}
export function handSkinMeasurements(r:AnatomyRig,s:Side){
 return {...mri(r,s),handBreadthMm:r.hands[s].targets.handbreadth,palmCircumferenceMm:fitDistal(r,'handcircumference'),
  wristCircumferenceMm:r.bodyInverse?.predicted.wristcircumference??fitDistal(r,'wristcircumference')};
}
export interface PalmDistalProfile {origin:Vec3;axis:Vec3;transverse:Vec3;knots:[number,number][];webSplits:{pair:number;targetAxialMm:number;spanMm:number;}[];}
export function palmDistalProfile(r:AnatomyRig,s:Side):PalmDistalProfile{
 const h=r.hands[s],m=h.registration.mcp.slice(1).map(p=>local(h,p)),cap=capCenter(h),mean=m.reduce((n,p)=>n+p[1]/4,0),
  offset=(70-R.mcpPlaneMm)*(mean-cap[1])/R.mcpPlaneMm,
  spans=h.bones.filter(b=>b.kind==='proximal'&&b.digit!==0).map(b=>Math.abs(dot(difference(b.end,b.start),h.frame[1]))),
  webSplits=HAND_WEB.webSplits.map(q=>{const i=q.pair-1,span=(spans[i]+spans[i+1])/2*q.ratio;
   return {pair:q.pair,targetAxialMm:(m[i][1]+m[i+1][1])/2+span,spanMm:span};});
 return {origin:h.origin,axis:h.frame[1],transverse:h.frame[0],knots:m.map(p=>[p[0],p[1]+offset] as [number,number]),webSplits};
}
export function measuredPalmStations(r:AnatomyRig,s:Side,bones:Map<string,TissueMesh>):HandSkinStation[]{
 const h=r.hands[s],c=capCenter(h),mcp=h.registration.mcp.slice(1).reduce((v,p)=>v+local(h,p)[1]/4,0),
  l=(mcp-c[1])/R.mcpPlaneMm,ref=handSkinMeasurements(r,s),xScale=ref.handBreadthMm/R.breadthMm;
 // Independently match the population hand circumference at the
 // source MCP-level section while retaining the measured contour chart.
 const standard=R.rows.find(q=>q[0]===70)!,a=standard[3]*xScale;let lo=.1,hi=60;
 for(let i=0;i<32;i++){const t=(lo+hi)/2;if(perimeter(a,t,standard[6])<ref.palmCircumferenceMm)lo=t;else hi=t;}
 const zScale=(lo+hi)/2/standard[4],rows=R.rows.filter(q=>q[0]<=70),
  coreProx=R.rows.find(q=>q[0]===-15)!,coreDist=R.rows.find(q=>q[0]===55)!,
  mcpZ=h.registration.mcp.slice(1).reduce((v,p)=>v+local(h,p)[2]/4,0),
  out:HandSkinStation[]=rows.map(q=>{
  const y:number=q[0];let x:number=q[1],z:number=q[2],A:number=q[3],B:number=q[4],shape:readonly number[]=q[6];
  // Between these measured source stations the thumb and thenar
  // are part of the same atlas section. Its entire combined width
  // is not the palm-core width. Reconstruct the hidden core by
  // interpolation of actual isolated wrist/main-palm endpoints;
  // independent current thumb and thenar solids restore the web.
  if(y>coreProx[0]&&y<coreDist[0]){
   const t=(y-coreProx[0])/(coreDist[0]-coreProx[0]),w=t*t*(3-2*t);
   x=mix(coreProx[1],coreDist[1],w);z=mix(coreProx[2],coreDist[2],w);
   A=mix(coreProx[3],coreDist[3],w);B=mix(coreProx[4],coreDist[4],w);
   shape=coreProx[6].map((v,j)=>mix(v,coreDist[6][j],w));
  }
  // Taper distal palmar thickness and align its AP center smoothly to the
  // MCP knuckle plane so the palm blends cleanly into the proximal fingers
  // without a sharp horizontal palmar shelf.
  const tDist=clamp((y-36)/34,0,1),wDist=tDist*tDist*(3-2*tDist),
   zLocal=mix(c[2]+z*zScale,mcpZ,.80*wDist),
   bBase=B*zScale,bLocal=mix(bBase,Math.min(bBase,11.0*xScale),.74*wDist);
  return {p:handWorld(h,[c[0]+x*xScale,c[1]+y*l,zLocal]),a:A*xScale,b:bLocal,region:'hand',radialShape:Array.from(shape),axisFrame:[h.frame[1],h.frame[0],h.frame[2]]};
 });
 // The source proximal station is registered to the actual articular
 // wrist plane, with an independent circumference at the forearm join.
 const wrist=r.body[s].wrist,wy=local(h,wrist)[1],first=out[0],d=local(h,first.p)[1]-wy;
 if(d>2){const a=first.a,b=first.b,scale=ref.wristCircumferenceMm/perimeter(a,b,first.radialShape!);out.unshift({...first,p:wrist,a:a*scale,b:b*scale});}
 const pin=(name:string,thickness:number)=>{
  const b=boneBy(h,name),m=bones.get(b.id)!,q=Array.from({length:m.positions.length/3},(_,i)=>local(h,pt(m,i))),p=q.reduce((a,b)=>a[2]<b[2]?a:b);
  return {x:p[0],y:p[1],z:p[2]-thickness,spreadX:b.stations[1][1]/2,spreadY:b.lengthMm/2};
 };
 const pins=[pin('trapezium',ref.thenarSkinMm),pin('hamate',ref.hypothenarSkinMm)];
 for(const st of out){
  const c=local(h,st.p),w=Math.exp(-(((c[1]-wy)/ref.cap)**2)),scale=1+w*(ref.wristCircumferenceMm/perimeter(st.a,st.b,st.radialShape!)-1);
  st.a*=scale;st.b*=scale;
  // Sex-specific actual palmar cortex-to-cutis reference is imposed as
  // a local physical section target, not a cosmetic surface deformation.
  for(const pin of pins){
   const x=pin.x-c[0],z=pin.z-c[2],theta=(Math.atan2(z,x)+2*Math.PI)%(2*Math.PI),j=theta*64/(2*Math.PI),k=Math.floor(j),v=j-k,
    reference=ellipse(st.a,st.b,theta)*mix(st.radialShape![k],st.radialShape![(k+1)%64],v),
    delta=Math.hypot(x,z)-reference,axial=Math.exp(-(((c[1]-pin.y)/Math.max(5,pin.spreadY))**2));
   for(let k=0;k<64;k++){const a=2*Math.PI*k/64,q=ellipse(st.a,st.b,a),r=q*st.radialShape![k],dx=r*Math.cos(a)-x,sin=Math.sin(a);
    if(sin<0){const weight=axial*Math.exp(-((dx/Math.max(3,pin.spreadX))**2));st.radialShape![k]=Math.max(.15,(r+delta*weight)/q);}
   }
  }
 }
 // Extend palm proximally by 10 mm along the wrist axis so forearm and palm
 // fields overlap cleanly across the wrist transition with zero endcap pinch.
 const c0=local(h,out[0].p);
 out.unshift({...out[0],p:handWorld(h,[c0[0],c0[1]-10,c0[2]]),radialShape:out[0].radialShape!.slice()});
 return out;
}
export function measuredWristStation(r:AnatomyRig,s:Side,bones:Map<string,TissueMesh>):HandSkinStation{
 const h=r.hands[s],w=r.body[s].wrist,wy=local(h,w)[1],rows=measuredPalmStations(r,s,bones),q=rows.reduce((a,b)=>Math.abs(local(h,a.p)[1]-wy)<Math.abs(local(h,b.p)[1]-wy)?a:b);
 const l=local(h,q.p),p=handWorld(h,[l[0],wy,l[2]]);
 // Forearm world chart uses +x, anterior; convert the measured
 // ulnar+dorsal source angles to it (left both axes reversed,
 // right AP only), without changing physical target shape.
 const raw=q.radialShape!,radialShape=raw.map((_,j)=>raw[s==='left'?(j+32)%64:(64-j)%64]);
 return {...q,p,radialShape,axisFrame:undefined};
}
export function thenarSkinStations(r:AnatomyRig,m:HandIntrinsic):HandSkinStation[]{
 const h=r.hands[m.side],axis=vectorUnit(difference(m.insertion,m.origin)),u=vectorUnit(move(h.frame[0],axis,-dot(h.frame[0],axis)));
 let v=vectorUnit(cross(u,axis));if(dot(v,h.frame[2])<0)v=mul(v,-1);
 // The independently generated muscle has 15 actual elliptical
 // rows (32 points each). Register the cutaneous support to each
 // actual center; do not wrap a radial hull around the entire palm.
 const stations:HandSkinStation[]=[];
 for(let k=0;k<15;k++){
  const q=Array.from({length:32},(_,i)=>pt(m,1+k*32+i)),c=q.reduce((a,b)=>add(a,mul(b,1/32)),[0,0,0] as Vec3),xx=q.map(p=>dot(difference(p,c),u)),zz=q.map(p=>dot(difference(p,c),v)),
   a=Math.max(...xx.map(Math.abs)),b=Math.max(...zz.map(Math.abs));
  stations.push({p:c,a:Math.max(1,a),b:Math.max(1,b),region:'hand',axisFrame:[axis,u,v]});
 }
 return stations;
}
// Wu et al. Medical Eng Physics 31 (2009) Table 1, external female
// phalangeal half breadth/depth (mm), model dimensions from Buchholz et al.
// Hsiao et al. NIOSH 2015 Table 2 independent sex differential in digit
// widths, transferred to the source section shapes; no male depth fit.
const femaleSections=[[[8.9,8.7],[8.4,7.4],[7.6,6.3]],[[8.6,9.4],[8.3,7.6],[7.8,6.7]],[[8.1,9.3],[7.7,7.3],[7.4,6.4]],[[7.6,8.2],[7.2,6.8],[6.8,5.7]]];
const breadth={male:[24.4,22.7,22.4,21.7,19.8],female:[21.5,20.5,20.3,19.4,17.5]};
export function measuredFingerStations(r:AnatomyRig,s:Side,d:number,bones:HandBone[]):HandSkinStation[]{
 const h=r.hands[s],sex=r.params.sexProfile,scale=h.targets.handbreadth/DISTAL_FIT[sex].values.handbreadth[0],
  sexScale=breadth[sex][d]/breadth.female[d],out:HandSkinStation[]=[];
 for(let k=0;k<bones.length;k++){
  const b=bones[k],idx=d===0?Math.max(0,k-1):k;
  const nominal=d===0?[breadth[sex][0]*scale*.5,breadth[sex][0]*scale*.42]:
   femaleSections[d-1][Math.min(idx,2)].map(x=>x*scale*sexScale);
  const refs=R.digitPaddingMm[d][Math.min(idx,R.digitPaddingMm[d].length-1)];
  for(const t of [0,.25,.5,.75,1]){
   if(k&&t===0)continue;
   const pad=refs[Math.min(2,Math.max(0,Math.round(t*4)-1))]??refs.find(x=>x!==null);
   // Source directional skin-minus-bone proportions distribute the
   // independently sized external section, rather than carry the
   // male atlas' absolute padding into the female model.
   const calc=(x:number,y:number,outer:number)=>{const s=x+y;return s>0?(y-x)/s*Math.max(0,outer)*.45:0;};
   const dx=pad?calc(pad[0],pad[2],nominal[0]):0,dz=pad?calc(pad[1],pad[3],nominal[1]):0,p=lerp(b.start,b.end,t);
   const end=k===bones.length-1&&t===1,prev=bones[k-1],next=bones[k+1],a=nominal[0]*(end?.72:1),dep=nominal[1]*(end?.77:1);
   // Do not terminate the source finger at a flat cortical tip. A short
   // rounded pad extends along its actual articulation axis.
   out.push({p:add(p,add(mul(b.ml,dx),mul(b.ap,dz))),a,b:dep,region:'hand',axisFrame:[b.axis,b.ml,b.ap]});
  }
 }
 return out;
}
/** Small independent muscle-group lofts, attached to named current hand
 * bones; local cortical support separates the palmar fascia from bones.
 * Source specimen volumes, geometrically scaled by capitate length.
 */
export function buildIntrinsicHandTissues(r:AnatomyRig,s:Side,bones:Map<string,TissueMesh>):HandIntrinsic[]{
 const h=r.hands[s],v=mri(r,s),capScale=(v.cap/R.mri.male[0])**3,
  trap=boneBy(h,'trapezium'),pis=boneBy(h,'pisiform'),ham=boneBy(h,'hamate'),
  mc1=h.bones.find(b=>b.digit===0&&b.kind==='metacarpal')!,mc2=h.bones.find(b=>b.digit===1&&b.kind==='metacarpal')!,
  mc5=h.bones.find(b=>b.digit===4&&b.kind==='metacarpal')!,ph1=h.bones.find(b=>b.digit===0&&b.kind==='proximal')!,
  ph5=h.bones.find(b=>b.digit===4&&b.kind==='proximal')!,
  cortical=h.bones.filter(b=>b.kind==='carpal'||b.kind==='metacarpal').flatMap(b=>{const m=bones.get(b.id)!;return Array.from({length:m.positions.length/3},(_,i)=>local(h,pt(m,i)));});
 const facePoint=(b:HandBone,p:Vec3)=>{const m=bones.get(b.id)!;let out=p,q=Infinity;for(let i=0;i<m.positions.length/3;i++){const v=pt(m,i),d=dot(difference(v,p),h.frame[2]);if(d<q){q=d;out=v;}}return out;};
 const build=(id:string,name:string,a:HandBone,b:HandBone,p:Vec3,q:Vec3,vol:number,depth:number,measurement:string):HandIntrinsic=>{
  const o=local(h,p),e=local(h,q),L=Math.hypot(e[0]-o[0],e[1]-o[1]),ax=[(e[0]-o[0])/L,(e[1]-o[1])/L],perp=[-ax[1],ax[0]],target=vol*capScale,
   layer=Math.max(2,depth),mc4=h.bones.find(b=>b.digit===3&&b.kind==='metacarpal')!,
   delta=local(h,mid(id==='thenar'?mc1:mc5)).map((x,i)=>x-local(h,mid(id==='thenar'?mc2:mc4))[i]),
   available=Math.abs(delta[0]*perp[0]+delta[1]*perp[1])/2,
   // Half the actual perpendicular metacarpal separation is a local
   // geometric packing radius (not full 3-D separation or donor width).
   // Cap source volume by this actual anatomical space; disclose a
   // deficit rather than generate a palm-wide swollen intrinsic muscle.
   width=Math.min(Math.max(2,available),target*1000/(Math.PI*L*layer/4)),N=32,K=16,positions:number[]=[],indices:number[]=[];
  const base=(x:number,y:number,z:number)=>{let z0=z;for(const c of cortical)if(Math.hypot(c[0]-x,c[1]-y)<3.5)z0=Math.min(z0,c[2]-.35);return z0;};
  const station=(t:number,j:number)=>{const w=Math.sin(Math.PI*t),phi=2*Math.PI*j/N,
   x=mix(o[0],e[0],t)+perp[0]*width*w*Math.cos(phi),y=mix(o[1],e[1],t)+perp[1]*width*w*Math.cos(phi),
   z=base(x,y,mix(o[2],e[2],t))-(1+Math.sin(phi))*layer*w*.5;return handWorld(h,[x,y,z]);};
  const start=positions.length/3;positions.push(...station(0,0));
  for(let k=1;k<K;k++)for(let j=0;j<N;j++)positions.push(...station(k/K,j));
  const end=positions.length/3;positions.push(...station(1,0));
  for(let j=0;j<N;j++){const k=(j+1)%N;indices.push(start,1+k,1+j);for(let n=0;n<K-2;n++){const a=1+n*N+j,b=1+n*N+k,c=a+N,d=b+N;indices.push(a,b,d,a,d,c);}indices.push(end,1+(K-2)*N+j,1+(K-2)*N+k);}
  const m={positions:Float32Array.from(positions),indices:Uint32Array.from(indices)},anchor=pt(m,0);let actual=0;
  for(let i=0;i<m.indices.length;i+=3){const a=difference(pt(m,m.indices[i]),anchor),b=difference(pt(m,m.indices[i+1]),anchor),c=difference(pt(m,m.indices[i+2]),anchor);actual+=dot(a,cross(b,c))/6000;}
  if(actual<0)for(let i=0;i<m.indices.length;i+=3)[m.indices[i+1],m.indices[i+2]]=[m.indices[i+2],m.indices[i+1]];
  return {id:s+'.hand.intrinsic.'+id,name,side:s,...m,sourceVolumeMl:vol,targetVolumeMl:target,actualVolumeMl:Math.abs(actual),origin:p,insertion:q,attachmentBones:[a.id,b.id],measurement};
 };
 // Only measured groups. Do not invent remaining lumbricals,
 // individual hypothenar or interosseous muscle paths absent here.
 const tr=facePoint(trap,mid(trap)),pi=facePoint(pis,mid(pis)),ha=facePoint(ham,mid(ham));
 const thenarEnd=facePoint(ph1,ph1.start),hypEnd=facePoint(ph5,ph5.start);
 return [
  build('thenar','Thenar APB+FPB / opponens envelope',trap,ph1,tr,thenarEnd,R.muscleVolumesMl[0]+R.muscleVolumesMl[1],v.thenarMuscleMm,'MRI trapezium-to-muscle ratio + single-donor combined volume'),
  build('hypothenar','Hypothenar abductor digiti minimi',pis,ph5,pi,hypEnd,R.muscleVolumesMl[2],v.hypothenarSkinMm-v.thenarSkinMm+v.thenarMuscleMm,'MRI hamate-to-skin ratio; ADM-only donor volume, thickness projection approximate'),
 ];
}
