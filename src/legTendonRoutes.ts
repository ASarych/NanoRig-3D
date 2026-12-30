// Measured tendon section priors and actual cortical path waypoints.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh,MuscleGeometry} from './bodySoftTissue.ts';
import {difference,dot,cross,move,vectorUnit} from './postcranial.ts';
type Side='left'|'right';
type Knot={p:Vec3;w:number;d:number;out:Vec3};
const add=(a:Vec3,b:Vec3)=>move(a,b,1),mul=(a:Vec3,t:number)=>move([0,0,0],a,t),mix=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[3*i],m.positions[3*i+1],m.positions[3*i+2]];
function extreme(m:TissueMesh,y:number,n:Vec3,margin=7){
 let max=-Infinity,p:Vec3=[0,y,0],minY=Infinity;
 for(let i=0;i<m.positions.length/3;i++)minY=Math.min(minY,Math.abs(m.positions[3*i+1]-y));
 for(let i=0;i<m.positions.length/3;i++){const q=pt(m,i);if(Math.abs(q[1]-y)>Math.max(margin,minY+2))continue;const d=dot(q,n);if(d>max){max=d;p=q;}}
 return p;
}
function extremeGlobal(m:TissueMesh,n:Vec3){let k=0;for(let i=1;i<m.positions.length/3;i++)if(dot(pt(m,i),n)>dot(pt(m,k),n))k=i;return pt(m,k);}
function closedRoute(knots:Knot[]):TissueMesh{
 knots=knots.filter((q,i)=>!i||Math.hypot(...difference(q.p,knots[i-1].p))>.2);
 const sections:Knot[]=[];for(let i=1;i<knots.length;i++){
  const a=knots[i-1],b=knots[i],n=Math.max(1,Math.ceil(Math.hypot(...difference(a.p,b.p))/7));
  for(let j=0;j<n;j++){const t=j/n;sections.push({p:mix(a.p,b.p,t),w:a.w*(1-t)+b.w*t,d:a.d*(1-t)+b.d*t,out:vectorUnit(mix(a.out,b.out,t))});}
 }sections.push(knots.at(-1)!);
 const p:number[]=[],ind:number[]=[],N=16;
 for(let i=0;i<sections.length;i++){
  const q=sections[i],axis=vectorUnit(difference(sections[Math.min(i+1,sections.length-1)].p,sections[Math.max(0,i-1)].p));
  let n=difference(q.out,mul(axis,dot(axis,q.out)));if(Math.hypot(...n)<.01)n=difference([0,1,0],mul(axis,axis[1]));if(Math.hypot(...n)<.01)n=[1,0,0];
  const v=vectorUnit(n),u=vectorUnit(cross(axis,v));
  for(let j=0;j<N;j++){const t=2*Math.PI*j/N;p.push(...move(move(q.p,u,q.w/2*Math.cos(t)),v,q.d/2*Math.sin(t)));}
 }
 for(let i=1;i<sections.length;i++)for(let j=0;j<N;j++){const a=(i-1)*N+j,b=(i-1)*N+(j+1)%N,c=a+N,d=b+N;ind.push(a,b,d,a,d,c);}
 const lo=p.length/3;p.push(...sections[0].p);const hi=p.length/3;p.push(...sections.at(-1)!.p);
 for(let j=0;j<N;j++)ind.push(lo,(j+1)%N,j,hi,(sections.length-1)*N+j,(sections.length-1)*N+(j+1)%N);
 let volume=0;const o=sections[0].p;for(let k=0;k<ind.length;k+=3){const q=ind.slice(k,k+3).map(i=>difference([p[i*3],p[i*3+1],p[i*3+2]],o));volume+=dot(q[0],cross(q[1],q[2]));}
 if(volume<0)for(let i=0;i<ind.length;i+=3)[ind[i+1],ind[i+2]]=[ind[i+2],ind[i+1]];
 return {positions:new Float32Array(p),indices:new Uint32Array(ind)};
}
const knot=(p:Vec3,w:number,d:number,out:Vec3):Knot=>({p,w,d,out});
/** Separate ultrasound protocols: Schmidt 2004 diameters at 20 mm,
 * Sleeswijk Visser 2024 conditional midportion/insertional AP. */
