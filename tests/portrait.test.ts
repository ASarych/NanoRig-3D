// Run with the project's existing tsx: node --import tsx --test tests/portrait.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial } from 'three';
import { createSculptedHumanHead, DEFAULT_FACE_MORPHS } from '../src/sculpt';
import { lipProfile, targets, type Portrait } from '../src/portrait';

test('portrait fitting follows landmarks, is reversible and independent of image roll and scale', () => {
  const photo: Portrait = {
    eyeL: [100,100], eyeR: [200,100], nose: [153,159,4], mouthL: [110,208], mouthR: [190,205],
    chin: [148,292], cheekL: [26,127], cheekR: [275,127], jawL: [54,223], jawR: [251,222],
    browL: [97,69], browR: [202,72], wingL: [124,169], wingR: [176,170],
  };
  const { mesh, applyMorphs } = createSculptedHumanHead(new MeshBasicMaterial());
  const pos = mesh.geometry.attributes.position.array;
  const original = pos.slice();
  const field = applyMorphs(DEFAULT_FACE_MORPHS, photo)!;
  assert.ok(pos.every(Number.isFinite));
  assert.ok(Math.max(...Object.values(field.error)) < 3);
  const fitted = pos.slice();
  assert.notDeepEqual(original, fitted);
  applyMorphs(DEFAULT_FACE_MORPHS);
  assert.deepEqual(pos, original);
  const rotated = Object.fromEntries(Object.entries(photo).map(([k,pt]) => {
    const [x,y,z] = pt!;
    return [k,[100+2*x-y, 10+x+2*y, z ?? 0]];
  })) as Portrait;
  applyMorphs(DEFAULT_FACE_MORPHS, rotated);
  assert.deepEqual(pos, fitted);
  assert.throws(() => targets({}));
  assert.throws(() => targets({ ...photo, eyeR: photo.eyeL }));
  assert.throws(() => targets({ ...photo, nose: [NaN,1] }));
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('custom front-disk pins change depth locally and reject invalid inputs', () => {
  const photo: Portrait = {
    eyeL: [100,100], eyeR: [200,100], nose: [150,160], mouthL: [112,205], mouthR: [188,205],
    chin: [150,292], '@-530,31': [81,114,0],
  };
  const { mesh, applyMorphs } = createSculptedHumanHead(new MeshBasicMaterial());
  const m = DEFAULT_FACE_MORPHS;
  const p = mesh.geometry.attributes.position;
  applyMorphs(m,photo);
  const baseline = p.array.slice();
  applyMorphs(m,{...photo,'@-530,31':[81,114,6]});
  let offset = 0;
  for(let i=0;i<p.count;i++) {
    assert.equal(p.getX(i),baseline[i*3]);
    assert.equal(p.getY(i),baseline[i*3+1]);
    offset = Math.max(offset,p.getZ(i)-baseline[i*3+2]);
  }
  assert.ok(offset > .003 && offset < .01);
  assert.throws(()=>targets({...photo,'@999,999':[0,1]}));
  assert.throws(()=>targets({...photo,'@0,0':[0,1,16]}));
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('lip edges taper to a shared corner at either expression extreme', () => {
  const m = DEFAULT_FACE_MORPHS;
  const edge = .205*(1+.34*m.lipWidth);
  const mid = lipProfile(0,m,[]);
  assert.ok(mid[1]>0 && mid[2]>0);
  for (const x of [-edge,edge]) {
    const raised = lipProfile(x,{...m,mouthCurve:1},[]);
    const lowered = lipProfile(x,{...m,mouthCurve:-1},[]);
    assert.deepEqual(raised.slice(1),[0,0]);
    assert.deepEqual(lowered.slice(1),[0,0]);
    assert.ok(raised[0]>lowered[0]);
  }
});
