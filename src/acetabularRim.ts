// Native acetabular opening from FAA named rim landmarks and an
// independent healthy standing EOS cohort in the anterior pelvic plane.
import type {SexProfile,Vec3} from './anatomy.ts';
import {ShapeUtils,Vector2} from 'three';
import {cross,difference,dot,move,vectorUnit} from './postcranial.ts';
const mul=(a:Vec3,k:number)=>move([0,0,0],a,k),add=(a:Vec3,b:Vec3)=>move(a,b,1),norm=(a:Vec3)=>Math.hypot(...a),deg=(a:number)=>a*180/Math.PI,rad=(a:number)=>a*Math.PI/180;
const mean=(a:Vec3[])=>mul(a.reduce(add,[0,0,0] as Vec3),1/a.length);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export interface AcetabularRim {
 normal:Vec3;u:Vec3;v:Vec3;rimCenter:Vec3;radiusAP:number;radiusSI:number;domeDepthMm:number;rimOffsetMm:number;
 source:{normal:Vec3;center:Vec3;planeRmsMm:number;sourceAPDiameterMm:number;sourceSIDiameterMm:number;sourceContactDirection:Vec3;sourceSymphysionAnteversionDeg:number;sourceAPPAnteversionDeg:number;sourceAPPInclinationDeg:number;};
 app:{lateral:Vec3;up:Vec3;anterior:Vec3;anteversionDeg:number;inclinationDeg:number;};
}
/** Orthogonal least-squares plane normal, smallest eigenvector of the
 * symmetric physical coordinate scatter matrix. */
