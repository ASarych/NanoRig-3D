import type {SexProfile,Vec3} from './anatomy.ts';
import {DISTAL_FIT} from './distalFit.ts';
import {OPENHANDS_SECTIONS} from './handSectionReference.ts';
import {cross,difference,dot,move,vectorUnit,boneFrame,type LongBoneSpec} from './postcranial.ts';
import {radiusArticularY,distalRadiusField,distalUlnaField,WRIST_GAPS} from './wrist.ts';
import {mcpNominalGap,THUMB_CMC_NOMINAL_GAP} from './smallJointCartilageFit.ts';

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const scale=(p:Vec3,k:number):Vec3=>[p[0]*k,p[1]*k,p[2]*k];
const add=(a:Vec3,b:Vec3)=>move(a,b,1);
const dist=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
const avg=(a:Vec3,b:Vec3):Vec3=>scale(add(a,b),.5);
type Side=1|-1;
type Pair=[number,number];
type Frame=[Vec3,Vec3,Vec3];
type Station=[number,number,number];
export type DistalTarget=keyof typeof DISTAL_FIT.male.values;
export function distalAnthropometry(sex:SexProfile,stature:number){
  const f=DISTAL_FIT[sex],h=clamp(stature,f.heightRange[0],f.heightRange[1]);
  return Object.fromEntries(Object.entries(f.values).map(([k,d])=>[k,clamp(d[0]+d[1]*(h-f.heightMean),d[2],d[3])])) as Record<DistalTarget,number>;
}
// Cao et al. 2021, Tables 1–3, actual wrist-local coordinates / link formulas.
const links=[[.190,.233,.179,.137],[.476,.231,.128,.109],[.458,.258,.151,.116],[.433,.241,.145,.118],[.425,.192,.100,.105]];
const b=[-.261,-.264,0,.208,.403],c=[.110,.461,.458,.421,.380],d=[-.225,0,0,-.028,-.054];
const observed:Vec3[][]=[
  [[-21.28,20.81,-22.29],[-56.92,46.32,-14.02],[-71.19,74.12,-9.77],[-85.52,93.31,-4.01]],
  [[-22.85,85.41,0],[-29.84,125.91,.28],[-33.45,148.23,-3.8],[-34.53,167.84,-3.30]],
  [[0,83.51,0],[-3.06,131.01,-4.84],[-4.38,158.07,-10.28],[-4.26,178.90,-8.80]],
  [[15.85,76.70,-6.95],[20.05,120.37,-13.07],[22.94,145.64,-20.02],[23.66,165.85,-18.04]],
  [[34.44,69.58,-9.72],[42.07,104.60,-13.93],[44.92,120.93,-18.17],[45.94,140.19,-19.38]],
];
export function handLinkage(HL:number,HB:number){
  return links.map((row,i)=>{
    const p:Vec3=[b[i]*HB,c[i]*HL,d[i]*(i===0?HB:HL)],points=[p],lengths=row.map(k=>k*HL);
    for(let j=1;j<4;j++)points.push(move(points[j-1],vectorUnit(difference(observed[i][j],observed[i][j-1])),lengths[j]));
    return {points,lengths,firstDistanceResidual:Math.hypot(...p)-lengths[0]};
  });
}
// Kivell et al. 2023 Table 9 direct maximum lengths, 42 modern adult skeletons.
const lengthRefs=[[44.9,30.8,22.9],[67.6,40.4,23.8,17.8],[67,45,29.5,19],[57,42,28.1,18.7],[52.6,33.1,20.2,16.6]];
// Reddy et al. 2024 CT 100 hands. [base ML,AP, shaft ML,AP, head ML,AP].
// Use verified numeric section means; the conflicting labels in Table 2/3 are documented.
const mcRefs={
  male:[[14.8,14.5,10.6,8.60,14.8,12.8],[14.3,15,8.13,8.66,13.2,13.4],[12.2,14.6,7.60,8.93,12.8,13.8],[11.3,12,6.53,7.38,11.4,12.8],[12.2,10.4,7.88,6.76,11.1,11.8]],
  female:[[13.5,13.1,10.1,7.49,13.7,10.8],[12.5,13,7.14,7.59,12,12.1],[11,13,6.80,7.90,11.8,12.4],[10.2,10.8,5.81,6.46,10.5,11.3],[11.4,9.4,6.87,6.17,10.4,10.5]],
};
// OpenHands 2024-07 mean CT section measurements (15%,50%,85%; transverse
// extents). Numerical measurements only; no source geometry incorporated.
// Thumb is not in OpenHands: PA values from 399 radiographs, AP and tuft priors.
const ppRefs=[[[14.13,14.13*.77],[7.05,7.05*.70],[10.78,10.78*.66]],...OPENHANDS_SECTIONS.map(d=>d[0])];
const mpRefs=[[],...OPENHANDS_SECTIONS.map(d=>d[1])];
const dpRefs=[[[10.78,10.78*.61],[10.78*.54,10.78*.54*.75],[10.78*.64,10.78*.64*.63]],...OPENHANDS_SECTIONS.map(d=>d[2])];
// Asseln et al. 2024, 117 wrist CTs, anatomical bounding dimension
// [proximal-distal, radial-ulnar, dorsal-palmar].
const carpalRefs={
 male:[[23.30,18.23,23.07],[15.27,19.13,19.43],[17.97,15.27,15.37],[13.50,11.56,12.21],[17.23,17.63,23.11],[15.36,14.12,18.91],[24.02,17.76,24.33],[25.56,17.85,23.70]],
 female:[[19.99,15.33,20.69],[13.12,16.21,16.64],[15.97,13.89,13.75],[11.81,10.29,10.90],[15.07,15.73,20.27],[13.56,12.42,16.91],[21.39,15.69,20.89],[22.99,15.81,21.08]],
};
const carpalNames=['scaphoid','lunate','triquetrum','pisiform','trapezium','trapezoid','capitate','hamate'];
const digitNames=['thumb','index','middle','ring','little'];
export interface HandBone {
 id:string;kind:'carpal'|'metacarpal'|'proximal'|'middle'|'distal';digit?:number;
 start:Vec3;end:Vec3;axis:Vec3;ml:Vec3;ap:Vec3;
 lengthMm:number;stations:Station[];carpalDimensions?:Vec3;
 clip?:{normal:Vec3;limit:number}[];
}
export interface HandSpec {
 side:Side;origin:Vec3;frame:Frame;targets:ReturnType<typeof distalAnthropometry>;
 links:ReturnType<typeof handLinkage>;bones:HandBone[];
 registration:{cmc:Vec3[];mcp:Vec3[];tip:Vec3[];maxBoneVsLinkResidualMm:number;wristPlacement?:{mlShift:number;axialShift:number;carpalShift:[number,number]}};
}
export function handWorld(h:Pick<HandSpec,'origin'|'frame'>,p:Vec3):Vec3{
 return add(h.origin,add(add(scale(h.frame[0],p[0]),scale(h.frame[1],p[1])),scale(h.frame[2],p[2])));
}
const orient=(frame:Frame,p:Vec3)=>add(add(scale(frame[0],p[0]),scale(frame[1],p[1])),scale(frame[2],p[2]));
function frameFor(side:Side,elbow:Vec3,wrist:Vec3):Frame {
 const axis=vectorUnit(difference(wrist,elbow)),ulnar:Vec3=[-side,0,0],dorsal:Vec3=[0,0,-1];
 const ml=vectorUnit(move(ulnar,axis,-dot(ulnar,axis)));
 let ap=vectorUnit(cross(ml,axis));if(dot(ap,dorsal)<0)ap=scale(ap,-1);
 return [ml,axis,ap];
}
export function buildHand(sex:SexProfile,side:Side,stature:number,elbow:Vec3,wrist:Vec3,radiusDistalOffset:number,placement?:{mlShift:number;carpalShift:[number,number]},age=0):HandSpec{
 const frame=frameFor(side,elbow,wrist);
 const targets=distalAnthropometry(sex,stature),HL=targets.handlength,HB=targets.handbreadth;
 // Cross-cohort size transfer, not fitted individual osteometry: explicitly
 // use a pooled ANSUR reference for the mixed-sex 42-donor length cohort.
 const lengthScale=HL/((193.277805*19+181.083082*23)/42);
 const breadthScale=HB/DISTAL_FIT[sex].values.handbreadth[0],mixedBreadthScale=HB/((88.261391+78.154079)/2);
 // Distal wrist crease (Cao) and radial articular plane (Asseln) are
 // distinct references. Their separation is a packing prior based on the
 // measured proximal-row length; actual paired registration is unavailable.
 const rowRef=sex==='male'?[[25.75,44.64,25.01],[29.61,43.22,28.28]]:[[23.19,39.09,22.20],[27.01,38.18,24.83]];
 const rows=rowRef.map(p=>p.map(x=>x*breadthScale));
 const creaseOffset=rows[0][0]*.90;
 const origin=move(move(wrist,frame[1],radiusDistalOffset+1+creaseOffset),frame[0],placement?.mlShift??0),transform={origin,frame};
 const l=handLinkage(HL,HB),bones:HandBone[]=[],cmc:Vec3[]=[],mcp:Vec3[]=[],tip:Vec3[]=[];
 let maxBoneVsLinkResidualMm=0;
 const id=side===1?'left.hand.':'right.hand.';
 function bone(name:string,kind:HandBone['kind'],digit:number,start:Vec3,end:Vec3,sections:number[][],sectionScale:number){
   const worldStart=handWorld(transform,start),worldEnd=handWorld(transform,end),axis=vectorUnit(difference(worldEnd,worldStart));
   const ml=vectorUnit(move(frame[0],axis,-dot(frame[0],axis)));
   let ap=vectorUnit(cross(ml,axis));if(dot(ap,frame[2])<0)ap=scale(ap,-1);
   const stations:Station[]=sections.map((p,i)=>[[.15,.5,.85][i],p[0]*sectionScale,p[1]*sectionScale]);
   bones.push({id:id+digitNames[digit]+'.'+name,kind,digit,start:worldStart,end:worldEnd,axis,ml,ap,lengthMm:dist(start,end),stations});
 }
 for(let i=0;i<5;i++){
   const measured=lengthRefs[i].map(k=>k*lengthScale),p=l[i].points;
   // CMC points for fingers are not the wrist→MCP link. Use direct bone
   // length from the MCP and a separate neutral metacarpal orientation.
   // Wrist-local positions of distal row base are registration priors.
   const first=p[0];
   let start:Vec3,end:Vec3,axis:Vec3;
   if(i===0){axis=vectorUnit(difference(p[1],p[0]));start=move(first,axis,.5);end=move(start,axis,measured[0]);}
   else{
     const proximalRef:Vec3=[first[0]*.66,first[1]*.24,first[2]*.65];
     axis=vectorUnit(difference(first,proximalRef));end=move(first,axis,-mcpNominalGap(sex,age,i)/2);start=move(end,axis,-measured[0]);
   }
   cmc.push(start);mcp.push(i===0?move(end,axis,.5):first);
   const r=mcRefs[sex][i];
   bone('metacarpal','metacarpal',i,start,end,[[r[0],r[1]],[r[2],r[3]],[r[4],r[5]]],breadthScale);
   let current=mcp[i];
   for(let j=1;j<measured.length;j++){
     const n=i===0?j+1:j;
     axis=vectorUnit(difference(p[n],p[n-1]));
     const kind=j===1?'proximal':j===measured.length-1?'distal':'middle';
     const section=kind==='proximal'?ppRefs[i]:kind==='middle'?mpRefs[i]:dpRefs[i];
     // MCP 2–5: measured two cartilage layers + numerical .16 mm
     // reserve; other phalangeal joints retain the near-identical
     // old 1 mm gap prior. Direct measured bone lengths stay separate.
     const gap=j===1?mcpNominalGap(sex,age,i):1;
     start=move(current,axis,gap/2);end=move(start,axis,measured[j]);current=move(end,axis,.5);
     bone(kind,kind,i,start,end,section,mixedBreadthScale);
     maxBoneVsLinkResidualMm=Math.max(maxBoneVsLinkResidualMm,Math.abs(measured[j]+gap-l[i].lengths[n]));
   }
   tip.push(end!);
 }
 // Distal carpals are registered to the corresponding MC base surface;
 // capitate/hamate extend proximally; trapezium/MC1 share a saddle proxy.
 // Proximal row occupies radiocarpal to distal-row transition with a
 // superficial palmar pisiform; bbox dimensions are observed, centers priors.
 const dims=carpalRefs[sex].map(v=>v.map(q=>q*breadthScale) as Vec3);
 const centers:Vec3[]=Array(8);
 const radialPlane=-creaseOffset;
 const [pr,dr]=rows;
 const rowX=(x:number,k:number,row:number[])=>clamp(x,-(row[1]-dims[k][1])/2,(row[1]-dims[k][1])/2);
 const rowZ=(z:number,k:number,row:number[])=>clamp(z,-row[2]*.10-(row[2]-dims[k][2])/2,-row[2]*.10+(row[2]-dims[k][2])/2);
 const centerFromBase=(p:Vec3,k:number):Vec3=>[
   rowX(p[0],k,dr),Math.max(radialPlane+pr[0]*.65+dims[k][0]/2,p[1]-dims[k][0]/2-(k===4?THUMB_CMC_NOMINAL_GAP:.5)),rowZ(p[2],k,dr)
 ];
 centers[4]=centerFromBase(cmc[0],4);centers[5]=centerFromBase(cmc[1],5);
 centers[5][2]=rowZ(dr[2]*.15,5,dr); // trapezoid dorsal of trapezium
 centers[6]=centerFromBase(cmc[2],6);centers[7]=centerFromBase(avg(cmc[3],cmc[4]),7);
 centers[0]=[-(pr[1]-dims[0][1])/2,radialPlane+pr[0]-dims[0][0]/2,rowZ(0,0,pr)];
 centers[1]=[0,radialPlane+.5+dims[1][0]/2,rowZ(0,1,pr)];
 centers[2]=[(pr[1]-dims[2][1])/2,radialPlane+pr[0]*.62,rowZ(-2,2,pr)];
 centers[3]=[centers[2][0],centers[2][1]+1,centers[2][2]-dims[2][2]/2-dims[3][2]/2-.5];
 if(placement){centers[0][1]+=placement.carpalShift[0];for(const k of [1,2,3])centers[k][1]+=placement.carpalShift[1];}
 for(let k=0;k<8;k++){
   const [L,W,H]=dims[k],q=centers[k],start=move(q,[0,1,0],-L/2),end=move(q,[0,1,0],L/2);
   bones.push({id:id+carpalNames[k],kind:'carpal',start:handWorld(transform,start),end:handWorld(transform,end),
     axis:frame[1],ml:frame[0],ap:frame[2],lengthMm:L,carpalDimensions:[L,W,H],stations:[[.15,W*.80,H*.8],[.5,W,H],[.85,W*.80,H*.8]]});
 }
 // Separate adjacent procedural carpal bodies by common planes. Bounding
 // boxes from 117 CTs overlap in anatomy: a box or ellipsoid is NOT the
 // whole shape. A convex packing proxy removes interpenetration without
 // moving joint targets or re-scaling a source mesh. Actual surface size
 // losses after clipping are exposed in QA/documentation.
 const carpal=bones.filter(b=>b.kind==='carpal');
 for(const a of carpal)a.clip=[];
 for(let i=0;i<carpal.length;i++)for(let j=i+1;j<carpal.length;j++){
   const a=carpal[i],b=carpal[j],ca=avg(a.start,a.end),cb=avg(b.start,b.end);
   const v=difference(cb,ca),L=Math.hypot(...v),n=vectorUnit(v);
   const support=(q:HandBone)=>Math.hypot(dot(n,q.axis)*q.lengthMm/2,dot(n,q.ml)*q.carpalDimensions![1]/2,dot(n,q.ap)*q.carpalDimensions![2]/2);
   const t=clamp((L+support(a)-support(b))/2,L*.2,L*.8),p=dot(move(ca,n,t),n),gap=Math.min(.5,L*.1);
   a.clip!.push({normal:n,limit:p-gap/2});b.clip!.push({normal:scale(n,-1),limit:-p-gap/2});
 }
 // The actual index metacarpal base can overlap the radial corner of
 // the trapezium even when all carpal boxes are separated. Derive its
 // facing support plane from the emitted independent MC2 surface,
 // preserving MC2 length/sections and retaining a local .5 mm prior
 // for the shared joint margin.
 const trapezium=carpal[4],index=bones.find(b=>b.kind==='metacarpal'&&b.digit===1)!;
 const tc=avg(trapezium.start,trapezium.end),normal=vectorUnit(difference(index.start,tc));
 const indexMesh=handBoneMesh(index);
 let support=Infinity;
 for(let j=0;j<indexMesh.positions.length;j+=3)support=Math.min(support,dot(normal,Array.from(indexMesh.positions.slice(j,j+3)) as Vec3));
 const limit=support-.5;
 if(limit>dot(tc,normal)+1)trapezium.clip!.push({normal,limit});
 // Register the whole neutral thumb to the emitted carpal support.
 // The thumb-link origin is a prior, not a measured joint attachment.
 // Preserve every directly measured thumb length/section and orientation.
 const thumb=bones.filter(b=>b.digit===0),tm=handBoneMesh(trapezium),mm=handBoneMesh(thumb[0]);
 let closest=Infinity,delta:Vec3=[0,0,0];
 for(let i=0;i<tm.positions.length;i+=3)for(let j=0;j<mm.positions.length;j+=3){
  const v:Vec3=[tm.positions[i]-mm.positions[j],tm.positions[i+1]-mm.positions[j+1],tm.positions[i+2]-mm.positions[j+2]],d=Math.hypot(...v);
  if(d<closest){closest=d;delta=v;}
 }
 const shift=closest>THUMB_CMC_NOMINAL_GAP?scale(delta,1-THUMB_CMC_NOMINAL_GAP/closest):[0,0,0] as Vec3;
 for(const b of thumb){b.start=move(b.start,shift,1);b.end=move(b.end,shift,1);}
 const registered=(q:Vec3[])=>q.map((p,i)=>move(handWorld(transform,p),shift,i===0?1:0));
 return {side,origin,frame,targets,links:l,bones,registration:{cmc:registered(cmc),mcp:registered(mcp),tip:registered(tip),maxBoneVsLinkResidualMm}};
}
/** Independently generate closed longitudinal rings with exact section
 * dimensions (not a transformed atlas mesh). End shapes and groove priors
 * remain unvalidated. Carpal bodies use their direct calibrated bbox. */
