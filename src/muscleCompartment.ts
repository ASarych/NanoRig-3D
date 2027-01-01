import {forAngularBins} from './angularSupport.ts';
// Shared-plane muscle compartment contact. Input contours and areas are
// anatomical source/volume targets; numerical halfplanes are only a
// local conservative contact approximation, not measured fascia forces.
type P=[number,number];
type Plane={n:P;c:number};
export interface CompartmentSection {id:string;center:P;radii:number[];targetAreaMm2:number;}
export interface CompartmentObstacle {id:string;polygon:P[];clearanceMm:number;kind?:'tissue';}
export interface CompartmentPacking {
 sections:{id:string;center:P;radii:number[];targetAreaMm2:number;actualAreaMm2:number;maxRadialRelativeChange:number}[];
 envelopeScale:number;maxAreaRelativeResidual:number;centerConflictPairs:string[];finalCenterConflicts:string[];obstacleCenterConflicts:string[];iterations:number;
}
const dot=(a:P,b:P)=>a[0]*b[0]+a[1]*b[1],sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1]],mul=(a:P,s:number):P=>[a[0]*s,a[1]*s],add=(a:P,b:P):P=>[a[0]+b[0],a[1]+b[1]],cross=(a:P,b:P)=>a[0]*b[1]-a[1]*b[0],norm=(a:P)=>Math.hypot(...a);
const unit=(a:P):P=>mul(a,1/Math.max(1e-12,norm(a)));
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const support=(p:P[],n:P)=>Math.max(...p.map(q=>dot(q,n)));
const area=(r:number[])=>r.reduce((a,v,j)=>a+v*r[(j+1)%r.length],0)*Math.sin(2*Math.PI/r.length)*.5;
const hull=(p:P[])=>{
 const x=p.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),a:P[]=[],b:P[]=[];
 for(const q of x){while(a.length>1&&cross(sub(a.at(-1)!,a.at(-2)!),sub(q,a.at(-1)!))<=1e-10)a.pop();a.push(q);}
 for(const q of x.slice().reverse()){while(b.length>1&&cross(sub(b.at(-1)!,b.at(-2)!),sub(q,b.at(-1)!))<=1e-10)b.pop();b.push(q);}
 return [...a.slice(0,-1),...b.slice(0,-1)];
};
const normals=(p:P[])=>p.map((a,j)=>{const b=p[(j+1)%p.length],d=sub(b,a);return unit([d[1],-d[0]]);});
/** Nonconvex counterpart: retain measured local radial contact rather
 * than assigning a whole convex separating plane to an interlocking
 * pair. Update one section against actual opposing boundaries at a time. */
