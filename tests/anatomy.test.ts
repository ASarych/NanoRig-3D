// npx tsx --test tests/anatomy.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnatomyHead,
  buildAnatomyHeadBones,
  sampleAnatomyBoneVolume,
  extractAnatomyBoneLayer,
  evaluateBoneFieldsLocal,
  evaluateTissuesLocal,
  exportAnatomyGLB,
  extractAnatomyLayer,
  sampleAnatomyVolume,
  SEX_PROFILES,
  FEMALE_90_60_90_PARAMS,
  solveAnatomyRig,
  solveHeadSkinReference,
  validateAnatomyMesh,
  type AnatomyParams,
  type Vec3,
} from '../src/anatomy.ts';
import { atlasField,axisField,condyleField,foramenMagnumField,sampleUpperCervical } from '../src/upperCervical.ts';
import { hemipelvisMesh, sacrumMesh } from '../src/pelvis.ts';
import { sacralEnvelope,sacralNeuralGeometry } from '../src/sacralNeural.ts';
import { coccyxGeometry } from '../src/coccyx.ts';
import { spineTargets, bodyHeight, sampleVertebra,vertebralEndplates,vertebraWorld,vertebraLocal,vertebraField } from '../src/spine.ts';
import { ribDemographics,ribTargets,ribCurve,ribBasis,ribMesh } from '../src/ribs.ts';
import { clavicleMesh, clavicleCenterline, sampleScapula, scapulaWorld, scapulaField } from '../src/shoulder.ts';
import { sternumMeshes } from '../src/sternum.ts';
import { longBoneMesh, jointSpan, ulnaLength, fibulaLength, difference,dot,cross,vectorUnit } from '../src/postcranial.ts';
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
  assert.ok(female.postcranial.BIB < male.postcranial.BIB, 'Goldman absolute BIB baseline');
  assert.ok(female.postcranial.BIB/female.postcranial.FBL > male.postcranial.BIB/male.postcranial.FBL,
    'relative pelvic breadth differs from absolute breadth');
  assert.equal(female.body.left.iliacCrest[0]*2,female.postcranial.BIB);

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

  // Separate superficial SAT is now a calculated shell, not the old
  // oversized malar ellipsoid. Compare the same independent source station.
  const f0=solveHeadSkinReference(base),f1=solveHeadSkinReference(fuller);
  const q0=f0.rows.reduce((a,b)=>Math.abs(a.y-base.left.zygoma[1])<Math.abs(b.y-base.left.zygoma[1])?a:b);
  const q1=f1.rows.find(q=>q.sourceY===q0.sourceY)!;
  assert.ok(q1.nominalSAT[8]>q0.nominalSAT[8]+.6,'adiposity increases separate local measured SAT');
  assert.ok(q1.skin[8]>q0.skin[8]+.3,'same source cheek station responds to fat');
  assert.ok(Math.abs(q1.normalSkin[8]-q0.normalSkin[8])<.15,'cutis is not multiplied by adiposity');

  // Sample inside masseter muscle belly
  const muscPt: [number, number, number] = [
    0.5 * (baseMale.left.zygoma[0] + baseMale.left.gonion[0]),
    0.5 * (baseMale.left.zygoma[1] + baseMale.left.gonion[1]),
    0.5 * (baseMale.left.zygoma[2] + baseMale.left.gonion[2]),
  ];
  // V19's flattened muscle has constant signed field at its center (tendon scale).
  // Probe the measured lateral zero boundary: relaxed full thickness 11.83 mm,
  // half-width 5.915 mm, and independent muscularity expands it to 7.216 mm.
  const axis = baseMale.left.gonion.map((v, i) => v - baseMale.left.zygoma[i]);
  const length = Math.hypot(...axis), [ux, uy, uz] = axis.map(v => v / length);
  const lateral = Math.hypot(uy, uz);
  const normal = [lateral, -ux * uy / lateral, -ux * uz / lateral];
  const probe = muscPt.map((v, i) => v + 6.6 * normal[i]) as [number, number, number];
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
  const {skinMesh:skin}=buildAnatomyHead(rig,6.5);
  const glb = exportAnatomyGLB(skin);

  const loaded = cleanMesh(glb);
  assert.equal(loaded.info.vertices, skin.vertexCount);
  assert.equal(loaded.info.triangles, skin.triangleCount);
  assert.equal(loaded.info.quality.open, 0, 'exported GLB is watertight');
  assert.equal(loaded.info.quality.nonManifold, 0, 'exported GLB is manifold');
  assert.equal(loaded.info.quality.parts, 1, 'exported GLB is single connected component');
  assert.ok(SEX_PROFILES.female.cranialScale < SEX_PROFILES.male.cranialScale);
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


