import * as THREE from 'three';
import { type AnatomyMesh, type MorphDelta, buildAnatomyGeometry } from './mesh';

type Endpoint = { strategy: 'CUBE'|'MEAN'; cube_name?: string; vertex_indices?: number[]; offset?: number[] };
type BoneDef = {head: Endpoint; tail: Endpoint; parent: string; roll: number};
export type RigAsset = {bones: Record<string,BoneDef>; joints: Record<string,number[]>; weights: Record<string,[number,number][]>};
export type WeightedMorph = {delta: readonly MorphDelta[]; weight:number};

export function buildRiggedHuman(mesh: AnatomyMesh, rig: RigAsset, morphs: readonly WeightedMorph[], material: THREE.Material) {
  const source = mesh.positions.slice();
  for(const {delta,weight} of morphs) for(const d of delta) {
    source[d.index*3]+=d.x*weight;
    source[d.index*3+1]+=d.y*weight;
    source[d.index*3+2]+=d.z*weight;
  }
  function endpoint(e:Endpoint) {
    const ids=e.strategy==='CUBE'?rig.joints[e.cube_name!]:e.vertex_indices;
    if(!ids?.length) throw new Error('Missing joint anchor: '+e.cube_name);
    const v=new THREE.Vector3();
    for(const i of ids) {
      if(!Number.isInteger(i)||i<0||i*3+2>=source.length) throw new Error('Invalid joint vertex');
      v.x+=source[i*3];v.y+=source[i*3+1];v.z+=source[i*3+2];
    }
    v.multiplyScalar(0.1/ids.length);
    if(e.offset) v.add(new THREE.Vector3(e.offset[0],e.offset[2],-e.offset[1]));
    return v;
  }
  const names=Object.keys(rig.bones);
  const bones=names.map(name=>{const b=new THREE.Bone();b.name=name;return b;});
  const index=new Map(names.map((n,i)=>[n,i]));
  const world=names.map(name=>{
    const d=rig.bones[name], h=endpoint(d.head), t=endpoint(d.tail);
    const y=t.clone().sub(h);
    if(y.lengthSq()<1e-12) throw new Error('Zero length bone: '+name);
    y.normalize();
    // Construct a stable local frame, then apply the imported axial roll.
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),y);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),d.roll));
    return new THREE.Matrix4().compose(h,q,new THREE.Vector3(1,1,1));
  });
  const roots:THREE.Bone[]=[];
  names.forEach((name,i)=>{
    const p=rig.bones[name].parent;
    const local=world[i].clone();
    if(p) {
      const pi=index.get(p);
      if(pi===undefined) throw new Error('Missing parent '+p);
      local.premultiply(world[pi].clone().invert());
      bones[pi].add(bones[i]);
    } else roots.push(bones[i]);
    local.decompose(bones[i].position,bones[i].quaternion,bones[i].scale);
  });
  const influences:Array<[number,number][]> = Array.from({length:source.length/3},()=>[]);
  for(const [name,entries] of Object.entries(rig.weights)){
    const bi=index.get(name);
    if(bi===undefined) throw new Error('Unknown weighted bone '+name);
    for(const [vi,w] of entries) if(w>0) {
      if(!influences[vi]||!Number.isFinite(w)) throw new Error('Invalid skin weight');
      influences[vi].push([bi,w]);
    }
  }
  const si=new Uint16Array(mesh.sourceIds.length*4), sw=new Float32Array(si.length);
  let maxDiscardedWeight=0;
  mesh.sourceIds.forEach((id,i)=>{
    const all=influences[id].slice().sort((a,b)=>b[1]-a[1]);
    const top=all.slice(0,4), total=all.reduce((s,v)=>s+v[1],0), sum=top.reduce((s,v)=>s+v[1],0);
    if(!sum) throw new Error('Unweighted surface vertex '+id);
    maxDiscardedWeight=Math.max(maxDiscardedWeight,(total-sum)/total);
    top.forEach(([b,w],j)=>{si[i*4+j]=b;sw[i*4+j]=w/sum;});
  });
  const geometry=buildAnatomyGeometry(mesh,morphs);
  geometry.scale(0.1,0.1,0.1);
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
  const human=new THREE.SkinnedMesh(geometry,material);
  roots.forEach(b=>human.add(b));
  human.updateMatrixWorld(true);
  const skeleton=new THREE.Skeleton(bones);
  human.bind(skeleton);
  human.normalizeSkinWeights();
  human.computeBoundingBox();
  human.computeBoundingSphere();
  return {human,skeleton,bonesByName:new Map(names.map((n,i)=>[n,bones[i]])),maxDiscardedWeight};
}
