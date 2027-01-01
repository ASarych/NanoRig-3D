import * as THREE from 'three';
import type {AnatomyRig} from './anatomy.ts';
import type {AnatomyRecipe} from './anatomyRecipe.ts';
import type {FaceState} from './facePose.ts';
import {faceIndex, poseFace} from './faceRig.ts';
import {bindFace, skinFace, type FaceBinding, type SkinBinding} from './faceSkin.ts';

type Layer = {mesh:THREE.SkinnedMesh; positions?:Float32Array; kind:'head'|'tongue'|'layer'};

// The existing head is joint zero. Inverse binds map head-local metres to joint-local metres.
// No world-space snapshot, so a refit during a walk does not bake the current animation.
export function createFaceScene(head:THREE.Bone, rig:AnatomyRig, positions:Float32Array, initial:FaceBinding) {
  let binding=initial, state=rig.recipe?.face;
  const bones:THREE.Bone[]=[head];
  for (const joint of binding.joints.slice(1)) {
    const bone=new THREE.Bone();
    bone.name=joint.name;
    bones[joint.parent].add(bone);
    bones.push(bone);
  }
  const inverses=bones.map(()=>new THREE.Matrix4());
  const skeleton=new THREE.Skeleton(bones,inverses);
  const layers:Layer[]=[];
  let mandible:THREE.Object3D | undefined;
  const getBone=(name:string)=>bones[faceIndex(name)];
  function fit() {
    binding.joints.forEach(({restMm:[x,y,z]},i)=>inverses[i].makeTranslation(-x*.001,-y*.001,-z*.001));
    if (mandible) {
      const [x,y,z]=binding.joints[faceIndex('jaw')].restMm;
      mandible.position.set(-x*.001,-y*.001,-z*.001);
    }
  }
  function pose(face?:FaceState) {
    const transforms=poseFace(rig,binding.joints,face);
    for (let i=1;i<bones.length;i++) {
      const {localMm:[x,y,z],rotation}=transforms[i];
      bones[i].position.set(x*.001,y*.001,z*.001);
      bones[i].quaternion.fromArray(rotation);
    }
    head.updateWorldMatrix(true,false);
    head.updateMatrixWorld(true);
  }
  function setWeights(layer:Layer) {
    const g=layer.mesh.geometry;
    let b:SkinBinding=binding;
    if (layer.kind==='layer') b=skinFace(rig,binding.joints,layer.positions!);
    if (layer.kind==='tongue') {
      b=binding.tongue;
      const a=g.getAttribute('position');
      for (let i=0;i<binding.tongue.positions.length;i++) a.array[i]=binding.tongue.positions[i]*.001;
      a.needsUpdate=true;
      g.computeVertexNormals();
    }
    for (const name of ['skinIndex','skinWeight'] as const) {
      const existing=g.getAttribute(name);
      if (existing) {
        existing.array.set(b[name]);
        existing.needsUpdate=true;
      } else g.setAttribute(name,new THREE.BufferAttribute(b[name],4));
    }
  }
  function add(geometry:THREE.BufferGeometry, material:THREE.Material,
    kind:Layer['kind'], source?:Float32Array) {
    const mesh=new THREE.SkinnedMesh(geometry,material);
    const layer={mesh,positions:source,kind};
    layers.push(layer);
    setWeights(layer);
    mesh.bind(skeleton,new THREE.Matrix4());
    mesh.frustumCulled=false;
    head.add(mesh);
    return mesh;
  }
  fit();
  pose(state);
  return {
    add, getBone,
    attachJaw(obj:THREE.Object3D) {mandible=obj;getBone('jaw').add(obj);fit();},
    binding:()=>binding,
    apply(recipe:AnatomyRecipe) {
      const next=recipe.face;
      if (JSON.stringify([next?.fit,next?.weights])!==JSON.stringify([state?.fit,state?.weights])) {
        binding=bindFace(rig,positions,next??{});
        fit();
        layers.forEach(setWeights);
      }
      pose(next);
      rig.recipe=recipe;
      state=next;
    },
    dispose() {skeleton.dispose();},
  };
}
