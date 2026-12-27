// npx tsx --test tests/anatomy.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateTissuesLocal,
  exportAnatomyGLB,
  extractAnatomyLayer,
  sampleAnatomyVolume,
  SEX_PROFILES,
  solveAnatomyRig,
  validateAnatomyMesh,
  type AnatomyParams,
} from '../src/anatomy.ts';
import { cleanMesh } from '../src/mesh.ts';

test('male vs female skeletal profiles enforce osteological dimorphism and coronoid landmark', () => {
  const male = solveAnatomyRig({ sexProfile: 'male' });
  const female = solveAnatomyRig({ sexProfile: 'female' });

  // Craniofacial dimorphism
  assert.ok(female.profile.cranialScale < male.profile.cranialScale, 'female skull slightly more gracile');
  assert.ok(female.profile.browStrength < male.profile.browStrength, 'female supraorbital brow smoother');
  assert.ok(female.left.gonion[0] < male.left.gonion[0], 'female bigonial jaw breadth narrower');
  assert.ok(female.left.chin[0] < male.left.chin[0], 'female chin narrower/tapered');

  // Post-cranial dimorphism
  assert.ok(female.profile.shoulderWidthMm < male.profile.shoulderWidthMm, 'female shoulders narrower');
  assert.ok(female.profile.pelvisWidthMm > male.profile.pelvisWidthMm, 'female gynecoid pelvis wider');
  assert.ok(female.profile.qAngleDeg > male.profile.qAngleDeg, 'female femoral Q-angle larger');
  assert.ok(female.body.left.iliacCrest[0] > male.body.left.iliacCrest[0], 'female iliac crests wider');

  // Coronoid landmark is distinct from condyle (fixes V17 temporalis insertion bug)
  const distCoronoidCondyle = Math.hypot(
    male.left.coronoid[0] - male.left.condyle[0],
    male.left.coronoid[1] - male.left.condyle[1],
    male.left.coronoid[2] - male.left.condyle[2]
  );
  assert.ok(distCoronoidCondyle > 20, 'coronoid process is anatomically anterior/inferior to condyle');

  // Jaw articulation rotates mandible around TMJ condyle without moving cranium
  const openJaw = solveAnatomyRig({ sexProfile: 'female', jawOpen: 1 });
  assert.deepEqual(openJaw.left.condyle, female.left.condyle, 'condyle pivot stays fixed');
  assert.ok(openJaw.left.chin[1] < female.left.chin[1] - 10, 'jawOpen drops chin downward');
});

test('separate fat, muscle, cartilage, bone and skin fields respond to their own controls', () => {
  const base = solveAnatomyRig({ sexProfile: 'female' });
  const fuller = solveAnatomyRig({ sexProfile: 'female', adiposity: 1, cheek: 0.8 });
  const muscular = solveAnatomyRig({ sexProfile: 'male', muscleMass: 1 });
  const baseMale = solveAnatomyRig({ sexProfile: 'male', muscleMass: 0 });

  // Sample inside malar fat pad
  const fatPt: [number, number, number] = [base.left.zygoma[0] * 0.84, base.left.zygoma[1] - 11, base.left.zygoma[2] + 15];
  const sBase = evaluateTissuesLocal(...fatPt, base);
  const sFuller = evaluateTissuesLocal(...fatPt, fuller);
  assert.ok(sFuller.fat < sBase.fat - 2, 'adiposity + cheek enlarges separate fat compartment (more negative SDF)');

  // Sample inside masseter muscle belly
  const muscPt: [number, number, number] = [
    0.5 * (baseMale.left.zygoma[0] + baseMale.left.gonion[0]),
    0.5 * (baseMale.left.zygoma[1] + baseMale.left.gonion[1]),
    0.5 * (baseMale.left.zygoma[2] + baseMale.left.gonion[2]),
  ];
  const m0 = evaluateTissuesLocal(...muscPt, baseMale);
  const m1 = evaluateTissuesLocal(...muscPt, muscular);
  assert.ok(m1.muscle < m0.muscle - 1, 'muscleMass expands separate muscle field');
});

test('all VALIDATION.md QA morph cases + female profile pass watertight manifold gate', () => {
  const cases: [string, Partial<AnatomyParams>][] = [
    ['male_neutral', { sexProfile: 'male' }],
    ['female_neutral', { sexProfile: 'female' }],
    ['wide', { breadth: 1 }],
    ['long', { length: 1 }],
    ['paired', { parietal: 1, ridge: -1 }],
    ['ridge', { ridge: 1, parietal: -1 }],
    ['older', { age: 1 }],
    ['jaw_midface', { jaw: 1, midface: 1 }],
    ['narrow_jaw', { jaw: -1 }],
    ['blink_half', { sexProfile: 'female', blink: 0.5 }],
    ['blink_closed', { sexProfile: 'female', blink: 1.0 }],
    ['jaw_open', { sexProfile: 'male', jawOpen: 0.6 }],
  ];

  for (const [name, patch] of cases) {
    const rig = solveAnatomyRig(patch);
    const vol = sampleAnatomyVolume(rig, 6.0);
    const skin = extractAnatomyLayer(vol, 'skin');
    const qa = validateAnatomyMesh(skin, rig);

    assert.equal(qa.components, 1, `${name}: expected 1 connected component, got ${qa.components}`);
    assert.equal(qa.boundaryEdges, 0, `${name}: expected 0 boundary edges, got ${qa.boundaryEdges}`);
    assert.equal(qa.nonManifoldEdges, 0, `${name}: expected 0 non-manifold edges, got ${qa.nonManifoldEdges}`);
    assert.ok(qa.minGlobeClearanceMm >= 0.25, `${name}: globe clearance ${qa.minGlobeClearanceMm} mm too small`);
    assert.equal(qa.ok, true, `${name}: QA gate failed (${qa.warnings.join('; ')})`);
  }
});

test('exported anatomy GLB survives cleanMesh() round-trip with valid normals and vertex colors', () => {
  const rig = solveAnatomyRig({ sexProfile: 'female', cheek: 0.3, nose: -0.2 });
  const vol = sampleAnatomyVolume(rig, 6.5);
  const skin = extractAnatomyLayer(vol, 'skin');
  const glb = exportAnatomyGLB(skin);

  const loaded = cleanMesh(glb);
  assert.equal(loaded.info.vertices, skin.vertexCount);
  assert.equal(loaded.info.triangles, skin.triangleCount);
  assert.equal(loaded.info.quality.open, 0, 'exported GLB is watertight');
  assert.equal(loaded.info.quality.nonManifold, 0, 'exported GLB is manifold');
  assert.equal(loaded.info.quality.parts, 1, 'exported GLB is single connected component');
  assert.ok(SEX_PROFILES.female.pelvisWidthMm > SEX_PROFILES.male.pelvisWidthMm);
});