function fitPlane(points:Vec3[]){
 const center=mean(points),Q=points.map(p=>difference(p,center)),a=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>Q.reduce((n,p)=>n+p[i]*p[j],0))),v:number[][]=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>i===j?1:0));
 for(let k=0;k<24;k++){
  let p=0,q=1;for(const [i,j]of [[0,1],[0,2],[1,2]])if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j;}
  if(Math.abs(a[p][q])<1e-10)break;
  const theta=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(theta),s=Math.sin(theta),app=a[p][p],aqq=a[q][q],apq=a[p][q];
  for(let i=0;i<3;i++)if(i!==p&&i!==q){const x=a[i][p],y=a[i][q];a[i][p]=a[p][i]=c*x-s*y;a[i][q]=a[q][i]=s*x+c*y;}
  a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;
  for(let i=0;i<3;i++){const x=v[i][p],y=v[i][q];v[i][p]=c*x-s*y;v[i][q]=s*x+c*y;}
 }
 const i=[0,1,2].sort((i,j)=>a[i][i]-a[j][j])[0];let n=vectorUnit([v[0][i],v[1][i],v[2][i]]);
 if(n[0]<0)n=mul(n,-1);return {normal:n,center,rms:Math.sqrt(Q.reduce((s,p)=>s+dot(p,n)**2,0)/Q.length)};
}
export function acetabularRim(profile:SexProfile,points:Record<number,Vec3>,hip:Vec3,diameter:number,domeRadius:number,version=0,inclin=0):AcetabularRim{
 const p=points,rim=[p[519],p[522],p[525],p[528]],fit=fitPlane(rim);
 // FAA report pp. 5/24: their original coordinate frame is the
 // symphysion and both ASIS. The clinical APP instead uses ASIS and
 // pubic tubercles. The left measured Pubotubercle 432 is mirrored
 // as in the rest of the symmetric FAA group reconstruction.
 const lateral=vectorUnit(difference(p[201],p[198])),mid=mean([p[201],p[198]]),pubis:Vec3=[0,p[432][1],p[432][2]],
  a=difference(mid,pubis),up=vectorUnit(difference(a,mul(lateral,dot(a,lateral)))),anterior=vectorUnit(cross(lateral,up)),
  sourceAnte=deg(Math.atan2(dot(fit.normal,anterior),dot(fit.normal,lateral))),sourceIncl=deg(Math.acos(clamp(-dot(fit.normal,up),-1,1)));
 // EOS 102 healthy standing profiles (53F/49M), right/left means
 // combined for our explicitly symmetric neutral anatomical model.
 // This direct population reference has more support than the
 // historical two size-selected FAA group means.
 const female=profile==='female',av=(female?21.1:15.85)+version*(female?3.45:3.65),
  ai=(female?54.95:52.6)+inclin*(female?3.60:2.90),A=rad(av),I=rad(ai),
  normal=vectorUnit(add(add(mul(lateral,Math.sin(I)*Math.cos(A)),mul(up,-Math.cos(I))),mul(anterior,Math.sin(I)*Math.sin(A))));
 const ap=difference(p[519],p[525]),si=difference(p[522],p[528]);
 // Source AP direction projected into the measured orientation plane;
 // preserve its relative asymmetry rather than a generic X-axis cup.
 let u=vectorUnit(difference(ap,mul(normal,dot(ap,normal))));if(dot(u,anterior)<0)u=mul(u,-1);
 let v=vectorUnit(cross(normal,u));if(dot(v,up)<0)v=mul(v,-1);
 const apDiameter=norm(difference(ap,mul(fit.normal,dot(ap,fit.normal)))),
  siDiameter=norm(difference(si,mul(fit.normal,dot(si,fit.normal)))),
  radiusSI=diameter/2,radiusAP=radiusSI*apDiameter/siDiameter,
  rimOffsetMm=dot(difference(fit.center,p[534]),fit.normal),rimCenter=move(hip,normal,rimOffsetMm),
  domeDepthMm=domeRadius+rimOffsetMm;
 return {normal,u,v,rimCenter,radiusAP,radiusSI,domeDepthMm,rimOffsetMm,
  source:{normal:fit.normal,center:fit.center,planeRmsMm:fit.rms,sourceAPDiameterMm:apDiameter,sourceSIDiameterMm:siDiameter,
    sourceContactDirection:vectorUnit(difference(p[534],p[531])),sourceSymphysionAnteversionDeg:deg(Math.atan2(fit.normal[2],fit.normal[0])),sourceAPPAnteversionDeg:sourceAnte,sourceAPPInclinationDeg:sourceIncl},
  app:{lateral,up,anterior,anteversionDeg:av,inclinationDeg:ai}};
}
export function acetabularPlaneCoordinates(q:AcetabularRim,y:number,z:number):[number,number]{
 const a=y-q.rimCenter[1],b=z-q.rimCenter[2],det=q.u[1]*q.v[2]-q.u[2]*q.v[1];
 return [(a*q.v[2]-b*q.v[1])/det,(q.u[1]*b-q.u[2]*a)/det];
}
export function acetabularCapPoint(q:AcetabularRim,x:number,y:number):Vec3{
 const r2=(x/q.radiusAP)**2+(y/q.radiusSI)**2,plane=add(q.rimCenter,add(mul(q.u,x),mul(q.v,y)));
 return move(plane,q.normal,-q.domeDepthMm*Math.sqrt(Math.max(0,1-r2)));
}
export interface AcetabularMeshWitness {status:'oriented';chartScale:number;chartShiftYZ:[number,number];chartMarginMm:number;rimPoints:Vec3[];domePoint:Vec3;transitionFaces:number;capFaces:number;minNewWallMm:number;maxSurroundingCortexAdjustmentMm:number;}
type PlatePoint=[number,number];
interface PlateResult {positions:Float32Array;indices:Uint32Array;acetabularWitness:AcetabularMeshWitness;}
const edgeKey=(a:number,b:number)=>Math.min(a,b)+':'+Math.max(a,b);
const signed=(a:PlatePoint,b:PlatePoint,c:PlatePoint)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
/** A true oriented cup is an independent connected 3-D patch. Its
 * computational chart is *not* the actual YZ projection, which can
 * overlap the obturator opening. Generate and stitch exact rim points
 * in 3-D while preserving both original plate boundaries. */