test('postcranial physical bone dimensions and individual meshes survive extreme proportions', () => {
  const close=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
  const d=(a:number[],b:number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const dot=(a:number[],b:number[])=>a.reduce((v,x,i)=>v+x*b[i],0);
  for(const sexProfile of ['male','female'] as const) {
    for(const femurLength of [-1,0,1]) for(const humerusLength of [-1,0,1]) for(const pelvicBreadth of [-1,0,1]) {
      const r=solveAnatomyRig({sexProfile,femurLength,humerusLength,pelvicBreadth});
      assert.equal(r.longBones.length,8);
      assert.equal(r.pairedBones.length,4);
      close(r.body.left.iliacCrest[0]-r.body.right.iliacCrest[0],r.postcranial.BIB);
      assert.ok(r.body.left.hip[1]>r.body.left.knee[1]&&r.body.left.knee[1]>r.body.left.ankle[1]);
      for(const b of [...r.longBones,...r.pairedBones]){
        close(d(b.proximal,b.distal),jointSpan(b));
        const mesh=longBoneMesh(b,20);
        assert.ok(mesh.positions.every(Number.isFinite));
        const count=mesh.positions.length/3;
        // Physical length remains the axial extreme-to-extreme measure. A
        // bilobed distal femur has no artificial central terminal pole.
        const axial=Array.from({length:count},(_,i)=>dot(Array.from(mesh.positions.slice(i*3,i*3+3)),mesh.axis));
        close(Math.max(...axial)-Math.min(...axial),b.lengthMm,1e-3);
        const p=(i:number)=>Array.from(mesh.positions.slice(3*i,3*i+3));
        const diff=(a:number[],c:number[])=>a.map((v,i)=>v-c[i]);
        close(Math.abs(dot(diff(p(mesh.midshaftVertex),p(mesh.midshaftVertex+10)),mesh.ml)),b.midshaftDiameters[0],1e-3);
        close(Math.abs(dot(diff(p(mesh.midshaftVertex+5),p(mesh.midshaftVertex+15)),mesh.ap)),b.midshaftDiameters[1],1e-3);
        if(b.shaftProfile){
          assert.equal(b.shaftProfile.length,5);
          for(let st=0;st<5;st++){
            const v=mesh.shaftVertices[st];
            close(Math.abs(dot(diff(p(v),p(v+10)),mesh.ml)),b.shaftProfile[st].diameters[0],1e-3);
            close(Math.abs(dot(diff(p(v+5),p(v+15)),mesh.ap)),b.shaftProfile[st].diameters[1],1e-3);
          }
        }
        if(b.name==='ulna')close(b.lengthMm,ulnaLength(r.postcranial.RML));
        if(b.name==='fibula')close(b.lengthMm,fibulaLength(r.postcranial.TML));
        if(b.name==='ulna'||b.name==='fibula'){
          const primary=r.longBones.find(x=>x.id===b.id.replace(b.name,b.name==='ulna'?'radius':'tibia'))!;
          const pmesh=longBoneMesh(primary);
          const center=[0,1,2].map(i=>(p(mesh.midshaftVertex)[i]+p(mesh.midshaftVertex+10)[i])/2) as [number,number,number];
          const lateral=dot(difference(center,pmesh.start),pmesh.ml);
          assert.ok(lateral*(b.id.startsWith('left.')?1:-1)*(b.name==='ulna'?-1:1)>0,'paired medial/lateral placement');
        }
        const edge=new Map<string,number>();
        for(let i=0;i<mesh.indices.length;i+=3) for(let j=0;j<3;j++){
          const a=mesh.indices[i+j],c=mesh.indices[i+(j+1)%3];assert.ok(a<count&&c<count&&a!==c);
          const k=a<c?a+':'+c:c+':'+a;edge.set(k,(edge.get(k)||0)+1);
        }
        assert.ok([...edge.values()].every(v=>v===2),'independent bone mesh manifold');
      }
    }
    const lo=solveAnatomyRig({sexProfile,femurLength:-1}),hi=solveAnatomyRig({sexProfile,femurLength:1});
    assert.ok(hi.postcranial.FBL>lo.postcranial.FBL&&hi.body.pelvis[1]>lo.body.pelvis[1]);
    assert.equal(hi.postcranial.HML,lo.postcranial.HML);
    assert.equal(hi.postcranial.BIB,lo.postcranial.BIB);
  }
});


test('pelvic reference dimensions, measured hip registration, obturator and sacral neural openings, and coccyx',()=>{
  let largestWidth=0,largestHeight=0,nearestRim=0;
  const dist=(a:number[],b:number[])=>Math.hypot(...a.map((x,i)=>x-b[i]));
  const close=(a:number,b:number,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
  function topology(mesh:{positions:Float32Array;indices:Uint32Array},expectedEuler:number){
    const n=mesh.positions.length/3;
    const p=Array.from({length:n},(_,i)=>i);
    const find=(i:number)=>{while(p[i]!==i){p[i]=p[p[i]];i=p[i]}return i};
    const edges=new Map<number,number>();
    for(let i=0;i<mesh.indices.length;i+=3) for(let j=0;j<3;j++){
      const a=mesh.indices[i+j],b=mesh.indices[i+(j+1)%3],k=Math.min(a,b)*n+Math.max(a,b);
      assert.ok(a!==b&&a<n&&b<n);p[find(a)]=find(b);edges.set(k,(edges.get(k)||0)+1);
    }
    assert.ok(mesh.positions.every(Number.isFinite));
    assert.equal(new Set(p.map((_,i)=>find(i))).size,1);
    assert.ok([...edges.values()].every(x=>x===2));
    assert.equal(n-edges.size+mesh.indices.length/3,expectedEuler);
  }
  for(const sexProfile of ['male','female'] as const){
    for(const pelvicBreadth of [-1,0,1])for(const femurLength of [-1,0,1])for(const humerusLength of [-1,0,1]){
      const r=solveAnatomyRig({sexProfile,pelvicBreadth,femurLength,humerusLength}),p=r.pelvisAnatomy;
      close(p.crest[0]*2,p.bib);
      close(dist(p.asis,p.psis),p.ibl);
      close(r.body.left.hip[0],p.hip[0]);
      close(r.body.left.hip[0]-r.body.right.hip[0],p.hip[0]*2);
      for(const side of [-1,1] as const){
        const m=hemipelvisMesh(p,side);
        topology(m,0); // one connected closed surface with exactly one through-hole
        const w=m.acetabularWitness,q=p.acetabulum,actualVertices=new Set<string>();
        for(let i=0;i<m.positions.length;i+=3)actualVertices.add([m.positions[i],m.positions[i+1],m.positions[i+2]].join(','));
        const rp=w.rimPoints.map(v=>v.map(Math.fround) as Vec3);
        assert.equal(rp.length,64);for(const v of rp)assert.ok(actualVertices.has(v.join(',')),'exact emitted 3D rim vertex');
        assert.ok(actualVertices.has(w.domePoint.map(Math.fround).join(',')));
        close(dist(rp[0],rp[32]),2*q.radiusAP,.0001);close(dist(rp[16],rp[48]),p.socketHeight,.0001);
        let n=vectorUnit(cross(difference(rp[0],rp[32]),difference(rp[16],rp[48]))),expected=q.normal.map((v,j)=>j===0?v*side:v) as Vec3;
        if(dot(n,expected)<0)n=n.map(v=>-v) as Vec3;
        assert.ok(dot(n,expected)>.99999999,'actual emitted cup plane orientation');
        const lateral=q.app.lateral.map((v,j)=>j===0?v*side:v) as Vec3;
        close(Math.atan2(dot(n,q.app.anterior),dot(n,lateral))*180/Math.PI,q.app.anteversionDeg,.0002);
        close(Math.acos(-dot(n,q.app.up))*180/Math.PI,q.app.inclinationDeg,.0002);
        const hip=p.hip.map((v,j)=>j===0?v*side:v) as Vec3;
        close(dist(w.domePoint,hip),p.socketRadius,.0001);
        assert.ok(w.chartMarginMm>2&&w.minNewWallMm>0&&w.capFaces>1000);

        let max=0;for(let i=0;i<m.positions.length;i+=3)max=Math.max(max,Math.abs(m.positions[i]));
        assert.ok(Math.abs(2*max-p.bib)<2,'outer mesh breadth within grid resolution');
      }
    }
    for(const pelvicBreadth of [-1,0,1]){
      const rig=solveAnatomyRig({sexProfile,pelvicBreadth});
      const mesh=sacrumMesh(rig);
      topology(mesh,-32);
      const iliac=hemipelvisMesh(rig.pelvisAnatomy,1);
      for(let j=0;j<iliac.positions.length;j+=3)
        assert.ok(mesh.evaluate(iliac.positions[j],iliac.positions[j+1],iliac.positions[j+2])>-.05,'sacroiliac medial wall clears actual sacrum');
      const l5=rig.vertebrae[0],l5Sample=sampleVertebra(rig,l5),l5Mesh=extractAnatomyLayer(l5Sample.volume,'bone','#ffffff',l5Sample.evaluate);
      const origin=[rig.body.pelvis[0],rig.body.pelvis[1],rig.body.left.hip[2]];
      for(let j=0;j<l5Mesh.positions.length;j+=3){
        const w=vertebraWorld(l5,Array.from(l5Mesh.positions.slice(j,j+3)) as Vec3);
        const q=w.map((v,i)=>v-origin[i]) as Vec3;
        assert.ok(mesh.evaluate(...q)>-.05,'reciprocal L5/S1 facets clear actual generated bone');
      } // 16 foramina + superior canal + hiatus on one communicating lumen
      const p=rig.pelvisAnatomy,g=sacralNeuralGeometry(p,sexProfile),env=sacralEnvelope(p);
      assert.equal(g.openings.length,16);
      for(const o of g.openings){
        assert.ok(g.outer(...o.center)<.001&&g.outer(...o.center)>-.001);
        assert.ok(g.void(...o.center)<-1);
        const localCenter=env.local(o.center),sign=o.surface==='anterior'?-1:1;
        // Actual projected outer-rim intersection in the physical field,
        // then proximity to an emitted triangle vertex, not input equality.
        const surface=(x:number,s:number)=>{
          const mid=(env.front(s)+env.back(s))/2;let lo=mid,hi=mid+sign*(env.back(s)-env.front(s)+12);
          if(env.fieldLocal(x,s,mid)>0)return undefined;
          for(let j=0;j<26;j++){const v=(lo+hi)/2;if(env.fieldLocal(x,s,v)<0)lo=v;else hi=v;}
          return env.world([x,s,(lo+hi)/2]);
        };
        for(let axis=0;axis<2;axis++){
          let span=0;const target=axis?o.height:o.width;
          for(const direction of [-1,1]){
            let lo=0,hi=target*1.5;
            for(let j=0;j<25;j++){
              const d=(lo+hi)/2,q=surface(localCenter[0]+(axis?0:direction*d),localCenter[1]+(axis?direction*d:0));
              if(q&&g.void(...q)<0)lo=d;else hi=d;
            }
            const d=(lo+hi)/2;span+=d;
            const rim=surface(localCenter[0]+(axis?0:direction*d),localCenter[1]+(axis?direction*d:0))!;
            let nearest=Infinity;
            for(let i=0;i<mesh.positions.length;i+=3)nearest=Math.min(nearest,Math.hypot(mesh.positions[i]-rim[0],mesh.positions[i+1]-rim[1],mesh.positions[i+2]-rim[2]));
            nearestRim=Math.max(nearestRim,nearest);assert.ok(nearest<1.7,'physical aperture rim exists in the emitted mesh');
          }
          if(axis)largestHeight=Math.max(largestHeight,Math.abs(span-target));else largestWidth=Math.max(largestWidth,Math.abs(span-target));
          assert.ok(Math.abs(span-target)<1.1,'projected aperture dimensions');
        }
        for(let j=1;j<o.path.length;j++)for(let k=0;k<=8;k++){
          const a=o.path[j-1],b=o.path[j],v=a.map((x,i)=>x+(b[i]-x)*k/8) as Vec3;
          assert.ok(g.field(...v)>0,'all 16 anatomical paths are genuinely patent');
        }
      }
      for(const x of g.canal)assert.ok(g.field(...x)>0,'continuous central canal');
      for(const x of g.hiatus)assert.ok(g.field(...x)>=0,'open sacral hiatus');
      const c=coccyxGeometry(p,mesh.evaluate);
      assert.equal(c.targets.segmentCount,4);assert.equal(c.meshes.length,2);
      for(const m of c.meshes)topology(m,2);
      close(c.straightLength,c.targets.length,.002);close(c.profileThickness,c.targets.thickness,.005);
      assert.ok(Math.abs(c.surfaceCurvedLength-c.targets.curved)<3,'independent curved contour residual');
      assert.ok(c.sacralClearanceField>.79,'sacral-co1 field clearance');
      const angle=(a:Vec3,b:Vec3)=>Math.acos(Math.max(-1,Math.min(1,a.reduce((s,x,i)=>s+x*b[i],0))))*180/Math.PI;
      close(angle(c.axes[0],c.axes[1]),180-c.targets.firstAngle,.001);
      close(angle(c.axes[0],c.axes[3]),180-c.targets.totalAngle,.001);
      // The source coccygeal width and actual tip endpoints are real mesh extrema.
      let width=0;for(let i=0;i<c.meshes[0].positions.length;i+=3)width=Math.max(width,Math.abs(c.meshes[0].positions[i]));
      close(width*2,c.targets.widths[0],.002);
      const tip=Array.from(c.meshes[1].positions.slice(-3)) as Vec3;
      close(dist(tip,c.ends[3]),0,.002);
      const local=env.local(c.actualSacralEndpoint);assert.ok(local[1]>env.L(306)[1]);
    }
  }
  console.log(`Sacrum: 6 connected 18-opening solids, 96 actual projected neural apertures; max width/height residual ${largestWidth.toFixed(3)}/${largestHeight.toFixed(3)} mm, rim nearest vertex <= ${nearestRim.toFixed(3)} mm; 12 coccygeal solids`);
});

test('named vertebral bodies preserve measured profile, axial spacing and one open central canal',()=>{
  const close=(a:number,b:number,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
  for(const spineReference of [-1,0,1]){
    const r=solveAnatomyRig({spineReference});
    const refs=spineTargets(spineReference);
    assert.equal(r.vertebrae.length,22);
    for(let k=0;k<r.vertebrae.length;k++){
      const b=r.vertebrae[k],d=b.dimensions;
      assert.deepEqual(d,refs[b.id]);
      assert.ok(b.discBelowMm>0&&Object.values(d).every(x=>x>0));
      if(b.discRegistration){
        const p=b.discRegistration,e=vertebralEndplates(b),diff=e.lower.map((x,i)=>x-p.below[i]);
        close(diff.reduce((s,x,i)=>s+x*p.normal[i],0),p.target[1],.001);
        const angle=Math.atan2(e.lowerAP[1],e.lowerAP[2])-Math.atan2(p.ap[1],p.ap[2]);
        close(Math.tan(angle)*p.chord,p.target[0]-p.target[2],.001);
        assert.ok(p.target[0]>0&&p.target[2]>0,'standing anterior/posterior disc clearance');
      }else if(k){
        const p=r.vertebrae[k-1];
        if(p.pitchRad){
          const pe=vertebralEndplates(p),be=vertebralEndplates(b),diff=be.lower.map((x,i)=>x-pe.upper[i]);
          close(diff.reduce((s,x,i)=>s+x*pe.upperNormal[i],0),b.discBelowMm,.001);
        }else{
          close(b.center[1]-p.center[1],(bodyHeight(p.dimensions)+bodyHeight(d))/2+b.discBelowMm);
          assert.ok(b.center[1]-p.center[1]>(Math.max(p.dimensions.VBHa,p.dimensions.VBHp)+Math.max(d.VBHa,d.VBHp))/2);
        }
      }
      const {volume,evaluate}=sampleVertebra(r,b);
      const depth=(d.EPDu+d.EPDl)/2,cz=-depth/2-d.SCD/2;
      for(const y of [-15,0,15])assert.ok(evaluate(0,y,cz)>0,'central lumen must remain empty');
      close(evaluate(d.SCW/2,0,cz),0,0.1);
      const m=extractAnatomyLayer(volume,'bone','#ffffff',evaluate);
      const n=m.positions.length/3,p=Array.from({length:n},(_,i)=>i),edges=new Map<number,number>();
      const find=(i:number)=>{while(p[i]!==i){p[i]=p[p[i]];i=p[i]}return i};
      for(let i=0;i<m.indices.length;i+=3)for(let j=0;j<3;j++){
        const a=m.indices[i+j],c=m.indices[i+(j+1)%3],key=Math.min(a,c)*n+Math.max(a,c);
        assert.ok(a!==c&&a<n&&c<n);p[find(a)]=find(c);edges.set(key,(edges.get(key)||0)+1);
      }
      assert.ok(m.positions.every(Number.isFinite));
      assert.equal(new Set(p.map((_,i)=>find(i))).size,1);
      assert.ok([...edges.values()].every(x=>x===2));
      assert.equal(n-edges.size+m.indices.length/3,0);
      // Process span is close to the observed target. Incompatible cohort mean AP
      // sums can require a longer bone to preserve the central lumen and cortical wall.
      close(m.bounds.max[0]-m.bounds.min[0],d.TPW,1.2);
      const minimumAdmissible=depth+d.SCD+2;
      const ap=m.bounds.max[2]-m.bounds.min[2];
      close(ap,Math.max(d.SPL,minimumAdmissible),2.2);
    }
  }
  const f=solveAnatomyRig({sexProfile:'female',spineReference:1,femurLength:-1});
  assert.equal(f.vertebrae.length,22);
  assert.ok(f.body.headOrigin[1]>f.body.neckBase[1]&&f.body.neckBase[1]>f.body.pelvis[1]);
  const a=solveAnatomyRig({spineReference:-1}),b=solveAnatomyRig({spineReference:1});
  assert.notEqual(a.body.headOrigin[1],b.body.headOrigin[1]);
  assert.deepEqual(a.postcranial,b.postcranial);
});

test('published demographic ribs preserve intrinsic spiral geometry and articulated landmarks',()=>{
  const close=(a:number,b:number,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
  const dist=(a:number[],b:number[])=>Math.hypot(...a.map((x,i)=>x-b[i]));
  const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
  let corrected=0,maxCorrection=0;
  for(const sex of ['male','female'] as const)for(const age of [-1,0,1])for(const mass of [-1,0,1])
    for(const h of [1450,1700,1950])for(let level=1;level<=12;level++){
      const demo=ribDemographics(sex,age,mass,h),p=ribTargets(level,demo),c=ribCurve(p,160);
      const peak=c.local[c.peakIndex],last=c.local.at(-1)!;
      close(last[0],p.Sx);close(last[1],0);close(peak[0],p.Xp*p.Sx);close(peak[1],p.Yp*p.Sx);
      close(Math.max(...c.local.map(v=>v[1])),peak[1]);
      const angle=(a:number[],b:number[])=>Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
      close(angle(c.local[0],c.local[1]),c.proximalAngleUsed,1);
      close(angle(c.local[c.peakIndex-1],peak),0,1);
      close(angle(peak,c.local[c.peakIndex+1]),0,1);
      assert.ok(c.proximalTangentLengthMm>=0&&c.local.every(v=>v.every(Number.isFinite)));
      const correction=Math.abs(c.proximalAngleUsed-p.phi);
      if(correction>1e-7)corrected++;
      maxCorrection=Math.max(maxCorrection,correction);
      for(const side of [-1,1] as const){
        const b=ribBasis(p,side);close(Math.hypot(...b.x),1);close(Math.hypot(...b.y),1);
        close(dot(b.x,b.y),0);close(dot(b.x,b.normal),0);close(dot(b.y,b.normal),0);
      }
    }
  assert.ok(corrected>0&&maxCorrection<1.2,'feasibility correction is bounded');
  // Independent numeric example quoted in the study: 6th rib span of an F50
  // at ages 20 and 90 is approximately 179–197 mm (rounded coefficients).
  const female20={sexFemale01:1 as const,ageYears:20,heightM:1.621,unclampedHeightM:1.621,weightKg:71.3};
  close(ribTargets(6,female20).Sx,179.6,.5);
  close(ribTargets(6,{...female20,ageYears:90}).Sx,197,1.5);
  function closed(mesh:{positions:Float32Array;indices:Uint32Array}){
    const n=mesh.positions.length/3,edges=new Map<number,number>();
    const parent=Array.from({length:n},(_,i)=>i);
    const find=(i:number)=>{while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i};
    let vol=0;
    for(let i=0;i<mesh.indices.length;i+=3){
      const ps=Array.from(mesh.indices.slice(i,i+3),x=>Array.from(mesh.positions.slice(x*3,x*3+3)));
      const [a,b,c]=ps;vol+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
      for(let j=0;j<3;j++){
        const a=mesh.indices[i+j],b=mesh.indices[i+(j+1)%3],k=Math.min(a,b)*n+Math.max(a,b);
        assert.ok(a!==b&&a<n&&b<n);parent[find(a)]=find(b);edges.set(k,(edges.get(k)||0)+1);
      }
    }
    assert.ok(mesh.positions.every(Number.isFinite)&&vol>0);
    assert.ok([...edges.values()].every(x=>x===2));
    assert.equal(new Set(parent.map((_,i)=>find(i))).size,1);
    assert.equal(n-edges.size+mesh.indices.length/3,2);
  }
  for(const sexProfile of ['male','female'] as const){
    for(const ribAge of [-1,0,1]) for(const ribWeight of [-1,0,1]){
      const r=solveAnatomyRig({sexProfile,ribAge,ribWeight});
      assert.equal(r.ribs.length,24);
      for(let i=0;i<24;i+=2){
        const [a,b]=r.ribs.slice(i,i+2);
        close(dist(a.centers[0],a.centers.at(-1)!),a.targets.Sx);
        close(dist(b.centers[0],b.centers.at(-1)!),b.targets.Sx);
        for(let j=0;j<a.centers.length;j++){
          close(a.centers[j][0],-b.centers[j][0]);close(a.centers[j][1],b.centers[j][1]);close(a.centers[j][2],b.centers[j][2]);
        }
        if(ribAge===0||ribWeight===0){closed(ribMesh(a));closed(ribMesh(b));}
        assert.ok(a.registrationOffsetMm===b.registrationOffsetMm&&a.registrationOffsetMm>=0&&a.registrationOffsetMm<18);
        if(ribAge===0&&ribWeight===0)for(const rb of [a,b]){
          const adjacent=r.vertebrae.filter(v=>v.id.startsWith('T')&&Math.abs(Number(v.id.slice(1))-rb.level)<=1),m=ribMesh(rb);
          for(const v of adjacent){const f=vertebraField(v.dimensions,v.id);
            for(let j=0;j<m.positions.length;j+=3){
              const p=Array.from(m.positions.slice(j,j+3)) as Vec3;
              if(Math.abs(p[0])<Math.max(v.dimensions.TPW,v.dimensions.EPWu,v.dimensions.EPWl)/2+5)
                assert.ok(f(...vertebraLocal(v,p))>-.05,'registered rib does not penetrate actual adjacent vertebra field');
            }
          }
        }
      }
      const s=r.sternum,d=s.dimensions;
      close(dist(s.top,s.joint),d.manubriumLength);
      close(dist(s.joint,s.lowerJoint),d.bodyLength);
      close(dist(s.lowerJoint,s.tip),d.xiphoidLength);
      const a=s.top.map((x,i)=>x-s.joint[i]),b=s.lowerJoint.map((x,i)=>x-s.joint[i]);
      close(Math.acos(dot(a,b)/(Math.hypot(...a)*Math.hypot(...b)))*180/Math.PI,d.angleDeg);
      for(const m of sternumMeshes(s))closed(m);
    }
  }
});


test('standing pectoral girdle uses measured local dimensions and connected procedural surfaces',()=>{
  const dist=(a:number[],b:number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const dot=(a:number[],b:number[])=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const close=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
  function closed(m:{positions:Float32Array;indices:Uint32Array}){
    const n=m.positions.length/3,edges=new Map<number,number>(),parent=Array.from({length:n},(_,i)=>i);
    const find=(i:number)=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    let volume=0;
    for(let i=0;i<m.indices.length;i+=3){
      const points=Array.from(m.indices.slice(i,i+3),x=>Array.from(m.positions.slice(3*x,3*x+3)));
      const [a,b,c]=points;volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
      for(let j=0;j<3;j++){
        const u=m.indices[i+j],v=m.indices[i+(j+1)%3];assert.ok(u!==v&&u<n&&v<n);
        const k=Math.min(u,v)*n+Math.max(u,v);edges.set(k,(edges.get(k)||0)+1);parent[find(u)]=find(v);
      }
    }
    assert.ok(m.positions.every(Number.isFinite)&&volume>0);
    assert.ok([...edges.values()].every(v=>v===2));
    assert.equal(new Set(parent.map((_,i)=>find(i))).size,1);
    assert.equal(n-edges.size+m.indices.length/3,2,'solid scapula/clavicle must not have artificial tunnels');
  }
  for(const sexProfile of ['male','female'] as const){
    const cases=[];
    for(const femurLength of [-1,0,1])for(const humerusLength of [-1,0,1])for(const pelvicBreadth of [-1,0,1])for(const spineReference of [-1,0,1]){
      const r=solveAnatomyRig({sexProfile,femurLength,humerusLength,pelvicBreadth,spineReference});cases.push(r);
      const l=r.shoulderGirdle.left,rr=r.shoulderGirdle.right;
      for(const side of ['left','right'] as const){
        const g=r.shoulderGirdle[side],c=g.clavicle,s=g.scapula,d=c.targets;
        close(dist(c.sc,c.ac),d.chord);
        close(dist(s.world[25],c.ac),g.acLandmarkOffset);
        close(dist(g.humeralCenter,r.body[side].shoulder),0);
        close(dist(s.glenoid,g.humeralCenter),g.humeralSupport+g.referenceGap-g.glenoidDepth);
        const cv=clavicleCenterline(c);
        close(dist(cv.position(0),c.sc),0);close(dist(cv.position(1),c.ac),0);
        for(const [a,b,radius] of [[0,cv.inflection,d.medialRadius],[cv.inflection,1,d.lateralRadius]]){
          const p=cv.position(a),q=cv.position(b),mid=cv.position((a+b)/2);
          const center=p.map((v,i)=>(v+q[i])/2),sagitta=dist(mid,center),chord=dist(p,q);
          close(chord**2/(8*sagitta)+sagitta/2,radius);
        }
        const m=clavicleMesh(c);closed(m);
        const v=(i:number)=>Array.from(m.positions.slice(3*i,3*i+3));
        close(Math.abs(dot(v(m.midVertex).map((p,i)=>p-v(m.midVertex+10)[i]),c.anterior)),d.midWidth,1e-3);
        close(Math.abs(dot(v(m.midVertex+5).map((p,i)=>p-v(m.midVertex+15)[i]),c.up)),d.midHeight,1e-3);
        for(let i=0;i<29;i++)close(dist(scapulaWorld(s,s.local[i]),s.world[i]),0);
      }
      for(let i=0;i<29;i++){
        close(l.scapula.world[i][0],-rr.scapula.world[i][0]);
        close(l.scapula.world[i][1],rr.scapula.world[i][1]);close(l.scapula.world[i][2],rr.scapula.world[i][2]);
      }
    }
    cases.sort((a,b)=>a.statureReferenceMm-b.statureReferenceMm);
    for(const r of [cases[0],solveAnatomyRig({sexProfile}),cases.at(-1)!]){
      const s=r.shoulderGirdle.left.scapula;
      const {volume,evaluate}=sampleScapula(r,s);
      const m=extractAnatomyLayer(volume,'bone','#ffffff',evaluate);
      closed(m);
      // The glenoid bowl is an actual concavity rather than a convex head cap.
      const f=scapulaField(s.local);
      assert.ok(f(0,0,0)>0);
    }
  }
});


test('craniovertebral atlas axis and basicranial apertures replace dummy neck bone',()=>{
  const close=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
  function topology(m:{positions:Float32Array;indices:Uint32Array},expectedEuler?:number){
    const n=m.positions.length/3,edges=new Map<number,number>(),parent=Array.from({length:n},(_,i)=>i);
    const find=(i:number)=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    let volume=0;
    for(let i=0;i<m.indices.length;i+=3){
      const [a,b,c]=Array.from(m.indices.slice(i,i+3),x=>Array.from(m.positions.slice(3*x,3*x+3)));
      volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
      for(let j=0;j<3;j++){const u=m.indices[i+j],v=m.indices[i+(j+1)%3],k=Math.min(u,v)*n+Math.max(u,v);
        assert.ok(u!==v&&u<n&&v<n);edges.set(k,(edges.get(k)||0)+1);parent[find(u)]=find(v);}
    }
    assert.ok(m.positions.every(Number.isFinite)&&volume>0);
    assert.ok([...edges.values()].every(v=>v===2));
    assert.equal(new Set(parent.map((_,i)=>find(i))).size,1,'all named anatomy connected');
    if(expectedEuler!==undefined)assert.equal(n-edges.size+m.indices.length/3,expectedEuler);
  }
  for(const sexProfile of ['male','female'] as const){
    for(const spineReference of [-1,0,1]){
      const r=solveAnatomyRig({sexProfile,spineReference}),c=r.craniovertebral,a=c.atlas.dimensions,b=c.axis.dimensions;
      const c3=r.vertebrae.find(v=>v.id==='C3')!;
      close(c.axis.center[1]-b.bodyHeight/2-c3.center[1]-bodyHeight(c3.dimensions)/2,4.94);
      close(c.atlas.center[1]-a.massHeight/2-(c.axis.center[1]+b.bodyHeight/2),c.aaI);
      const basion=r.midline.basion.map((v,i)=>v+r.body.headOrigin[i]);
      close(Math.hypot(...basion.map((v,i)=>v-c.axis.densTip[i])),c.bdi);
      const x=c.skullBase.condyleCenterX,y=c.skullBase.condyleCenterY,z=c.skullBase.condyleCenterZ;
      close(y-c.skullBase.condyleHeight/2+r.body.headOrigin[1]-(c.atlas.center[1]+a.massHeight/2),c.aoI);
      const tan=Math.tan(b.densTilt*Math.PI/180),dy=c.atlas.center[1]-c.axis.center[1];
      const densFrontLocal=-(dy-b.bodyHeight/2)*tan+b.densDepth/2;
      close(c.atlas.center[2]+a.canalAP/2-(c.axis.center[2]+densFrontLocal),c.adI);
      const af=atlasField(a),bf=axisField(c.axis);
      assert.ok(af(0,0,a.canalAP/2-.35)>0&&af(0,0,a.canalAP/2+.35)<0);
      assert.ok(bf(0,dy,densFrontLocal-.3)<0&&bf(0,dy,densFrontLocal+.3)>0);
      for(const y of [-4,0,4]){
        assert.ok(af(0,y,0)>0&&af(a.transverseCenter,y,0)>0&&af(-a.transverseCenter,y,0)>0);
        const cz=-b.bodyDepth/2-b.canalAP/2,tx=b.transverseSpan/2-b.transverseML/2-2.5;
        assert.ok(bf(0,y,cz)>0&&bf(tx,y,c.axis.facetZ)>0&&bf(-tx,y,c.axis.facetZ)>0);
      }
      for(const spec of [c.atlas,c.axis]){
        const {volume,evaluate}=sampleUpperCervical(r,spec),m=extractAnatomyLayer(volume,'bone','#ffffff',evaluate);
        topology(m,-4); // exactly three through openings
        if(spec.id==='C1'){
          close(m.bounds.max[0]-m.bounds.min[0],a.width,.14);
          close(m.bounds.max[2]-m.bounds.min[2],a.depth,.14);
        }else {
          close(m.bounds.max[0]-m.bounds.min[0],b.transverseSpan,.14);
          close(m.bounds.max[1],b.bodyHeight/2+b.densHeight,.17);
        }
      }
      const d=c.skullBase,by=r.midline.basion[1];
      close(foramenMagnumField(d.fmWidth/2,by,d.fmCenterZ-d.fmLength/2+d.fmLength*.4,d,by),0);
      close(foramenMagnumField(0,by,d.fmCenterZ+d.fmLength/2,d,by),0);
      close(foramenMagnumField(0,by,d.fmCenterZ-d.fmLength/2,d,by),0);
      assert.ok(evaluateTissuesLocal(0,by,d.fmCenterZ,r).cranium>0);
      assert.ok(evaluateTissuesLocal(x,y,z,r).cranium<0&&evaluateTissuesLocal(-x,y,z,r).cranium<0);
      assert.ok(condyleField(x,y-d.condyleHeight/2,z,d)<1e-7);
      assert.ok(evaluateTissuesLocal(0,24*r.sy,-22*r.sz,r).cranium>0,'real inner cranial cavity');
      const neck=evaluateTissuesLocal(0,-120,-20,r);
      assert.ok(neck.bone>0&&neck.skin<0,'legacy thick neck core is no longer bone');
      close(r.statureReferenceMm,(sexProfile==='male'?428.5:435.6)+2.72*r.postcranial.FML);
    }
    for(const breadth of [-1,0,1]){
      const r=solveAnatomyRig({sexProfile,breadth});
      topology(extractAnatomyBoneLayer(sampleAnatomyBoneVolume(r),'cranium')); // actual production 2 mm bone grid
    }
  }
});


test('measured hand size, 27 distinct bones per side, source link coordinates and manifold surfaces',async()=>{
  const {distalAnthropometry,handLinkage,handBoneMesh,handWorld}=await import('../src/hand.ts');
  const {mcpNominalGap}=await import('../src/smallJointCartilageFit.ts');
  const {difference,dot,cross}=await import('../src/postcranial.ts');
  const close=(v:number,w:number,t=1e-5)=>assert.ok(Math.abs(v-w)<=t,`${v} != ${w}`);
  const dist=(a:number[],b:number[])=>Math.hypot(...a.map((x,i)=>x-b[i]));
  function validateMesh(m:{positions:Float32Array;indices:Uint32Array},origin:Vec3){
    const n=m.positions.length/3,edges=new Map<number,number>();
    let vol=0;
    const at=(i:number)=>difference(Array.from(m.positions.slice(i*3,i*3+3)) as Vec3,origin);
    for(let k=0;k<m.indices.length;k+=3){
      const [i,j,l]=m.indices.slice(k,k+3),a=at(i),b=at(j),c=at(l);
      assert.ok(Math.hypot(...cross(difference(b,a),difference(c,a)))>1e-8,'nondegenerate face');
      vol+=dot(a,cross(b,c));
      for(const [x,y] of [[i,j],[j,l],[l,i]]){
        const e=Math.min(x,y)*n+Math.max(x,y);edges.set(e,(edges.get(e)||0)+1);
      }
    }
    assert.ok(vol>0&&edges.size>0);
    assert.ok(Array.from(edges.values()).every(v=>v===2));
    assert.equal(n-edges.size+m.indices.length/3,2);
  }
  const h=handLinkage(189,94);
  close(h[0].points[0][0],-.261*94);close(h[2].points[0][1],.458*189);
  close(h[4].points[0][2],-.054*189);
  for(const d of h)for(let i=1;i<4;i++)close(dist(d.points[i],d.points[i-1]),d.lengths[i]);
  let maxCarpalError=0,maxLinkResidual=0;
  for(const sexProfile of ['male','female'] as const){
    const fit=distalAnthropometry(sexProfile,1700);
    assert.ok(fit.handlength>fit.handbreadth&&fit.footlength>fit.handlength);
    for(const femurLength of [-1,0,1])for(const humerusLength of [-1,0,1]){
      const r=solveAnatomyRig({sexProfile,femurLength,humerusLength});
      const l=r.hands.left,rr=r.hands.right;
      for(const side of ['left','right'] as const){
        const h=r.hands[side];
        assert.equal(h.bones.length,27);assert.equal(new Set(h.bones.map(b=>b.id)).size,27);
        assert.equal(h.bones.filter(b=>b.kind==='carpal').length,8);
        assert.equal(h.bones.filter(b=>b.kind==='metacarpal').length,5);
        assert.equal(h.bones.filter(b=>b.kind==='middle').length,4);
        assert.ok(h.registration.maxBoneVsLinkResidualMm<4);
        maxLinkResidual=Math.max(maxLinkResidual,h.registration.maxBoneVsLinkResidualMm);
        for(const b of h.bones){
          const m=handBoneMesh(b);validateMesh(m,b.start);
          const v=(i:number)=>Array.from(m.positions.slice(i*3,i*3+3)) as Vec3;
          assert.ok(m.positions.every(Number.isFinite));
          const projected=(n:Vec3)=>Array.from({length:m.positions.length/3},(_,i)=>dot(difference(v(i),b.start),n));
          if(b.kind==='carpal'){
            for(const [i,n] of [b.axis,b.ml,b.ap].entries()){
              const p=projected(n),span=Math.max(...p)-Math.min(...p);
              maxCarpalError=Math.max(maxCarpalError,Math.abs(span/b.carpalDimensions![i]-1));
              assert.ok(span>b.carpalDimensions![i]*.65&&span<=b.carpalDimensions![i]+.002);
            }
            for(const c of b.clip!)for(let i=0;i<m.positions.length/3;i++)assert.ok(dot(v(i),c.normal)<=c.limit+.001);
          }else{
            close(dist(v(0),v(m.positions.length/3-1)),b.lengthMm,.001);
            for(const [t,ml,ap] of b.stations){
              const o=1+m.ringFractions.indexOf(t)*m.sides;
              close(dist(v(o),v(o+m.sides/2)),ml,.001);
              close(dist(v(o+m.sides/4),v(o+3*m.sides/4)),ap,.001);
            }
          }
        }
        for(let i=0;i<5;i++){
          const d=h.bones.filter(b=>b.digit===i);
          for(let j=1;j<d.length;j++){const target=j===1?mcpNominalGap(sexProfile,0,i):1;assert.ok(Math.abs(dist(d[j-1].end,d[j].start)-target)<.20);}
          assert.ok(dist(h.registration.tip[i],d[d.length-1].end)<1e-6);
        }
        close(dist(h.registration.mcp[2],r.body[side].hand),0);
        const p=handWorld(h,[0,0,0]);close(dist(p,h.origin),0);
      }
      for(let i=0;i<l.bones.length;i++){
        close(l.bones[i].start[0],-rr.bones[i].start[0]);close(l.bones[i].start[1],rr.bones[i].start[1]);close(l.bones[i].start[2],rr.bones[i].start[2]);
      }
      assert.ok((l.registration.tip[0][0]-l.registration.mcp[2][0])>0,'supinated thumb radial/lateral');
    }
  }
  assert.ok(maxCarpalError<.35&&maxLinkResidual<4);
  console.log(`Hand pack: 972 surfaces; maximum clipped carpal extent deficit ${(100*maxCarpalError).toFixed(2)}%; link/direct residual ${maxLinkResidual.toFixed(3)} mm`);
});


test('foot skeletal chain derives heel-to-talus height, metatarsal relations and 26 named bones from measured targets',async()=>{
  const {talocalcanealHeight,metatarsalLengths,ankleHeight,footBoneMesh}=await import('../src/foot.ts');
  const {difference,dot,cross}=await import('../src/postcranial.ts');
  const close=(v:number,w:number,t=1e-5)=>assert.ok(Math.abs(v-w)<=t,`${v} != ${w}`);
  const dist=(a:number[],b:number[])=>Math.hypot(...a.map((x,i)=>x-b[i]));
  for(const sex of ['male','female'] as const){
   const ext=sex==='male'?[64.28,76.60,71.48,70.36,72.56]:[59.92,71.51,66.85,65.70,67.17];
   const p=metatarsalLengths(ext[2],sex);
   const e=Math.sqrt([0,1,3,4].reduce((q,i)=>q+(p[i]-ext[i])**2,0)/4);
   assert.ok(e<1);
  }
  close(talocalcanealHeight('male',450,360)-talocalcanealHeight('male',450,350),-.18);
  close(talocalcanealHeight('female',430,350)-talocalcanealHeight('female',430,340),-.04);
  let meshCount=0,minBoneY=Infinity,maxNavGap=-Infinity,maxCalcGap=0,maxToeResidual=0,maxCalcDeficit=0,maxBasalDeficit=0,maxTarsalDeficit=0,maxCuboidAxisDeficit=0;
  for(const sexProfile of ['male','female'] as const)for(const femurLength of [-1,0,1])for(const pelvicBreadth of [-1,0,1]){
    // FML drives the measured long-bone references; pelvic breadth
    // independently varies the world-frame leg registration.
    const r=solveAnatomyRig({sexProfile,femurLength,pelvicBreadth});
    const L=r.feet.left,R=r.feet.right;
    for(const side of ['left','right'] as const){
      const f=r.feet[side],t=f.targets;
      close(t.tch,talocalcanealHeight(sexProfile,r.postcranial.FML,r.postcranial.TML));
      close(r.body[side].ankle[1],ankleHeight(t,r.longBones.find(b=>b.id===side+'.tibia')!.distalOffset));
      close(f.registration.talarTop[1]-f.registration.calcaneusBottomMm,t.tch);
      close(f.registration.talusNavicularGapMm,.5);
      assert.ok(f.registration.navicularCuneiformGapsMm.every(g=>g>=.49&&g<4));
      maxNavGap=Math.max(maxNavGap,...f.registration.navicularCuneiformGapsMm);
      maxCalcGap=Math.max(maxCalcGap,Math.abs(f.registration.calcaneusCuboidGapMm));
      maxToeResidual=Math.max(maxToeResidual,Math.abs(f.registration.externalToeResidualMm));
      maxCalcDeficit=Math.max(maxCalcDeficit,f.registration.calcanealBodyHeightDeficitMm);
      assert.ok(Math.abs(f.registration.calcaneusCuboidGapMm-.5)<4);
      assert.ok(f.registration.externalToeResidualMm>=0&&f.registration.externalToeResidualMm<12);
      assert.equal(f.bones.length,26);assert.equal(new Set(f.bones.map(b=>b.id)).size,26);
      assert.equal(f.bones.filter(b=>b.kind==='tarsal').length,7);
      const met=f.bones.filter(b=>b.kind==='metatarsal');assert.equal(met.length,5);
      for(let i=0;i<5;i++){
        close(met[i].lengthMm,t.mt[i]);
        close(f.head[i][2]-f.head[0][2],t.headAdvance[i]);
        close(t.headAdvance[i],(sexProfile==='male'?[0,2.4,-2,-11.2,-25.9]:[0,2.2,-1.6,-9.8,-23.4])[i]*t.sl);
        const ray=f.bones.filter(b=>b.digit===i);
        for(let j=1;j<ray.length;j++)close(dist(ray[j-1].end,ray[j].start),.65);
        close(dist(f.tip[i],ray[ray.length-1].end),0);
      }
      assert.ok(Math.abs(f.head[0][0])<Math.abs(f.head[4][0]),'hallux is medial');
      for(const b of f.bones){
        const mesh=footBoneMesh(b),n=mesh.positions.length/3,edges=new Map<number,number>();
        let vol=0;meshCount++;
        const at=(i:number)=>difference(Array.from(mesh.positions.slice(i*3,i*3+3)) as Vec3,b.start);
        for(let k=0;k<mesh.indices.length;k+=3){
          const [i,j,l]=mesh.indices.slice(k,k+3),a=at(i),c=at(j),d=at(l);
          assert.ok(Math.hypot(...cross(difference(c,a),difference(d,a)))>1e-8,'nondegenerate face');
          vol+=dot(a,cross(c,d));
          for(const [x,y] of [[i,j],[j,l],[l,i]]){const e=Math.min(x,y)*n+Math.max(x,y);edges.set(e,(edges.get(e)||0)+1);}
        }
        assert.ok(vol>0);assert.ok([...edges.values()].every(v=>v===2));assert.equal(n-edges.size+mesh.indices.length/3,2);
        assert.ok(mesh.positions.every(Number.isFinite));
        const ys=mesh.positions.filter((_,i)=>i%3===1);minBoneY=Math.min(minBoneY,...ys);
        if(b.id.endsWith('.talus'))close(Math.max(...ys),f.registration.talarTop[1],.001);
        if(b.id.endsWith('.calcaneus'))close(Math.min(...ys),t.heelPad,.001);
        const v=(i:number)=>Array.from(mesh.positions.slice(i*3,i*3+3)) as Vec3;
        if(b.kind!=='tarsal')close(dist(v(0),v(n-1)),b.lengthMm,.001);
        else{
          const z=Array.from({length:n},(_,i)=>dot(difference(v(i),b.start),b.axis)),span=Math.max(...z)-Math.min(...z);
          if(b.id.endsWith('.cuboid'))maxCuboidAxisDeficit=Math.max(maxCuboidAxisDeficit,1-span/t.cuboid[0]);
          else close(span,b.lengthMm,.001);
        }
        for(const q of b.sections){
          const o=1+mesh.ringFractions.indexOf(q.t)*mesh.sides;
          const a=dist(v(o),v(o+mesh.sides/2)),c=dist(v(o+mesh.sides/4),v(o+3*mesh.sides/4));
          if(b.kind==='metatarsal'&&q.t<.3){
            assert.ok(a<=q.width+.002&&c<=q.height+.002);
            maxBasalDeficit=Math.max(maxBasalDeficit,1-a/q.width,1-c/q.height);
          }else if(b.kind!=='tarsal'){close(a,q.width,.001);close(c,q.height,.001);}
          else if(b.clip?.length){
            // Compare projected section spans, since cuboidal oblique
            // faces naturally have longer Euclidean boundary chords.
            const diff=(i:number,j:number,n:Vec3)=>Math.abs(dot(difference(v(i),v(j)),n));
            maxTarsalDeficit=Math.max(maxTarsalDeficit,1-diff(o,o+mesh.sides/2,b.ml)/q.width,1-diff(o+mesh.sides/4,o+3*mesh.sides/4,b.up)/q.height);
          }
        }
        for(const p of [...(b.clip??[]),...(b.axialFacetClip??[])])for(let i=0;i<n;i++)assert.ok(dot(v(i),p.normal)<=p.limit+.002);
      }
    }
    for(let i=0;i<L.bones.length;i++){
      close(L.bones[i].start[0],-R.bones[i].start[0]);close(L.bones[i].start[1],R.bones[i].start[1]);close(L.bones[i].start[2],R.bones[i].start[2]);
    }
  }
  assert.ok(minBoneY>=0&&maxNavGap<4);assert.ok(maxBasalDeficit<.25&&maxTarsalDeficit<.20&&maxCuboidAxisDeficit<.20);
  console.log(`Foot pack: ${meshCount} closed surfaces; ground min ${minBoneY.toFixed(3)} mm, max navicular center gap ${maxNavGap.toFixed(3)}, lateral gap ${maxCalcGap.toFixed(3)}, external toe allowance ${maxToeResidual.toFixed(3)}, calcaneal section deficit ${maxCalcDeficit.toFixed(3)} mm, basal/tarsal/cuboid target deficits ${(maxBasalDeficit*100).toFixed(2)}/${(maxTarsalDeficit*100).toFixed(2)}/${(maxCuboidAxisDeficit*100).toFixed(2)}%`);
});

test('source-conditioned knee joint space, patellae and floating hyoid across adult profiles',async()=>{
  const {patellaMesh,hyoidMesh}=await import('../src/kneeHyoid.ts');
  const {boneFrame,tibialRegistration,dot,postcranialReference}=await import('../src/postcranial.ts');
  const {plateauWitness,plateauY}=await import('../src/tibialPlateau.ts');
  const close=(a:number,b:number,eps=.001)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
  function point(m:{positions:Float32Array},i:number){return Array.from(m.positions.slice(i*3,i*3+3)) as Vec3;}
  function values(m:{positions:Float32Array},axis:Vec3,origin:Vec3){
    return Array.from({length:m.positions.length/3},(_,i)=>dot(difference(point(m,i),origin),axis));
  }
  function bounds(m:{positions:Float32Array},axis:Vec3,origin:Vec3):[number,number]{
    const a=values(m,axis,origin);return [Math.min(...a),Math.max(...a)];
  }
  function solid(m:{positions:Float32Array;indices:Uint32Array}){
    const n=m.positions.length/3,edges=new Map<number,number>(),parent=Array.from({length:n},(_,i)=>i);let volume=0;
    const find=(i:number)=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    for(let i=0;i<m.indices.length;i+=3){
      const [a,b,c]=Array.from(m.indices.slice(i,i+3),j=>point(m,j));
      const ab=difference(b,a),ac=difference(c,a),cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      assert.ok(Math.hypot(...cross)>1e-6,'nondegenerate triangles');
      volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
      for(let j=0;j<3;j++){const u=m.indices[i+j],v=m.indices[i+(j+1)%3],k=Math.min(u,v)*n+Math.max(u,v);
        assert.ok(u!==v&&u<n&&v<n);edges.set(k,(edges.get(k)||0)+1);parent[find(u)]=find(v);}
    }
    assert.ok(m.positions.every(Number.isFinite)&&volume>0);
    assert.ok([...edges.values()].every(v=>v===2));assert.equal(new Set(parent.map((_,i)=>find(i))).size,1);
    assert.equal(n-edges.size+m.indices.length/3,2);
    return volume/6;
  }
  let count=0,maxAPDeficit=0,maxPatellarGap=0,minGap=Infinity,maxGap=-Infinity,maxSpineError=0,maxBasinResidual=0;
  for(const sexProfile of ['male','female'] as const)for(const femurLength of [-1,0,1])for(const pelvicBreadth of [-1,0,1]){
    const r=solveAnatomyRig({sexProfile,femurLength,pelvicBreadth}),male=sexProfile==='male',base=postcranialReference(sexProfile);
    const h=r.hyoid,hm=hyoidMesh(h);solid(hm);count++;
    assert.equal(h.vertebralLevel,'C3');
    const c3=r.vertebrae.find(v=>v.id==='C3')!;
    close(h.center[1],c3.center[1]);close(h.tipCenterZ-h.vertebralAnterior,h.vertebralGap);
    const hAP=bounds(hm,[0,0,1],h.center);close(hAP[1]-hAP[0],h.apLength);
    close(point(hm,hm.positions.length/3-1)[0]-point(hm,0)[0],h.tipSpan);
    close(Math.hypot(h.tipSpan/2-h.rootHalf,h.rootZ-h.tipCenterZ),h.greaterLength);
    close(2*Math.atan2(h.tipSpan/2-h.rootHalf,h.rootZ-h.tipCenterZ)*180/Math.PI,h.hornAngle);
    for(const side of ['left','right'] as const){
      const f=r.longBones.find(b=>b.id===side+'.femur')!,t=r.longBones.find(b=>b.id===side+'.tibia')!,p=r.patellae[side];
      const ff=boneFrame(f),tf=boneFrame(t),fm=longBoneMesh(f),tm=longBoneMesh(t),pm=patellaMesh(p);
      solid(fm);solid(tm);const volume=solid(pm);count+=3;
      assert.ok(volume>9000&&volume<30500);
      const gap=dot(difference(p.tibialPlateau,f.distal),tf.axis)-bounds(fm,tf.axis,f.distal)[1];
      close(gap,male?5.7:4.8,.002);minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);
      const reg=tibialRegistration(f,tf.axis,sexProfile,t.proximalOffset,t.tibialPlateau!.referenceY);
      close(dot(difference(t.proximal,f.distal),tf.axis),reg.offset,.002);
      const rim=Array.from({length:20},(_,i)=>difference(point(fm,fm.distalRimVertex+i),f.distal));
      close(Math.max(...rim.map(v=>dot(v,ff.ml)))-Math.min(...rim.map(v=>dot(v,ff.ml))),r.postcranial.FEB);
      const AP=Math.max(...rim.map(v=>dot(v,ff.ap)))-Math.min(...rim.map(v=>dot(v,ff.ap)));
      maxAPDeficit=Math.max(maxAPDeficit,Math.abs(AP-f.knee!.condyleAP));
      assert.ok(AP>f.knee!.condyleAP-1.6);
      const notch=dot(rim[15],ff.ap)-Math.min(...rim.map(v=>dot(v,ff.ap)));
      close(notch,f.knee!.notchDepth,.002);
      const points=plateauWitness(t.tibialPlateau!);
      const sideSign=side==='left'?1:-1;
      const toWorld=([x,y,z]:Vec3)=>t.proximal.map((v,i)=>v+(y-t.proximalOffset)*tf.axis[i]+sideSign*x*tf.ml[i]+z*tf.ap[i]) as Vec3;
      const toLocal=(p:Vec3)=>{const q=difference(p,tm.start);return [sideSign*dot(q,tf.ml),dot(q,tf.axis),dot(q,tf.ap)] as Vec3;};
      const closest=(target:Vec3)=>{
        let at=0,err=Infinity;for(let i=0;i<tm.positions.length/3;i++){const d=Math.hypot(...difference(point(tm,i),target));if(d<err){err=d;at=i;}}
        return {p:toLocal(point(tm,at)),err};
      };
      const actual=points.map(p=>{const q=closest(toWorld(p));maxSpineError=Math.max(maxSpineError,q.err);assert.ok(q.err<.005,'plateau anatomical anchor '+q.err);return q.p;});
      const sp=t.tibialPlateau!,[a,b,v]=actual,cor=sp.coronalSlope*Math.PI/180;
      const normalHeight=(p:Vec3)=>(sp.referenceY-p[1]-Math.tan(cor)*p[0])*Math.cos(cor);
      close(normalHeight(a),sp.medialHeight,.002);close(normalHeight(b),sp.lateralHeight,.002);
      close(Math.hypot(a[0]-b[0],a[1]-b[1]),sp.peakWidth,.002);
      const va=[a[0]-v[0],a[1]-v[1]],vb=[b[0]-v[0],b[1]-v[1]];
      close(Math.acos(dot([va[0],va[1],0],[vb[0],vb[1],0])/Math.hypot(...va)/Math.hypot(...vb))*180/Math.PI,sp.valleyAngle,.01);
      close(actual[4][0]-actual[3][0],r.postcranial.TPB,.002);
      for(const [j,ap,slope] of [[5,sp.medialAP,sp.medialSlope],[7,sp.centralAP,0],[9,sp.lateralAP,sp.lateralSlope]]){
        const q=actual[j],w=actual[j+1];close(w[2]-q[2],ap,.002);
        if(slope)close(Math.atan2(q[1]-w[1],w[2]-q[2])*180/Math.PI,slope,.01);
      }
      const x=-sp.width/4,basin=closest(toWorld([x,plateauY(sp,x,0),0]));
      const observed=(basin.p[1]-(actual[5][1]+actual[6][1])/2)*Math.cos(sp.medialSlope*Math.PI/180);
      maxBasinResidual=Math.max(maxBasinResidual,Math.abs(observed-sp.medialDepth));
      assert.ok(Math.abs(observed-sp.medialDepth)<1.6,'sampled medial basin depth');
      close(p.width,(male?47.68:41.44)*r.postcranial.FEB/base.FEB);
      close(dot(difference(p.center,f.distal),p.lateral),.08*r.postcranial.FEB);
      close(-dot(difference(p.inferiorArticular,p.tibialPlateau),tf.axis)/p.articularLength,.8);
      const distance=Math.min(...Array.from({length:pm.positions.length/3},(_,i)=>Math.hypot(...difference(point(pm,i),p.inferiorArticular))));
      assert.ok(distance<.001,'inferior articular landmark lies on actual surface');
      for(const [axis,target] of [[p.lateral,p.width],[p.superior,p.height],[p.anterior,p.thickness]] as [Vec3,number][]){
        const b=bounds(pm,axis,p.center);close(b[1]-b[0],target);
      }
      const localFem=Array.from({length:fm.positions.length/3},(_,i)=>difference(point(fm,i),f.distal)).filter(v=>dot(v,ff.axis)>-f.knee!.condyleHeight*1.2);
      const patGap=bounds(pm,p.anterior,f.distal)[0]-Math.max(...localFem.map(v=>dot(v,p.anterior)));
      close(patGap,p.gap,.002);maxPatellarGap=Math.max(maxPatellarGap,patGap);
    }
  }
  console.log(`Knee/hyoid: ${count} closed surfaces; tibiofemoral projected gap ${minGap.toFixed(3)}-${maxGap.toFixed(3)} mm, patellofemoral plane gap ${maxPatellarGap.toFixed(3)} mm, sagittal rim AP deficit <= ${maxAPDeficit.toFixed(3)} mm`);
  console.log(`Tibial plateau actual anchors <= ${maxSpineError.toFixed(4)} mm, sampled medial bowl depth residual <= ${maxBasinResidual.toFixed(3)} mm`);
});

test('forward hip relationships generate one connected proximal femur with exact landmarks and shaft',async()=>{
  const {hipTargets,hipLandmarks,proximalFemurField,shaftCenterAt}=await import('../src/hip.ts');
  const {boneFrame,femurHipWorld,dot,cross,vectorUnit,move}=await import('../src/postcranial.ts');
  const close=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
  const distance=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
  // Reproduce source rounded sex-group means using published direct coefficients.
  for(const [sex,L,d] of [['female',390.86,[32.20,16.03,48.04,40.61,57.57,60.54]],['male',422.56,[34.95,10.60,52.64,45.16,62.61,67.58]]] as const){
    const h=hipTargets(sex,L,45),observed=[h.offset,h.anteversion,h.gtDistance,h.fossaDistance,h.ltDistance,h.gtLtDistance];
    observed.forEach((v,i)=>close(v,d[i],.02));
  }
  let count=0,maxLandmarkError=0,maxFoveaError=0,maxSphereError=0,maxNeckError=0,maxLTResidual=0,minTriangleArea=Infinity;
  for(const sexProfile of ['male','female'] as const)for(const femurLength of [-1,0,1])for(const pelvicBreadth of [-1,0,1]){
    const r=solveAnatomyRig({sexProfile,femurLength,pelvicBreadth}),h=r.hips.left,t=h.targets,b=r.longBones.find(b=>b.id==='left.femur')!,L=jointSpan(b);
    close(distance(h.gt,[0,0,0]),t.gtDistance);close(distance(h.lt,[0,0,0]),t.ltDistance);
    close(distance(h.gt,h.lt),t.gtLtDistance);close(distance(h.fossa,[0,0,0]),t.fossaDistance);
    close(-dot(h.gt,h.shaftAxis),t.gtHeight);
    close(Math.hypot(...cross([0,-L,0],h.shaftAxis)),t.offset);
    close(Math.acos(-dot(h.neckAxis,h.shaftAxis))*180/Math.PI,t.neckShaftAngle);
    close(h.actualAnteversion,t.anteversion);close(distance(r.body.left.trochanter,femurHipWorld(b,h.gt)),0);
    const ltError=Math.abs(h.ltAxial-t.ltAxialReference);maxLTResidual=Math.max(maxLTResidual,ltError);
    assert.ok(ltError<4,'independent LT axial source residual kept explicit');
    close(r.pelvisAnatomy.headRadius,t.headDiameter/2);close(r.pelvisAnatomy.socketHeight,r.postcranial.AcH);
    close(r.pelvisAnatomy.socketRadius,Math.max(r.postcranial.AcH/2,t.headDiameter/2+4.19));
    const cutY=.2*b.lengthMm-b.proximalOffset-1,field=proximalFemurField(h,L,cutY,b.shaftProfile![0].diameters);
    const ap=vectorUnit(difference([0,0,1],h.neckAxis.map(v=>v*h.neckAxis[2]) as Vec3)),si=vectorUnit(cross(h.neckAxis,ap));
    const section=(a:Vec3)=>[-1,1].reduce((sum,sign)=>{
      let lo=0,hi=45;
      for(let i=0;i<40;i++){const m=(lo+hi)/2;if(field(...move(h.neckIsthmus,a,sign*m))<0)lo=m;else hi=m;}
      return sum+lo;
    },0);
    const neckErr=Math.max(Math.abs(section(ap)-t.neckAP),Math.abs(section(si)-t.neckSI));
    maxNeckError=Math.max(maxNeckError,neckErr);assert.ok(neckErr<.2);
    const foveaBase=move([0,0,0],h.foveaDirection,t.headDiameter/2-t.foveaDepth);
    close(field(...foveaBase),0,.01);
    assert.ok(field(...move(foveaBase,h.foveaDirection,.6))>0&&field(...move(foveaBase,h.foveaDirection,-.6))<0);
    if(pelvicBreadth!==0)continue; // 6 independent source shapes, both reflected sides
    for(const side of ['left','right'] as const){
      const f=r.longBones.find(b=>b.id===side+'.femur')!,m=longBoneMesh(f),fhip=r.hips[side],ff=boneFrame(f);
      const n=m.positions.length/3,p=(i:number)=>Array.from(m.positions.slice(3*i,3*i+3)) as Vec3,edges=new Map<number,[number,number]>(),par=Array.from({length:n},(_,i)=>i);
      const find=(i:number)=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i];}return i;};
      let volume=0;
      for(let i=0;i<m.indices.length;i+=3){
        const [a,c,d]=Array.from(m.indices.slice(i,i+3),p),normal=cross(difference(c,a),difference(d,a)),area=Math.hypot(...normal);
        minTriangleArea=Math.min(minTriangleArea,area);assert.ok(area>1e-6);
        volume+=dot(a,normal);
        for(let j=0;j<3;j++){const a=m.indices[i+j],v=m.indices[i+(j+1)%3],key=Math.min(a,v)*n+Math.max(a,v),e=edges.get(key)??[0,0];
          e[0]++;e[1]+=a<v?1:-1;edges.set(key,e);par[find(a)]=find(v);}
      }
      assert.ok(volume>0&&m.positions.every(Number.isFinite));
      assert.equal(new Set(par.map((_,i)=>find(i))).size,1);assert.equal(n-edges.size+m.indices.length/3,2);
      assert.ok([...edges.values()].every(([c,o])=>c===2&&o===0),'stitch has shared edges with opposite winding');
      const points=Array.from({length:n},(_,i)=>p(i)),nearest=(q:Vec3)=>Math.min(...points.map(x=>distance(x,femurHipWorld(f,q))));
      for(const q of [fhip.gt,fhip.lt,fhip.fossa]){
        const err=nearest(q);maxLandmarkError=Math.max(maxLandmarkError,err);assert.ok(err<2);
      }
      const depErr=nearest(foveaBase);maxFoveaError=Math.max(maxFoveaError,depErr);assert.ok(depErr<1.5);
      const R=t.headDiameter/2;
      for(const q of points){
        const d=difference(q,f.proximal),local:Vec3=[dot(d,ff.ml)*(side==='left'?1:-1),dot(d,ff.axis),dot(d,ff.ap)],len=Math.hypot(...local);
        const forward=dot(local,fhip.neckAxis);
        // Sample untouched hemisphere away from neck and fovea.
        if(forward<-.25*R&&dot(local,fhip.foveaDirection)<.9*len){
          const err=Math.abs(len-R);maxSphereError=Math.max(maxSphereError,err);assert.ok(err<.35);
        }
      }
      const firstRing=m.shaftVertices[0],center=p(firstRing).map((v,i)=>(v+p(firstRing+10)[i])/2) as Vec3;
      const local=shaftCenterAt(fhip,jointSpan(f),.2*f.lengthMm-f.proximalOffset);
      close(distance(center,femurHipWorld(f,local)),0,.001);
      count++;
    }
  }
  console.log(`Hip: ${count} stitched full femora; nearest GT/LT/DF <= ${maxLandmarkError.toFixed(3)} mm, fovea base <= ${maxFoveaError.toFixed(3)}, untouched head radius error <= ${maxSphereError.toFixed(3)}, analytic neck diameter residual <= ${maxNeckError.toFixed(3)}, axial LT source discrepancy <= ${maxLTResidual.toFixed(3)} mm, min doubled triangle area ${minTriangleArea.toExponential(3)} mm²`);
});

test('measured elbow spool, three humeral fossae, radial dish and real ulnar notches form independent solids',async()=>{
  const {elbowTargets,elbowCenters,distalHumerusField,proximalUlnaField}=await import('../src/elbow.ts');
  const {boneFrame,dot,cross,move,postcranialReference,radialRegistration,vectorUnit}=await import('../src/postcranial.ts');
  const close=(a:number,b:number,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
  let surfaces=0,nearestFossa=0,sourceError=0,minArea=Infinity;
  for(const sexProfile of ['male','female'] as const)for(const humerusLength of [-1,0,1]){
    const r=solveAnatomyRig({sexProfile,humerusLength}),t=elbowTargets(sexProfile,r.postcranial.HEB,postcranialReference(sexProfile).HEB);
    close(t.articularWidth,t.trochWidth+t.capWidth);
    close(t.radialMajor,24.7+.90*2.3/2.1*(t.ridgeDistance-23));close(t.radialMajor-t.radialMinor,1.2);
    close(t.radialDishMajor/t.radialMajor,18.2/24.7);close(t.radialDishMinor/t.radialMinor,16.8/23.5);
    close(Math.tan(t.bendAngle*Math.PI/180)*(t.bendLength-t.distalOffset),t.anteriorOffset);
    assert.ok(t.trochMedialHeight>t.trochGrooveHeight&&t.trochLateralHeight>t.trochGrooveHeight);
    for(const side of ['left','right'] as const){
      const sign=side==='left'?1:-1;
      const h=r.longBones.find(b=>b.id===side+'.humerus')!,rad=r.longBones.find(b=>b.id===side+'.radius')!,u=r.pairedBones.find(b=>b.id===side+'.ulna')!;
      const hf=boneFrame(h),rf=boneFrame(rad),us=u.elbowUlna!;
      const a=radialRegistration(h,rf.axis,rad.proximalOffset);
      close(Math.hypot(...difference(a.head,rad.proximal)),0);
      close(dot(difference(rad.proximal,a.center),rf.axis)-a.support-rad.proximalOffset+t.radialDishDepth,t.radialGap);
      const fieldWitness:{name:string;rim:Vec3;floor:Vec3}[]=[];
      const hField=distalHumerusField(t,us.hCut,us.hDims,fieldWitness);
      assert.equal(fieldWitness.length,3);
      const d=[t.olecranonFossa,t.coronoidFossa,t.radialFossa];
      for(let j=0;j<fieldWitness.length;j++){
        const w=fieldWitness[j];
        close(Math.hypot(...difference(w.floor,w.rim)),d[j][2]);
        close(hField(...w.floor),0,.001);assert.ok(hField(...w.rim)>1);
      }
      const field=proximalUlnaField(us,.2*u.lengthMm-1,u.shaftProfile![0].diameters);
      assert.ok(field(...us.groove)>0,'trochlear notch is physically empty');
      assert.ok(field(us.groove[0],us.groove[1]+2,us.groove[2]-t.trochDepth/2-6)<0,'posterior olecranon wall remains');
      for(const b of [h,rad,u]){
        const m=longBoneMesh(b),n=m.positions.length/3;
        const p=(i:number):Vec3=>Array.from(m.positions.slice(3*i,3*i+3)) as Vec3;
        const parent=Array.from({length:n},(_,i)=>i),root=(i:number)=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i;};
        const e=new Map<number,[number,number]>();let volume=0;
        for(let i=0;i<m.indices.length;i+=3){
          const [v,w,x]=Array.from(m.indices.slice(i,i+3)),a=p(v),bb=p(w),c=p(x),normal=cross(difference(bb,a),difference(c,a));
          const area=Math.hypot(...normal);assert.ok(area>1e-7,'nondegenerate elbow face');minArea=Math.min(minArea,area);
          volume+=dot(difference(a,m.start),cross(difference(bb,m.start),difference(c,m.start)))/6;
          for(const [k,l] of [[v,w],[w,x],[x,v]]){parent[root(k)]=root(l);const key=Math.min(k,l)*n+Math.max(k,l),old=e.get(key)??[0,0];old[0]++;old[1]+=k<l?1:-1;e.set(key,old);}
        }
        assert.ok(volume>0);assert.ok([...e.values()].every(v=>v[0]===2&&v[1]===0));
        assert.equal(n-e.size+m.indices.length/3,2);assert.equal(new Set(parent.map((_,i)=>root(i))).size,1);surfaces++;
        if(b.name==='humerus'){
          const x=Array.from({length:n},(_,i)=>dot(difference(p(i),h.distal),hf.ml));
          const err=Math.abs(Math.max(...x)-Math.min(...x)-r.postcranial.HEB);
          sourceError=Math.max(sourceError,err);assert.ok(err<.001);
          for(const w of fieldWitness){
            const q=move(move(move(h.distal,hf.ml,w.floor[0]*sign),hf.axis,-w.floor[1]),hf.ap,w.floor[2]);
            let closest=Infinity;for(let i=0;i<n;i++)closest=Math.min(closest,Math.hypot(...difference(p(i),q)));
            nearestFossa=Math.max(nearestFossa,closest);assert.ok(closest<1.8);
          }
        }else if(b.name==='radius'){
          close(dot(difference(p(0),m.start),rf.axis),t.radialDishDepth,.001);
          // The actual max head-diameter ring is independent of dish rim.
          const top=1+6*20;
          close(Math.abs(dot(difference(p(top),p(top+10)),rf.ml)),t.radialMinor,.001);
          close(Math.abs(dot(difference(p(top+5),p(top+15)),rf.ap)),t.radialMajor,.001);
        }
      }
    }
  }
  console.log(`Elbow: ${surfaces} closed full surfaces; HEB residual <= ${sourceError.toFixed(3)} mm, fossa floor nearest vertex <= ${nearestFossa.toFixed(3)} mm, min doubled triangle area ${minArea.toExponential(3)} mm²`);
});

test('humeral head uses anatomical-neck chords, independent curvatures and attached tuberosities not a sphere',async()=>{
  const {humeralHeadTargets,headCapPoint,humeralHeadField,humeralTuberosities,capExtreme,humeralShaftCenter}=await import('../src/humeralHead.ts');
  const {boneFrame,dot,cross,move}=await import('../src/postcranial.ts');
  const close=(a:number,b:number,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
  const delta=(a:Vec3,b:Vec3)=>Math.hypot(...difference(a,b));
  let surfaces=0,meshErr=0,grooveErr=0,gtErr=0,ltErr=0,minArea=Infinity;
  for(const sexProfile of ['male','female'] as const)for(const humerusLength of [-1,0,1]){
    const r=solveAnatomyRig({sexProfile,humerusLength}),t=humeralHeadTargets(sexProfile,r.postcranial.HHD);
    const x=t.siDiameter-44.83;
    close(t.siRadius,23.36+.968*2.08/3.92*x);close(t.apRadius,21.81+.880*1.88/3.92*x);
    close(t.apDiameter,41.77+.913*3.44/3.92*x);close(t.thickness,17.55+.763*1.84/3.92*x);
    close(delta(headCapPoint(t,1,0),headCapPoint(t,1,Math.PI)),r.postcranial.HHD);
    close(delta(headCapPoint(t,1,Math.PI/2),headCapPoint(t,1,3*Math.PI/2)),t.apDiameter);
    close(dot(headCapPoint(t,0,0),t.normal)-t.neckPlane,t.thickness);
    close(Math.acos(t.normal[1])*180/Math.PI,t.neckShaftAngle);
    close(Math.atan2(-t.normal[2],-t.normal[0])*180/Math.PI,t.retroversion);
    close(-capExtreme(t,[0,-1,0])[1],t.proximalOffset);
    // The pole's second-order curvature follows the two independent
    // articular radii, not an assumed sphere or deformed asset.
    for(const [theta,diam,R] of [[0,t.siDiameter,t.siRadius],[Math.PI/2,t.apDiameter,t.apRadius]]){
      const u=.001,depth=dot(difference(headCapPoint(t,0,theta),headCapPoint(t,u,theta)),t.normal);
      close((u*diam/2)**2/(2*depth),R,.001);
    }
    for(const side of ['left','right'] as const){
      const b=r.longBones.find(b=>b.id===side+'.humerus')!,f=boneFrame(b),m=longBoneMesh(b),n=m.positions.length/3,sign=side==='left'?1:-1;
      const g=r.shoulderGirdle[side],dir:Vec3=[-dot(g.scapula.glenoidNormal,f.ml)*sign,-dot(g.scapula.glenoidNormal,f.axis),-dot(g.scapula.glenoidNormal,f.ap)];
      close(dot(capExtreme(t,dir),dir),g.humeralSupport,1e-5);
      const w:{floor:Vec3;rim:Vec3}[]=[],field=humeralHeadField(t,b.lengthMm,.2*b.lengthMm-t.proximalOffset-1,b.shaftProfile![0].diameters,w);
      assert.equal(w.length,1);close(delta(w[0].floor,w[0].rim),t.grooveDepth);close(field(...w[0].floor),0,.001);
      const tub=humeralTuberosities(t);close(tub.gtTop[1]-t.top[1],t.gtSuperiorGap);close(humeralShaftCenter(t,b.lengthMm,0)[0],t.medialOffset);
      const p=(i:number):Vec3=>Array.from(m.positions.slice(i*3,i*3+3)) as Vec3;
      const parent=Array.from({length:n},(_,i)=>i),root=(i:number)=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i;};
      const edges=new Map<number,[number,number]>();let volume=0;
      for(let i=0;i<m.indices.length;i+=3){
        const [v,w,x]=Array.from(m.indices.slice(i,i+3)),a=p(v),bb=p(w),c=p(x);
        const area=Math.hypot(...cross(difference(bb,a),difference(c,a)));assert.ok(area>1e-7);minArea=Math.min(minArea,area);
        volume+=dot(difference(a,m.start),cross(difference(bb,m.start),difference(c,m.start)))/6;
        for(const [k,l] of [[v,w],[w,x],[x,v]]){parent[root(k)]=root(l);const key=Math.min(k,l)*n+Math.max(k,l),e=edges.get(key)??[0,0];e[0]++;e[1]+=k<l?1:-1;edges.set(key,e);}
      }
      assert.ok(volume>0);assert.ok([...edges.values()].every(v=>v[0]===2&&v[1]===0));assert.equal(n-edges.size+m.indices.length/3,2);
      assert.equal(new Set(parent.map((_,i)=>root(i))).size,1);surfaces++;
      const nearest=(q:Vec3)=>{
        const world=move(move(move(b.proximal,f.ml,q[0]*sign),f.axis,q[1]),f.ap,q[2]);let e=Infinity;
        for(let i=0;i<n;i++)e=Math.min(e,delta(p(i),world));return e;
      };
      for(const target of [headCapPoint(t,0,0),...Array.from({length:4},(_,i)=>headCapPoint(t,1,i*Math.PI/2))]){
        const e=nearest(target);meshErr=Math.max(meshErr,e);assert.ok(e<1.7);
      }
      const ge=nearest(w[0].floor);grooveErr=Math.max(grooveErr,ge);assert.ok(ge<1.4);
      gtErr=Math.max(gtErr,nearest(tub.gtTop));ltErr=Math.max(ltErr,nearest(tub.ltTip));
    }
  }
  console.log(`Humeral head: ${surfaces} full two-epiphysis bones; actual cap/rim landmark error <= ${meshErr.toFixed(3)}, groove floor <= ${grooveErr.toFixed(3)}, GT/LT projected anchors <= ${gtErr.toFixed(3)}/${ltErr.toFixed(3)} mm, min doubled area ${minArea.toExponential(3)} mm²`);
});

test('ankle source two-sphere trochlea, tibial plafond and malleoli are actual connected calibrated surfaces',async()=>{
 const {talarTargets,trochleaY,ANKLE_GAPS}=await import('../src/ankle.ts');
 const {footBoneMesh}=await import('../src/foot.ts');
 const {boneFrame,dot,difference,cross}=await import('../src/postcranial.ts');
 const close=(a:number,b:number,e=.002)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
 const pts=(m:{positions:Float32Array})=>Array.from({length:m.positions.length/3},(_,i)=>Array.from(m.positions.slice(3*i,3*i+3)) as Vec3);
 function solid(m:{positions:Float32Array;indices:Uint32Array}){
  const p=pts(m),n=p.length,edges=new Map<number,[number,number]>();let vol=0;
  for(let i=0;i<m.indices.length;i+=3){
   const [a,b,c]=m.indices.slice(i,i+3);
   const [x,y,z]=[a,b,c].map(k=>difference(p[k],p[0]));
   assert.ok(Math.hypot(...cross(difference(y,x),difference(z,x)))>1e-10);
   vol+=dot(x,cross(y,z));
   for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=Math.min(u,v)*n+Math.max(u,v),e=edges.get(k)??[0,0];e[0]++;e[1]+=u<v?1:-1;edges.set(k,e);}
  }
  assert.ok(vol>0&&[...edges.values()].every(e=>e[0]===2&&e[1]===0));
  assert.equal(n-edges.size+m.indices.length/3,2);return p;
 }
 let count=0,maxLandmark=0,maxTipResidual=0,maxSpanResidual=0,minStature=Infinity,maxStature=-Infinity;
 for(const sexProfile of ['male','female'] as const)for(const femurLength of [-1,0,1]){
  const r=solveAnatomyRig({sexProfile,femurLength});
  minStature=Math.min(minStature,r.statureProxyMm-r.statureReferenceMm);maxStature=Math.max(maxStature,r.statureProxyMm-r.statureReferenceMm);
  for(const side of ['left','right'] as const){
   const sign=side==='left'?1:-1,foot=r.feet[side],b=foot.bones.find(b=>b.id.endsWith('.talus'))!;
   const tb=r.longBones.find(b=>b.id===side+'.tibia')!,fb=r.pairedBones.find(b=>b.id===side+'.fibula')!,a=tb.ankle!.t;
   const {t,center}=b.trochlea!,expected=talarTargets(sexProfile,foot.targets.talus[3]);
   close(t.rm,expected.rm);close(t.rl,expected.rl);
   close(t.d*t.d+t.intersectionRadius*t.intersectionRadius,t.rm*t.rm);
   close((t.separation-t.d)**2+t.intersectionRadius*t.intersectionRadius,t.rl*t.rl);
   close(t.h*t.h+(t.chord/2)**2,t.intersectionRadius*t.intersectionRadius);
   close(trochleaY(t,0,t.chord/2),t.h);
   const tm=solid(footBoneMesh(b)),tp=solid(longBoneMesh(tb)),fp=solid(longBoneMesh(fb));count+=3;
   for(const [x,z] of [[-t.d,0],[t.separation-t.d,0],[0,-t.chord/2],[0,t.chord/2]]){
    const target=[center[0]+sign*x,center[1]+trochleaY(t,x,z),center[2]+z] as Vec3;
    const err=Math.min(...tm.map(p=>Math.hypot(...difference(p,target))));
    maxLandmark=Math.max(maxLandmark,err);assert.ok(err<.005,'actual source dome landmark '+err);
   }
   close(tb.distal[1]-foot.registration.talarTop[1],ANKLE_GAPS.plafond);
   const tf=boneFrame(tb),ff=boneFrame(fb);
   const medial=tp.reduce((q,p)=>dot(difference(p,tb.distal),tf.axis)>dot(difference(q,tb.distal),tf.axis)?p:q);
   const lateral=fp.reduce((q,p)=>dot(difference(p,fb.distal),ff.axis)>dot(difference(q,fb.distal),ff.axis)?p:q);
   close(dot(difference(medial,tb.distal),tf.axis),a.medialTip);
   close(dot(difference(lateral,fb.distal),ff.axis),fb.distalOffset);
   const residual=dot(difference(lateral,medial),tf.axis)-(a.lateralTip-a.medialTip);
   maxTipResidual=Math.max(maxTipResidual,Math.abs(residual));
   assert.ok(Math.abs(residual)<1.5,'intertip offset residual '+residual);
   const medialX=Math.min(...tp.filter(p=>dot(difference(p,tb.distal),tf.axis)>-30).map(p=>sign*dot(difference(p,tb.distal),tf.ml)));
   const lateralX=Math.max(...fp.filter(p=>dot(difference(p,tb.distal),tf.axis)>-30).map(p=>sign*dot(difference(p,tb.distal),tf.ml)));
   const span=lateralX-medialX;maxSpanResidual=Math.max(maxSpanResidual,Math.abs(span-a.malleolarSpanReference));
   assert.ok(span>45&&span<95,'gross ankle width '+span);
  }
 }
 console.log(`Ankle: ${count} closed surfaces, max true dome landmark ${maxLandmark.toFixed(4)} mm, intertip residual ${maxTipResidual.toFixed(3)} mm, malleolar span residual ${maxSpanResidual.toFixed(3)} mm; stature residual ${minStature.toFixed(2)}…${maxStature.toFixed(2)} mm`);
});

