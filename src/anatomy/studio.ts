import * as THREE from 'three';
import type { AppearanceConfig, RigInstance } from '../creatures';
import { loadHumanAnatomy } from './assets';

export function createAnatomyStudioRig(assets: Awaited<ReturnType<typeof loadHumanAnatomy>>, initial: AppearanceConfig): RigInstance {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({color:initial.primaryColor,roughness:0.8});
  const clamp=(v:number)=>THREE.MathUtils.clamp(v,-1,1);
  const parameters=(c:AppearanceConfig)=>({
    faceWidth:clamp(c.faceMorphs.faceWidth),jawWidth:clamp(c.faceMorphs.jawWidth),
    noseWidth:clamp(c.faceMorphs.noseWidth),lipWidth:clamp(c.faceMorphs.lipWidth),
    torsoWidth:clamp((c.shoulderWidth-1)*2),chestMuscle:clamp((c.build-1)*2)
  });
  let built=assets.rigged(parameters(initial),material);
  let key=JSON.stringify(parameters(initial));
  const holder=new THREE.Group();
  group.add(holder);
  function attach(){
    const h=built.human;
    h.castShadow=true;h.receiveShadow=true;h.frustumCulled=false;
    h.position.y=-(h.geometry.boundingBox?.min.y??0);
    holder.add(h);
  }
  attach();
  const helper=new THREE.SkeletonHelper(group);
  const instance:RigInstance={
    group,skeleton:built.skeleton,skeletonHelper:helper,bones:Object.fromEntries(built.bonesByName),boneCount:built.skeleton.bones.length,
    update(){ /* neutral geometry inspection; animation retargeting is separate */ },
    applyAppearance(c){
      const p=parameters(c), next=JSON.stringify(p);
      if(next!==key){
        const replacement=assets.rigged(p,material);
        holder.remove(built.human);
        built.human.geometry.dispose();built.skeleton.dispose();
        built=replacement;attach();key=next;
        instance.skeleton=built.skeleton;instance.bones=Object.fromEntries(built.bonesByName);
        // SkeletonHelper caches bone references; refresh its list after rebuilding.
        helper.bones=built.skeleton.bones.slice();
      }
      group.scale.setScalar(c.scale);
      material.color.set(c.primaryColor);
    },
    setWireframe(v){material.wireframe=v;},
    dispose(){built.human.geometry.dispose();built.skeleton.dispose();material.dispose();helper.dispose();}
  };
  instance.applyAppearance(initial,1);
  return instance;
}