export function stitchAcetabularCup(q:AcetabularRim,chart:PlatePoint[],front:number[],basePositions:Float32Array,sourceSurface:(y:number,z:number)=>number,wallMm:number,step:number,headRadius?:number):PlateResult|undefined{
 const count=chart.length,pos=Array.from(basePositions),originalEdges=new Map<string,{a:number;b:number;n:number}>();
 const addEdge=(map:Map<string,{a:number;b:number;n:number}>,a:number,b:number)=>{const k=edgeKey(a,b),old=map.get(k);if(old)old.n++;else map.set(k,{a,b,n:1});};
 for(let i=0;i<front.length;i+=3)for(let j=0;j<3;j++)addEdge(originalEdges,front[i+j],front[i+(j+1)%3]);
 const det=q.u[1]*q.v[2]-q.u[2]*q.v[1],direction=Math.sign(det),outer=1.28,N=64;
 let loop:number[]=[],removed=new Set<number>(),shift:PlatePoint=[0,0],scale=1,margin=-Infinity,ringChart:PlatePoint[]=[];
 const uv=(x:number,y:number,dy:number,dz:number,scale:number)=>{
  const [u,v]=acetabularPlaneCoordinates(q,x-dy,y-dz);return [u/(q.radiusAP*scale),v/(q.radiusSI*scale)] as PlatePoint;
 };
 const cpoint=(a:number,r:number,dy:number,dz:number,scale:number):PlatePoint=>[
  q.rimCenter[1]+dy+scale*r*(q.u[1]*q.radiusAP*Math.cos(a)+q.v[1]*q.radiusSI*Math.sin(a)),
  q.rimCenter[2]+dz+scale*r*(q.u[2]*q.radiusAP*Math.cos(a)+q.v[2]*q.radiusSI*Math.sin(a))];
 for(const candidateScale of [1,.9,.85,.8,.75,.70,.65]){
  let best=-Infinity,bestMargin=-Infinity,bestShift:PlatePoint=[0,0];
  for(let dy=-12;dy<=12;dy+=2)for(let dz=-12;dz<=12;dz+=2){
   let m=Infinity;for(let j=0;j<48;j++){const p=cpoint(2*Math.PI*j/48,outer,dy,dz,candidateScale);m=Math.min(m,-sourceSurface(...p));}
   const score=m-.025*Math.hypot(dy,dz);if(score>best){best=score;bestMargin=m;bestShift=[dy,dz];}
  }
  if(bestMargin<step*1.25)continue;
  const [dy,dz]=bestShift,rr=new Set<number>(),edges=new Map<string,{a:number;b:number;n:number}>();
  for(let i=0;i<front.length;i+=3){
   const ids=[front[i],front[i+1],front[i+2]],p=ids.map(j=>chart[j]),y=(p[0][0]+p[1][0]+p[2][0])/3,z=(p[0][1]+p[1][1]+p[2][1])/3;
   if(Math.hypot(...uv(y,z,dy,dz,candidateScale))<outer){rr.add(i);for(let j=0;j<3;j++)addEdge(edges,ids[j],ids[(j+1)%3]);}
  }
  const boundary=[...edges.values()].filter(e=>e.n===1);
  if(boundary.length<12||boundary.some(e=>originalEdges.get(edgeKey(e.a,e.b))?.n===1))continue;
  const follow=new Map(boundary.map(e=>[e.a,e.b]));if(follow.size!==boundary.length)continue;
  const candidate=[boundary[0].a];for(let i=1;i<boundary.length;i++){const next=follow.get(candidate.at(-1)!);if(next===undefined||candidate.includes(next))break;candidate.push(next);}
  if(candidate.length!==boundary.length||follow.get(candidate.at(-1)!)!==candidate[0])continue;
  const projected=candidate.map(i=>uv(...chart[i],dy,dz,candidateScale)),edgeDistance=(a:PlatePoint,b:PlatePoint)=>{const x=b[0]-a[0],y=b[1]-a[1],t=clamp(-(a[0]*x+a[1]*y)/Math.max(1e-12,x*x+y*y),0,1);return Math.hypot(a[0]+t*x,a[1]+t*y);};
  if(projected.some((a,i)=>edgeDistance(a,projected[(i+1)%projected.length])<=1.005))continue;
  loop=candidate;removed=rr;shift=bestShift;scale=candidateScale;margin=bestMargin;ringChart=Array.from({length:N},(_,j)=>cpoint(direction*2*Math.PI*j/N,1,dy,dz,scale));break;
 }
 if(!loop.length)return;
 // The outside cortical transition must not occupy the real oriented
 // cup void. A source sagittal chart can project across this void
 // even when its unrotated sphere clearance is positive.
 const clipVoid=(p:Vec3):Vec3=>{
  const v=difference(p,q.rimCenter),u=dot(v,q.u),t=dot(v,q.v),w=dot(v,q.normal),rho=Math.hypot(u/q.radiusAP,t/q.radiusSI);
  if(rho>=1.012||w>q.radiusSI*1.15)return p;
  const floor=-q.domeDepthMm*Math.sqrt(Math.max(0,1-rho*rho));
  if(w<=floor-.22)return p;
  const behind=move(p,q.normal,floor-.22-w);
  if(rho<1e-6)return behind;
  const k=1.018/rho,out=add(q.rimCenter,add(add(mul(q.u,u*k),mul(q.v,t*k)),mul(q.normal,w)));
  return norm(difference(out,p))<norm(difference(behind,p))?out:behind;
 };
 let maxAdjustment=0;
 const retained=new Set<number>();for(let i=0;i<front.length;i+=3)if(!removed.has(i))for(let j=0;j<3;j++)retained.add(front[i+j]);
 for(const i of retained){
  const p:Vec3=[pos[3*i],pos[3*i+1],pos[3*i+2]],v=clipVoid(p),distance=norm(difference(v,p));
  if(distance>1e-6){pos[3*i]=v[0];pos[3*i+1]=v[1];pos[3*i+2]=v[2];maxAdjustment=Math.max(maxAdjustment,distance);}
 }
 const rimPoints:Vec3[]=[],newRings:number[][]=[],M=16,vertex=(p:Vec3)=>{const i=pos.length/3;pos.push(...p);return i;};
 for(let k=0;k<M;k++){
  const t=Math.cos(Math.PI/2*k/M),ring:number[]=[];
  for(let j=0;j<N;j++){
   const a=direction*2*Math.PI*j/N,p=acetabularCapPoint(q,q.radiusAP*t*Math.cos(a),q.radiusSI*t*Math.sin(a));
   if(k===0)rimPoints.push(p);ring.push(vertex(p));
  }newRings.push(ring);
 }
 const domePoint=acetabularCapPoint(q,0,0),pole=vertex(domePoint),newFaces:number[]=[],joined=loop.concat(newRings[0]),
  contour=loop.map(i=>new Vector2(...chart[i])),hole=ringChart.map(p=>new Vector2(...p)),param=loop.map(i=>chart[i]).concat(ringChart);
 for(const f of ShapeUtils.triangulateShape(contour,[hole])){
  const [a,b,c]=f;if(signed(param[a],param[b],param[c])>0)newFaces.push(joined[a],joined[b],joined[c]);else newFaces.push(joined[a],joined[c],joined[b]);
 }
 const boundaryCounts=new Map<string,number>();for(let i=0;i<newFaces.length;i+=3)for(let j=0;j<3;j++){const k=edgeKey(newFaces[i+j],newFaces[i+(j+1)%3]);boundaryCounts.set(k,(boundaryCounts.get(k)??0)+1);}
 if([loop,newRings[0]].some(row=>row.some((a,i)=>boundaryCounts.get(edgeKey(a,row[(i+1)%row.length]))!==1)))return;
 const H=move(q.rimCenter,q.normal,-q.rimOffsetMm),pAt=(i:number):Vec3=>[pos[3*i],pos[3*i+1],pos[3*i+2]],
  boundarySet=new Set<string>();for(const row of [loop,newRings[0]])for(let i=0;i<row.length;i++)boundarySet.add(edgeKey(row[i],row[(i+1)%row.length]));
 // Earcut is topologically exact but a long straight bridge from a
 // tilted rim to the chart boundary can cut through the femoral head.
 // Generate intermediate actual cortical surface samples around the
 // physical H-point, preserving both fixed boundary loops.
 if(headRadius!==undefined){
  const minRim=Math.min(...rimPoints.map(p=>norm(difference(p,H)))),safe=minRim-.02,threshold=safe-.20;
  for(let pass=0;pass<8;pass++){
   const split=new Map<string,number>();
   for(let i=0;i<newFaces.length;i+=3)for(let j=0;j<3;j++){
    const a=newFaces[i+j],b=newFaces[i+(j+1)%3],k=edgeKey(a,b);if(boundarySet.has(k)||split.has(k))continue;
    const A=pAt(a),B=pAt(b),d=difference(B,A),L=norm(d);
    const t=clamp(dot(difference(H,A),d)/Math.max(1e-10,L*L),0,1),closest=norm(difference(move(A,d,t),H));
    const midpoint=mul(add(A,B),.5),voidError=norm(difference(clipVoid(midpoint),midpoint));
    if((L<=4.5&&closest>=threshold&&voidError<=.12)||L<.60)continue;
    let p=midpoint,radial=difference(p,H),R=norm(radial);
    if(R<safe)p=move(H,vectorUnit(radial),safe);
    p=clipVoid(p);
    split.set(k,vertex(p));
   }
   if(!split.size)break;
   const refined:number[]=[];
   for(let i=0;i<newFaces.length;i+=3){
    let [a,b,c]=newFaces.slice(i,i+3),ab=split.get(edgeKey(a,b)),bc=split.get(edgeKey(b,c)),ca=split.get(edgeKey(c,a));
    const n=Number(ab!==undefined)+Number(bc!==undefined)+Number(ca!==undefined);
    if(n===0){refined.push(a,b,c);continue;}
    if(n===3){refined.push(a,ab!,ca!,ab!,b,bc!,ca!,bc!,c,ab!,bc!,ca!);continue;}
    // Rotate the oriented face so edge AB is split.
    if(ab===undefined){[a,b,c]=[b,c,a];[ab,bc,ca]=[bc,ca,ab];}
    if(ab===undefined){[a,b,c]=[b,c,a];[ab,bc,ca]=[bc,ca,ab];}
    if(n===1){refined.push(a,ab!,c,ab!,b,c);continue;}
    if(bc!==undefined){refined.push(a,ab!,c,ab!,b,bc,ab!,bc,c);}
    else {refined.push(a,ab!,ca!,ab!,b,c,ab!,c,ca!);}
   }
   newFaces.length=0;for(const i of refined)newFaces.push(i);
  }
 }
 const transitionFaces=newFaces.length/3;
 for(let k=0;k<newRings.length-1;k++)for(let j=0;j<N;j++){
  const a=newRings[k][j],b=newRings[k][(j+1)%N],c=newRings[k+1][j],d=newRings[k+1][(j+1)%N];newFaces.push(a,b,d,a,d,c);
 }
 for(let j=0;j<N;j++)newFaces.push(newRings.at(-1)![j],newRings.at(-1)![(j+1)%N],pole);
 // Make the independent medial cortex clear the actual new front
 // sheet at its displaced YZ locations, not an old unrotated sphere.
 // Exact linear X intersections on every local new triangle.
 const point=(i:number):Vec3=>[pos[3*i],pos[3*i+1],pos[3*i+2]],triangles=[];
 for(let i=0;i<newFaces.length;i+=3){
  const a=point(newFaces[i]),b=point(newFaces[i+1]),c=point(newFaces[i+2]),loY=Math.min(a[1],b[1],c[1]),hiY=Math.max(a[1],b[1],c[1]),loZ=Math.min(a[2],b[2],c[2]),hiZ=Math.max(a[2],b[2],c[2]),s=signed([a[1],a[2]],[b[1],b[2]],[c[1],c[2]]);
  if(Math.abs(s)>1e-8)triangles.push({a,b,c,loY,hiY,loZ,hiZ,s});
 }
 let minWall=Infinity;
 for(let i=0;i<count;i++){
  const [y,z]=chart[i];let x=Infinity;
  for(const t of triangles){if(y<t.loY-1e-7||y>t.hiY+1e-7||z<t.loZ-1e-7||z>t.hiZ+1e-7)continue;
   const a=signed([t.a[1],t.a[2]],[y,z],[t.c[1],t.c[2]])/t.s,b=signed([t.a[1],t.a[2]],[t.b[1],t.b[2]],[y,z])/t.s;
   if(a>=-1e-6&&b>=-1e-6&&a+b<=1.000001)x=Math.min(x,t.a[0]*(1-a-b)+t.b[0]*a+t.c[0]*b);
  }
  if(Number.isFinite(x)){pos[3*(count+i)]=Math.max(0,Math.min(pos[3*(count+i)],x-wallMm));minWall=Math.min(minWall,x-pos[3*(count+i)]);}
 }
 const ix:number[]=[];
 for(let i=0;i<front.length;i+=3){const [a,b,c]=front.slice(i,i+3);if(!removed.has(i))ix.push(a,b,c);ix.push(a+count,c+count,b+count);}
 ix.push(...newFaces);
 // Preserve the original obturator and external boundary side walls.
 for(const e of originalEdges.values())if(e.n===1)ix.push(e.b,e.a,e.a+count,e.b,e.a+count,e.b+count);
 const map=new Map<number,number>(),out:number[]=[],indices=ix.map(i=>{let j=map.get(i);if(j===undefined){j=out.length/3;out.push(...point(i));map.set(i,j);}return j;});
 return {positions:new Float32Array(out),indices:new Uint32Array(indices),acetabularWitness:{status:'oriented',chartScale:scale,chartShiftYZ:shift,chartMarginMm:margin,rimPoints,domePoint,transitionFaces,capFaces:newFaces.length/3-transitionFaces,minNewWallMm:minWall,maxSurroundingCortexAdjustmentMm:maxAdjustment}};
}