test('source-conditioned wrist has three real rim landmarks, separate fossae, true distal radioulnar relation and registered carpals',async()=>{
 const {distalRadiusBreadth,radiusArticularY,ulnaStyloid}=await import('../src/wrist.ts');
 const {boneFrame,difference,dot}=await import('../src/postcranial.ts');
 const close=(a:number,b:number,e=.002)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
 close(distalRadiusBreadth('male',245.7),36.28);
 close(distalRadiusBreadth('female',220.4),32.11);
 close(distalRadiusBreadth('male',260.4,'radiographic'),33.44);
 // Reconstruct the forward slope from independent published sufficient
 // statistics, not the reciprocal of the length-prediction slope.
 const beta=1.3404*(58*3.56**2+75*2.25**2)/(58*12.6**2+75*10.4**2);
 close(distalRadiusBreadth('male',255.7)-36.28,10*beta);
 function section(p:Vec3[],ix:Uint32Array,y:number){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
   const a=p[ix[i+j]],b=p[ix[i+(j+1)%3]],u=(y-a[1])/(b[1]-a[1]);
   if(!(u>=0&&u<=1))continue;
   const x=a[0]+u*(b[0]-a[0]),z=a[2]+u*(b[2]-a[2]);
   x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
  }
  return [x1-x0,z1-z0];
 }
 let maxRim=0,maxGross=0,maxCutML=0,maxCutAP=0,maxHead=0,maxUV=0,maxNotch=0,maxFossa=0,maxLister=0,maxGroove=0;
 for(const sexProfile of ['male','female'] as const)for(const humerusLength of [-1,0,1]){
  const r=solveAnatomyRig({sexProfile,humerusLength,femurLength:-humerusLength});
  for(const side of ['left','right'] as const){
   const sign=side==='left'?1:-1,rad=r.longBones.find(b=>b.id===side+'.radius')!,ul=r.pairedBones.find(b=>b.id===side+'.ulna')!,t=rad.wrist!.t;
   const rm=longBoneMesh(rad),um=longBoneMesh(ul),rf=boneFrame(rad),uf=boneFrame(ul);
   const local=(p:Vec3,b:typeof rad,f:ReturnType<typeof boneFrame>):Vec3=>{
    const q=difference(p,b.distal);return [sign*dot(q,f.ml),-dot(q,f.axis),dot(q,f.ap)];
   };
   const points=(m:typeof rm,b:typeof rad,f:ReturnType<typeof boneFrame>)=>Array.from({length:m.positions.length/3},(_,i)=>local(Array.from(m.positions.slice(i*3,i*3+3)) as Vec3,b,f));
   const a=points(rm,rad,rf),b=points(um,ul,uf);
   const nearest=(p:Vec3[],q:Vec3)=>{
    let at=0,err=Infinity;for(let i=0;i<p.length;i++){const d=Math.hypot(...difference(p[i],q));if(d<err){err=d;at=i;}}return {p:p[at],err};
   };
   const rim=[t.styloid,t.volar,t.dorsal].map(q=>{const w=nearest(a,q);maxRim=Math.max(maxRim,w.err);assert.ok(w.err<.005);return w.p;});
   close(rim[0][0]-rim[1][0],t.artWidth);close(rim[1][2]-rim[2][2],t.apChord);
   close(Math.atan2(rim[1][1]-rim[0][1],rim[0][0]-rim[1][0])*180/Math.PI,t.radialInclination,.01);
   close(Math.atan2(rim[2][1]-rim[1][1],rim[1][2]-rim[2][2])*180/Math.PI,t.palmarTilt,.01);
   close(Math.min(...a.map(p=>p[1])),-rad.distalOffset);
   close(Math.min(...b.map(p=>p[1])),-ul.distalOffset);
   const x=a.filter(p=>p[1]<35).map(p=>p[0]),gross=Math.max(...x)-Math.min(...x);
   maxGross=Math.max(maxGross,Math.abs(gross-t.grossWidth));assert.ok(Math.abs(gross-t.grossWidth)<5);
   for(let i=0;i<3;i++){
    const [w,d]=section(a,rm.indices,t.listerY+3.5*i);
    maxCutML=Math.max(maxCutML,Math.abs(w-t.cut[i][0]));maxCutAP=Math.max(maxCutAP,Math.abs(d-t.cut[i][1]));
    assert.ok(Math.abs(w-t.cut[i][0])<2&&Math.abs(d-t.cut[i][1])<.6);
   }
   const [hw,hd]=section(b,um.indices,0);maxHead=Math.max(maxHead,Math.abs(hw-t.ulnaML),Math.abs(hd-t.ulnaAP));
   assert.ok(Math.abs(hw-t.ulnaML)<.5&&Math.abs(hd-t.ulnaAP)<.5);
   const sty=nearest(b,ulnaStyloid(t));assert.ok(sty.err<.005);
   const pole=nearest(b,[t.headX,-t.seatHeight/2,t.headZ]),poleWorld=ul.distal.map((v,i)=>v+sign*pole.p[0]*uf.ml[i]-pole.p[1]*uf.axis[i]+pole.p[2]*uf.ap[i]) as Vec3;
   const uv=rim[1][1]-local(poleWorld,rad,rf)[1];maxUV=Math.max(maxUV,Math.abs(uv-t.uvReference));assert.ok(Math.abs(uv-t.uvReference)<.15);
   const notch:Vec3=[t.volar[0]+t.notchDepth,(t.volar[1]+t.dorsal[1])/2+t.notchHeight*.45,0];
   const n=nearest(a,notch);maxNotch=Math.max(maxNotch,n.err);assert.ok(n.err<1.5);
   for(const x of [t.scaphX,t.lunateX]){
    const q=nearest(a,[x,radiusArticularY(t,x,0),0]);maxFossa=Math.max(maxFossa,q.err);assert.ok(q.err<1.5);
   }
   const listerX=-.04*t.cut[0][0],l=nearest(a,[listerX,t.listerY,-t.cut[0][1]/2]);maxLister=Math.max(maxLister,l.err);assert.ok(l.err<1.5);
   const gx=listerX-.8*t.listerWidth,loss=t.listerHeight*Math.exp(-((.8/3)**2))*(1-Math.exp(-((.8/.5)**2)));
   const gr=nearest(a,[gx,t.listerY,-t.cut[0][1]/2+loss+t.eplDepth]);maxGroove=Math.max(maxGroove,gr.err);assert.ok(gr.err<1.5);
   const p=r.hands[side].registration.wristPlacement!;assert.ok(p.mlShift>0&&p.mlShift<12&&p.carpalShift.every(x=>Math.abs(x)<=3));
  }
 }
 console.log(`Wrist: actual rim <= ${maxRim.toFixed(4)} mm; dry gross width residual <= ${maxGross.toFixed(3)}, CT section ML/AP <= ${maxCutML.toFixed(3)}/${maxCutAP.toFixed(3)}, ulnar head <= ${maxHead.toFixed(3)}, UV-like projection <= ${maxUV.toFixed(3)}, notch/fossae/Lister/groove nearest <= ${maxNotch.toFixed(3)}/${maxFossa.toFixed(3)}/${maxLister.toFixed(3)}/${maxGroove.toFixed(3)} mm`);
});