export function packRadialCompartments(input:CompartmentSection[],obstacles:CompartmentObstacle[]=[],options:{fast?:boolean}={}):CompartmentPacking{
 if(options.fast)return packRadialCompartmentsFast(input,obstacles);
 const N=input[0]?.radii.length??32,eps=.025,dir=Array.from({length:N},(_,j)=>[Math.cos(2*Math.PI*j/N),Math.sin(2*Math.PI*j/N)] as P),
  current=input.map(q=>q.radii.slice()),polygons=()=>input.map((q,i)=>dir.map((d,j)=>add(q.center,mul(d,current[i][j])))),
  original=polygons(),outer=hull([...original.flat(),...obstacles.flatMap(q=>q.polygon)]),
  center:P=outer.reduce((s,q)=>add(s,mul(q,1/outer.length)),[0,0] as P),
  planes=normals(outer).map(n=>({n,c:support(outer,n)})),conflicts:string[]=[],boneConflicts:string[]=[];
 const inside=(p:P,q:P[])=>{let hit=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
 const ray=(o:P,d:P,p:P[])=>{let t0=Infinity;for(let j=0;j<p.length;j++){const a=sub(p[j],o),e=sub(p[(j+1)%p.length],p[j]),den=cross(d,e);if(Math.abs(den)<1e-10)continue;const t=cross(a,e)/den,h=cross(a,d)/den;if(t>0&&h>=0&&h<=1)t0=Math.min(t0,t);}return t0;};
 let scale=1,iterations=0;
 for(let pass=0;pass<50;pass++){
  iterations=pass+1;let residual=0,desired=input.reduce((s,q)=>s+q.targetAreaMm2,0),filled=0,change=0;
  const poly=polygons();
  for(let k=0;k<input.length;k++){
   const i=pass%2?input.length-1-k:k,q=input[i],other=poly.filter((p,j)=>j!==i);
   const inOther=input.flatMap((M,j)=>j!==i&&inside(q.center,poly[j])?[M.id]:[]);
   const inBone=obstacles.filter(b=>inside(q.center,b.polygon)).map(x=>x.id);
   if(inOther.length||inBone.length){for(const j of inOther){const id=q.id+'/'+j;if(!conflicts.includes(id))conflicts.push(id);}for(const j of inBone){const id=q.id+'/'+j;if(!boneConflicts.includes(id))boneConflicts.push(id);}
    // Fixed source centers do not support a separating star chart.
    // Retain current shape, disclose, and do not divide by zero.
    filled+=Math.min(q.targetAreaMm2,area(current[i]));continue;}
   const cortex=obstacles.filter(b=>b.kind!=='tissue').flatMap(b=>{
    const h=hull(b.polygon);if(h.length<3)return [];
    let best=-Infinity,normal:P=[1,0],c=0;
    for(const n of normals(h)){const v=support(h,n)+b.clearanceMm,g=dot(q.center,n)-v;if(g>best){best=g;normal=n;c=v;}}
    if(best<=eps){const key=q.id+'/'+b.id;if(!boneConflicts.includes(key))boneConflicts.push(key);return [];}
    return [{n:mul(normal,-1),c:-c}];
   });
   const cap=dir.map(d=>{
    let x=Math.min(...planes.map(p=>dot(p.n,d)<=1e-9?Infinity:(dot(center,p.n)+(p.c-dot(center,p.n))*scale-dot(q.center,p.n))/dot(p.n,d)));
    for(const p of other)x=Math.min(x,ray(q.center,d,p)-eps);
    for(const p of obstacles)if(p.kind==='tissue')x=Math.min(x,ray(q.center,d,p.polygon)-p.clearanceMm);
    for(const p of cortex){const v=dot(p.n,d);if(v>1e-9)x=Math.min(x,(p.c-dot(q.center,p.n))/v);}
    return Math.max(.001,x);
   });
   let r=cap;
   if(area(cap)>=q.targetAreaMm2){
    const build=(delta:number)=>q.radii.map((v,j)=>Math.min(Math.max(.001,v+delta),cap[j]));
    let lo=-Math.max(...q.radii),hi=1;while(area(build(hi))<q.targetAreaMm2&&hi<65536)hi*=2;
    for(let it=0;it<26;it++){const m=(lo+hi)/2;if(area(build(m))<q.targetAreaMm2)lo=m;else hi=m;}r=build((lo+hi)/2);
   }
   change=Math.max(change,...r.map((v,j)=>Math.abs(v-current[i][j])));current[i]=r;poly[i]=dir.map((d,j)=>add(q.center,mul(d,r[j])));
   const got=area(r);filled+=Math.min(got,q.targetAreaMm2);residual=Math.max(residual,Math.abs(got/q.targetAreaMm2-1));
  }
  if(residual<1e-5&&change<.015)break;
  if(pass%5===4&&filled<desired)scale*=Math.sqrt(desired/Math.max(1,filled));
 }
 const sections=input.map((q,i)=>({id:q.id,center:q.center,radii:current[i],targetAreaMm2:q.targetAreaMm2,actualAreaMm2:area(current[i]),maxRadialRelativeChange:Math.max(...current[i].map((v,j)=>Math.abs(v/q.radii[j]-1)))}));
 const poly=polygons(),finalCenterConflicts=input.flatMap((q,i)=>input.flatMap((M,j)=>i!==j&&inside(q.center,poly[j])?[q.id+'/'+M.id]:[]));
 return {sections,envelopeScale:scale,maxAreaRelativeResidual:Math.max(...sections.map(x=>Math.abs(x.actualAreaMm2/x.targetAreaMm2-1))),centerConflictPairs:conflicts,finalCenterConflicts,obstacleCenterConflicts:boneConflicts,iterations};
}

// Same physical input and numerical coordinate-descent solver as the
// detailed packer. Keep the iteration count, conflict order, radial
// clearance, target area and all state updates unchanged.
function packRadialCompartmentsFast(input:CompartmentSection[],obstacles:CompartmentObstacle[]):CompartmentPacking{
 const N=input[0]?.radii.length??32,eps=.025,dir=Array.from({length:N},(_,j)=>[Math.cos(2*Math.PI*j/N),Math.sin(2*Math.PI*j/N)] as P),
  current=input.map(q=>q.radii.slice()),polygons=()=>input.map((q,i)=>dir.map((d,j)=>add(q.center,mul(d,current[i][j])))),
  original=polygons(),outer=hull([...original.flat(),...obstacles.flatMap(q=>q.polygon)]),
  center:P=outer.reduce((s,q)=>add(s,mul(q,1/outer.length)),[0,0] as P),
  planes=normals(outer).map(n=>({n,c:support(outer,n)})),conflicts:string[]=[],boneConflicts:string[]=[];
 const bounds=(p:P[])=>{let lx=Infinity,hx=-Infinity,ly=Infinity,hy=-Infinity;for(const q of p){lx=Math.min(lx,q[0]);hx=Math.max(hx,q[0]);ly=Math.min(ly,q[1]);hy=Math.max(hy,q[1]);}return [lx,hx,ly,hy];};
 const inside=(p:P,q:P[],b?:number[])=>{
  if(b&&(p[0]<b[0]||p[0]>b[1]||p[1]<b[2]||p[1]>b[3]))return false;
  let hit=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;
 };
 // Invert the original per-ray polygon scan. A segment's positive
 // angular cone rejects only impossible rays; the actual intersection
 // arithmetic is bit-equivalent and retains its original tests.
 const rays=(o:P,p:P[])=>{
  const out=new Float64Array(N).fill(Infinity);
  for(let j=0;j<p.length;j++){
   const a=sub(p[j],o),b=sub(p[(j+1)%p.length],o),e=sub(p[(j+1)%p.length],p[j]),numerator=cross(a,e);
   forAngularBins(a[0],a[1],b[0],b[1],N,0,k=>{const d=dir[k],den=cross(d,e);if(Math.abs(den)<1e-10)return;
    const t=numerator/den,h=cross(a,d)/den;if(t>0&&h>=0&&h<=1)out[k]=Math.min(out[k],t);});
  }
  return out;
 };
 const boneHull=obstacles.map(b=>b.kind==='tissue'?undefined:hull(b.polygon)),boneNorm=boneHull.map(h=>h?.length&&h.length>=3?normals(h).map(n=>({n,v:support(h,n)})):[]);
 const fixed=input.map(q=>{
  const inBone=obstacles.filter(b=>inside(q.center,b.polygon)).map(x=>x.id),cortex:Plane[]=[],bad:string[]=[];
  for(let j=0;j<obstacles.length;j++){
   const b=obstacles[j],ns=boneNorm[j];if(!ns.length)continue;
   let best=-Infinity,normal:P=[1,0],c=0;
   for(const n of ns){const v=n.v+b.clearanceMm,g=dot(q.center,n.n)-v;if(g>best){best=g;normal=n.n;c=v;}}
   if(best<=eps){bad.push(q.id+'/'+b.id);continue;}
   cortex.push({n:mul(normal,-1),c:-c});
  }
  const cap=new Float64Array(N).fill(Infinity);
  for(const b of obstacles)if(b.kind==='tissue'){const ts=rays(q.center,b.polygon);for(let j=0;j<N;j++)cap[j]=Math.min(cap[j],ts[j]-b.clearanceMm);}
  for(let j=0;j<N;j++)for(const p of cortex){const v=dot(p.n,dir[j]);if(v>1e-9)cap[j]=Math.min(cap[j],(p.c-dot(q.center,p.n))/v);}
  const outerTerms=dir.map(d=>planes.map(p=>{const v=dot(p.n,d),base=dot(center,p.n);return {v,base,span:p.c-base,relative:dot(q.center,p.n)};}).filter(t=>t.v>1e-9));
  return {inBone,bad,cap,outerTerms,outerCap:new Float64Array(N),scale:NaN};
 });
 const desired=input.reduce((s,q)=>s+q.targetAreaMm2,0);let scale=1,iterations=0;
 for(let pass=0;pass<50;pass++){
  iterations=pass+1;let residual=0,filled=0,change=0;
  const poly=polygons(),boxes=poly.map(bounds);
  for(let k=0;k<input.length;k++){
   const i=pass%2?input.length-1-k:k,q=input[i],stat=fixed[i],inOther=input.flatMap((M,j)=>j!==i&&inside(q.center,poly[j],boxes[j])?[M.id]:[]),inBone=stat.inBone;
   if(inOther.length||inBone.length){for(const j of inOther){const id=q.id+'/'+j;if(!conflicts.includes(id))conflicts.push(id);}for(const j of inBone){const id=q.id+'/'+j;if(!boneConflicts.includes(id))boneConflicts.push(id);}
    filled+=Math.min(q.targetAreaMm2,area(current[i]));continue;}
   for(const id of stat.bad)if(!boneConflicts.includes(id))boneConflicts.push(id);
   if(stat.scale!==scale){
    for(let j=0;j<N;j++){let x=Infinity;for(const p of stat.outerTerms[j])x=Math.min(x,(p.base+p.span*scale-p.relative)/p.v);stat.outerCap[j]=x;}
    stat.scale=scale;
   }
   const cap=Array.from(stat.outerCap);
   for(let j=0;j<poly.length;j++)if(j!==i){const ts=rays(q.center,poly[j]);for(let k=0;k<N;k++)cap[k]=Math.min(cap[k],ts[k]-eps);}
   for(let j=0;j<N;j++)cap[j]=Math.max(.001,Math.min(cap[j],stat.cap[j]));
   let r=cap;
   if(area(cap)>=q.targetAreaMm2){
    const radius=(j:number,delta:number)=>Math.min(Math.max(.001,q.radii[j]+delta),cap[j]);
    const areaAt=(delta:number)=>{let a=0;for(let j=0;j<N;j++)a+=radius(j,delta)*radius((j+1)%N,delta);return a*Math.sin(2*Math.PI/N)*.5;};
    let lo=-Math.max(...q.radii),hi=1;while(areaAt(hi)<q.targetAreaMm2&&hi<65536)hi*=2;
    for(let it=0;it<26;it++){const m=(lo+hi)/2;if(areaAt(m)<q.targetAreaMm2)lo=m;else hi=m;}
    r=q.radii.map((_,j)=>radius(j,(lo+hi)/2));
   }
   change=Math.max(change,...r.map((v,j)=>Math.abs(v-current[i][j])));current[i]=r;poly[i]=dir.map((d,j)=>add(q.center,mul(d,r[j])));boxes[i]=bounds(poly[i]);
   const got=area(r);filled+=Math.min(got,q.targetAreaMm2);residual=Math.max(residual,Math.abs(got/q.targetAreaMm2-1));
  }
  if(residual<1e-5&&change<.015)break;
  if(pass%5===4&&filled<desired)scale*=Math.sqrt(desired/Math.max(1,filled));
 }
 const sections=input.map((q,i)=>({id:q.id,center:q.center,radii:current[i],targetAreaMm2:q.targetAreaMm2,actualAreaMm2:area(current[i]),maxRadialRelativeChange:Math.max(...current[i].map((v,j)=>Math.abs(v/q.radii[j]-1)))}));
 const poly=polygons(),finalCenterConflicts=input.flatMap((q,i)=>input.flatMap((M,j)=>i!==j&&inside(q.center,poly[j])?[q.id+'/'+M.id]:[]));
 return {sections,envelopeScale:scale,maxAreaRelativeResidual:Math.max(...sections.map(x=>Math.abs(x.actualAreaMm2/x.targetAreaMm2-1))),centerConflictPairs:conflicts,finalCenterConflicts,obstacleCenterConflicts:boneConflicts,iterations};
}
