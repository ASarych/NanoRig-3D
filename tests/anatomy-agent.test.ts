import test from 'node:test';
import assert from 'node:assert/strict';
import {editAnatomy, validateAnatomyParams} from '../src/anatomyRecipe.ts';
import {inspectAnatomy} from '../src/anatomyAgent.ts';
import {solveAnatomyRig} from '../src/anatomy.ts';
import {solveBodyInverse} from '../src/bodyInverse.ts';
import {regionalMuscleGroup} from '../src/muscleDevelopment.ts';
import {siteFatMm, regionalMuscularity} from '../src/bodyComposition.ts';
import type {AnatomyRig} from '../src/anatomy.ts';
import {MUSCLE_VOLUME_FIT} from '../src/bodySoftFit.ts';
import {faceIndex, faceRest} from '../src/faceRig.ts';
import {bindFace} from '../src/faceSkin.ts';
import {faceReport} from '../src/anatomyFace.ts';
import {createFaceScene} from '../src/faceScene.ts';
import * as THREE from 'three';

test('seeded conditional profiles preserve observations and are repeatable', () => {
  const p = validateAnatomyParams({sexProfile:'female',bodyStatureMm:1650,bodyAgeYears:30,bodyWeightKg:80});
  const sample = solveBodyInverse(p,0)!;
  assert.deepEqual(sample,solveBodyInverse(p,0));
  assert.notEqual(sample.predicted.headbreadth,solveBodyInverse(p,1)!.predicted.headbreadth);
  assert.equal(sample.predicted.weightkg,80);
  assert.equal(sample.predicted.stature,1650);
  assert.equal(sample.predicted.ageYears,30);
  assert.ok(Object.keys(MUSCLE_VOLUME_FIT).every(n=>regionalMuscleGroup(n)));
  assert.equal(regionalMuscleGroup('Pronator teres'),'arms');
});

test('saturated priors retain a positive response across measured sites', () => {
  const reference = {sexProfile:'female',bodyStatureMm:1650,bodyAgeYears:30,bodyWeightKg:80} as const;
  const prior = solveBodyInverse(validateAnatomyParams(reference))!;
  const probe = (v:number) => {
    const recipe = editAnatomy({reference,set:{adiposity:v,muscleMass:v}}).state;
    const requested = validateAnatomyParams({...reference,...recipe.edits});
    return {recipe, requested, params:requested, bodyInverse:prior} as AnatomyRig;
  };
  const base=probe(0), next=probe(.02);
  assert.equal(prior.controls.adiposity,1);
  assert.equal(prior.controls.muscleMass,1);
  assert.ok(regionalMuscularity(next,'arm') > regionalMuscularity(base,'arm'));
  for (const k of ['abdomen','thighFront','hip','hand','foot'] as const) {
    assert.ok(siteFatMm(next,k) > siteFatMm(base,k), k);
  }
  assert.equal(siteFatMm(probe(1),'abdomen'),45);
});

test('local femur length holds tibia, forearm and all other postcranial targets', () => {
  const reference = {sexProfile:'female'} as const;
  const ref = solveAnatomyRig(reference);
  const state = editAnatomy({reference,linked:false,set:{femurLength:.5}}).state;
  const local = solveAnatomyRig(state);
  assert.equal(local.postcranial.FBL,418.625);
  assert.notEqual(local.postcranial.FML,ref.postcranial.FML);
  const {FBL, FML} = local.postcranial;
  assert.deepEqual(local.postcranial,{...ref.postcranial,FBL,FML});
  assert.deepEqual(local.feet.left.targets,ref.feet.left.targets);
  const on = editAnatomy({state,linked:true,set:{femurLength:.6}}).state;
  const next = solveAnatomyRig(on);
  assert.ok(next.postcranial.TML > ref.postcranial.TML);
  assert.ok(next.postcranial.TML < ref.postcranial.TML+4);
});