test('real cranial orbital and nasal apertures, separate mandible and source TMJ geometry',async()=>{
  const {cranialCavities,orbitalRimPoints,nasalHalfWidth,mandibularCondyleRadii,maxillaryAlveolarField}=await import('../src/cranialCavities.ts');
  const nearby=(m:{positions:Float32Array},p:Vec3)=>{
    let d=Infinity;for(let i=0;i<m.positions.length;i+=3)d=Math.min(d,Math.hypot(m.positions[i]-p[0],m.positions[i+1]-p[1],m.positions[i+2]-p[2]));return d;
  };
  for(const sexProfile of ['male','female'] as const){
    const male=sexProfile==='male',r=solveAnatomyRig({sexProfile}),open=solveAnatomyRig({sexProfile,jawOpen:1});
    const {orbit:o,nasal:n}=cranialCavities(r),p=orbitalRimPoints(o);
    const m=buildAnatomyHeadBones(r),cq=validateAnatomyMesh(m.cranium,r),mq=validateAnatomyMesh(m.mandible,r);
    assert.equal(cq.components,1);assert.equal(mq.components,1);
    assert.equal(cq.boundaryEdges+cq.nonManifoldEdges+mq.boundaryEdges+mq.nonManifoldEdges,0);
    const cornea=r.orbit.z+r.orbit.radius;
    for(let i=0;i<4;i++){
      assert.ok(Math.abs((cornea-p[i][2])-(male?[5.8,18,5.3,11.6]:[5.8,17.9,6.3,12.4])[i])<1e-8);
      assert.ok(nearby(m.cranium,p[i])<1.5,'actual rim landmark');
      assert.ok(Math.abs(evaluateBoneFieldsLocal(...p[i],r).cranium)<1e-8);
    }
    for(let i=0;i<=20;i++){
      const q=o.apex.map((v,j)=>v+(o.canalEnd[j]-v)*i/20) as Vec3;
      assert.ok(evaluateBoneFieldsLocal(...q,r).cranium>0.5,'open optic canal through actual field');
    }
    let width=0;
    for(let i=1;i<100;i++){
      const y=n.bottomY+(n.topY-n.bottomY)*i/100;
      width=Math.max(width,2*nasalHalfWidth(n,y));
      assert.ok(evaluateBoneFieldsLocal(0,y,n.bottomZ+(n.topZ-n.bottomZ)*i/100+2,r).cranium>0);
    }
    assert.ok(Math.abs(width-r.cranial.NLB)<.01);
    const maxillary=maxillaryAlveolarField(0,0,0,r);
    assert.ok(nearby(m.cranium,[maxillary.width/2,r.midline.prosthion[1]+5,maxillary.back])<2);
    assert.ok(nearby(m.cranium,r.midline.prosthion)<1.5);
    const c=r.left.condyle,[rx,ry,rz]=mandibularCondyleRadii(r);
    for(const delta of [[-rx,0,0],[rx,0,0],[0,ry,0],[0,0,-rz],[0,0,rz]]){
      const q=c.map((v,j)=>v+delta[j]) as Vec3;
      assert.ok(nearby(m.mandible,q)<1.3,'actual condylar support');
      assert.ok(Math.abs(evaluateBoneFieldsLocal(...q,r).mandible)<1e-8);
      assert.ok(Math.abs(evaluateBoneFieldsLocal(...q,r).cranium-evaluateBoneFieldsLocal(...q,open).cranium)<1e-7,'cranial field invariant to jaw pose');
    }
    for(const [a,b] of [['cranium','mandible'],['mandible','cranium']] as const){
      const v=m[a].positions;
      for(let i=0;i<v.length;i+=3)assert.ok(evaluateBoneFieldsLocal(v[i],v[i+1],v[i+2],r)[b]>=-.15,'actual neutral joint nonpenetration screen');
    }
    // The old source field has no true dynamic TMJ translation; the
    // independent cranium is fixed when the existing hinge opens.
    assert.deepEqual(r.left.condyle,open.left.condyle);
    const openMesh=buildAnatomyHeadBones(open),oq=validateAnatomyMesh(openMesh.mandible,open);
    assert.equal(oq.components,1);assert.equal(oq.boundaryEdges+oq.nonManifoldEdges,0,'posed jaw grid contains its actual extrema');
  }
});

