// npx tsx --test tests/anatomy.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnatomyHead,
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
  // V19's flattened muscle has constant signed field at its center (tendon scale).
  // Probe the lateral zero boundary instead: a point 9 mm away is outside the
  // 8 mm belly and inside the 9.76 mm enlarged belly.
  const axis = baseMale.left.gonion.map((v, i) => v - baseMale.left.zygoma[i]);
  const length = Math.hypot(...axis), [ux, uy, uz] = axis.map(v => v / length);
  const lateral = Math.hypot(uy, uz);
  const normal = [lateral, -ux * uy / lateral, -ux * uz / lateral];
  const probe = muscPt.map((v, i) => v + 9 * normal[i]) as [number, number, number];
  const m0 = evaluateTissuesLocal(...probe, baseMale);
  const m1 = evaluateTissuesLocal(...probe, muscular);
  assert.ok(m0.muscle > 0 && m1.muscle < 0, 'muscleMass expands separate zero boundary');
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
    // Runtime refines an unresolved shell rather than suppressing small components.
    const { qa } = buildAnatomyHead(rig, 6.0);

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

test('measured cranial axes, orbital spans and maxillary triangle are consistent', () => {
  for (const sexProfile of ['male', 'female'] as const) {
    for (const breadth of [-1,0,1]) for (const length of [-1,0,1]) for (const vault of [-1,0,1]) {
      for (const midface of [-1, 0, 1]) {
        const r = solveAnatomyRig({sexProfile, breadth, length, vault, midface});
        const c = r.cranial;
        const d = (a: number[], b: number[]) => Math.hypot(...a.map((v,i) => v-b[i]));
        const close = (a: number,b: number) => assert.ok(Math.abs(a-b)<1e-9, `${a} != ${b}`);
        close(r.orbit.separation-r.orbit.width,c.DKB);
        close(r.orbit.separation+r.orbit.width,c.EKB);
        close(r.orbit.height,c.OBH);
        close(d(r.midline.nasion,r.midline.basion),c.BNL);
        close(d(r.midline.nasion,r.midline.prosthion),c.NPH);
        close(d(r.midline.basion,r.midline.prosthion),c.BPL);
        assert.ok(r.midline.prosthion[1] < r.midline.nasion[1]);
      }
    }
    const lo = solveAnatomyRig({sexProfile,breadth:-1});
    const hi = solveAnatomyRig({sexProfile,breadth:1});
    assert.ok(hi.cranial.XCB>lo.cranial.XCB);
    assert.equal(lo.cranial.BBH,hi.cranial.BBH);
    assert.equal(lo.cranial.GOL,hi.cranial.GOL);
    assert.equal(lo.cranial.DKB,hi.cranial.DKB); // no supported conditional size effect
    assert.ok(hi.cranial.ZYB>lo.cranial.ZYB);
  }
});

test('mandibular dimensions are independent; articulated bone retains its own anatomical landmarks', () => {
  const d = (a: number[], b: number[]) => Math.hypot(...a.map((x,i) => x-b[i]));
  const close = (a: number,b: number) => assert.ok(Math.abs(a-b)<1e-9, `${a} != ${b}`);
  for(const sexProfile of ['male','female'] as const) {
    for (const jaw of [-1,1]) for (const jawSpan of [-1,1]) for (const ramus of [-1,1]) for (const jawDepth of [-1,1]) {
      const p={sexProfile,jaw,jawSpan,ramus,jawDepth};
      const rest=solveAnatomyRig(p), open=solveAnatomyRig({...p,jawOpen:1});
      for(const r of [rest,open]) {
        close(d(r.left.condylion,r.right.condylion),r.mandibular.condylarSpan);
        close(d(r.left.gonion,r.right.gonion),r.mandibular.gonialSpan);
        close(d(r.left.condylion,r.left.gonion),
          Math.hypot((r.mandibular.condylarSpan-r.mandibular.gonialSpan)/2,r.mandibular.ramusHeight));
      }
      close(d(rest.left.coronoid,rest.midline.gnathion),d(open.left.coronoid,open.midline.gnathion));
      close(d(rest.left.mentale,rest.right.notch),d(open.left.mentale,open.right.notch));
      assert.deepEqual(rest.left.condyle,open.left.condyle);
      assert.deepEqual(rest.midline.prosthion,open.midline.prosthion);
      assert.deepEqual(rest.mandibular,open.mandibular);
      close(evaluateTissuesLocal(...rest.left.condyle,rest).cranium,
        evaluateTissuesLocal(...rest.left.condyle,open).cranium);
    }
    const lo=solveAnatomyRig({sexProfile,jawSpan:-1});
    const hi=solveAnatomyRig({sexProfile,jawSpan:1});
    assert.ok(hi.mandibular.condylarSpan>lo.mandibular.condylarSpan);
    assert.equal(hi.mandibular.gonialSpan,lo.mandibular.gonialSpan);
    assert.equal(hi.mandibular.ramusHeight,lo.mandibular.ramusHeight);
    const r=solveAnatomyRig({sexProfile,jawOpen:.5});
    const vol=sampleAnatomyVolume(r,4.5);
    const mand=extractAnatomyLayer(vol,'mandible');
    const qa=validateAnatomyMesh(mand,r);
    assert.ok(qa.components===1 && qa.boundaryEdges===0 && qa.nonManifoldEdges===0,'separate mandible solid');
  }
});
