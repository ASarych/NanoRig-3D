// Actual field/raster checks; no source meshes or rendered images are used.
import {solveAnatomyRig,buildAnatomyHeadBones,evaluateBoneFieldsLocal,validateAnatomyMesh} from '../../src/anatomy.ts';
import {cranialCavities,orbitalRimPoints,nasalHalfWidth,maxillaryAlveolarField,maxillaryTargets,mandibularCondyleRadii} from '../../src/cranialCavities.ts';
const sexProfiles=process.argv.filter(v=>v==='male'||v==='female');
const args=process.argv.includes('--extremes')?[-1,0,1]:[0];
const nearest=(m,p)=>{
 let d=Infinity; for(let i=0;i<m.positions.length;i+=3)d=Math.min(d,Math.hypot(m.positions[i]-p[0],m.positions[i+1]-p[1],m.positions[i+2]-p[2]));
 return d;
};
const fmt=x=>Number(x.toFixed(4));
for(const sexProfile of sexProfiles.length?sexProfiles:['male','female'])for(const morph of args){
 const r=solveAnatomyRig({sexProfile,breadth:morph,vault:morph,length:morph}),d=cranialCavities(r),o=d.orbit,n=d.nasal;
 const {cranium,mandible}=buildAnatomyHeadBones(r);
 const cq=validateAnatomyMesh(cranium,r),mq=validateAnatomyMesh(mandible,r);
 const cr=(x,y,z)=>evaluateBoneFieldsLocal(x,y,z,r).cranium;
 const jaw=(x,y,z)=>evaluateBoneFieldsLocal(x,y,z,r).mandible;
 const rim=orbitalRimPoints(o);
 let globeMin=Infinity,globehits=0;
 for(let i=0;i<=30;i++)for(let j=0;j<60;j++){
  const th=Math.PI*i/30,ph=2*Math.PI*j/60,rad=r.orbit.radius;
  const p=[o.centerX+rad*Math.sin(th)*Math.cos(ph),o.centerY+rad*Math.cos(th),r.orbit.z+rad*Math.sin(th)*Math.sin(ph)];
  const v=cr(...p);globeMin=Math.min(globeMin,v);if(v<0)globehits++;
 }
 let canalMin=Infinity;
 for(let i=0;i<=20;i++) {
  const p=o.apex.map((v,k)=>v+(o.canalEnd[k]-v)*i/20);
  canalMin=Math.min(canalMin,cr(...p));
 }
 let noseWidth=0,noseMin=Infinity;
 for(let i=1;i<100;i++){
  const y=n.bottomY+(n.topY-n.bottomY)*i/100;
  noseWidth=Math.max(noseWidth,2*nasalHalfWidth(n,y));
  noseMin=Math.min(noseMin,cr(0,y,n.bottomZ+(n.topZ-n.bottomZ)*i/100+2));
 }
 const c=r.left.condyle,[rx,ry,rz]=mandibularCondyleRadii(r);
 const condyle=[[-rx,0,0],[rx,0,0],[0,ry,0],[0,0,-rz],[0,0,rz]].map(q=>c.map((x,i)=>x+q[i]));
 const a=maxillaryAlveolarField(0,0,0,r),z=a.back,p=r.midline.prosthion;
 const maxPoint=[a.width/2,p[1]+5,z];
 const jawHits=Array.from({length:mandible.vertexCount},(_,i)=>[mandible.positions[i*3],mandible.positions[i*3+1],mandible.positions[i*3+2]]).reduce((v,p)=>v+(cr(...p)<-.15?1:0),0);
 const skullHits=Array.from({length:cranium.vertexCount},(_,i)=>[cranium.positions[i*3],cranium.positions[i*3+1],cranium.positions[i*3+2]]).reduce((v,p)=>v+(jaw(...p)<-.15?1:0),0);
 console.log(JSON.stringify({sexProfile,morph,cranium:{vertices:cq.vertices,components:cq.components,boundary:cq.boundaryEdges,nonmanifold:cq.nonManifoldEdges},
  mandible:{vertices:mq.vertices,components:mq.components,boundary:mq.boundaryEdges,nonmanifold:mq.nonManifoldEdges},
  orbit:{area:fmt(o.area),volume:fmt(o.volume),depth:fmt(o.depth),exponent:fmt(o.exponent),rimField:rim.map(p=>fmt(cr(...p))),rimNearest:rim.map(p=>fmt(nearest(cranium,p))),apexLengths:rim.map(p=>fmt(Math.hypot(...p.map((v,i)=>v-o.apex[i])))),globeMin:fmt(globeMin),globehits,canalMin:fmt(canalMin)},
  nasal:{width:fmt(noseWidth),target:fmt(n.width),length:fmt(Math.hypot(n.topY-n.bottomY,n.topZ-n.bottomZ)),apertureFieldMin:fmt(noseMin)},
  maxillary:{...maxillaryTargets(r),actualAlveolarLandmarkNearest:fmt(nearest(cranium,maxPoint)),prosthionNearest:fmt(nearest(cranium,p)),inner:a.inner,length:a.length},
  condyle:{radii:[rx,ry,rz],nearest:condyle.map(p=>fmt(nearest(mandible,p))),field:condyle.map(p=>fmt(jaw(...p))),fossaNearest:condyle.map(p=>fmt(nearest(cranium,p))),coronionNearest:fmt(nearest(mandible,r.left.coronoid))},jawHits,skullHits}));
}
