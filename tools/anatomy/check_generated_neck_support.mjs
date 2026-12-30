// Local head/neck witness reuses actual unchanged full-body trapezius
// output. It does not regenerate the whole body or a synthetic mesh.
import fs from 'node:fs';
import {solveAnatomyRig,FEMALE_90_60_90_PARAMS,sampleHeadSkinVolume,extractAnatomyLayer,evaluateHeadSurfaceLocal,validateAnatomyMesh,solveHeadSkinReference} from '../../src/anatomy.ts';
import {registerHeadNeckSupport} from '../../src/headSkin.ts';
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const rig=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,sexProfile:'female',femurLength:0,adiposity:0,breastVolumeMl:0});
if(JSON.stringify(input.origin)!==JSON.stringify(rig.body.headOrigin))throw Error('Reconstruction does not match the actual body rig');
if(JSON.stringify(input.params)!==JSON.stringify(rig.params))throw Error('Anatomical parameter mismatch');
const p=[],all=[],origin=rig.body.headOrigin,neckY=origin[1]-122*rig.sy;
for(const o of input.objects)for(let i=0;i<o.p.length;i+=3){
 const q=o.p.slice(i,i+3).map((v,j)=>v-origin[j]);all.push(q);
 if(q[1]>=-148*rig.sy-4)p.push(q);
}
registerHeadNeckSupport(rig,p);
const ref=solveHeadSkinReference(rig),above=all.filter(q=>q[1]>=neckY-origin[1]),below=all.filter(q=>q[1]>=-148*rig.sy+5&&q[1]<neckY-origin[1]);
const receipt=q=>{const d=q.map(p=>evaluateHeadSurfaceLocal(...p,rig));return {samples:d.length,outsideGT3mm:d.filter(x=>x>3).length,maxFieldMm:Math.max(-Infinity,...d),outsidePositive:d.filter(x=>x>0).length};};
const top=receipt(above),overlap=receipt(below);
let step=2.5,volume=sampleHeadSkinVolume(rig,step),skinMesh=extractAnatomyLayer(volume,'skin','#dfb89d',(x,y,z)=>evaluateHeadSurfaceLocal(x,y,z,rig)),qa=validateAnatomyMesh(skinMesh,rig);
if(!qa.ok){step=1.8;volume=sampleHeadSkinVolume(rig,step);skinMesh=extractAnatomyLayer(volume,'skin','#dfb89d',(x,y,z)=>evaluateHeadSurfaceLocal(x,y,z,rig));qa=validateAnatomyMesh(skinMesh,rig);}
const out={actualBodyOrigin:origin,sourceActualPoints:all.length,registeredPoints:p.length,headOnlyUpperCoverage:top,overlapHeadCoverage:overlap,headQA:qa,skinStepMm:step,headSkinMaxSupportResidualMm:ref.maxSupportResidualMm,mesh:{id:'head.skin',layer:'skin',p:Array.from(skinMesh.positions,(v,i)=>v+origin[i%3]),i:Array.from(skinMesh.indices)}};
console.log(JSON.stringify(out));
if(top.outsideGT3mm>0||!qa.ok)process.exitCode=1;
