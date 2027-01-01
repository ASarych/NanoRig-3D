import {Matrix4,Quaternion,Vector3} from 'three';
import {solveAnatomyRig, buildAnatomyHeadSkin, type AnatomyInput, type AnatomyRig, type ExtractedMesh} from './anatomy.ts';
import {faceIndex,poseFace} from './faceRig.ts';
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

// Match the glTF inverse binds in head-local millimetres. Inspect the actual
// four-weight blend, including any manual pins or bone transforms.
export function posedSkin(binding:FaceBinding,rest:Float32Array,pose:ReturnType<typeof poseFace>){
  const world:Matrix4[]=[],unit=new Vector3(1,1,1);
  for(let i=0;i<binding.joints.length;i++){
    const parent=binding.joints[i].parent,{localMm,rotation}=pose[i];
    const mat=new Matrix4().compose(new Vector3(...localMm),new Quaternion(...rotation),unit);
    if(parent>=0)mat.premultiply(world[parent]);
    world.push(mat);
  }
  const centers=['eyeLeft','eyeRight'].map(name=>new Vector3().setFromMatrixPosition(world[faceIndex(name)]));
  const links=world.map((mat,i)=>{
    const [x,y,z]=binding.joints[i].restMm;
    return mat.multiply(new Matrix4().makeTranslation(-x,-y,-z)).elements;
  });
  const {skinIndex,skinWeight}=binding,positions=new Float32Array(rest.length);
  let maxSq=0,moved=0;
  for(let i=0,j=0;i<rest.length;i+=3,j+=4){
    const x=rest[i],y=rest[i+1],z=rest[i+2];
    let a=0,b=0,c=0;
    for(let k=j;k<j+4;k++){
      const w=skinWeight[k];if(!w)continue;
      const e=links[skinIndex[k]];
      a+=w*(x*e[0]+y*e[4]+z*e[8]+e[12]);
      b+=w*(x*e[1]+y*e[5]+z*e[9]+e[13]);
      c+=w*(x*e[2]+y*e[6]+z*e[10]+e[14]);
    }
    positions[i]=a;positions[i+1]=b;positions[i+2]=c;
    const d=(a-x)**2+(b-y)**2+(c-z)**2;
    if(d>.01**2)moved++;
    maxSq=Math.max(maxSq,d);
  }
  return {positions,centers,movedVertices:moved,maxTravelMm:Math.sqrt(maxSq)};
}

export function poseQuality(r:AnatomyRig,mesh:ExtractedMesh,result:ReturnType<typeof posedSkin>){
  const {positions:p,centers,movedVertices,maxTravelMm}=result;
  const {positions:rest,indices}=mesh;
  let nearest=Infinity,inside=0,largest=0,smallest=Infinity;
  for(let k=0;k<p.length;k+=3){
    let d=Infinity;
    for(const eye of centers)d=Math.min(d,(p[k]-eye.x)**2+(p[k+1]-eye.y)**2+(p[k+2]-eye.z)**2);
    nearest=Math.min(d,nearest);
    if(d<r.orbit.radius**2)inside++;
  }
  function sq(a:Float32Array,i:number,j:number){
    return (a[i]-a[j])**2+(a[i+1]-a[j+1])**2+(a[i+2]-a[j+2])**2;
  }
  function edge(i:number,j:number){
    const base=sq(rest,i,j);
    if(base<.03**2)return;
    const value=sq(p,i,j)/base;
    largest=Math.max(largest,value);
    smallest=Math.min(smallest,value);
  }
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
    edge(a,b);edge(b,c);edge(c,a);
  }
  return {movedVertices,maxTravelMm,minGlobeClearanceMm:Math.sqrt(nearest)-r.orbit.radius,
    verticesInsideGlobes:inside,minEdgeRatio:Math.sqrt(smallest),maxEdgeRatio:Math.sqrt(largest)};
}

export function inspectFace(input:AnatomyInput, vertices?:number[]) {
  const {rig,skinMesh,qa,binding}=buildFace(input);
  const report=faceReport(rig,skinMesh.positions,binding,vertices);
  const motion=posedSkin(binding,skinMesh.positions,report.pose);
  return {...report,qa,poseQA:poseQuality(rig,skinMesh,motion),
    vertices:report.vertices.map(v=>({...v,posedMm:Array.from(motion.positions.subarray(v.vertex*3,v.vertex*3+3))}))};
}