test('bone-conditioned muscle attachments and volume respond to anatomy; unified soft body is manifold',async()=>{
 const {buildBodySoftTissue}=await import('../src/bodySoftTissue.ts');
 const {buildBodyEnvelope,buildUnifiedBodyEnvelope}=await import('../src/bodyEnvelope.ts');
 const r=solveAnatomyRig({sexProfile:'male'}),s=buildBodySoftTissue(r);
 assert.equal(s.muscles.length,128);
 assert.equal(s.wallMuscles.length,26);
 const gluteal=s.muscles.filter(q=>['Gluteus maximus','Gluteus medius'].includes(q.name));
 assert.equal(gluteal.length,4);
 for(const q of gluteal){
  assert.ok(q.reference&&Number.isFinite(Number(q.reference.externalReferenceExpansionMm)));
  assert.ok(Math.abs(q.actualVolumeMl/q.volumeTargetMl-1)<1e-5,q.id);
  assert.ok(Number(q.reference.maxActualLateralExtentMm)<Number(q.reference.sourceExternalHipHalfBreadthMm)+25,q.id+' pelvic frame lateral bound');
  assert.ok(Number(q.reference.sourceThicknessFactor)<=Number(q.reference.sourceVolumeRatioThicknessLimit)+.001,q.id);
 }
 const abdomen=s.wallMuscles.filter(q=>['Internal oblique','Transversus abdominis'].includes(q.name));
 assert.equal(abdomen.length,4);
 for(const q of abdomen){
  assert.ok(q.reference&&Number.isFinite(Number(q.reference.localNormalProxyMm))&&Number(q.reference.localMeasurementSamples)>0,q.id);
  if(q.reference.localSiteReached==='yes')assert.ok(Math.abs(Number(q.reference.localNormalProxyMm)-q.nominalThicknessMm)<.30,q.id+' local normal thickness');
 }
 for(const q of s.muscles.filter(q=>q.name==='External oblique'))assert.ok(q.reference&&Number(q.reference.localMeasurementSamples)>0&&Math.abs(q.actualVolumeMl/q.volumeTargetMl-1)<.001,q.id);
 for(const m of s.wallMuscles){assert.ok(m.volumeMl>0&&m.nominalThicknessMm>0&&m.positions.every(Number.isFinite),m.id);}
 const cartilage=s.cartilageMeshes;
 assert.equal(cartilage.filter(x=>x.kind==='costal').length,20);
 assert.equal(cartilage.filter(x=>x.kind==='disc').length,23);
 assert.equal(cartilage.filter(x=>x.kind==='laryngeal').length,22);
 assert.equal(cartilage.filter(x=>x.kind==='meniscus').length,4);
 for(const side of ['left','right'])for(const joint of ['hip','knee','patellofemoral','shoulder','elbow','ankle','wrist','SI','CMC.thumb','MCP.index','MCP.middle','MCP.ring','MCP.little','PIP.index','PIP.middle','PIP.ring','PIP.little','toe3.PIP','toe3.DIP'])
  assert.ok(cartilage.some(x=>x.kind==='articular'&&x.id.startsWith(side+'.'+joint+'.')),joint);
 for(const name of ['pubic.right.hyaline','pubic.disc','pubic.left.hyaline'])assert.ok(cartilage.some(x=>x.id===name),name);
 for(const x of cartilage){
  assert.ok(x.positions.every(Number.isFinite)&&x.volumeMl>0,x.id);
  const n=x.positions.length/3,e=new Map<number,number>(),oriented=new Map<number,number>();
  for(let i=0;i<x.indices.length;i+=3)for(const [u,v] of [[x.indices[i],x.indices[i+1]],[x.indices[i+1],x.indices[i+2]],[x.indices[i+2],x.indices[i]]]){const k=Math.min(u,v)*n+Math.max(u,v);e.set(k,(e.get(k)??0)+1);oriented.set(k,(oriented.get(k)??0)+(u<v?1:-1));}
  assert.ok([...e.values()].every(k=>k===2),x.id);
  if(x.id.startsWith('pubic.'))assert.ok([...oriented.values()].every(k=>k===0),x.id+' consistently oriented physical shell');
 }
 const shifted=solveAnatomyRig({sexProfile:'male',femurLength:1}),change=buildBodySoftTissue(shifted);
 const rect=(x:typeof s)=>x.muscles.find(m=>m.side==='left'&&m.name==='Rectus femoris')!;
 const a=rect(s),b=rect(change);
 assert.ok(b.bellyLengthMm>a.bellyLengthMm+10);
 assert.ok(b.volumeTargetMl>a.volumeTargetMl);
 assert.ok(Math.hypot(...difference(a.origin.point,b.origin.point))>10);
 assert.ok(Math.hypot(...difference(a.insertion.point,b.insertion.point))>10);
 for(const current of [s,change])for(const m of current.muscles){
  assert.ok(Math.abs(m.actualVolumeMl/m.volumeTargetMl-1)<.01,m.id);
  for(const attach of [m.origin,m.insertion]){
   const target=current.boneMeshes.get(attach.bone)!;
   let hit=false;if(target)for(let i=0;i<target.positions.length;i+=3)if(target.positions[i]===attach.point[0]&&target.positions[i+1]===attach.point[1]&&target.positions[i+2]===attach.point[2]){hit=true;break;}
   assert.ok(hit,m.id);
  }
 }
 const envelope=buildBodyEnvelope(r,s),u=buildUnifiedBodyEnvelope(r,envelope);
 const {bodyColorMask}=await import('../src/bodyGarment.ts'),mask=bodyColorMask(r,envelope,u);
 assert.equal(mask.length,u.skin.indices.length/3);assert.ok(mask.some(x=>x===1)&&mask.some(x=>x===0));
 assert.ok(mask.every(x=>x===0||x===1));
 assert.equal(u.mammarySkinFailures.length,0);
 assert.equal(u.mammarySkin.length,2);
 assert.equal(u.skinRegions.length,u.skin.positions.length/3);
 for(const d of u.mammarySkin){
  assert.ok(Math.abs(Math.hypot(...difference(d.center,d.apex))-1.8)<1e-6);
  assert.equal(d.areolaRadiusMm,12.35);assert.equal(d.areolaRadiusVMm,9.5);assert.equal(d.nippleRadiusMm,2.5);
 }

 // Keep every other tissue and bone fixed. Generate only the changed
 // left abdominal wall from the source SD muscle control, then recompute
 // the physically constrained skin support to test an actual causal path.
 const {buildAbdominalLayers}=await import('../src/abdominalWall.ts');
 const {MUSCLE_VOLUME_FIT}=await import('../src/bodySoftFit.ts');
 const eo=s.muscles.find(m=>m.side==='left'&&m.name==='External oblique')!,pe=s.muscles.find(m=>m.side==='left'&&m.name==='Pectoralis major')!;
 const nearby=s.muscles.filter(m=>m.side==='left'&&['Rectus abdominis','Quadratus lumborum','Pectoralis major','Latissimus dorsi','Serratus anterior','Gluteus medius','Gluteus maximus'].includes(m.name));
 const mr=solveAnatomyRig({sexProfile:'male',muscleMass:1}),fit=MUSCLE_VOLUME_FIT['External oblique'],vtarget=eo.volumeTargetMl+fit[2][0]*Math.sqrt(1-fit[5]);
 assert.deepEqual(mr.body.pelvis,r.body.pelvis);
 const abd=buildAbdominalLayers(mr,'left',s.boneMeshes,s.externalTargets,eo.origin,eo.insertion,{volume:vtarget,model:eo.volumeModel,r2:eo.sourceR2},pe,nearby,s.viscera);
 assert.ok(Math.abs(abd.external.actualVolumeMl-vtarget)<.02&&abd.external.actualVolumeMl>eo.actualVolumeMl+10);
 for(const m of abd.deep){const old=s.wallMuscles.find(q=>q.id===m.id)!;assert.ok(m.nominalThicknessMm>old.nominalThicknessMm+.5&&Number(m.reference?.localNormalProxyMm)>Number(old.reference?.localNormalProxyMm)+.5);}
 const substituted={...s,muscles:s.muscles.map(q=>q.id===eo.id?abd.external:q),wallMuscles:s.wallMuscles.map(q=>abd.deep.find(x=>x.id===q.id)??q)};
 const afterAbd=buildBodyEnvelope(r,substituted),beforeTorso=envelope.parts.find(q=>q.id==='torso')!,afterTorso=afterAbd.parts.find(q=>q.id==='torso')!;
 let supportChange=0,skinChange=0,farChange=0;
 for(let i=0;i<beforeTorso.rings.length;i++){const a=beforeTorso.rings[i],b=afterTorso.rings[i];
  if(a.p[1]>=r.body.pelvis[1]+30&&a.p[1]<=r.body.thoraxLow[1]+25)for(let j=0;j<a.skin.length;j++){supportChange=Math.max(supportChange,Math.abs(a.support[j]-b.support[j]));skinChange=Math.max(skinChange,Math.abs(a.skin[j]-b.skin[j]));}
  if(a.p[1]>=r.body.thoraxTop[1])for(let j=0;j<a.skin.length;j++)farChange=Math.max(farChange,Math.abs(a.skin[j]-b.skin[j]));
 }
 assert.ok(supportChange>.15&&skinChange>.05,'actual local skin reacts to changed abdominal supports');
 assert.ok(farChange<skinChange+.5,'remote upper contour does not dominate the local response');
 console.log('Abdominal causal witness: EO',eo.actualVolumeMl.toFixed(3),'→',abd.external.actualVolumeMl.toFixed(3),'ml; local support/skin/remote',supportChange.toFixed(3),skinChange.toFixed(3),farChange.toFixed(3),'mm');
 for(const part of envelope.parts)for(const q of part.rings){
  assert.ok(q.skinMm>0&&q.fatMm>0&&q.maxSupportResidualMm<.1,part.id);
  for(let j=0;j<q.skin.length;j++){assert.ok(q.skin[j]>q.fat[j]&&q.fat[j]>q.inner[j],part.id);}
 }
 // An independently generated left and right leg must not become
 // one fused skin bridge at the calf in a neutral separated stance.
 for(let y=r.body.left.ankle[1]+25;y<r.body.left.knee[1]-25;y+=15)for(let z=-100;z<=100;z+=10)
  assert.ok(u.skinField([0,y,z])>0,'contralateral calf skin separation');
 const top=envelope.parts.find(p=>p.id==='torso')!.rings.at(-1)!.p[1];
 for(const m of [u.skin,u.fat]){
  const n=m.positions.length/3,edges=new Map<number,number>(),pa=Int32Array.from({length:n},(_,i)=>i);
  const root=(i:number)=>{while(pa[i]!==i){pa[i]=pa[pa[i]];i=pa[i];}return i;};
  assert.ok(n>10000&&m.positions.every(Number.isFinite));
  for(let i=0;i<m.indices.length;i+=3){
   const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];
   pa[root(b)]=root(a);pa[root(c)]=root(a);
   for(const [x,y] of [[a,b],[b,c],[c,a]]){
    const key=Math.min(x,y)*n+Math.max(x,y);edges.set(key,(edges.get(key)??0)+1);
   }
  }
  assert.ok([...edges.values()].every(c=>c===2));
  assert.equal(new Set(Array.from(pa,(_,i)=>root(i))).size,1);
  let maxY=-Infinity;for(let i=1;i<m.positions.length;i+=3)maxY=Math.max(maxY,m.positions[i]);
  assert.ok(maxY<=top+15,'body envelope cannot project chest into head');
 }
 let sample=0,outside=0;
 for(const m of s.muscles)for(let i=0;i<m.positions.length;i+=9){
  const p:Vec3=[m.positions[i],m.positions[i+1],m.positions[i+2]];
  sample++;if(u.skinField(p)>3)outside++;
 }
 assert.ok(outside/sample<.006,'bounded and explicitly reported residual envelope coverage');
 for(let i=0;i<u.skin.positions.length;i+=291){
  const w=u.binding([u.skin.positions[i],u.skin.positions[i+1],u.skin.positions[i+2]]);
  assert.ok(w.length<=4&&Math.abs(w.reduce((n,x)=>n+x[1],0)-1)<1e-7);
 }
});


