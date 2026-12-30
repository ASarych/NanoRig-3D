// Actual neutral source-conditioned muscle, fat and skin geometry witness.
import {solveAnatomyRig} from '../../src/anatomy.ts';
import {buildBodySoftTissue} from '../../src/bodySoftTissue.ts';
import {buildBodyEnvelope,buildUnifiedBodyEnvelope,bodyBindingWeights} from '../../src/bodyEnvelope.ts';
const profiles=process.argv.includes('--extremes')?[{sexProfile:'male'},{sexProfile:'female'},{sexProfile:'male',femurLength:1},{sexProfile:'male',muscleMass:1,adiposity:1}]:[{sexProfile:'male'},{sexProfile:'female'}];
const point=(m,i)=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,t)=>a.map(v=>v*t),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.hypot(...a),unit=a=>mul(a,1/(norm(a)||1));
const lerp=(a,b,t)=>add(a,mul(sub(b,a),t)),clamp=t=>Math.max(0,Math.min(1,t));
function topology(m){
 const n=m.positions.length/3,edges=new Map,pa=Int32Array.from({length:n},(_,i)=>i),find=i=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i]}return i;};
 let minArea=Infinity;
 for(let i=0;i<m.indices.length;i+=3){
  const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];pa[find(b)]=find(a);pa[find(c)]=find(a);
  const u=sub(point(m,b),point(m,a)),v=sub(point(m,c),point(m,a));
  const area=norm([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]);minArea=Math.min(minArea,area);
  for(const [x,y] of [[a,b],[b,c],[c,a]]){const k=Math.min(x,y)*n+Math.max(x,y);edges.set(k,(edges.get(k)??0)+1);}
 }
 return {components:new Set(Array.from(pa,(_,i)=>find(i))).size,open:[...edges.values()].filter(x=>x!==2).length,minArea};
}
function nearest(m,p){
 if(!m)return Infinity;
 let d=Infinity;for(let i=0;i<m.positions.length/3;i++)d=Math.min(d,norm(sub(p,point(m,i))));return d;
}
function radial(r,angle){
 const n=r.skin.length,q=((angle/(2*Math.PI)%1+1)%1)*n,i=Math.floor(q),t=q-i;
 return r.skin[i%n]*(1-t)+r.skin[(i+1)%n]*t;
}
function excess(part,p){
 let best=Infinity,bestAxis=Infinity;
 for(let i=0;i<part.rings.length-1;i++){
  const a=part.rings[i],b=part.rings[i+1],d=sub(b.p,a.p),tt=dot(sub(p,a.p),d)/(dot(d,d)||1),t=clamp(tt),c=lerp(a.p,b.p,t),q=sub(p,c);
  const axis=unit(d),axial=Math.abs(dot(q,axis));
  if(tt<0||tt>1){if(axial>12)continue;}
  const u=unit(lerp(a.u,b.u,t)),v=unit(lerp(a.v,b.v,t)),x=dot(q,u),y=dot(q,v),ang=Math.atan2(y,x);
  const radius=radial(a,ang)*(1-t)+radial(b,ang)*t,ex=Math.hypot(x,y)-radius;
  if(axial<bestAxis+1){if(axial<bestAxis-1){best=ex;bestAxis=axial;}else best=Math.min(best,ex);}
 }
 return best;
}
for(const params of profiles){
 const r=solveAnatomyRig(params),s=buildBodySoftTissue(r),e=buildBodyEnvelope(r,s);
 const muscles=s.muscles,parts=e.parts;
 let invalid=0,minArea=Infinity,anchorError=0,unmapped=0,midline=0,bindingError=0;
 const check=(m)=>{const q=topology(m);if(q.components!==1||q.open||!m.positions.every(Number.isFinite)||q.minArea<1e-7)invalid++;minArea=Math.min(minArea,q.minArea);};
 for(const m of muscles){
  check(m);for(const t of m.tendonMeshes)check(t);
  for(const a of [m.origin,m.insertion]){const d=nearest(s.boneMeshes.get(a.bone),a.point);if(!Number.isFinite(d))unmapped++;else anchorError=Math.max(anchorError,d);}
  const sign=m.side==='left'?1:-1;
  for(let j=0;j<m.positions.length;j+=3){midline=Math.max(midline,-sign*m.positions[j]);
   const w=bodyBindingWeights(r,[m.positions[j],m.positions[j+1],m.positions[j+2]],m.region,m.side);
   bindingError=Math.max(bindingError,Math.abs(w.reduce((v,q)=>v+q[1],0)-1));}
 }
 for(const p of parts){check(p.skinMesh);check(p.fatMesh);}
 let total=0,outside=0,maxExcess=0;const outsideGroups={};
 for(const m of muscles){
  let candidate=parts.filter(p=>
    p.id==='torso'&&(m.region==='torso'||m.region==='hip'||m.region==='shoulder')||
    p.side===m.side&&(p.id.endsWith('.arm')&&['upperArm','forearm','shoulder','torso'].includes(m.region)||
      p.id.endsWith('.leg')&&['thigh','calf','hip'].includes(m.region)));
  for(let i=0;i<m.positions.length/3;i+=3){
   const p=point(m,i),d=Math.min(...candidate.map(q=>excess(q,p)));total++;
   if(d>3){outside++;outsideGroups[m.name]=(outsideGroups[m.name]??0)+1;if(Number.isFinite(d))maxExcess=Math.max(maxExcess,d);}
  }
 }
 const unified=buildUnifiedBodyEnvelope(r,e),skinTopo=topology(unified.skin),fatTopo=topology(unified.fat);
 let fieldTotal=0,fieldOutside=0,fieldMax=0,fieldGroups={};
 for(const m of muscles)for(let i=0;i<m.positions.length/3;i+=3){
  const d=unified.skinField(point(m,i));fieldTotal++;if(d>3){fieldOutside++;fieldMax=Math.max(fieldMax,d);fieldGroups[m.name]=(fieldGroups[m.name]??0)+1;}
 }
 for(let i=0;i<unified.skin.positions.length/3;i+=97){
  const w=unified.binding(point(unified.skin,i));bindingError=Math.max(bindingError,Math.abs(w.reduce((n,x)=>n+x[1],0)-1));
 }
 const musclesRows=muscles.filter(x=>x.side==='left').map(m=>({name:m.name,region:m.region,targetMl:m.volumeTargetMl,actualMl:m.actualVolumeMl,bellyLengthMm:m.bellyLengthMm,origin:m.origin,insertion:m.insertion,shiftMm:m.maxBellyShiftMm,volumeModel:m.volumeModel}));
 console.log(JSON.stringify({params,muscles:muscles.length,tendons:muscles.reduce((n,m)=>n+m.tendonMeshes.length,0),muscleVertices:muscles.reduce((n,m)=>n+m.positions.length/3,0),parts:parts.length,skinVertices:parts.reduce((n,p)=>n+p.skinMesh.positions.length/3,0),fatVertices:parts.reduce((n,p)=>n+p.fatMesh.positions.length/3,0),invalid,minArea,anchorError,unmapped,midline,bindingError,maxVolumeRelativeError:Math.max(...muscles.map(m=>Math.abs(m.actualVolumeMl/m.volumeTargetMl-1))),fat:s.fatThicknessMm,boneVolumes:s.boneVolumes,girths:e.girths,sourceGirths:Object.fromEntries(Object.keys(e.girths).map(k=>[k,e.sourceTargets[k]])),coverage:{total,outside,maxExcess,outsideGroups},unified:{stepMm:unified.stepMm,skinVertices:unified.skin.positions.length/3,skinTriangles:unified.skin.indices.length/3,fatVertices:unified.fat.positions.length/3,fatTriangles:unified.fat.indices.length/3,skinTopo,fatTopo,fieldTotal,fieldOutside,fieldMax,fieldGroups},musclesRows}));
}
