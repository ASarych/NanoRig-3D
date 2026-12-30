import {solveAnatomyRig,buildAnatomyHead,solveHeadSkinReference,buildAnatomyHeadBones,extractAnatomyLayer} from '../../src/anatomy.ts';
import {buildHeadCartilage} from '../../src/headCartilage.ts';
import {faceMuscleReference} from '../../src/faceMuscles.ts';
const sexProfile=process.argv.includes('female')?'female':'male',r=solveAnatomyRig({sexProfile}),h=buildAnatomyHead(r,3.5),ref=solveHeadSkinReference(r);
const add=(id,m,layer)=>({id,layer,p:Array.from(m.positions),i:Array.from(m.indices)});
const objects=[add('head.skin',h.skinMesh,'skin')];
for(const p of buildHeadCartilage(r))objects.push(add(p.id,p.mesh,'cartilage'));
if(process.argv.includes('--all-layers')){
 const b=buildAnatomyHeadBones(r);objects.push(add('cranium',b.cranium,'bone'),add('mandible',b.mandible,'bone'),add('head.muscle',extractAnatomyLayer(h.volume,'muscle'),'muscle'),add('head.fat',extractAnatomyLayer(h.volume,'fat'),'fat'));
}
function globe(c,R){
 const p=[],i=[],n=40,m=28;
 for(let j=0;j<=m;j++){const th=Math.PI*j/m;for(let k=0;k<n;k++){const a=2*Math.PI*k/n;p.push(c[0]+R*Math.sin(th)*Math.cos(a),c[1]+R*Math.cos(th),c[2]+R*Math.sin(th)*Math.sin(a));}}
 for(let j=0;j<m;j++)for(let k=0;k<n;k++){const a=j*n+k,b=j*n+(k+1)%n,d=b+n,e=a+n;i.push(a,b,d,a,d,e);}
 return {positions:p,indices:i};
}
// Render-only iris/pupil curve follows the actual eyeball surface,
// not a flat triangle fan that falls below the procedural sphere.
function cap(c,R,rad,offset){
 const p=[c[0],c[1],c[2]+R+offset],i=[],n=40,m=10;
 for(let j=1;j<=m;j++){const r=rad*j/m;for(let k=0;k<n;k++){const a=2*Math.PI*k/n;p.push(c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),c[2]+Math.sqrt(R*R-r*r)+offset);}}
 for(let k=0;k<n;k++)i.push(0,1+k,1+(k+1)%n);
 for(let j=1;j<m;j++)for(let k=0;k<n;k++){const a=1+(j-1)*n+k,b=1+(j-1)*n+(k+1)%n,c=a+n,d=b+n;i.push(a,b,d,a,d,c);}
 return {positions:p,indices:i};
}
for(const s of [-1,1]){
 const o=[s*r.orbit.separation/2,r.orbit.y,r.orbit.z],R=r.orbit.radius;
 objects.push(add('eye.'+s,globe(o,R),'eye'),add('iris.'+s,cap(o,R,R*.47,.16),'iris'),add('pupil.'+s,cap(o,R,R*.18,.23),'pupil'));
}
console.log(JSON.stringify({sexProfile,objects,qa:h.qa,sourceMuscles:faceMuscleReference(r).muscles.map(m=>({name:m.name,packing:m.packing})),
 ref:{...ref,rows:ref.rows.map(q=>({sourceY:q.sourceY,y:q.y,z:q.z,skinMeanMm:q.skinMeanMm,fatMeanMm:q.fatMeanMm,maximumSupport:q.maxSupportResidualMm,skin:q.skin,support:q.support,target:q.target,normalSkin:q.normalSkin}))},midline:r.midline,orbit:r.orbit}));