test('site-specific skin and fat sources stay separate; constrained skin responds locally',async()=>{
 const {localSAT,localSkin}=await import('../src/skinFit.ts');
 const {solveSkinRings,mammaryTargets,navelLandmark}=await import('../src/skinSurfaceFit.ts');
 assert.equal(localSAT('male','abdomen',0),12.34);assert.equal(localSAT('male','abdomen',1),22.19);
 assert.equal(localSAT('female','thighFront',0),15.53);assert.equal(localSAT('female','thighFront',1),20.26);
 assert.ok(localSkin('male','back')>localSkin('male','abdomen')&&localSkin('female','back')>localSkin('female','abdomen'));
 const r=solveAnatomyRig({sexProfile:'female'});assert.equal(mammaryTargets(r)!.volumeMl,325.36);
 assert.equal(navelLandmark(r).y,r.vertebrae.find(v=>v.id==='L4')!.center[1]);
 const N=32,n=35,pts=Array.from({length:n},(_,i)=>[0,i*11,0] as Vec3),make=()=>Array.from({length:n},()=>({target:Array(N).fill(70),support:Array(N).fill(50),nominalSAT:Array(N).fill(8),skinNormal:Array(N).fill(1.8),lower:Array(N).fill(55),navelTarget:0}));
 const a=make(),b=make();b[17].lower[8]=84;b[17].support[8]=79;
 const c=solveSkinRings(a,pts,N),d=solveSkinRings(b,pts,N);
 assert.ok(d[17].skin[8]-c[17].skin[8]>10);
 assert.ok(Math.abs(d[0].skin[8]-c[0].skin[8])<1);
});