export function handBoneMesh(b:HandBone,sides=20){
 const p:number[]=[],ix:number[]=[],stations=b.stations;
 const profile:Station[]=[[0,0,0],[.045,stations[0][1]*.68,stations[0][2]*.68],...stations,
  [.955,stations[2][1]*.65,stations[2][2]*.65],[1,0,0]];
 const center=avg(b.start,b.end);
 const push=(q:Vec3)=>{
   if(b.clip){const v=difference(q,center);let t=1;
     for(const c of b.clip){const d=dot(v,c.normal);if(d>1e-9)t=Math.min(t,(c.limit-dot(center,c.normal))/d);}
     q=move(center,v,clamp(t,0,1));
   }
   p.push(...q);
 };
 push(b.start);
 const ts=Array.from(new Set([...Array.from({length:29},(_,i)=>i/28),...profile.map(a=>a[0])])).sort((a,b)=>a-b).slice(1,-1);
 for(const t of ts){
   const k=profile.findIndex(s=>s[0]>=t),a=profile[k-1],c=profile[k],u=(t-a[0])/(c[0]-a[0]),w=u*u*(3-2*u);
   const dims:Pair=[a[1]+(c[1]-a[1])*w,a[2]+(c[2]-a[2])*w];
   const center=move(b.start,b.axis,t*b.lengthMm);
   for(let j=0;j<sides;j++){
     const th=j/sides*Math.PI*2;
     // Reproducible section landmark diameters on both signed axes.
     push(add(center,add(scale(b.ml,dims[0]/2*Math.cos(th)),scale(b.ap,dims[1]/2*Math.sin(th)))));
   }
 }
 const end=p.length/3;push(b.end);
 for(let j=0;j<sides;j++){const q=(j+1)%sides;ix.push(0,1+q,1+j);}
 for(let k=0;k<ts.length-1;k++)for(let j=0;j<sides;j++){
   const a=1+k*sides+j,b=a-j+(j+1)%sides,c=a+sides,d=b+sides;ix.push(a,b,c,b,d,c);
 }
 for(let j=0;j<sides;j++)ix.push(end,1+(ts.length-1)*sides+j,1+(ts.length-1)*sides+(j+1)%sides);
 // Correct winding independent of side / mirrored frame.
 let vol=0;for(let i=0;i<ix.length;i+=3){
   const [v0,v1,v2]=ix.slice(i,i+3).map(n=>p.slice(n*3,n*3+3) as Vec3);vol+=dot(difference(v0,b.start),cross(difference(v1,b.start),difference(v2,b.start)));
 }
 if(vol<0)for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
 return {positions:Float32Array.from(p),indices:Uint32Array.from(ix),ringFractions:ts,sides};
}

