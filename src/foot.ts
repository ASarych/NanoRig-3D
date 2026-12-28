import type {SexProfile,Vec3} from './anatomy.ts';
import {distalAnthropometry} from './hand.ts';
import {DISTAL_FIT} from './distalFit.ts';
import {talarTargets,trochleaY,trochleaEdges,ANKLE_GAPS,type TalarTargets} from './ankle.ts';
import {cross,difference,dot,move,vectorUnit} from './postcranial.ts';

type Side=1|-1;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const scale=(v:Vec3,k:number):Vec3=>[v[0]*k,v[1]*k,v[2]*k];
const add=(a:Vec3,b:Vec3)=>move(a,b,1);
const dist=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
const avg=(p:Vec3[])=>scale(p.reduce(add,[0,0,0]),1/p.length);
const rad=(deg:number)=>deg*Math.PI/180;

// Auerbach (2011): forward prediction from measured femoral and tibial
// maximum lengths, not the inversion of a stature estimation formula.
export function talocalcanealHeight(sex:SexProfile,fml:number,tml:number){
 return sex==='male'?.100*fml-.018*tml+28.775:.074*fml-.004*tml+27.745;
}
export const LOADED_HEEL_PAD_MM=18.70*.53; // Prichasuk et al. 400 normal volunteers

// Jeong et al. 2010 54 dry feet (27 people). Whole-length interbone
// regression. Table 6 gives MT4 intercept 4.617 vs 4.167 in prose.
export function metatarsalLengths(mt3:number,sex:SexProfile){
 const mt2=6.050+.976*mt3;
 const mt4=4.617+.917*mt3;
 const mt2art=mt2-(sex==='male'?72.65-69.78:67.46-64.72);
 return [7.780+.770*mt2art,mt2,mt3,mt4,7.972+.901*mt4];
}
const mtFacet={
 male:[[16.73,28.10],[14.05,19.58],[12.93,19.03],[11.02,16.74],[12.87,13.75]],
 female:[[15.47,25.49],[12.76,19.04],[11.80,17.93],[9.97,14.97],[11.11,12.48]],
};
const mtRefs={
 male:[[22.06,29.99,14.35,14.70,22.05,21.34],[16.86,22.18,8.13,9.55,12.76,16.52],[15.15,20.86,7.49,9.88,11.27,16.29],[14.89,18.96,7.71,9.75,11.20,15.56],[21.94,15.78,10.85,8.67,11.99,14.17]],
 female:[[19.95,27.39,13.12,13.03,21.02,19.26],[15.70,21.23,7.66,9.12,12.21,15.10],[13.73,19.81,6.72,9,10.15,14.22],[14.15,16.88,6.72,9.09,9.86,13.27],[19.80,14.16,9.93,7.53,11.27,12.60]],
};
// Terry Collection direct maximum lengths (Case and Ross 2007, n=259)
// for PP1–5 and DP1; remaining lesser phalanges from Mizoguchi 2004.
// Fifth fused variants excluded by using the contemporary X-ray reference
// for the separate MP/DP5; those two lengths are surface proxies only.
const toeRefs={
 male:[[36.16,27.02],[30.68,11.6,10],[28.08,9.2,9.8],[26.33,8.5,8.8],[25.03,5.8,5.2]],
 female:[[32.98,23.93],[28.02,9.9,9.3],[25.50,8.5,9.2],[23.88,7.8,7.6],[22.60,5.1,4.4]],
};
// Hirai & Tabata 1928 dry osteometry reanalyzed by Mizoguchi 2004.
const hindRefs={
 male:{cal:[72.4,40.7,39.4,30.5,44.1,26.2,25.8,20.5],tal:[50.7,40.2,30.3,31.8,27.3,22.2,27.9,22.8,21.3,13.6,20.3],nav:[18,38.5,28.4,6.2],cub:[29.1,14.7]},
 female:{cal:[66.6,36.3,35.0,26.3,39.2,23.1,23.3,18.7],tal:[45.6,35.9,27,28.1,24.2,19.1,24.4,20.7,18.9,11.9,19],nav:[16.2,34.1,25.9,5.2],cub:[26.8,13.7]},
};
// Claassen 2021 published ERRATUM (not the original erroneous table).
// [central L,W,H, proximal facet W,H, distal facet W,H]
const cuneiformRefs={
 male:[[24.3,16.4,27.6,16.4,17.3,19,23.4],[18.1,12.8,21.2,13.4,14.4,13.8,16.1],[24.7,15.1,17.9,11.7,13,13.2,12.8]],
 female:[[22.3,14.8,24.9,14.7,14.8,18.7,20.3],[16.8,11.5,19.8,11.3,13.1,13.2,15.1],[23.1,14.3,15.9,10.6,10.1,12.1,11.9]],
};
export function footTargets(sex:SexProfile,stature:number,fml:number,tml:number){
 const male=sex==='male',external=distalAnthropometry(sex,stature),ref=DISTAL_FIT[sex].values;
 const sl=external.footlength/ref.footlength[0],sw=external.footbreadthhorizontal/ref.footbreadthhorizontal[0];
 const tch=talocalcanealHeight(sex,fml,tml),sh=tch/(male?65.78:59.60);
 const scaleAxis=(v:number[],k:number[])=>v.map((x,i)=>x*k[i]);
 const h=hindRefs[sex];
 return {external,tch,heelPad:LOADED_HEEL_PAD_MM,sl,sw,sh,
  mt:metatarsalLengths((male?71.48:66.85)*sl,sex),
  mtSections:mtRefs[sex].map(r=>scaleAxis(r,[sw,sh,sw,sh,sw,sh])),
  mtFacets:mtFacet[sex].map(r=>scaleAxis(r,[sw,sh])),
  toes:toeRefs[sex].map(r=>r.map(v=>v*sl)),
  calcaneus:scaleAxis(h.cal,[sl,sw,sh,sw,sh,sw,sw,sh]),
  talus:scaleAxis(h.tal,[sl,sw,sh,sl,sw,sw,sw,sl,sw,sh,1]),
  navicular:scaleAxis(h.nav,[sl,sw,sh,sl]),
  cuboid:[h.cub[0]*sl,h.cub[1]*sl,25.43*sw,23.03*sh], // independent 103 dry cuboids, overall breadth/height
  cuneiforms:cuneiformRefs[sex].map(r=>scaleAxis(r,[sl,sw,sh,sw,sh,sw,sh])),
  boneForefootWidth:(male?87.1:80.8)*sw, // Barrôco 332 standing feet
  headAdvance:[0,male?2.4:2.2,male?-2:-1.6,male?-11.2:-9.8,male?-25.9:-23.4].map(v=>v*sl),
  transverseArch:3.91*sw, // Simonsen 134 people under load
  calcanealPitch:23.1,firstMtPitch:20.96,fifthMtPitch:9.2,
 };
}