test('source-conditioned nonelliptical muscle sections and skeletal-center offsets are explicit',async()=>{
 const {LOWER_EXACT_SHAPES}=await import('../src/lowerMuscleShape.ts');
 const {limbCenterOffset}=await import('../src/skinSurfaceFit.ts');
 const rows=Object.values(LOWER_EXACT_SHAPES).flat() as readonly (readonly [number,number,number,number,number,readonly number[]]|null)[];
 assert.equal(rows.length,390);
 assert.equal(rows.filter(x=>x!==null).length,379);
 for(const q of rows)if(q){assert.ok(q[3]>0&&q[4]>0&&q[5].length===32&&q[5].every(x=>Number.isFinite(x)&&x>0));}
 const {TRUNK_MUSCLE_FIT,TRUNK_SHEET_FIT,CUFF_SOURCE_VOLUME_SPLIT}=await import('../src/trunkMuscleFit.ts');
 const {axillaLandmark}=await import('../src/skinSurfaceFit.ts');
 assert.equal(Object.keys(TRUNK_MUSCLE_FIT).length,4);
 for(const q of Object.values(TRUNK_MUSCLE_FIT))assert.ok(q[0]>0&&q[2].filter(x=>x!==null).length>=13);
 for(const q of Object.values(TRUNK_SHEET_FIT))assert.equal(q.rows.length,22);
 assert.ok(Math.abs(CUFF_SOURCE_VOLUME_SPLIT[0]+CUFF_SOURCE_VOLUME_SPLIT[1]-1)<1e-8);
 const r=solveAnatomyRig({sexProfile:'female'}),b=r.body.left;
 const ax=axillaLandmark(r,269);assert.ok(ax.acromionToAxillaMm>70&&ax.acromionToAxillaMm<125);
 const p=b.knee.map((x,j)=>x+.36*(b.ankle[j]-x)) as Vec3;
 const [dx,dz]=limbCenterOffset(r,{p,a:57,b:59,region:'calf'},'left.leg','left');
 assert.ok(dx>10&&dz<-20,'source calf exterior is lateral and posterior to tibia');
});


 test('craniofacial membrane uses measured independent cutis and physical thin cartilage panels',async()=>{
 const {headCartilageReference,buildHeadCartilage}=await import('../src/headCartilage.ts');
 const {solveHeadSkinReference}=await import('../src/anatomy.ts');
 const {HEAD_CUTIS_MEASUREMENTS}=await import('../src/headSkin.ts');
 const {faceMuscleReference,SOURCE_EXPRESSION_MUSCLES}=await import('../src/faceMuscles.ts');
 assert.deepEqual(HEAD_CUTIS_MEASUREMENTS.male.forehead,[.22,1.17]);
 assert.deepEqual(HEAD_CUTIS_MEASUREMENTS.female.eyelid,[.17,.58]);
 const r=solveAnatomyRig({sexProfile:'female'}),ref=solveHeadSkinReference(r),a=headCartilageReference(r);
 assert.ok(ref.rows.length>=75&&ref.rows.length<100);assert.equal(SOURCE_EXPRESSION_MUSCLES.length,10);
 const fitted=faceMuscleReference(r).muscles;assert.equal(fitted.length,10);
 assert.ok(fitted.reduce((n,m)=>n+m.packing.registeredRays,0)>950);
 assert.ok(fitted.every(m=>m.packing.unresolved===0));assert.ok(ref.sourceCorticalRays>2400&&ref.actualCorticalRays>2000);
 assert.ok(ref.nominalSkinRangeMm[0]>.74&&ref.nominalSkinRangeMm[1]<1.17);
 assert.ok(ref.maxSupportResidualMm<.1);
 assert.ok(a.plates.find(p=>p.id==='nasal.septum')!.thickness(a.plates[0].rows[0][0],75)>2);
 const panels=buildHeadCartilage(r);assert.equal(panels.length,7);
 for(const p of panels){
  const m=p.mesh,n=m.positions.length/3,e=new Map<number,number>(),oriented=new Map<number,number>();let vol=0;
  for(let i=0;i<m.indices.length;i+=3){
   const [x,y,z]=Array.from(m.indices.slice(i,i+3));for(const [u,v]of [[x,y],[y,z],[z,x]]){const k=Math.min(u,v)*n+Math.max(u,v);e.set(k,(e.get(k)??0)+1);oriented.set(k,(oriented.get(k)??0)+(u<v?1:-1));}
   const A=m.positions.slice(x*3,x*3+3),B=m.positions.slice(y*3,y*3+3),C=m.positions.slice(z*3,z*3+3);vol+=A[0]*(B[1]*C[2]-B[2]*C[1])+A[1]*(B[2]*C[0]-B[0]*C[2])+A[2]*(B[0]*C[1]-B[1]*C[0]);
  }
  assert.ok(m.positions.every(Number.isFinite)&&vol>0,p.id);
  assert.ok([...e.values()].every(n=>n===2)&&[...oriented.values()].every(n=>n===0),p.id);
 }
});

 test('small-joint cartilage thickness is source-conditioned, distinct from the nominal bone gap',async()=>{
 const {mcpHeadThickness,mcpNominalGap,SI_CARTILAGE,THUMB_CMC_NOMINAL_GAP}=await import('../src/smallJointCartilageFit.ts');
 assert.equal(mcpHeadThickness('male',0,2),.67);
 assert.equal(mcpHeadThickness('female',0,2),.54);
 assert.equal(mcpHeadThickness('female',-1,2),.64);
 assert.ok(Math.abs(mcpNominalGap('female',0,2)-1.30)<1e-8);
 assert.equal(SI_CARTILAGE.sacral,1.81);assert.equal(SI_CARTILAGE.iliac,.80);
 assert.ok(Math.abs(THUMB_CMC_NOMINAL_GAP-1.66)<1e-8);
 const r=solveAnatomyRig({sexProfile:'female'}),{sacroiliacFacet,pubicFacet}=await import('../src/pelvicJointGeometry.ts');
 const si=sacroiliacFacet(r.pelvisAnatomy),pub=pubicFacet(r.pelvisAnatomy);assert.equal(si.ids.length,7);assert.equal(pub.ids.length,4);
 assert.ok(si.projectedAreaMm2>400&&si.distance(si.center[1],si.center[2])<3);
 assert.ok(Math.abs(pub.centralGapTargetMm-3.8)<1e-8);
 });

test('abdominal source has distinct measured wall domains and pelvic/spinal anchors',async()=>{
 const {ABDOMINAL_WALL_FIT:q}=await import('../src/abdominalWallFit.ts');
 assert.deepEqual(Object.keys(q.layers).sort(),['External oblique','Internal oblique','Transversus abdominis']);
 for(const rows of Object.values(q.layers)){assert.equal(rows.length,22);for(const row of rows){assert.ok(row[1]<row[2]);assert.equal(row[3].length,17);assert.ok(row[3].every(x=>x[0]>0&&x[1]>0));}}
 assert.ok(q.reference.sourceSuperiorPubicY<q.reference.sourceIliacCrestY&&q.reference.sourcePelvisAPSpanMm>100);
});

test('absolute skin membrane reduces a displaced ring artifact without erasing a local navel or independent cutis',async()=>{
 const {solveAbsoluteSkinMembrane}=await import('../src/absoluteSkinMembrane.ts');
 const N=32,ys=[0,8,19,23,35,50,57,70,83,94,110],frames=ys.map((y,i)=>({p:[0,y,i===4?8:0] as Vec3,u:[1,0,0] as Vec3,v:[0,0,1] as Vec3,axis:[0,1,0] as Vec3}));
 const constraints=ys.map((y,i)=>({target:Array.from({length:N},(_,j)=>50+(i===5&&j===8?-8:0)),support:Array(N).fill(35),nominalSAT:Array(N).fill(9),skinNormal:Array(N).fill(1.5),lower:Array(N).fill(39),navelTarget:i===5?8:0,anatomicalFeature:Array.from({length:N},(_,j)=>i===5&&j===8?-8:0)}));
 const initial=ys.map((y,i)=>({skin:Array.from({length:N},(_,j)=>50+(i===4?7:0)+(i===5&&j===8?-8:0)),fat:Array(N).fill(48.5),inner:Array(N).fill(39),skinMeanMm:1.5,fatMeanMm:9,maxSupportResidualMm:0}));
 const q=solveAbsoluteSkinMembrane(constraints,frames,initial),j=7,peak=(r:typeof initial)=>Math.max(...r.map((x,i)=>x.skin[j]+frames[i].p[2]*Math.sin(j*2*Math.PI/N)))-50;
 assert.ok(peak(q)<peak(initial)*.40,'absolute world-coordinate ring peak reduced');
 assert.ok(q[5].skin[7]-q[5].skin[8]>7,'localized navel retained');
 for(const row of q){assert.ok(Math.abs(row.skinMeanMm-1.5)<1e-6);assert.ok(row.maxSupportResidualMm<.001);for(let j=0;j<N;j++)assert.ok(row.skin[j]>row.fat[j]&&row.fat[j]>row.inner[j]);}
});

test('posterior gluteal geometry has measured distinct source sections',async()=>{
 const {GLUTEAL_SHEET_FIT:f}=await import('../src/glutealSheetFit.ts');
 assert.equal(Object.keys(f.muscles).length,2);
 for(const rows of Object.values(f.muscles)){
  assert.equal(rows.length,25);
  assert.ok(rows.every((row,i)=>row[3].length===25&&row[1]<row[2]&&(!i||row[0]>rows[i-1][0])));
  for(const row of rows)for(const [a,b] of row[3])assert.ok(a>=0&&b>=0);
 }
 assert.ok(f.reference.sourceIliacCrestY>f.reference.sourceHipY&&f.reference.sourceHipY>f.reference.sourceKneeYProxy);
});

test('direct adult local breast measurements remain physical and independent of bone geometry',async()=>{
 const {mammaryTargets,mammarySkinTargets}=await import('../src/skinSurfaceFit.ts');
 const a=solveAnatomyRig({sexProfile:'female'}),b=solveAnatomyRig({sexProfile:'female',breastVolumeMl:450,areolaDiameterMm:45,nippleDiameterMm:12,nippleProjectionMm:8});
 assert.deepEqual(a.body,b.body);assert.equal(mammaryTargets(a)!.volumeMl,325.36);assert.equal(mammaryTargets(b)!.volumeMl,450);
 assert.ok(Math.abs(mammaryTargets(a)!.y-mammaryTargets(b)!.y-(450-325.36)/30)<1e-8);
 const target=mammarySkinTargets(b,{chestcircumference:900});assert.equal(target[0].areolaRadiusMm,22.5);assert.equal(target[0].nippleRadiusMm,6);assert.equal(target[0].projectionMm,8);
 assert.throws(()=>solveAnatomyRig({sexProfile:'female',breastVolumeMl:900}));
 assert.throws(()=>solveAnatomyRig({sexProfile:'female',areolaDiameterMm:12,nippleDiameterMm:13}));
});