/** Register the existing dimensioned hand to the actual radius/ulna
 * surfaces. Bone dimensions and metacarpal links are not rescaled.
 * Axial carve/clearance is a neutral construction, not a kinematic law. */
export function registerHand(sex:SexProfile,side:Side,stature:number,radius:LongBoneSpec,ulna:LongBoneSpec,age=0):HandSpec{
 const t=radius.wrist!.t,rf=boneFrame(radius),uf=boneFrame(ulna);
 const local=(p:Vec3,b:LongBoneSpec,f:ReturnType<typeof boneFrame>):Vec3=>{
  const q=difference(p,b.distal);return [side*dot(q,f.ml),-dot(q,f.axis),dot(q,f.ap)];
 };
 const base=buildHand(sex,side,stature,radius.proximal,radius.distal,0,undefined,age),carpal=(h:HandSpec,name:string)=>h.bones.find(b=>b.id.endsWith('.'+name))!;
 const x=(b:HandBone)=>local(avg(b.start,b.end),radius,rf)[0];
 const mlShift=(x(carpal(base,'scaphoid'))+x(carpal(base,'lunate'))-t.scaphX-t.lunateX)/2;
 const shifted=buildHand(sex,side,stature,radius.proximal,radius.distal,0,{mlShift,carpalShift:[0,0]},age);
 const proximal=(b:HandBone)=>{const m=handBoneMesh(b);let v=-Infinity;
  for(let i=0;i<m.positions.length;i+=3)v=Math.max(v,local([m.positions[i],m.positions[i+1],m.positions[i+2]],radius,rf)[1]);return v;};
 const raw=[proximal(carpal(shifted,'scaphoid'))-(radiusArticularY(t,t.scaphX,0)-WRIST_GAPS.scaphoid),
   proximal(carpal(shifted,'lunate'))-(radiusArticularY(t,t.lunateX,0)-WRIST_GAPS.lunate)];
 const mean=(raw[0]+raw[1])/2,carpalShift:[number,number]=[clamp(raw[0]-mean,-3,3),clamp(raw[1]-mean,-3,3)];
 const axial=clamp(mean,-10,10),packed=buildHand(sex,side,stature,radius.proximal,radius.distal,axial,{mlShift,carpalShift},age);
 const rfield=distalRadiusField(t,radius.lengthMm/2-radius.distalOffset-1,radius.midshaftDiameters),
  last=ulna.shaftProfile!.at(-1)!,ufield=distalUlnaField(ulna.wrist!,ulna.lengthMm-ulna.distalOffset-last.fraction*ulna.lengthMm-1,last.diameters,(last.offsetMl??0)*side);
 const direction=packed.frame[1],uDir:Vec3=[side*dot(direction,uf.ml),-dot(direction,uf.axis),dot(direction,uf.ap)];
 const samples:{r:Vec3;u:Vec3;gap:number}[]=[];
 for(const name of ['scaphoid','lunate','triquetrum','pisiform']){
  const m=handBoneMesh(carpal(packed,name)),gap=name==='scaphoid'?WRIST_GAPS.scaphoid:name==='lunate'?WRIST_GAPS.lunate:.5;
  for(let i=0;i<m.positions.length;i+=3){
   const p:Vec3=[m.positions[i],m.positions[i+1],m.positions[i+2]];
   samples.push({r:local(p,radius,rf),u:local(p,ulna,uf),gap});
  }
 }
 const feasible=(delta:number)=>samples.every(({r,u,gap})=>rfield(r[0],r[1]-delta,r[2])>=gap&&ufield(...move(u,uDir,delta))>=.5);
 let lo=-5,hi=20;
 if(!feasible(hi))throw new Error('Unable to register wrist without bone overlap');
 if(feasible(lo))hi=lo;else for(let i=0;i<24;i++){const m=(lo+hi)/2;if(feasible(m))hi=m;else lo=m;}
 const axialShift=axial+hi+.15;
 const out=buildHand(sex,side,stature,radius.proximal,radius.distal,axialShift,{mlShift,carpalShift},age);
 out.registration.wristPlacement={mlShift,axialShift,carpalShift};return out;
}