type Section={t:number;center:Vec3;width:number;height:number};
export interface FootBone{
 id:string;kind:'tarsal'|'metatarsal'|'proximal'|'middle'|'distal';digit?:number;
 start:Vec3;end:Vec3;axis:Vec3;ml:Vec3;up:Vec3;lengthMm:number;
 sections:Section[];trochlea?:{t:TalarTargets;center:Vec3;top:number};capStart?:Vec3; // navicular proximal cup
 proximalOblique?:number; // cuboid medial vs lateral faces
 clip?:{normal:Vec3;limit:number}[];
 axialFacetClip?:{normal:Vec3;limit:number}[];
}
export interface FootSpec{
 side:Side;targets:ReturnType<typeof footTargets>;heel:Vec3;ankle:Vec3;
 head:Vec3[];tip:Vec3[];bones:FootBone[];
 registration:{talarTop:Vec3;calcaneusBottomMm:number;calcaneusCuboidGapMm:number;posteriorHeelAllowanceMm:number;
  navicularCuneiformGapsMm:number[];talusNavicularGapMm:number;
  skeletalTipLengthMm:number;externalToeResidualMm:number;calcanealBodyHeightDeficitMm:number};
}
export function ankleHeight(targets:ReturnType<typeof footTargets>,_tibialDistalOffset:number){
 return targets.heelPad+targets.tch+ANKLE_GAPS.plafond;
}
export function buildFoot(sex:SexProfile,side:Side,targets:ReturnType<typeof footTargets>,ankle:Vec3):FootSpec{
 const t=targets,male=sex==='male',bones:FootBone[]=[],id=side===1?'left.foot.':'right.foot.';
 const [cl,cw,ch,ctw,cth,cnw,cfw,cfh]=t.calcaneus;
 const [tl,tw,th,trol,trw,trp,tra,tnl,thw,thh,tna]=t.talus;
 const [nl,nw,nh,nd]=t.navicular;
 const [cubMed,cubLat,cubW,cubH]=t.cuboid;
 const cd=t.cuneiforms;const width=cd.reduce((q,d)=>q+d[1],0)+cubW;
 const bx=[-width/2+cd[0][1]/2,-width/2+cd[0][1]+cd[1][1]/2,-width/2+cd[0][1]+cd[1][1]+cd[2][1]/2,
  width/2-cubW*.75,width/2-cubW*.25];
 // Use measured head breadth to reconstruct the transverse arch; equal
 // inter-head clearance is a placement prior, not a measured contact point.
 const ws=t.mtSections.map(s=>s[4]),free=(t.boneForefootWidth-ws.reduce((a,b)=>a+b,0))/4;
 let cur=-t.boneForefootWidth/2;
 const hx=ws.map(w=>{const x=cur+w/2;cur+=w+free;return x});
 const hx0=hx[0],hx4=hx[4],head:Vec3[]=[],base:Vec3[]=[],tip:Vec3[]=[];
 const pad=6; // standing forefoot soft-tissue construction clearance
 for(let i=0;i<5;i++){
  const f=(hx[i]-hx0)/(hx4-hx0),arch=4*f*(1-f)*t.transverseArch;
  const z=t.external.balloffootlength+t.headAdvance[i],y=pad+t.mtSections[i][5]/2+arch;
  const p:Vec3=[hx[i],y,z];head.push(p);
  const pitch=rad(t.firstMtPitch+(t.fifthMtPitch-t.firstMtPitch)*i/4),dx=p[0]-bx[i];
  const dz=Math.sqrt(Math.max(1,t.mt[i]**2-dx*dx))*Math.cos(pitch),dy=Math.tan(pitch)*dz;
  base.push([bx[i],y+dy,z-dz]);
 }
 // Back-project cuneiforms from measured MT bases and their independent
 // central dimensions. Their shared navicular surface remains a fit proxy.
 const cs=cd.map((q,i)=>[base[i][0],base[i][1],base[i][2]-.5-q[0]] as Vec3);
 const cEnd=cd.map((q,i)=>move(base[i],[0,0,1],-.5));
 // Fit the oblique navicular face to the actual three cuneiform
 // proximal centers. Both faces rotate together so the measured local
 // navicular thickness is retained, not enlarged to bridge gaps.
 const center=avg(cs);
 const slope=cs.reduce((q,p)=>q+(p[0]-center[0])*(p[2]-center[2]),0)/cs.reduce((q,p)=>q+(p[0]-center[0])**2,0);
 const navAxis=vectorUnit([-slope,0,1]),navMl=vectorUnit([1,0,slope]);
 const minFace= Math.min(...cs.map(p=>dot(difference(p,center),navAxis)));
 const navFront=move(center,navAxis,minFace-.5),navBack=move(navFront,navAxis,-nl);
 const navCenterY=navBack[1];
 const talEnd=move(navBack,navAxis,-.5),talEndZ=talEnd[2],talStartZ=talEndZ-tl;
 const ankleLocalZ=talStartZ+trol/2+Math.min(5,(tl-trol)*.3);
 const heelZ=ankle[2]-ankleLocalZ,top=t.heelPad+t.tch;
 const talx=talEnd[0]+tnl*Math.sin(rad(tna)), heelX=ankle[0]-side*talx;
 const cubEnd=avg([base[3],base[4]]);cubEnd[2]-=.5;
 const cubStart=move(cubEnd,[0,0,1],-(cubMed+cubLat)/2);
 const cubProximalOblique=(cubMed-cubLat)/2;
 const cubMedialRear=cubStart[2]-cubProximalOblique;
 const heel:Vec3=[heelX,0,heelZ];
 const world=(p:Vec3):Vec3=>[heelX+side*p[0],p[1],heelZ+p[2]];
 const xAxis:Vec3=[side,0,0],yAxis:Vec3=[0,1,0];
 function long(idSuffix:string,kind:FootBone['kind'],digit:number,start:Vec3,end:Vec3,profile:number[][]){
  const a=world(start),b=world(end),axis=vectorUnit(difference(b,a));
  const ml=vectorUnit(move(xAxis,axis,-dot(xAxis,axis)));
  let up=vectorUnit(cross(axis,ml));if(dot(up,yAxis)<0)up=scale(up,-1);
  const fractions=kind==='metatarsal'?[.02,.17,.5,.85]:[.15,.5,.85];
  const sections=profile.map((p,i)=>({t:fractions[i],center:move(a,difference(b,a),fractions[i]),width:p[0],height:p[1]}));
  bones.push({id:id+idSuffix,kind,digit,start:a,end:b,axis,ml,up,lengthMm:dist(a,b),sections});
 }
 function tarsal(name:string,start:Vec3,end:Vec3,sections:Section[],capStart?:Vec3,proximalOblique?:number,axis:Vec3=[0,0,1],ml:Vec3=[1,0,0]){
  const a=world(start),b=world(end),ax:Vec3=[side*axis[0],axis[1],axis[2]],mx:Vec3=[side*ml[0],ml[1],ml[2]];
  let up=vectorUnit(cross(ax,mx));if(dot(up,yAxis)<0)up=scale(up,-1);
  bones.push({id:id+name,kind:'tarsal',start:a,end:b,axis:ax,ml:mx,up,
   lengthMm:Math.abs(dot(difference(b,a),ax)),sections:sections.map(s=>({...s,center:world(s.center)})),
   capStart:capStart&&world(capStart),proximalOblique});
 }
 const sec=(t:number,center:Vec3,width:number,height:number):Section=>({t,center,width,height});
 // Calcaneal tuber, body, sustentacular breadth and cuboid facet. Keep
 // the tuber floor exactly at the measured heel-pad level. Articular
 // packing uses the talar body lower bound rather than overlapping.
 // Solve posterior calcaneal skin allowance from the independent
 // lateral column's measured medial cuboid length and heel-to-ball target.
 // Keep a bounded construction prior to avoid moving past the heel.
 const calZ=clamp(cubMedialRear-cl-.5,4,20);
 const calRearX=talx,calFrontX=cubStart[0]-cubW*.42;
 const calX=(f:number)=>calRearX+(calFrontX-calRearX)*f*f;
 const calStart:Vec3=[calRearX,t.heelPad+cth/2,calZ],calEnd:Vec3=[calFrontX,t.heelPad+cfh/2+Math.tan(rad(t.calcanealPitch))*cl*(.91-.30),calZ+cl];
 const bodyLimit=Math.max(ch*.65,top-th-t.heelPad-.5);
 const bodyHeight=Math.min(ch,bodyLimit);
 const bodyY=t.heelPad+bodyHeight/2;
 tarsal('calcaneus',calStart,calEnd,[
   sec(.12,[calX(.12),t.heelPad+cth/2,calZ+.12*cl],ctw,cth),
   sec(.30,[calX(.30),t.heelPad+Math.min(cth,ch)/2,calZ+.30*cl],ctw*.90,Math.min(cth,ch)),
   sec(.52,[calX(.52),bodyY,calZ+.52*cl],cw,bodyHeight),
   sec(.73,[calX(.73),bodyY+3,calZ+.73*cl],cnw,Math.min(ch*.75,bodyHeight-6)),
   sec(.91,[calX(.91),calEnd[1],calZ+.91*cl],cfw,cfh),
 ]);
 // Actual trochlear/body/neck/head dimensions, with the upper dome point
 // fixed to TCH. Source neck deflection carries the head medially.
 const talStart:Vec3=[talx,top-th*.55,talStartZ],talPoint:Vec3=[talEnd[0],navCenterY,talEndZ];
 tarsal('talus',talStart,talPoint,[
   sec(.10,[talx,top-th*.55,talStartZ+.10*tl],trp,th*.82),
   sec(.32,[talx,top-th/2,talStartZ+.32*tl],tw,th),
   sec(.55,[talx,top-th*.55,talStartZ+.55*tl],tra,th*.89),
   sec(.72,[talEnd[0]+(talx-talEnd[0])*.45,navCenterY+(top-th/2-navCenterY)*.5,talStartZ+.72*tl],trw*.80,th*.65),
   sec(.89,[talEnd[0],navCenterY,talStartZ+.89*tl],thw,thh),
 ]);
 const trochlea=talarTargets(sex,trol);
 bones.at(-1)!.trochlea={t:trochlea,center:world([talx,top-trochlea.peakY,ankleLocalZ]),top};
 // Navicular proximal bowl: center cap indented by measured depth while
 // the proximal rim and distal face independently retain the thickness.
 tarsal('navicular',navBack,navFront,[
   sec(0,navBack,nw*.72,nh*.74),sec(.35,move(navBack,navAxis,nl*.35),nw,nh),
   sec(.83,move(navBack,navAxis,nl*.83),nw*.85,nh*.83),
 ],move(navBack,navAxis,Math.min(nd,nl*.32)),undefined,navAxis,navMl);
 const cNames=['medialCuneiform','intermediateCuneiform','lateralCuneiform'];
 for(let i=0;i<3;i++){
  const q=cd[i],a=cs[i],b=cEnd[i];
  tarsal(cNames[i],a,b,[sec(.10,move(a,difference(b,a),.10),q[3],q[4]),
   sec(.5,move(a,difference(b,a),.5),q[1],q[2]),sec(.9,move(a,difference(b,a),.9),q[5],q[6])]);
 }
 tarsal('cuboid',cubStart,cubEnd,[sec(0,cubStart,cubW,cubH*.85),
  sec(.48,move(cubStart,difference(cubEnd,cubStart),.48),cubW,cubH),
  sec(.90,move(cubStart,difference(cubEnd,cubStart),.90),cubW*.90,cubH*.82)],undefined,cubProximalOblique);
 for(let i=0;i<5;i++){
  const s=t.mtSections[i];
  long('ray'+(i+1)+'.metatarsal','metatarsal',i,base[i],head[i],[t.mtFacets[i],[s[0],s[1]],[s[2],s[3]],[s[4],s[5]]]);
  let current=head[i],toeLength=t.toes[i].reduce((a,b)=>a+b,0);
  const down=clamp((current[1]-Math.max(8,pad+s[5]*.18))/toeLength,0,.25);
  const toeDir=vectorUnit([i===0?Math.sin(rad(9.76)):0,-down,1]); // hallux abductus cohort mean
  for(let j=0;j<t.toes[i].length;j++){
   const L=t.toes[i][j],kind=j===0?'proximal':j===t.toes[i].length-1?'distal':'middle';
   const a=move(current,toeDir,.65),b=move(a,toeDir,L);
   let w=s[4]*(j===0?.88:j===1?.65:.57),h=s[5]*(j===0?.68:j===1?.52:.42);
   // Own hallux PP base measurements and measured control midshaft ratio.
   // Other toe cross-sections are explicitly adjacency/shape priors.
   if(i===0&&j===0){w=(male?24.53:19.04)*t.sw;h=(male?23.21:12.33)*t.sh;}
   const mid=i===0&&j===0?L*11.54/32.73:w*.65;
   long('ray'+(i+1)+'.'+kind,kind,i,a,b,[[w,h],[mid,h*.60],[w*(kind==='distal'?.72:.75),h*.75]]);
   current=b;
  }
  tip.push(current);
 }
 // The measured bases and joint axes come from independent cohorts,
 // and their simple radial sections can collide. Use explicit separating
 // planes only at the tarsometatarsal columns, preserving midshaft/head
 // targets where not constrained. Expose residual base shape deficits.
 const cols:FootBone[][]=cNames.map((name,i)=>[
   bones.find(b=>b.id===id+name)!,
   bones.find(b=>b.digit===i&&b.kind==='metatarsal')!,
 ]);
 cols.push([bones.find(b=>b.id===id+'cuboid')!,bones.find(b=>b.digit===3&&b.kind==='metatarsal')!],
   [bones.find(b=>b.digit===4&&b.kind==='metatarsal')!]);
 function clip(b:FootBone,n:Vec3,limit:number){(b.clip??=[]).push({normal:n,limit});}
 const worldAxis=(p:Vec3):Vec3=>[side*p[0],p[1],p[2]];
 for(let i=0;i<4;i++){
   // Plane through midpoints of bases and heads, diverging with rays.
   const m=avg([base[i],base[i+1]]),h=avg([head[i],head[i+1]]);
   const wa=t.mtSections[i][0],wb=t.mtSections[i+1][0];
   m[0]=base[i][0]+(base[i+1][0]-base[i][0])*wa/(wa+wb);
   h[0]=(head[i][0]+ws[i]/2+head[i+1][0]-ws[i+1]/2)/2;
   const d=(h[0]-m[0])/(h[2]-m[2]),n=worldAxis(vectorUnit([1,0,-d])),lim=dot(world(m),n);
   for(const b of cols[i])if(!(i===3&&b.id.endsWith('.cuboid')))clip(b,n,lim-.10);
   for(const b of cols[i+1])clip(b,scale(n,-1),-lim-.10);
 }
 // The cuboid shares two nonparallel basal interfaces. Clip the
 // parent tarsal against each metatarsal's own true reference plane,
 // keeping the source basal facet dimensions of the distal bone.
 // Same treatment for the three cuneiform/M1–3 pairs.
 const cuboid=bones.find(b=>b.id===id+'cuboid')!;
 for(let i=0;i<5;i++){
   const mt=cols[i].find(b=>b.kind==='metatarsal')!,parent=i<3?cols[i][0]:cuboid;
   const n=mt.axis,lim=dot(mt.start,n);
   (parent.axialFacetClip??=[]).push({normal:n,limit:lim-.2});
   clip(mt,scale(n,-1),-lim);
 }
 return {side,targets:t,heel,ankle,head:head.map(world),tip:tip.map(world),bones,
 registration:{talarTop:world([talx+trochlea.peakX,top,ankleLocalZ]),calcaneusBottomMm:t.heelPad,
  calcaneusCuboidGapMm:cubMedialRear-(calZ+cl),posteriorHeelAllowanceMm:calZ,navicularCuneiformGapsMm:cs.map(p=>dot(difference(p,navFront),navAxis)),
  talusNavicularGapMm:dist(navBack,talEnd),skeletalTipLengthMm:Math.max(...tip.map(p=>p[2])),
  externalToeResidualMm:t.external.footlength-Math.max(...tip.map(p=>p[2])),
  calcanealBodyHeightDeficitMm:ch-bodyHeight}};
}
/** Procedural, independent surfaces. Each calibrated ring is present
 * exactly; interpolate rather than deform an atlas. */
