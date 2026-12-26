// Run with the project's existing tsx: node --import tsx --test tests/portrait.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial } from 'three';
import { createSculptedHumanHead, DEFAULT_FACE_MORPHS } from '../src/sculpt';
import { targets, type Portrait } from '../src/portrait';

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
  const rotated = Object.fromEntries(Object.entries(photo).map(([k,[x,y,z]]) =>
    [k,[100+2*x-y, 10+x+2*y, z ?? 0]])) as Portrait;
  applyMorphs(DEFAULT_FACE_MORPHS, rotated);
  assert.deepEqual(pos, fitted);
  assert.throws(() => targets({}));
  assert.throws(() => targets({ ...photo, eyeR: photo.eyeL }));
  assert.throws(() => targets({ ...photo, nose: [NaN,1] }));
  mesh.geometry.dispose();
  mesh.material.dispose();
});
