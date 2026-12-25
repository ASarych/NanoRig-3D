import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { parseAnatomyOBJ, parseTarget } from '../src/anatomy/mesh';
import { buildRiggedHuman, type RigAsset } from '../src/anatomy/rig';
const read=(name:string)=>readFileSync(new URL('../public/anatomy/'+name,import.meta.url),'utf8');
const mesh=parseAnatomyOBJ(read('hm08-body.obj'),g=>g==='body');
const rig:RigAsset=JSON.parse(read('game-rig.json'));
const manifest=JSON.parse(read('morphs.json')) as {assets:Record<string,{gzipBase64:string}>};
assert.equal(mesh.positions.length/3,19158);
assert.equal(new Set(mesh.sourceIds).size,13380);
const material=new THREE.MeshStandardMaterial();
const cases=[{name:'neutral',delta:[],weight:0},...Object.entries(manifest.assets).map(([name,a])=>({name,delta:parseTarget(gunzipSync(Buffer.from(a.gzipBase64,'base64')).toString(),19158),weight:1}))];
for(const c of cases){
 const {human,skeleton,maxDiscardedWeight}=buildRiggedHuman(mesh,rig,[c],material);
 assert.equal(skeleton.bones.length,53);
 const g=human.geometry,p=g.getAttribute('position'),w=g.getAttribute('skinWeight');
 assert.ok(g.boundingBox);
 const height=g.boundingBox!.max.y-g.boundingBox!.min.y;
 assert.ok(height>1.2&&height<2.3,'unexpected height '+height);
 human.updateMatrixWorld(true);
 skeleton.update();
 let maxRestError=0;
 for(let i=0;i<p.count;i++){
   assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
   const original=new THREE.Vector3().fromBufferAttribute(p,i);
   const skinned=human.applyBoneTransform(i,original.clone());
   assert.ok(Number.isFinite(skinned.lengthSq()));
   maxRestError=Math.max(maxRestError,original.distanceTo(skinned));
 }
 assert.ok(maxRestError<1e-5,'rest pose changed geometry');
 console.log(c.name,{height,maxRestError,maxDiscardedWeight});
 g.dispose();skeleton.dispose();
}
material.dispose();
console.log('Anatomy invariants passed');