export function footBoneMesh(b:FootBone,sides=20){
 const p:number[]=[],ix:number[]=[],s=b.sections;
 if(b.trochlea)sides=Math.max(sides,40);
 const first=s[0],lastSec=s[s.length-1],all=[...s];
 if(first.t>0&&!b.capStart){
   const prior=[.25,.55].map(v=>({t:first.t*v,center:move(b.start,difference(first.center,b.start),v),
      width:first.width*Math.sqrt(1-(1-v)**2),height:first.height*Math.sqrt(1-(1-v)**2)}));
   all.unshift(...prior);
 }
 if(lastSec.t<1){
   for(const v of [.45,.75])all.push({t:lastSec.t+(1-lastSec.t)*v,center:move(lastSec.center,difference(b.end,lastSec.center),v),
      width:lastSec.width*Math.sqrt(1-v*v),height:lastSec.height*Math.sqrt(1-v*v)});
 }
 const facet=(p:Vec3,t:number)=>{
   for(const plane of b.axialFacetClip??[]){
     const n=dot(b.axis,plane.normal);
     if(n>.2){
       // A true oblique distal face is created by shifting only the
       // local longitudinal coordinate, not shrinking the section.
       // Maintain longitudinal order before that face.
       const limit=plane.limit-(1-t)*b.lengthMm*.15*n;
       const d=dot(p,plane.normal)-limit;
       if(d>0)p=move(p,b.axis,-d/n);
     }
   }
   return p;
 };
 const make=(q:Section,theta:number):Vec3=>{
  const c=Math.cos(theta),f=Math.sin(theta);
  let v=add(q.center,add(scale(b.ml,q.width*c/2),scale(b.up,q.height*f/2)));
  if(b.trochlea&&f>1e-8){
   const {t,center,top}=b.trochlea,z=q.center[2]-center[2],az=Math.abs(z);
   // The interior upper arc samples both true source spheres and their
   // shared sagittal chord. Outside it the neck/body are separate priors.
   const transition=Math.min(5,t.chord*.15),weight=clamp((t.chord/2+transition-az)/transition,0,1);
   if(weight>0){
    const zz=clamp(z,-t.chord/2,t.chord/2),[left,right]=trochleaEdges(t,zz);
    const u=theta/Math.PI,ns=sides/2,edge=1/ns;
    const xs=[right,t.separation-t.d,0,-t.d,left];
    const j=u*ns,stations=[1,Math.round(ns*.25),Math.round(ns*.5),Math.round(ns*.75),ns-1];
    let i=stations.findIndex((v,k)=>k>0&&j<=v+1e-9)-1;if(i<0)i=3;
    const qx=i+clamp((j-stations[i])/(stations[i+1]-stations[i]),0,1);
    const x=xs[i]+(xs[i+1]-xs[i])*(qx-i);
    const shoulder=Math.min(1,u/edge,(1-u)/edge);
    const x0=dot(difference(v,center),b.ml);
    const ax=x0+(x-x0)*weight*shoulder;
    const y=top-t.peakY+trochleaY(t,x,zz);
    v=move(v,b.ml,ax-x0);v[1]+=weight*shoulder*(y-v[1]);
   }
  }
  if(b.proximalOblique)v=move(v,b.axis,b.proximalOblique*(1-q.t)*c);
  v=facet(v,q.t);
  if(b.clip?.length){
    let center=facet(q.center,q.t),delta=difference(v,center);
    // Project center to its allowed halfspace only when necessary.
    for(let pass=0;pass<3;pass++)for(const pl of b.clip){
      const excess=dot(center,pl.normal)-pl.limit;
      if(excess>0)center=move(center,pl.normal,-excess-1e-4);
    }
    let u=1;
    for(const pl of b.clip){const v=dot(delta,pl.normal);
       if(v>1e-9)u=Math.min(u,Math.max(0,(pl.limit-dot(center,pl.normal))/v));}
    v=move(center,delta,u);
   }
   return facet(v,q.t);
 };
 const clipPoint=(p:Vec3,t:number)=>{
   for(let pass=0;pass<3;pass++)for(const pl of b.clip??[]){const excess=dot(p,pl.normal)-pl.limit;if(excess>0)p=move(p,pl.normal,-excess);}
   return facet(p,t);
 };
 if(b.trochlea){
   const ts=b.trochlea.t,centerT=(b.trochlea.center[2]-b.start[2])/b.lengthMm;
   const fits=[centerT-ts.chord/2/b.lengthMm,centerT,centerT+ts.chord/2/b.lengthMm];
   for(const t of fits){
    if(t<=all[0].t||t>=all.at(-1)!.t)continue;
    if(all.some(q=>Math.abs(q.t-t)<1e-7))continue;
    const i=all.findIndex(q=>q.t>t),a=all[i-1],c=all[i],u=(t-a.t)/(c.t-a.t);
    all.splice(i,0,{t,center:move(a.center,difference(c.center,a.center),u),width:a.width+(c.width-a.width)*u,height:a.height+(c.height-a.height)*u});
   }
 }
 const rings:Section[]=[];
 for(let i=0;i<all.length;i++){
  if(i>0){const a=all[i-1],c=all[i];for(let j=1;j<5;j++){const u=j/5,f=u*u*(3-2*u); rings.push({t:a.t+(c.t-a.t)*u,center:move(a.center,difference(c.center,a.center),b.kind==='tarsal'?f:u),width:a.width+(c.width-a.width)*f,height:a.height+(c.height-a.height)*f});}}
  rings.push(all[i]);
 }
 if(b.trochlea)for(const r of rings)r.center=[r.center[0],r.center[1],b.start[2]+r.t*b.lengthMm];
 p.push(...clipPoint(b.capStart??b.start,0));
 for(const s of rings)for(let j=0;j<sides;j++)p.push(...make(s,2*Math.PI*j/sides));
 const last=p.length/3;p.push(...clipPoint(b.end,1));
 for(let j=0;j<sides;j++){const k=(j+1)%sides;ix.push(0,1+k,1+j);}
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<sides;j++){
  const a=1+i*sides+j,b=a-j+(j+1)%sides,c=a+sides,d=b+sides;ix.push(a,b,c,b,d,c);
 }
 for(let j=0;j<sides;j++)ix.push(last,1+(rings.length-1)*sides+j,1+(rings.length-1)*sides+(j+1)%sides);
 let vol=0;
 for(let i=0;i<ix.length;i+=3){const [a,c,d]=ix.slice(i,i+3).map(j=>difference(p.slice(3*j,3*j+3) as Vec3,b.start));vol+=dot(a,cross(c,d));}
 if(vol<0)for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
 return {positions:Float32Array.from(p),indices:Uint32Array.from(ix),ringFractions:rings.map(s=>s.t),sides};
}
