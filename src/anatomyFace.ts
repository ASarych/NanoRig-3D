import {solveAnatomyRig, buildAnatomyHeadSkin, type AnatomyInput, type AnatomyRig} from './anatomy.ts';
import {poseFace} from './faceRig.ts';
import {bindFace, type FaceBinding} from './faceSkin.ts';

// Both exterior modes use the same head generator. This path skips postcranial tissue packing.
export function buildFace(input:AnatomyInput) {
  const rig=solveAnatomyRig(input);
  const {skinMesh,qa}=buildAnatomyHeadSkin(rig);
  return {rig,skinMesh,qa,binding:bindFace(rig,skinMesh.positions)};
}

export function faceReport(r:AnatomyRig, positions:Float32Array, binding:FaceBinding, vertices?:number[]) {
  const {joints,meshId,skinIndex,skinWeight}=binding, count=positions.length/3;
  const peak=joints.map(()=>0), samples=joints.map(()=>-1);
  let maxWeightError=0, influenced=0;
  for (let i=0;i<count;i++) {
    let sum=0, active=false;
    for (let t=i*4;t<i*4+4;t++) {
      const j=skinIndex[t],v=skinWeight[t];
      if (v>peak[j]) {peak[j]=v;samples[j]=i;}
      if (j && v) active=true;
      sum+=v;
    }
    if (active) influenced++;
    maxWeightError=Math.max(maxWeightError,Math.abs(1-sum));
  }
  const selected=vertices??[...new Set(samples.filter(i=>i>=0))];
  const rows=selected.map(vertex=>{
    if (vertex>=count) throw Error('Vertex '+vertex+' exceeds the head vertex count '+count);
    const weights:Record<string,number>={};
    for (let t=vertex*4;t<vertex*4+4;t++) if (skinWeight[t]>0)
      weights[joints[skinIndex[t]].name]=skinWeight[t];
    return {vertex,positionMm:Array.from(positions.subarray(vertex*3,vertex*3+3)),weights};
  });
  return {stage:'head',meshId,vertexCount:count,influenced,maxWeightError,
    joints,pose:poseFace(r,joints,r.recipe?.face),vertices:rows};
}
export function inspectFace(input:AnatomyInput, vertices?:number[]) {
  const {rig,skinMesh,qa,binding}=buildFace(input);
  return {...faceReport(rig,skinMesh.positions,binding,vertices),qa};
}