test('one skeleton, four compositions and one independent muscle', () => {
  const state = editAnatomy({reference:{sexProfile:'male'},locks:['skeleton']}).state;
  const base = inspectAnatomy(state);
  const series = [-.5,.5].flatMap(muscleMass=>[-.5,.5].map(adiposity=>
    inspectAnatomy(editAnatomy({state,set:{muscleMass,adiposity}}).state)));
  for (const x of series) assert.deepEqual(x.skeletonMm,base.skeletonMm);
  assert.deepEqual(series[0].muscleTargetsMl,series[1].muscleTargetsMl);
  assert.deepEqual(series[0].siteFatMm,series[2].siteFatMm);
  assert.ok(series[0].siteFatMm.abdomen < series[1].siteFatMm.abdomen);
  const bi = 'Biceps brachii', tri = 'Triceps brachii';
  assert.ok(series[0].muscleTargetsMl.left[bi] < series[2].muscleTargetsMl.left[bi]);
  const set = {bicepsDevelopment:.5,abdominalAdiposity:.5};
  const off = inspectAnatomy(editAnatomy({state,linked:false,set}).state);
  const on = inspectAnatomy(editAnatomy({state,linked:true,set}).state);
  const b = base.muscleTargetsMl.left, x = off.muscleTargetsMl.left;
  assert.ok(x[bi] > b[bi]);
  assert.deepEqual(x,{...b,[bi]:x[bi]});
  assert.deepEqual(off.siteFatMm,{...base.siteFatMm,abdomen:off.siteFatMm.abdomen});
  assert.ok(on.muscleTargetsMl.left[tri] > b[tri]);
  assert.ok(on.siteFatMm.thighFront > base.siteFatMm.thighFront);
});

test('P61 landmarks fit each person and skin remains stable through animation and refitting',()=>{
  const basic=editAnatomy({reference:{sexProfile:'male'}}).state;
  const other=editAnatomy({reference:{sexProfile:'female'},set:{jaw:-.5,midface:.45,nose:.6}}).state;
  const rig=solveAnatomyRig(basic), j=faceRest(rig);
  const report=inspectAnatomy(other).face;
  for(const name of ['cornerLeft','noseTip','eyeRight']) {
    const i=faceIndex(name);
    assert.notDeepEqual(j[i].restMm,report.joints[i].restMm);
  }
  const points=Float32Array.from(j.flatMap(x=>x.restMm));
  const binding=bindFace(rig,points), left=faceIndex('cornerLeft'),right=faceIndex('cornerRight');
  const rows=faceReport(rig,points,binding,[left,right]);
  assert.ok(rows.maxWeightError<1e-6);
  assert.ok(rows.vertices[0].weights.cornerLeft>.5);
  assert.throws(()=>faceReport(rig,points,binding,[points.length]),/vertex count/);
  const head=new THREE.Bone(),scene=createFaceScene(head,rig,points,binding);
  const geometry=new THREE.BufferGeometry(), mat=new THREE.MeshBasicMaterial();
  geometry.setAttribute('position',new THREE.BufferAttribute(points.map(x=>x*.001),3));
  const mesh=scene.add(geometry,mat,'head');
  const point=(i:number)=>mesh.getVertexPosition(i,new THREE.Vector3()).multiplyScalar(1000);
  try {
    head.position.set(.14,1.6,-.2);
    head.rotation.set(.1,.3,.04);
    head.updateMatrixWorld(true);
    const a=point(left),b=point(right);
    const state=editAnatomy({state:basic,linked:false,facePose:{smileLeft:1,blinkLeft:1}}).state;
    scene.apply(state);
    assert.equal(scene.binding(),binding);
    const smile=point(left);
    assert.ok(smile.y-a.y>4 && smile.x-a.x>2);
    assert.ok(b.distanceTo(point(right))<.001);
    head.rotation.y-=.6;
    scene.apply(state);
    assert.ok(smile.distanceTo(point(left))<.001);
    const pin=editAnatomy({state,faceWeights:{meshId:binding.meshId,vertices:{[left]:{head:1}}}}).state;
    scene.apply(pin);
    assert.ok(point(left).distanceTo(a)<.001);
    scene.apply(editAnatomy({state:basic,faceFit:{cornerLeft:{dxMm:1,radius:1.1}}}).state);
    assert.ok(point(left).distanceTo(a)<.001);
    assert.notEqual(scene.binding(),binding);
  } finally {
    scene.dispose();mat.dispose();geometry.dispose();
  }
});