test('independent measured acetabular APP angle controls rotate the actual rim, not the femoral neck or whole pelvis',()=>{
 for(const sexProfile of ['female','male'] as const){
  const a=solveAnatomyRig({sexProfile}),b=solveAnatomyRig({sexProfile,acetabularVersion:1,acetabularInclination:-1});
  assert.deepEqual(a.body,b.body);assert.deepEqual(a.hips,b.hips);
  assert.deepEqual(a.pelvisAnatomy.points,b.pelvisAnatomy.points);
  const q=a.pelvisAnatomy.acetabulum,t=b.pelvisAnatomy.acetabulum;
  assert.ok(Math.abs(t.app.anteversionDeg-q.app.anteversionDeg-(sexProfile==='female'?3.45:3.65))<1e-9);
  assert.ok(Math.abs(q.app.inclinationDeg-t.app.inclinationDeg-(sexProfile==='female'?3.60:2.90))<1e-9);
  const m0=hemipelvisMesh(a.pelvisAnatomy),m1=hemipelvisMesh(b.pelvisAnatomy);
  assert.ok(m0.acetabularWitness.rimPoints.some((p,i)=>Math.hypot(...difference(p,m1.acetabularWitness.rimPoints[i]))>1));
  assert.ok(m0.acetabularWitness.rimPoints.length===m1.acetabularWitness.rimPoints.length);
 }
});


test('direct exterior dimensions condition real skeletal and tissue inputs with measured feasibility receipts',()=>{
 const normal=solveAnatomyRig({sexProfile:'female'}),a=solveAnatomyRig(FEMALE_90_60_90_PARAMS),b=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,chestCircumferenceMm:980,waistCircumferenceMm:780,hipCircumferenceMm:1020});
 assert.equal(normal.bodyInverse,undefined);assert.equal(normal.params.waistCircumferenceMm,0);
 assert.deepEqual([a.params.chestCircumferenceMm,a.params.waistCircumferenceMm,a.params.hipCircumferenceMm],[900,600,900]);
 assert.equal(a.params.breastProjectionMm,40);assert.equal(normal.params.breastProjectionMm,0);
 assert.ok(a.postcranial.BIB<normal.postcranial.BIB&&a.postcranial.BIB<b.postcranial.BIB);
 assert.ok(a.postcranial.FBL!==b.postcranial.FBL&&a.postcranial.TML!==b.postcranial.TML&&a.postcranial.HML!==b.postcranial.HML&&a.postcranial.RML!==b.postcranial.RML);
 assert.notDeepEqual(a.body,b.body);assert.notEqual(a.ribs[5].targets.Sx,b.ribs[5].targets.Sx);
 assert.ok(a.ribDemographics.weightKg<b.ribDemographics.weightKg&&a.params.adiposity<b.params.adiposity&&a.params.muscleMass<b.params.muscleMass);
 for(const r of [a,b]){
  const w=r.bodyInverse!,p=r.pelvisAnatomy;
  assert.ok(p.superiorHeightMm>=119&&p.superiorHeightMm<=150.112);
  assert.ok(Math.abs(Math.hypot(...difference(p.asis,p.psis))-r.postcranial.IBL)<1e-8);
  assert.ok(Math.abs(p.superiorHeightMm-w.pelvisSuperiorHeightMm!)<1e-8);
  assert.ok(w.surfaceProtocol.predicted.naturalHeightAboveOmphalionMm>0);
 }
 assert.ok(Math.abs(a.bodyInverse!.surfaceProtocol.predicted.underbustCircumferenceMm-723.94114156)<.01);
 assert.ok(Math.abs(a.bodyInverse!.surfaceProtocol.predicted.bustpointBreadthMm-186.53811297)<.01);
 assert.ok(a.bodyInverse!.extrapolated);assert.equal(a.bodyInverse!.surfaceProtocol.naturalWaistInputMm,600);assert.ok(a.bodyInverse!.sourceInputs.waistcircumference!>640&&a.bodyInverse!.sourceInputs.waistcircumference!<670);assert.ok(!a.bodyInverse!.outsideMarginal.includes('waistcircumference'));assert.ok(!b.bodyInverse!.extrapolated);
 for(const r of [a,b]){const q=r.bodyInverse!.skeletalCalibration!;assert.ok(q.finalLandmarkResidualMm.femurLandmarkLength!==q.initialLandmarkResidualMm.femurLandmarkLength);assert.ok(Math.abs(q.finalLandmarkResidualMm.femurLandmarkLength)<3);assert.ok(Math.abs(q.finalLandmarkResidualMm.tibialLandmarkLength)<5);assert.ok(Math.abs(q.finalLandmarkResidualMm.humerusLandmarkLength)<3);assert.ok(Math.abs(q.finalLandmarkResidualMm.radialestylionlength)<3);}
});

test('visceral cavity fit retains source split and closed occupancy around actual deep anatomical obstacles',async()=>{
 const {VISCERAL_CAVITY_FIT:f}=await import('../src/visceralCavityFit.ts');
 assert.equal(f.female.fits.length,17);assert.equal(f.male.fits.length,17);
 for(const ref of [f.female,f.male])for(const q of ref.fits){assert.equal(q[4].length,64);assert.ok(q[4].every(Number.isFinite));}
 const {buildBodySoftTissue}=await import('../src/bodySoftTissue.ts'),r=solveAnatomyRig(FEMALE_90_60_90_PARAMS),s=buildBodySoftTissue(r),c=s.viscera;
 assert.ok(c.lengthMm>350&&c.lengthMm<500);assert.ok(c.volumeMl>4000&&c.volumeMl<c.unconstrainedVolumeMl);
 const fascia=s.wallMuscles.find(m=>m.id==='center.wall.linea_alba');assert.ok(fascia&&fascia.nominalThicknessMm===3&&fascia.volumeMl>0);
 assert.ok(c.sourceDepthFloorStations>0&&c.maxSourceDepthRaisedMm>0);
 const n=c.positions.length/3,edges=new Map<number,number>();
 for(let i=0;i<c.indices.length;i+=3)for(let k=0;k<3;k++){const a=c.indices[i+k],b=c.indices[i+(k+1)%3],key=Math.min(a,b)*n+Math.max(a,b);edges.set(key,(edges.get(key)??0)+1);}
 assert.ok([...edges.values()].every(v=>v===2));
 const groups=[...s.muscles.filter(m=>['Rectus abdominis','External oblique','Quadratus lumborum','Psoas major','Iliacus'].includes(m.name)),...s.wallMuscles.filter(m=>['Internal oblique','Transversus abdominis','Linea alba (connective fascia)'].includes(m.name)),...Array.from(s.boneMeshes.entries()).filter(([id])=>id.endsWith('.osCoxae')||id==='sacrum'||/^[LT]\d/.test(id)||id.includes('.rib')).map(([id,m])=>({id,...m}))];
 for(const m of groups)for(let i=0;i<m.positions.length;i+=3){const p=Array.from(m.positions.slice(i,i+3)) as Vec3;assert.ok(c.field(p)>=-1,m.id);}
});

test('measured hand chart and intrinsic support use actual bones, with conforming local seam',async()=>{
 const {handBoneMesh}=await import('../src/hand.ts'),{measuredPalmStations,handSkinMeasurements,buildIntrinsicHandTissues}=await import('../src/handSkin.ts'),{replaceDistalHand}=await import('../src/handPatch.ts');
 const r=solveAnatomyRig(FEMALE_90_60_90_PARAMS),h=r.hands.left,bones=new Map(h.bones.map(b=>[b.id,handBoneMesh(b)]));
 const q=handSkinMeasurements(r,'left'),rows=measuredPalmStations(r,'left',bones),m=buildIntrinsicHandTissues(r,'left',bones);
 assert.ok(Math.abs(q.thenarSkinMm-q.cap*.43)<1e-8);assert.ok(q.hypothenarSkinMm>q.thenarSkinMm&&q.palmCircumferenceMm>q.wristCircumferenceMm);
 assert.ok(rows.length>16&&rows.every(s=>s.radialShape?.length===64&&s.a>0&&s.b>0));
 assert.equal(m.length,2);assert.ok(m.every(x=>x.actualVolumeMl>0&&x.attachmentBones.every(id=>bones.has(id))));
 const cyl=(n:number,ys:number[])=>{
  const p:number[]=[],ix:number[]=[];for(const y of ys)for(let j=0;j<n;j++){const a=j*2*Math.PI/n;p.push(10*Math.cos(a),y,8*Math.sin(a));}
  p.push(0,ys[0],0,0,ys.at(-1)!,0);for(let j=0;j<n;j++){const k=(j+1)%n;ix.push(n*ys.length,k,j);for(let i=0;i<ys.length-1;i++){const a=i*n+j,b=i*n+k,c=a+n,d=b+n;ix.push(a,b,d,a,d,c);}ix.push(n*ys.length+1,(ys.length-1)*n+j,(ys.length-1)*n+k);}
  return {positions:Float32Array.from(p),indices:Uint32Array.from(ix)};
 };
 const patch=replaceDistalHand(cyl(16,[-20,-10,0,10,20]),cyl(48,[-20,-10,0,10,20]),[0,-.37,0],[0,1,0],()=>true);
 assert.ok(patch.receipt.applied);assert.equal(patch.receipt.seamTriangles,128);
 const edges=new Map<string,[number,number]>(),ix=patch.mesh.indices;
 for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){const a=ix[i+j],b=ix[i+(j+1)%3],k=Math.min(a,b)+':'+Math.max(a,b),old=edges.get(k)??[0,0];edges.set(k,[old[0]+1,old[1]+(a<b?1:-1)]);}
 assert.ok([...edges.values()].every(v=>v[0]===2&&v[1]===0));
});

test('standing sagittal balance and lower costal choices remain physical and independently sourced',async()=>{
 const {FEMALE_90_60_90_PARAMS}=await import('../src/anatomy.ts'),{costal}=await import('../src/bodyCartilage.ts');
 const r=solveAnatomyRig(FEMALE_90_60_90_PARAMS),a=r.standingAlignment;
 assert.ok(Math.abs(a.actualSVAmm-a.sourceSVAmm)<23);
 assert.ok(Math.abs(a.actualT7RelativeHipMm-a.sourceT7RelativeHipMm)<23);
 assert.ok(Math.abs(a.actualL1S1Deg-a.sourceL1S1TargetDeg)<11);
 assert.ok(a.minDiscEdgeGapMm>.6);
 const compare=(x:number,y:number,e=.01)=>assert.ok(Math.abs(x-y)<e,`${x} != ${y}`);
 for(let i=1;i<r.vertebrae.length;i++){
  const d=r.vertebrae[i].discRegistration!,p=vertebralEndplates(r.vertebrae[i-1]),q=vertebralEndplates(r.vertebrae[i]);
  compare(Math.hypot(...difference(p.upper,d.below)),0);
  for(const sign of [-1,1]){
   const end=q.lower.map((x,j)=>x+q.lowerAP[j]*sign*d.chord/2) as Vec3,reference=p.upper.map((x,j)=>x+p.upperAP[j]*sign*d.chord/2) as Vec3;
   assert.ok(d.normal.reduce((v,n,j)=>v+n*(end[j]-reference[j]),0)>.5);
  }
 }
 const c=costal(r);
 for(const side of ['left','right']){
  const get=(level:number)=>c.find(q=>q.id===side+'.costalCartilage'+level)!;
  for(const i of [8,9,10]){
   const q=get(i),ref=q.reference!;
   assert.equal(ref.attachmentMode,i===8?'terminal joined':'free terminal');
   assert.equal(q.boneIds.length,i===8?2:1);
   assert.ok(Math.abs(Number(ref.actualArcMm)-Number(ref.sourceArcMm))<Number(ref.sourceArcSDMm));
   const b=r.ribs.find(x=>x.id===q.boneIds[0])!;
   compare(Math.hypot(...difference(b.centers.at(-1)!,q.centerline[0])),0);
   assert.ok(q.volumeMl>0&&q.positions.every(Number.isFinite));
  }
  compare(Number(get(9).reference!.midSIHalfMm),4.5);
  compare(Number(get(10).reference!.midAPHalfMm),2.55);
  compare(Number(get(10).reference!.actualChordMm),64.1);
 }
 const joined=costal({...r,params:{...r.params,costalArchAttachment:1}}),free=costal({...r,params:{...r.params,costalArchAttachment:-1}});
 assert.ok(joined.filter(q=>Number(q.reference!.level)>=8).every(q=>q.boneIds.length===2));
 assert.ok(free.filter(q=>Number(q.reference!.level)>=8).every(q=>q.boneIds.length===1));
});

test('regional composition, independently selected breadths, pubic support and skin curvature share physical controls',async()=>{
 const {solveDXAComposition,regionalAdiposity,regionalMuscularity}=await import('../src/bodyComposition.ts'),
  {projectSkinBending}=await import('../src/skinBending.ts'),{palmDistalProfile}=await import('../src/handSkin.ts'),
  {pubicFrontRay}=await import('../src/pelvicFront.ts');
 const n=solveDXAComposition('female',1608.598,52.903,900,27)!;
 assert.equal(n.sourceN,962);assert.equal(n.sourceStrata,15);
 assert.ok(n.predicted.bodyFatPercent>29&&n.predicted.bodyFatPercent<32&&n.cvRMSE.bodyFatPercent<4.2);
 assert.ok(n.predicted.appendicularLeanMassIndex>5.5&&n.predicted.appendicularLeanMassIndex<6.2);
 assert.ok(Math.abs(n.estimatedFatKg+n.estimatedFatFreeKg-52.903)<1e-8);
 assert.ok(!n.extrapolated&&solveDXAComposition('female',1600,52,900,70)===undefined);
 const base=solveAnatomyRig({...FEMALE_90_60_90_PARAMS,shoulderBreadthControl:0,hipBreadthControl:0}),r=solveAnatomyRig(FEMALE_90_60_90_PARAMS);
 const a=base.bodyInverse!,b=r.bodyInverse!,s=r.shoulderGirdle.left.widthCalibration!;
 assert.equal(a.predicted.stature,b.predicted.stature);assert.equal(a.predicted.weightkg,b.predicted.weightkg);
 assert.ok(b.predicted.biacromialbreadth<a.predicted.biacromialbreadth-15&&b.predicted.hipbreadth>a.predicted.hipbreadth+8);
 assert.ok(b.predicted.buttockdepth<a.predicted.buttockdepth);
 assert.ok(Math.abs(s.residualMm)<1&&s.actualChordMm>=112.8&&s.actualChordMm<s.sourceChordMm);
 assert.ok(r.body.left.shoulder[0]<base.body.left.shoulder[0]);
 assert.ok(Math.abs(regionalAdiposity(r,'thighFront'))<.15&&regionalAdiposity(r,'abdomen')!==regionalAdiposity(r,'thighFront'));
 assert.ok(regionalMuscularity(r,'arm')!==regionalMuscularity(r,'leg')&&Math.abs(regionalMuscularity(r,'trunk'))<1e-8);
 const d=palmDistalProfile(r,'left');assert.ok(d.knots[0][1]>d.knots.at(-1)![1]+8);
 assert.equal(d.webSplits.length,3);assert.ok(d.webSplits.every(q=>q.spanMm>8&&q.spanMm<30));
 const y=r.body.left.hip[1]-23,probe=pubicFrontRay(r,[0,y,r.body.pelvis[2]],Math.PI/2,70);
 assert.ok(probe&&probe.radiusMm>40&&probe.weight>.5);
 const N=64,frames=[] as {p:Vec3;axis:Vec3;u:Vec3;v:Vec3}[];
 for(let i=0;i<15;i++)frames.push({p:[0,i*10,0],axis:[0,1,0],u:[1,0,0],v:[0,0,1]});
 const reference=frames.map(()=>Array(N).fill(80)),values=reference.map(q=>q.slice()),upper=reference.map(q=>q.map(()=>Infinity));
 values[7][4]=100;const before=values[7][4]-(values[7][3]+values[7][5])/2,receipt=projectSkinBending(values,reference,upper,frames,'femaleTorso');
 assert.equal(values[7][4],100);assert.ok(values[7][3]>80+3&&values[7][5]>80+3);
 assert.ok(values[7][4]-(values[7][3]+values[7][5])/2<before*.4);
 assert.ok(receipt.projectedConstraints>0&&receipt.meanAddedMm<8);
});

test('source female leg geometry and bidirectional physical skin bound are independent',async()=>{
 const {femaleLegLandmarks}=await import('../src/femaleLegProfile.ts'),{projectSkinBending}=await import('../src/skinBending.ts');
 assert.ok(femaleLegLandmarks.suprapatellarFraction>.85&&femaleLegLandmarks.ankleMinimumFraction<1);
 assert.ok(femaleLegLandmarks.calfPeakFraction>0&&femaleLegLandmarks.calfPeakFraction<.3);
 const N=64,frames=Array.from({length:15},(_,i)=>({p:[0,i*10,0] as Vec3,axis:[0,1,0] as Vec3,u:[1,0,0] as Vec3,v:[0,0,1] as Vec3})),
  ref=frames.map(()=>Array(N).fill(80)),values=ref.map(q=>q.slice()),upper=ref.map(q=>q.map(()=>Infinity)),floor=ref.map(q=>q.map(()=>70));
 values[7][4]=100;values[7][20]=100;floor[7][20]=100;
 const receipt=projectSkinBending(values,ref,upper,frames,'femaleTorso',floor);
 assert.ok(values[7][4]<90&&values[7][20]===100);assert.ok(values.flat().every(v=>Number.isFinite(v)&&v>=70));
 assert.ok(receipt.maxRemovedMm!>10&&receipt.remainingViolationMm>=0);
});