export function achillesDimensions(r:AnatomyRig){
 const f=r.params.sexProfile==='female',q=r.bodyInverse?.predicted,height=(q?.stature??r.statureReferenceMm)/10,age=q?.ageYears??(r.params.bodyAgeYears||40),mass=q?.weightkg??(r.params.bodyWeightKg||70),bmi=mass/(height/100)**2;
 return {width:f?13.3:15.4,measured20mmAP:f?4.1:4.6,midAP:clamp(-2.1+age*.021+height*.032+bmi*.028+(f?.05:0),3.8,6.9),insertionAP:clamp(-.34+age*.010+height*.018+bmi*.022-(f?.05:0),2.8,4.8),heightCm:height,bmi,age};
}
export function routeLegTendons(r:AnatomyRig,s:Side,meshes:Map<string,TissueMesh>,muscles:MuscleGeometry[]){
 const b=r.body[s],sign=s==='left'?1:-1,tibia=meshes.get(s+'.tibia')!,fibula=meshes.get(s+'.fibula')!,calc=meshes.get(s+'.foot.calcaneus')!,talus=meshes.get(s+'.foot.talus')!,nav=meshes.get(s+'.foot.navicular')!,cub=meshes.get(s+'.foot.cuboid')!,medial=meshes.get(s+'.foot.medialCuneiform')!,ankle=b.ankle,post:Vec3=[0,0,-1],front:Vec3=[0,0,1],plantar:Vec3=[0,-1,0];
 const get=(n:string)=>muscles.find(m=>m.name===n)!,end=(m:MuscleGeometry)=>m.centerline.at(-1)!;
 const initial=(m:MuscleGeometry)=>m.tendonMeshes.slice(0,1);
 function waypoint(m:TissueMesh,y:number,n:Vec3,w:number,d:number,offset=0){const p=extreme(m,y,n);return knot(move(p,n,d/2+.6+offset),w,d,n);}
 const medialOut:Vec3=vectorUnit([-sign,0,-1]),lateralOut:Vec3=vectorUnit([sign,0,-1]);
 const replace=(m:MuscleGeometry,k:Knot[],label:string)=>{m.tendonMeshes=[...initial(m),closedRoute(k)];m.reference={...m.reference,tendonRoute:label,routeLengthMm:k.slice(1).reduce((sum,q,i)=>sum+Math.hypot(...difference(q.p,k[i].p)),0),routeWidthMm:k[1].w,routeDepthMm:k[1].d};};
 const pat=r.patellae[s],pm=meshes.get(pat.id)!,rectus=get('Rectus femoris'),patLo=extremeGlobal(pm,[0,-1,0]),targetLen=40.2*pat.height/44.6,tub=extreme(tibia,patLo[1]-targetLen,front),w0=pat.width*30.3/45.8,w1=pat.width*24/45.8,midAP=r.params.sexProfile==='female'?2.9:3.5,mid=move(mix(patLo,tub,.5),front,midAP*.6);
 rectus.tendonMeshes.push(closedRoute([knot(patLo,w0,3.2,front),knot(mid,(w0+w1)/2,midAP,front),knot(tub,w1,5,front)]));
 rectus.reference={...rectus.reference,patellarTendonLengthMm:Math.hypot(...difference(tub,patLo)),patellarTendonTargetLengthMm:targetLen,patellarTendonMidAPMm:midAP,patellarTendonProxWidthMm:w0,patellarTendonDistWidthMm:w1};
 // Shared distal Achilles, separate proximal triceps surae branches.
 const mg=get('Gastrocnemius medial head'),lg=get('Gastrocnemius lateral head'),so=get('Soleus'),A=achillesDimensions(r),insertion=extreme(calc,r.feet[s].targets.heelPad+r.feet[s].targets.calcaneus[2]*.5,post),last=end(so),commonY=Math.max(last[1],ankle[1]+42),commonP:Vec3=[insertion[0],commonY,Math.min(last[2],extreme(tibia,commonY,post)[2]-A.midAP/2-1)],at20:Vec3=[insertion[0],insertion[1]+20,Math.min(insertion[2]-A.measured20mmAP/2,commonP[2]+(insertion[2]-commonP[2])*clamp((commonY-insertion[1]-20)/(commonY-insertion[1]),0,1))];
 for(const m of [mg,lg])replace(m,[knot(end(m),A.width*.42,A.midAP,post),knot(mix(end(m),commonP,.65),A.width*.50,A.midAP,post),knot(commonP,A.width*.56,A.midAP,post)],'gastrocnemius branch sharing Achilles');
 replace(so,[knot(last,A.width*.65,A.midAP,post),knot(commonP,A.width,A.midAP,post),knot(at20,A.width,A.measured20mmAP,post),knot(insertion,A.width*.80,A.insertionAP,post)],'single shared Achilles');
 for(const m of [mg,lg,so]){m.insertion={bone:s+'.foot.calcaneus',point:insertion};m.reference={...m.reference,commonAchillesWidthMm:A.width,commonAchilles20mmAP:A.measured20mmAP,commonAchillesMidAP:A.midAP,commonAchillesInsertionAP:A.insertionAP};}
 const ta=get('Tibialis anterior'),tp=get('Tibialis posterior'),pl=get('Fibularis'),ed=get('Phalangeal extensors'),fd=get('Flexor digitorum longus'),fh=get('Flexor hallucis longus'),upperY=ankle[1]+22,belowY=ankle[1]-12,posteriorM=waypoint(tibia,belowY,medialOut,8.4,2.8);
 const tar=waypoint(tibia,ankle[1],front,8.2,2.5),edr=waypoint(tibia,ankle[1],front,4.7,2.5);tar.p[0]=ankle[0]-sign*6;edr.p[0]=ankle[0]+sign*11;
 replace(ta,[knot(end(ta),8.2,2.5,front),tar,knot(ta.insertion.point,6.5,2.5,front)],'anterior tibiotalar / medial cuneiform');
 replace(ed,[knot(end(ed),4.7,2.5,front),edr,waypoint(talus,ankle[1]-8,front,4.7,2.5),knot(add(ed.insertion.point,[0,2,0]),3,2,[0,1,0]),knot(ed.insertion.point,3,2,[0,1,0])],'anterior extensor / dorsal toe');
 function posteriorRoute(m:MuscleGeometry,w:number,d:number,separation:number,label:string){const first=waypoint(tibia,upperY,medialOut,w,d,separation*.12),low=waypoint(tibia,belowY,medialOut,w,d,separation*.15);first.p[2]-=separation;low.p[2]-=separation;const p=move(extremeGlobal(nav,plantar),plantar,d/2+.6);p[0]-=sign*separation*.10;
  replace(m,[knot(end(m),w,d,medialOut),...(end(m)[1]>first.p[1]+3?[first]:[]),low,knot(p,w,d,plantar),knot(add(m.insertion.point,[0,-2,0]),w*.75,d,plantar),knot(m.insertion.point,w*.60,d,plantar)],label);}
 replace(tp,[knot(end(tp),8.4,2.8,medialOut),posteriorM,knot(tp.insertion.point,7,2.8,medialOut)],'medial retromalleolar / navicular');
 posteriorRoute(fd,4.7,3.8,7,'medial retromalleolar / plantar digit II');posteriorRoute(fh,5.1,3.8,15,'posteromedial flexor hallucis / plantar hallux');
 const lr=waypoint(fibula,upperY,lateralOut,6,3),ll=waypoint(fibula,belowY,lateralOut,6,3),cu=move(extremeGlobal(cub,plantar),plantar,2.1),me=extremeGlobal(medial,plantar);
 replace(pl,[knot(end(pl),6,3,lateralOut),...(end(pl)[1]>lr.p[1]+3?[lr]:[]),ll,knot(cu,6,3,plantar),knot(me,5,2.5,plantar)],'lateral retromalleolar / cuboid tunnel / plantar medial cuneiform');pl.insertion={bone:s+'.foot.medialCuneiform',point:me};
}
