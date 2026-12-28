import {patellaMesh,hyoidMesh} from './kneeHyoid.ts';
import {footBoneMesh,type FootSpec} from './foot.ts';
import {handBoneMesh,handWorld,type HandSpec} from './hand.ts';
// Skeleton-driven full-body Human IN SKIN (Three.js):
// - Driven underneath by solveAnatomyRig() Male / Female skeletal dimensions, landmarks & soft-tissue layers
// - Bone-first craniofacial head (watertight Marching-Tetrahedra skin + separate glossy eyeballs)
// - Sculpted full-body skinned torso, neck, arms, hands, thighs (measured bone lengths and joint-center proxies), calves & feet in matching PBR skin
// - Real Three.js Skeleton with live animations (idle, walk, run, combat) and optional SkeletonHelper

import * as THREE from 'three';
import { longBoneMesh, postcranialReference } from './postcranial';
import { clavicleMesh, sampleScapula, scapulaWorld } from './shoulder';
import { sternumMeshes } from './sternum';
import { ribMesh } from './ribs';
import { sampleUpperCervical } from './upperCervical';
import { sampleVertebra,vertebraWorld } from './spine';
import { hemipelvisMesh, sacrumMesh } from './pelvis';
import { coccyxGeometry } from './coccyx';
import {
  extractAnatomyLayer,
  buildAnatomyHead,
  buildAnatomyHeadBones,
  solveAnatomyRig,
  type AnatomyParams,
  type AnatomyQAReport,
  type AnatomyRig,
  type ExtractedMesh,
  type Vec3,
} from './anatomy';

export interface HumanAppearance {
  skinColor: string;
  eyeColor: string;
}

export const DEFAULT_HUMAN_APPEARANCE: HumanAppearance = {
  skinColor: '#dfb89d',
  eyeColor: '#4c6d63',
};

export interface AnatomyBuildResult {
  rig: AnatomyRig;
  qa: AnatomyQAReport;
  skinMesh: ExtractedMesh;
  boneMesh: ExtractedMesh;
}

function createIrisTexture(eyeHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f3f0ea';
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const irisR = size * 0.24;

  const base = new THREE.Color(eyeHex);
  const dark = base.clone().multiplyScalar(0.45);
  const rim = base.clone().multiplyScalar(0.28);
  const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.25);

  const grad = ctx.createRadialGradient(cx, cy, irisR * 0.25, cx, cy, irisR);
  grad.addColorStop(0.0, `#${dark.getHexString()}`);
  grad.addColorStop(0.42, `#${light.getHexString()}`);
  grad.addColorStop(0.78, `#${base.getHexString()}`);
  grad.addColorStop(1.0, `#${rim.getHexString()}`);
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,244,225,0.18)' : 'rgba(8,10,16,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * irisR * 0.36, Math.sin(a) * irisR * 0.36);
    ctx.lineTo(Math.cos(a) * irisR * 0.92, Math.sin(a) * irisR * 0.92);
    ctx.stroke();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.37, 0, Math.PI * 2);
  ctx.fillStyle = '#07080a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx - irisR * 0.24, cy - irisR * 0.22, irisR * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildHeadGeometry(mesh: ExtractedMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const posM = new Float32Array(mesh.positions.length);
  for (let i = 0; i < mesh.positions.length; i++) {
    posM[i] = mesh.positions[i] * 0.001;
  }
  g.setAttribute('position', new THREE.BufferAttribute(posM, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(mesh.normals.slice(), 3));
  g.setAttribute('color', new THREE.BufferAttribute(mesh.colors.slice(), 4, true));
  g.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1));
  g.computeBoundingSphere();
  return g;
}

function mm3(p: Vec3): [number, number, number] {
  return [p[0] * 0.001, p[1] * 0.001, p[2] * 0.001];
}

interface RingDef {
  y: number;
  z: number;
  rx: number;
  rz: number;
  w: [number, number][];
  bust?: number;
  pec?: number;
  glute?: number;
  spineFurrow?: number;
  crotchPinch?: number;
}

// Smooth skinned anatomical torso + neck loft driven directly by skeletal dimensions
function buildSkinnedTorsoGeometry(
  rings: RingDef[],
  radialSegs: number,
  female: boolean
): THREE.BufferGeometry {
  const ringCount = rings.length;
  const cols = radialSegs + 1;
  const vertCount = ringCount * cols;
  const positions = new Float32Array(vertCount * 3);
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const def = rings[r];
    // Normalize weights
    let wSum = 0;
    for (const [, wt] of def.w) wSum += wt;
    const normW = wSum > 0 ? wSum : 1;

    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      const sx = Math.sin(a); // +X left, -X right
      const cz = Math.cos(a); // +Z front, -Z back

      let x = sx * def.rx;
      let z = def.z + cz * def.rz;

      // Subtle dorsal spine furrow along back midline
      if (def.spineFurrow && cz < -0.35) {
        const backMid = Math.exp(-((sx / 0.24) ** 2)) * Math.max(0, -cz - 0.35) / 0.65;
        z += def.spineFurrow * backMid;
      }

      // Gluteal contour on posterior pelvis
      if (def.glute && cz < -0.1) {
        const cheekL = Math.exp(-(((Math.abs(sx) - 0.44) / 0.34) ** 2)) * Math.max(0, -cz);
        z -= def.glute * cheekL;
        x *= 1 + (female ? 0.055 : 0.025) * cheekL;
      }

      // Male pectoralis shelf vs Female anatomical bust contour
      if (def.bust && cz > 0.05) {
        const breast = Math.exp(-(((Math.abs(sx) - 0.43) / 0.30) ** 2)) * Math.pow(Math.max(0, cz), 1.35);
        z += def.bust * breast;
      }
      if (def.pec && cz > 0.1) {
        const pec = Math.exp(-(((Math.abs(sx) - 0.46) / 0.38) ** 2)) * Math.pow(Math.max(0, cz), 1.2);
        z += def.pec * pec;
      }

      // Gentle pelvic cradle rounding at bottom ring
      if (def.crotchPinch) {
        z += def.crotchPinch * (1 - sx * sx) * 0.01;
      }

      const vi = r * cols + s;
      positions[vi * 3] = x;
      positions[vi * 3 + 1] = def.y;
      positions[vi * 3 + 2] = z;

      for (let k = 0; k < Math.min(4, def.w.length); k++) {
        skinIndices[vi * 4 + k] = def.w[k][0];
        skinWeights[vi * 4 + k] = def.w[k][1] / normW;
      }
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  // Cap bottom pelvic cradle so torso is completely closed
  const botCenter = vertCount;
  const finalPos = new Float32Array((vertCount + 2) * 3);
  finalPos.set(positions);
  const finalSI = new Uint16Array((vertCount + 2) * 4);
  finalSI.set(skinIndices);
  const finalSW = new Float32Array((vertCount + 2) * 4);
  finalSW.set(skinWeights);

  const first = rings[0];
  finalPos[botCenter * 3] = 0;
  finalPos[botCenter * 3 + 1] = first.y - 0.012;
  finalPos[botCenter * 3 + 2] = first.z;
  finalSI[botCenter * 4] = first.w[0][0];
  finalSW[botCenter * 4] = 1;

  const topCenter = vertCount + 1;
  const last = rings[ringCount - 1];
  finalPos[topCenter * 3] = 0;
  finalPos[topCenter * 3 + 1] = last.y;
  finalPos[topCenter * 3 + 2] = last.z;
  finalSI[topCenter * 4] = last.w[0][0];
  finalSW[topCenter * 4] = 1;

  for (let s = 0; s < radialSegs; s++) {
    indices.push(botCenter, s + 1, s);
    const topStart = (ringCount - 1) * cols;
    indices.push(topCenter, topStart + s, topStart + s + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(finalPos, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(finalSI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(finalSW, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface LimbStation {
  p: [number, number, number];
  rx: number;
  rz: number;
  w: [number, number][];
}

// Smooth skinned limb loft along skeletal bone path with rounded end caps
function buildSkinnedLimbGeometry(stations: LimbStation[], radialSegs = 20): THREE.BufferGeometry {
  const n = stations.length;
  const cols = radialSegs + 1;
  const coreVerts = n * cols;
  const positions = new Float32Array((coreVerts + 2) * 3);
  const skinIndices = new Uint16Array((coreVerts + 2) * 4);
  const skinWeights = new Float32Array((coreVerts + 2) * 4);
  const indices: number[] = [];

  const tangents = stations.map((st, i) => {
    const prev = stations[Math.max(0, i - 1)].p;
    const next = stations[Math.min(n - 1, i + 1)].p;
    const t = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
    if (t.lengthSq() < 1e-8) t.set(0, -1, 0);
    return t.normalize();
  });

  const upRef = new THREE.Vector3(0, 0, 1);
  const altRef = new THREE.Vector3(0, 1, 0);
  const axisU = new THREE.Vector3();
  const axisV = new THREE.Vector3();

  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const t = tangents[i];
    const ref = Math.abs(t.dot(upRef)) > 0.92 ? altRef : upRef;
    axisU.crossVectors(ref, t).normalize();
    axisV.crossVectors(t, axisU).normalize();

    let wSum = 0;
    for (const [, wt] of st.w) wSum += wt;
    const normW = wSum > 0 ? wSum : 1;

    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a) * st.rx;
      const sa = Math.sin(a) * st.rz;
      const vi = i * cols + s;
      positions[vi * 3] = st.p[0] + axisU.x * ca + axisV.x * sa;
      positions[vi * 3 + 1] = st.p[1] + axisU.y * ca + axisV.y * sa;
      positions[vi * 3 + 2] = st.p[2] + axisU.z * ca + axisV.z * sa;

      for (let k = 0; k < Math.min(4, st.w.length); k++) {
        skinIndices[vi * 4 + k] = st.w[k][0];
        skinWeights[vi * 4 + k] = st.w[k][1] / normW;
      }
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = i * cols + s;
      const b = a + 1;
      const c = (i + 1) * cols + s;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  // Rounded start & end cap vertices
  const capStart = coreVerts;
  const capEnd = coreVerts + 1;
  const st0 = stations[0];
  const stLast = stations[n - 1];
  positions[capStart * 3] = st0.p[0] - tangents[0].x * st0.rx * 0.55;
  positions[capStart * 3 + 1] = st0.p[1] - tangents[0].y * st0.rx * 0.55;
  positions[capStart * 3 + 2] = st0.p[2] - tangents[0].z * st0.rx * 0.55;
  skinIndices[capStart * 4] = st0.w[0][0];
  skinWeights[capStart * 4] = 1;

  positions[capEnd * 3] = stLast.p[0] + tangents[n - 1].x * stLast.rx * 0.45;
  positions[capEnd * 3 + 1] = stLast.p[1] + tangents[n - 1].y * stLast.rx * 0.45;
  positions[capEnd * 3 + 2] = stLast.p[2] + tangents[n - 1].z * stLast.rx * 0.45;
  skinIndices[capEnd * 4] = stLast.w[0][0];
  skinWeights[capEnd * 4] = 1;

  for (let s = 0; s < radialSegs; s++) {
    indices.push(capStart, s + 1, s);
    const lastRow = (n - 1) * cols;
    indices.push(capEnd, lastRow + s, lastRow + s + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildHandGroup(
  spec:HandSpec, wrist:Vec3, mat:THREE.Material,
  disposables:{dispose():void}[]
):THREE.Group{
  const group=new THREE.Group(),local=(p:Vec3)=>new THREE.Vector3(...p.map((v,i)=>(v-wrist[i])*.001) as Vec3);
  const {handlength:hl,handbreadth:hb}=spec.targets;
  // Soft-tissue enclosure is a separate artistic prior, but it follows the
  // generated wrist frame, MCP anchors and direct digit bones, not old scale.
  const palm=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),mat);
  disposables.push(palm.geometry);
  palm.position.copy(local(handWorld(spec,[0,hl*.24,-hb*.06])));
  const f=spec.frame;
  const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(...f[0]),new THREE.Vector3(...f[1]),new THREE.Vector3(...f[2]));
  if(basis.determinant()<0)basis.scale(new THREE.Vector3(-1,1,1));
  palm.quaternion.setFromRotationMatrix(basis);
  palm.scale.set(hb*.52*.001,hl*.30*.001,hb*.21*.001);
  palm.castShadow=palm.receiveShadow=true;group.add(palm);
  const wristBridge=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),mat);
  disposables.push(wristBridge.geometry);
  const a=local(wrist),c=local(spec.origin);
  wristBridge.position.copy(a.add(c).multiplyScalar(.5));
  wristBridge.quaternion.copy(palm.quaternion);
  wristBridge.scale.set(hb*.29*.001,Math.max(.025,local(spec.origin).length()*.70),hb*.20*.001);
  wristBridge.castShadow=wristBridge.receiveShadow=true;group.add(wristBridge);

  for(const b of spec.bones.filter(b=>b.kind!=='carpal'&&(b.digit===0||b.kind!=='metacarpal'))){
    const a=local(b.start),z=local(b.end),dir=z.clone().sub(a),length=dir.length();
    const r=Math.max(...b.stations.map(d=>Math.max(d[1],d[2])))*.00060;
    const geo=new THREE.CapsuleGeometry(r,length,5,12);
    const mesh=new THREE.Mesh(geo,mat);disposables.push(geo);
    mesh.position.copy(a.add(z).multiplyScalar(.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}

function buildFootToes(spec:FootSpec,ankle:Vec3,mat:THREE.Material,disposables:{dispose():void}[]):THREE.Group{
 const g=new THREE.Group(),local=(p:Vec3)=>new THREE.Vector3(...p.map((v,i)=>(v-ankle[i])*.001) as Vec3);
 const ankleGeo=new THREE.SphereGeometry(1,20,14),ankleMesh=new THREE.Mesh(ankleGeo,mat);
 const centerY=spec.registration.talarTop[1]-18;
 ankleMesh.position.copy(local([ankle[0],centerY,ankle[2]]));
 ankleMesh.scale.set(spec.targets.external.bimalleolarbreadth*.0005,Math.max(.028,(ankle[1]-centerY)*.001+.018),spec.targets.talus[0]*.00068);
 ankleMesh.castShadow=ankleMesh.receiveShadow=true;g.add(ankleMesh);disposables.push(ankleGeo);

 for(let i=0;i<5;i++){
   const ray=spec.bones.filter(b=>b.digit===i&&b.kind!=='metatarsal');
   const start=ray[0].start,end=ray[ray.length-1].end,a=local(start),z=local(end);
   const w=Math.max(...ray.flatMap(b=>b.sections.map(s=>s.width))),h=Math.max(...ray.flatMap(b=>b.sections.map(s=>s.height)));
   const geo=new THREE.SphereGeometry(1,20,14),obj=new THREE.Mesh(geo,mat);
   const center=a.clone().add(z).multiplyScalar(.5),d=z.clone().sub(a);
   // Keep external toe length separate from direct skeletal length.
   const tipPad=i===0?Math.max(3,spec.registration.externalToeResidualMm):4;
   obj.position.copy(center);obj.rotation.y=Math.atan2(d.x,d.z);
   obj.scale.set((w/2+2.8)*.001,Math.min((start[1]+end[1])*.0005,(h/2+3)*.001),d.length()/2+tipPad*.001);
   obj.castShadow=obj.receiveShadow=true;g.add(obj);disposables.push(geo);
 }
 return g;
}

export class SkinnedAnatomyHuman {
  readonly group = new THREE.Group();
  private bones: Record<string, THREE.Bone> = {};
  private boneList: THREE.Bone[] = [];
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private skinObjects: THREE.Object3D[]=[];
  private boneObjects: THREE.Object3D[]=[];
  private pelvicPreviewBuilt=false;
  private spinePreviewBuilt=false;
  private disposables: { dispose(): void }[] = [];
  private lastSkin: ExtractedMesh | null = null;
  private lastBone: ExtractedMesh | null = null;
  private lastRig: AnatomyRig | null = null;
  private lastQA: AnatomyQAReport | null = null;
  private restRootY = 0.92;
  private wireframe = false;
  private showSkeleton = false;

  rebuild(
    params: Partial<AnatomyParams>,
    appearance: HumanAppearance = DEFAULT_HUMAN_APPEARANCE,
    opts: { step?: number; wireframe?: boolean; showSkeleton?: boolean } = {}
  ): AnatomyBuildResult {
    const step = opts.step ?? 4.5;
    if (opts.wireframe !== undefined) this.wireframe = opts.wireframe;
    if (opts.showSkeleton !== undefined) this.showSkeleton = opts.showSkeleton;

    this.clear();

    const rig = solveAnatomyRig(params);
    const { skinMesh, qa } = buildAnatomyHead(rig, step, appearance.skinColor);
    const {cranium,mandible,boneMesh}=buildAnatomyHeadBones(rig);

    this.lastRig = rig;
    this.lastSkin = skinMesh;
    this.lastBone = boneMesh;
    this.lastQA = qa;

    const { body, profile, postcranial } = rig;
    const bodyRef=postcranialReference(profile.id);
    const female = profile.id === 'female';
    const hScale = profile.statureMm / 1755;
    const g = profile.limbGracility;
    const mGain = 1 + 0.16 * rig.params.muscleMass;
    const fGain = 1 + 0.18 * rig.params.adiposity;

    // 1. Build articulated Three.js Skeleton directly from rig.body joint coordinates (metres)
    const worldPos: Record<string, [number, number, number]> = {
      root: mm3(body.pelvis),
      spine1: mm3(body.lumbar),
      spine2: mm3(body.thoraxLow),
      chest: mm3(body.thoraxTop),
      neck: mm3(body.neckBase),
      head: mm3(body.headOrigin),
      shoulderL: mm3(body.left.clavicleEnd),
      upperArmL: mm3(body.left.shoulder),
      forearmL: mm3(body.left.elbow),
      handL: mm3(body.left.wrist),
      shoulderR: mm3(body.right.clavicleEnd),
      upperArmR: mm3(body.right.shoulder),
      forearmR: mm3(body.right.elbow),
      handR: mm3(body.right.wrist),
      thighL: mm3(body.left.hip),
      calfL: mm3(body.left.knee),
      footL: mm3(body.left.ankle),
      thighR: mm3(body.right.hip),
      calfR: mm3(body.right.knee),
      footR: mm3(body.right.ankle),
    };

    const parentMap: Record<string, string | null> = {
      root: null,
      spine1: 'root',
      spine2: 'spine1',
      chest: 'spine2',
      neck: 'chest',
      head: 'neck',
      shoulderL: 'chest',
      upperArmL: 'shoulderL',
      forearmL: 'upperArmL',
      handL: 'forearmL',
      shoulderR: 'chest',
      upperArmR: 'shoulderR',
      forearmR: 'upperArmR',
      handR: 'forearmR',
      thighL: 'root',
      calfL: 'thighL',
      footL: 'calfL',
      thighR: 'root',
      calfR: 'thighR',
      footR: 'calfR',
    };

    const names = Object.keys(worldPos);
    const idx: Record<string, number> = {};
    const bones: Record<string, THREE.Bone> = {};
    const boneList: THREE.Bone[] = [];

    names.forEach((name, i) => {
      const bone = new THREE.Bone();
      bone.name = name;
      idx[name] = i;
      bones[name] = bone;
      boneList.push(bone);
    });

    for (const name of names) {
      const pName = parentMap[name];
      const wp = worldPos[name];
      if (!pName) {
        bones[name].position.set(wp[0], wp[1], wp[2]);
        this.group.add(bones[name]);
      } else {
        const pp = worldPos[pName];
        bones[name].position.set(wp[0] - pp[0], wp[1] - pp[1], wp[2] - pp[2]);
        bones[pName].add(bones[name]);
      }
    }

    this.bones = bones;
    this.boneList = boneList;
    this.restRootY = worldPos.root[1];
    this.group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(boneList);

    // 2. Shared PBR Skin Materials (seamless head + body tone & subsurface sheen)
    const headSkinMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      color: '#ffffff',
      roughness: 0.50,
      metalness: 0.0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.58,
      sheen: 0.28,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#ffcab0'),
      wireframe: this.wireframe,
    });
    const bodySkinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(appearance.skinColor),
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.05,
      clearcoatRoughness: 0.62,
      sheen: 0.28,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#ffcab0'),
      wireframe: this.wireframe,
    });
    this.disposables.push(headSkinMat, bodySkinMat);

    const addSkinned = (geo: THREE.BufferGeometry) => {
      this.disposables.push(geo);
      const m = new THREE.SkinnedMesh(geo, bodySkinMat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.bind(skeleton);
      this.group.add(m);
      this.skinObjects.push(m);
      return m;
    };

    // 3. Sculpted Skinned Torso & Neck derived strictly from Male/Female skeletal widths & depths
    const pelvRx = (postcranial.BIB * 0.5 + (female ? 32 : 18)) * 0.001 * fGain;
    const pelvRz = (profile.pelvisDepthMm * 0.5 + (female ? 22 : 16)) * 0.001 * fGain;
    const waistRx = (profile.thoraxWidthMm * (female ? 0.38 : 0.46) + 12) * 0.001 * (0.55 + 0.45 * fGain);
    const waistRz = (profile.thoraxDepthMm * (female ? 0.40 : 0.46) + 10) * 0.001 * (0.55 + 0.45 * fGain);
    const chestRx = (profile.thoraxWidthMm * 0.5 + (female ? 14 : 26)) * 0.001 * (0.5 + 0.5 * mGain);
    const chestRz = (profile.thoraxDepthMm * 0.5 + (female ? 14 : 20)) * 0.001 * (0.55 + 0.45 * fGain);
    const shRx = (Math.abs(body.left.shoulder[0]) + 14 * g) * 0.001 * (0.65 + 0.35 * mGain);
    const neckR = 0.056 * profile.neckGracility * (0.88 + 0.12 * mGain);
    const neckTopY = (body.headOrigin[1] - 122 * rig.sy) * 0.001;
    const neckTopZ = (body.headOrigin[2] - 18 * rig.sz) * 0.001;
    const pelvY = worldPos.root[1];
    const waistY = worldPos.spine1[1] + 0.015 * hScale;
    const ribLowY = worldPos.spine2[1];
    const bustY = (body.thoraxMid[1] - (female ? 12 : 0) * hScale) * 0.001;
    const shY = worldPos.chest[1];
    const neckBaseY = worldPos.neck[1];

    const torsoRings: RingDef[] = [
      { y: pelvY - 0.085 * hScale, z: -0.004, rx: pelvRx * 0.72, rz: pelvRz * 0.72, w: [[idx.root, 1]], crotchPinch: 1 },
      { y: pelvY - 0.025 * hScale, z: -0.006, rx: pelvRx * 1.02, rz: pelvRz * 1.04, w: [[idx.root, 0.96], [idx.spine1, 0.04]], glute: (female ? 0.044 : 0.028) * fGain, spineFurrow: 0.012 },
      { y: pelvY + 0.045 * hScale, z: -0.002, rx: pelvRx * 0.96, rz: pelvRz * 0.96, w: [[idx.root, 0.78], [idx.spine1, 0.22]], glute: (female ? 0.032 : 0.018) * fGain, spineFurrow: 0.014 },
      { y: waistY, z: 0.006, rx: waistRx, rz: waistRz, w: [[idx.root, 0.22], [idx.spine1, 0.68], [idx.spine2, 0.1]], spineFurrow: 0.018 },
      { y: ribLowY, z: 0.006, rx: waistRx * 1.08 + (chestRx - waistRx) * 0.35, rz: waistRz * 1.06 + (chestRz - waistRz) * 0.35, w: [[idx.spine1, 0.32], [idx.spine2, 0.62], [idx.chest, 0.06]], spineFurrow: 0.016 },
      { y: bustY - 0.035 * hScale, z: 0.008, rx: chestRx * 0.96, rz: chestRz * 0.98, w: [[idx.spine2, 0.45], [idx.chest, 0.55]], bust: female ? 0.052 * fGain : 0, pec: female ? 0 : 0.018 * mGain, spineFurrow: 0.014 },
      { y: bustY + 0.015 * hScale, z: 0.006, rx: chestRx * 1.04, rz: chestRz * 1.02, w: [[idx.spine2, 0.2], [idx.chest, 0.8]], bust: female ? 0.046 * fGain : 0, pec: female ? 0 : 0.026 * mGain, spineFurrow: 0.012 },
      { y: shY - 0.01 * hScale, z: 0.002, rx: shRx * 0.96, rz: chestRz * 0.88, w: [[idx.chest, 0.92], [idx.neck, 0.08]], pec: female ? 0 : 0.014 * mGain, spineFurrow: 0.008 },
      { y: shY + 0.035 * hScale, z: -0.004, rx: shRx * 0.68, rz: neckR * 1.48, w: [[idx.chest, 0.72], [idx.neck, 0.28]] },
      { y: neckBaseY, z: -0.008, rx: neckR * 1.24, rz: neckR * 1.22, w: [[idx.chest, 0.35], [idx.neck, 0.65]] },
      { y: (neckBaseY + neckTopY) * 0.5, z: (worldPos.neck[2]+neckTopZ)/2, rx: neckR * 0.98, rz: neckR * 1.02, w: [[idx.neck, 0.76], [idx.head, 0.24]] },
      { y: neckTopY, z: neckTopZ, rx: neckR * 0.94, rz: neckR * 0.96, w: [[idx.neck, 0.25], [idx.head, 0.75]] },
    ];
    addSkinned(buildSkinnedTorsoGeometry(torsoRings, 44, female));

    // 4. Sculpted Skinned Arms + Anatomical Hands
    const armScale = g * (postcranial.HHD/bodyRef.HHD) * (0.72 + 0.28 * mGain) * (0.82 + 0.18 * fGain);
    for (const side of [-1, 1] as const) {
      const s = side > 0 ? 'L' : 'R';
      const limb = side > 0 ? body.left : body.right;
      const pClav = mm3(limb.clavicleEnd);
      const pSh = mm3(limb.shoulder);
      const pEl = mm3(limb.elbow);
      const pWr = mm3(limb.wrist);
      const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
      const armStations: LimbStation[] = [
        { p: lerp3(pClav, pSh, 0.25), rx: 0.056 * armScale, rz: 0.058 * armScale, w: [[idx.chest, 0.6], [idx[`shoulder${s}`], 0.4]] },
        { p: pSh, rx: 0.054 * armScale, rz: 0.056 * armScale, w: [[idx[`shoulder${s}`], 0.35], [idx[`upperArm${s}`], 0.65]] },
        { p: lerp3(pSh, pEl, 0.45), rx: 0.044 * armScale, rz: 0.048 * armScale, w: [[idx[`upperArm${s}`], 1]] },
        { p: pEl, rx: 0.036 * armScale, rz: 0.038 * armScale, w: [[idx[`upperArm${s}`], 0.5], [idx[`forearm${s}`], 0.5]] },
        { p: lerp3(pEl, pWr, 0.35), rx: 0.038 * armScale, rz: 0.039 * armScale, w: [[idx[`forearm${s}`], 1]] },
        { p: lerp3(pEl, pWr, 0.78), rx: 0.028 * armScale, rz: 0.029 * armScale, w: [[idx[`forearm${s}`], 0.85], [idx[`hand${s}`], 0.15]] },
        { p: pWr, rx: 0.025 * armScale, rz: 0.022 * armScale, w: [[idx[`forearm${s}`], 0.3], [idx[`hand${s}`], 0.7]] },
      ];
      addSkinned(buildSkinnedLimbGeometry(armStations, 20));

      const handGrp = buildHandGroup(side>0?rig.hands.left:rig.hands.right,limb.wrist,bodySkinMat,this.disposables);
      bones[`hand${s}`].add(handGrp);
      this.skinObjects.push(handGrp);
    }

    // 5. Sculpted Skinned Legs (following measured long-bone lengths) + Feet flush at Y = 0
    const legScale = g * (postcranial.FHD/bodyRef.FHD) * (0.72 + 0.28 * mGain) * (0.78 + 0.22 * fGain);
    for (const side of [-1, 1] as const) {
      const s = side > 0 ? 'L' : 'R';
      const limb = side > 0 ? body.left : body.right;
      const pHip = mm3(limb.hip);
      const pTroch = mm3(limb.trochanter);
      const pKnee = mm3(limb.knee);
      const pAnk = mm3(limb.ankle);
      const patella=side>0?rig.patellae.left:rig.patellae.right;
      const femur=rig.longBones.find(b=>b.id===(side>0?'left.femur':'right.femur'))!, tibia=rig.longBones.find(b=>b.id===(side>0?'left.tibia':'right.tibia'))!;
      const kneecap=mm3(patella.center);
      const kneeFront=kneecap[2]+patella.thickness*.0005+.006;
      const kneeBack=pKnee[2]-femur.distalDiameters[1]*.0005-.008;
      const kneeSection:[number,number,number]=[pKnee[0],pKnee[1]+(kneecap[1]-pKnee[1])*.45,(kneeFront+kneeBack)*.5];
      const kneeRx=Math.max(.050*legScale,femur.distalDiameters[0]*.0005+.006);
      const kneeRz=(kneeFront-kneeBack)*.5;
      const plateau=mm3(patella.tibialPlateau);
      const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
      // Upper thigh starts between hip acetabulum & greater trochanter, then converges from hip to knee
      const thighTop: [number, number, number] = [
        pHip[0] * 0.62 + pTroch[0] * 0.38,
        pHip[1] + 0.015 * hScale,
        pHip[2] - 0.004,
      ];
      const thighUpper: [number, number, number] = [
        pHip[0] * 0.55 + pTroch[0] * 0.45,
        pHip[1] - 0.075 * hScale,
        pHip[2] + 0.004,
      ];
      const legStations: LimbStation[] = [
        { p: thighTop, rx: (female ? 0.094 : 0.088) * legScale, rz: (female ? 0.096 : 0.092) * legScale, w: [[idx.root, 0.58], [idx[`thigh${s}`], 0.42]] },
        { p: thighUpper, rx: (female ? 0.088 : 0.084) * legScale, rz: (female ? 0.090 : 0.088) * legScale, w: [[idx.root, 0.2], [idx[`thigh${s}`], 0.8]] },
        { p: lerp3(thighUpper, pKnee, 0.48), rx: 0.068 * legScale, rz: 0.072 * legScale, w: [[idx[`thigh${s}`], 1]] },
        { p: kneeSection, rx:kneeRx, rz:kneeRz, w: [[idx[`thigh${s}`], 0.5], [idx[`calf${s}`], 0.5]] },
        { p: plateau, rx:tibia.proximalDiameters[0]*.0005+.009,rz:tibia.proximalDiameters[1]*.0005+.014,w:[[idx[`calf${s}`],.85],[idx[`thigh${s}`],.15]] },
        { p: lerp3(pKnee, pAnk, 0.30), rx: 0.054 * legScale, rz: 0.058 * legScale, w: [[idx[`calf${s}`], 1]] },
        { p: lerp3(pKnee, pAnk, 0.72), rx: 0.038 * legScale, rz: 0.041 * legScale, w: [[idx[`calf${s}`], 0.9], [idx[`foot${s}`], 0.1]] },
        { p: pAnk, rx: 0.034 * legScale, rz: 0.036 * legScale, w: [[idx[`calf${s}`], 0.35], [idx[`foot${s}`], 0.65]] },
      ];
      addSkinned(buildSkinnedLimbGeometry(legStations, 22));

      // Standing foot envelope follows measured heel/forefoot dimensions
      // and actual bony head anchors; toes are separate soft-tissue forms.
      const foot=side>0?rig.feet.left:rig.feet.right,ext=foot.targets.external;
      const heel=foot.heel.map(v=>v*.001),ball=foot.head[0][2]*.001,mid=foot.head[2][0]*.001;
      const heelRx=ext.heelbreadth*.0005,ballRx=ext.footbreadthhorizontal*.0005;
      const heelY=(foot.targets.heelPad+foot.targets.calcaneus[4]*.45)*.001;
      const headY=Math.max(...foot.head.map(p=>p[1]))*.001;
      const fw:[[number,number]]=[[idx[`foot${s}`],1]];
      const footStations:LimbStation[]=[
        {p:[heel[0],heelY,heel[2]+heelRx*.55],rx:heelRx,rz:heelY,w:fw},
        {p:[heel[0],heelY,heel[2]+ext.footlength*.00025],rx:heelRx*.95,rz:heelY,w:fw},
        {p:[(heel[0]+mid)/2,heelY*.9,heel[2]+ext.footlength*.00049],rx:ballRx*.72,rz:heelY*.90,w:fw},
        {p:[mid,headY,ball-ballRx*.22],rx:ballRx,rz:headY,w:fw},
        {p:[mid,headY*.82,ball+ballRx*.05],rx:ballRx*.94,rz:headY*.82,w:fw},
      ];
      addSkinned(buildSkinnedLimbGeometry(footStations,24));
      const toes=buildFootToes(foot,limb.ankle,bodySkinMat,this.disposables);
      bones[`foot${s}`].add(toes);this.skinObjects.push(toes);
    }

    // 6. Bone-First Craniofacial Head IN SKIN + Separate Glossy Eyeballs mounted on `head` bone
    const headGeo = buildHeadGeometry(skinMesh);
    this.disposables.push(headGeo);
    const headMeshObj = new THREE.Mesh(headGeo, headSkinMat);
    headMeshObj.castShadow = true;
    headMeshObj.receiveShadow = true;
    bones.head.add(headMeshObj);
    this.skinObjects.push(headMeshObj);

    const irisTex = createIrisTexture(appearance.eyeColor);
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      wireframe: this.wireframe,
    });
    const eyeGeo = new THREE.SphereGeometry(rig.orbit.radius * 0.001, 24, 18);
    eyeGeo.rotateY(-Math.PI * 0.5);
    this.disposables.push(irisTex, eyeMat, eyeGeo);

    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(
        side * rig.orbit.separation * 0.5 * 0.001,
        rig.orbit.y * 0.001,
        rig.orbit.z * 0.001
      );
      bones.head.add(eye);
      this.skinObjects.push(eye);
    }

    // Inspect actual generated bone surfaces in the same animated hierarchy.
    // Unmodelled skeletal regions remain helper lines, not forged anatomy.
    const boneMat=new THREE.MeshStandardMaterial({color:'#d8c8a0',roughness:.75});
    const headMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75});
    this.disposables.push(boneMat,headMat);
    for(const [id,m] of [['cranium',cranium],['mandible',mandible]] as const){
      const geo=buildHeadGeometry(m),obj=new THREE.Mesh(geo,headMat);
      obj.name=id;this.disposables.push(geo);
      bones.head.add(obj);this.boneObjects.push(obj);
    }
    const bindName={femur:'thigh',tibia:'calf',humerus:'upperArm',radius:'forearm',ulna:'forearm',fibula:'calf'} as const;
    for(const spec of [...rig.longBones,...rig.pairedBones]){
      const source=longBoneMesh(spec);
      const binding=bindName[spec.name]+(spec.id.startsWith('left.')?'L':'R');
      const origin=worldPos[binding];
      const positions=source.positions.map((v,i)=>v*.001-origin[i%3]);
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
      geo.setIndex(new THREE.BufferAttribute(source.indices,1));geo.computeVertexNormals();
      const obj=new THREE.Mesh(geo,boneMat);
      obj.name=spec.id;obj.castShadow=true;
      bones[binding].add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
    }

    for(const side of ['left','right'] as const){
      const spec=rig.patellae[side],binding=side==='left'?'thighL':'thighR',base=worldPos[binding],source=patellaMesh(spec);
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(source.positions.map((v,i)=>v*.001-base[i%3]),3));
      geo.setIndex(new THREE.BufferAttribute(source.indices,1));geo.computeVertexNormals();
      const obj=new THREE.Mesh(geo,boneMat);obj.name=spec.id;obj.castShadow=true;
      bones[binding].add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
    }
    const hyoidSrc=hyoidMesh(rig.hyoid),hyoidGeo=new THREE.BufferGeometry();
    hyoidGeo.setAttribute('position',new THREE.BufferAttribute(hyoidSrc.positions.map((v,i)=>v*.001-worldPos.neck[i%3]),3));
    hyoidGeo.setIndex(new THREE.BufferAttribute(hyoidSrc.indices,1));hyoidGeo.computeVertexNormals();
    const hyoidObj=new THREE.Mesh(hyoidGeo,boneMat);hyoidObj.name='hyoid';hyoidObj.castShadow=true;
    bones.neck.add(hyoidObj);this.boneObjects.push(hyoidObj);this.disposables.push(hyoidGeo);
    for(const side of ['left','right'] as const){
      const binding=side==='left'?'handL':'handR',base=worldPos[binding];
      for(const spec of rig.hands[side].bones){
        const source=handBoneMesh(spec),geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.BufferAttribute(source.positions.map((v,i)=>v*.001-base[i%3]),3));
        geo.setIndex(new THREE.BufferAttribute(source.indices,1));geo.computeVertexNormals();
        const obj=new THREE.Mesh(geo,boneMat);obj.name=spec.id;obj.castShadow=true;
        bones[binding].add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
      }
    }
    for(const side of ['left','right'] as const){
      const binding=side==='left'?'footL':'footR',base=worldPos[binding];
      for(const spec of rig.feet[side].bones){
        const source=footBoneMesh(spec),geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.BufferAttribute(source.positions.map((v,i)=>v*.001-base[i%3]),3));
        geo.setIndex(new THREE.BufferAttribute(source.indices,1));geo.computeVertexNormals();
        const obj=new THREE.Mesh(geo,boneMat);obj.name=spec.id;obj.castShadow=true;
        bones[binding].add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
      }
    }
    // Optional SkeletonHelper (off by default — controlled by top bar 'Скелет' toggle)
    this.skeletonHelper = new THREE.SkeletonHelper(bones.root);
    this.skeletonHelper.visible = this.showSkeleton;
    this.group.add(this.skeletonHelper);
    this.setSkeletonVisible(this.showSkeleton);

    return { rig, qa, skinMesh, boneMesh };
  }

  update(t: number, animId: string): void {
    const b = this.bones;
    if (!b.root) return;
    for (const bn of this.boneList) bn.rotation.set(0, 0, 0);
    b.root.position.set(0, this.restRootY, 0);
    const female = this.lastRig?.profile.id === 'female';

    if (animId === 'idle') {
      const br = Math.sin(t * 1.85);
      b.root.position.y = this.restRootY + br * 0.006;
      b.root.rotation.y = -0.1;
      b.chest.rotation.y = 0.08;
      b.chest.rotation.x = br * 0.018;
      b.head.rotation.y = 0.04 + Math.sin(t * 0.65) * 0.1;
      b.head.rotation.z = Math.sin(t * 0.45) * 0.02;
      b.upperArmL.rotation.z = 0.07 + br * 0.014;
      b.upperArmR.rotation.z = -0.07 - br * 0.014;
      b.forearmL.rotation.x = -0.14;
      b.forearmR.rotation.x = -0.18;
    } else if (animId === 'walk') {
      const s = t * 4.6;
      const stride = Math.sin(s);
      const lift = Math.cos(s);
      const swayAmp = female ? 0.085 : 0.045;
      b.root.position.y = this.restRootY + Math.abs(Math.cos(s)) * 0.018 - 0.01;
      b.root.rotation.z = stride * swayAmp;
      b.root.rotation.y = -stride * 0.09;
      b.chest.rotation.y = stride * 0.11;
      b.head.rotation.y = -stride * 0.04;
      b.thighL.rotation.x = stride * 0.42;
      b.thighR.rotation.x = -stride * 0.42;
      b.calfL.rotation.x = Math.max(0, -lift * 0.58 + 0.14);
      b.calfR.rotation.x = Math.max(0, lift * 0.58 + 0.14);
      b.footL.rotation.x = -stride * 0.16;
      b.footR.rotation.x = stride * 0.16;
      b.upperArmL.rotation.x = -stride * 0.34;
      b.upperArmR.rotation.x = stride * 0.34;
      b.upperArmL.rotation.z = 0.06;
      b.upperArmR.rotation.z = -0.06;
      b.forearmL.rotation.x = -0.22 - Math.max(0, -stride) * 0.22;
      b.forearmR.rotation.x = -0.22 - Math.max(0, stride) * 0.22;
    } else if (animId === 'run') {
      const s = t * 7.6;
      const stride = Math.sin(s);
      const lift = Math.cos(s);
      b.root.position.y = this.restRootY - 0.03 + Math.abs(Math.cos(s)) * 0.045;
      b.spine1.rotation.x = 0.16;
      b.root.rotation.y = -stride * 0.14;
      b.chest.rotation.y = stride * 0.2;
      b.thighL.rotation.x = stride * 0.72 - 0.1;
      b.thighR.rotation.x = -stride * 0.72 - 0.1;
      b.calfL.rotation.x = Math.max(0.08, -lift * 0.95 + 0.32);
      b.calfR.rotation.x = Math.max(0.08, lift * 0.95 + 0.32);
      b.upperArmL.rotation.x = -stride * 0.68;
      b.upperArmR.rotation.x = stride * 0.68;
      b.forearmL.rotation.x = -1.1;
      b.forearmR.rotation.x = -1.1;
    } else if (animId === 'combat') {
      const br = Math.sin(t * 3.6);
      b.root.position.y = this.restRootY - 0.075 + br * 0.014;
      b.root.rotation.y = -0.42;
      b.spine1.rotation.x = 0.14;
      b.chest.rotation.y = 0.26;
      b.head.rotation.y = 0.2;
      b.thighL.rotation.x = -0.38;
      b.calfL.rotation.x = 0.58;
      b.thighR.rotation.x = 0.22;
      b.calfR.rotation.x = 0.32;
      b.upperArmL.rotation.set(-0.72 + br * 0.04, 0.18, 0.32);
      b.forearmL.rotation.x = -1.2;
      b.upperArmR.rotation.set(-0.52 - br * 0.04, -0.26, -0.4);
      b.forearmR.rotation.x = -1.32;
    }
  }

  private ensurePelvisPreview():void{
    const rig=this.lastRig,root=this.bones.root;
    if(!rig||!root||this.pelvicPreviewBuilt)return;
    const sacrumField=sacrumMesh(rig);
    const meshes=[
      {id:'left.osCoxae',...hemipelvisMesh(rig.pelvisAnatomy,1)},
      {id:'right.osCoxae',...hemipelvisMesh(rig.pelvisAnatomy,-1)},
      {id:'sacrum',...sacrumField},
      ...coccyxGeometry(rig.pelvisAnatomy,sacrumField.evaluate).meshes,
    ];
    const material=new THREE.MeshStandardMaterial({color:'#d8c8a0',roughness:.75});
    this.disposables.push(material);
    const zOffset=(rig.body.left.hip[2]-rig.body.pelvis[2])*.001;
    for(const m of meshes){
      const geometry=new THREE.BufferGeometry();
      const positions=m.positions.map((v,i)=>v*.001+(i%3===2?zOffset:0));
      geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
      geometry.setIndex(new THREE.BufferAttribute(m.indices,1));geometry.computeVertexNormals();
      const obj=new THREE.Mesh(geometry,material);
      obj.name=m.id;obj.castShadow=true;root.add(obj);
      this.boneObjects.push(obj);this.disposables.push(geometry);
    }
    this.pelvicPreviewBuilt=true;
  }

  private ensureSpinePreview():void{
    const rig=this.lastRig;
    if(!rig||this.spinePreviewBuilt)return;
    const material=new THREE.MeshStandardMaterial({color:'#d8c8a0',roughness:.75});
    this.disposables.push(material);
    for(const spec of rig.vertebrae){
      const level=Number(spec.id.slice(1)),region=spec.id[0];
      const binding=region==='L'?(level>=4?'root':'spine1'):region==='T'?(level>=7?'spine2':'chest'):'neck';
      const parent=this.bones[binding];
      // Build relative to rest skeletal coordinates, independent of current animation.
      const base=binding==='root'?rig.body.pelvis:binding==='spine1'?rig.body.lumbar:
        binding==='spine2'?rig.body.thoraxLow:binding==='chest'?rig.body.thoraxTop:rig.body.neckBase;
      const {volume,evaluate}=sampleVertebra(rig,spec);
      const source=extractAnatomyLayer(volume,'bone','#ffffff',evaluate);
      const geo=new THREE.BufferGeometry();
      const positions=source.positions.slice();
      for(let i=0;i<positions.length;i+=3){const p=vertebraWorld(spec,[positions[i],positions[i+1],positions[i+2]]);positions.set(p.map((v,j)=>(v-base[j])*.001),i);}
      geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
      geo.setIndex(new THREE.BufferAttribute(source.indices,1));geo.computeVertexNormals();
      const obj=new THREE.Mesh(geo,material);obj.name=spec.id;obj.castShadow=true;
      parent.add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
    }
    for(const spec of [rig.craniovertebral.atlas,rig.craniovertebral.axis]){
      const {volume,evaluate}=sampleUpperCervical(rig,spec);
      const m=extractAnatomyLayer(volume,'bone','#ffffff',evaluate),base=rig.body.neckBase;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(m.positions.map((v,i)=>(v+spec.center[i%3]-base[i%3])*.001),3));
      geo.setIndex(new THREE.BufferAttribute(m.indices,1));geo.computeVertexNormals();
      const obj=new THREE.Mesh(geo,material);obj.name=spec.id;obj.castShadow=true;
      this.bones.neck.add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
    }
    for(const spec of rig.ribs){
      const binding=spec.level>=7?'spine2':'chest';
      const base=binding==='spine2'?rig.body.thoraxLow:rig.body.thoraxTop;
      const source=ribMesh(spec);
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(source.positions.map((v,i)=>(v-base[i%3])*.001),3));
      geo.setIndex(new THREE.BufferAttribute(source.indices,1));geo.computeVertexNormals();
      const obj=new THREE.Mesh(geo,material);obj.name=spec.id;obj.castShadow=true;
      this.bones[binding].add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
    }
    for(const spec of sternumMeshes(rig.sternum)){
      const base=rig.body.thoraxTop,geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(spec.positions.map((v,i)=>(v-base[i%3])*.001),3));
      geo.setIndex(new THREE.BufferAttribute(spec.indices,1));geo.computeVertexNormals();
      const obj=new THREE.Mesh(geo,material);obj.name=spec.id;obj.castShadow=true;
      this.bones.chest.add(obj);this.boneObjects.push(obj);this.disposables.push(geo);
    }
    // Both sides share the same measured local shape model; extract it once,
    // then apply separate rest frames and reflected winding.
    const scapulaSample=sampleScapula(rig,rig.shoulderGirdle.left.scapula);
    const scapulaSource=extractAnatomyLayer(scapulaSample.volume,'bone','#ffffff',scapulaSample.evaluate);
    for(const side of ['left','right'] as const){
      const g=rig.shoulderGirdle[side],cm=clavicleMesh(g.clavicle);
      const base=rig.body.thoraxTop,cgeo=new THREE.BufferGeometry();
      cgeo.setAttribute('position',new THREE.BufferAttribute(cm.positions.map((v,i)=>(v-base[i%3])*.001),3));
      cgeo.setIndex(new THREE.BufferAttribute(cm.indices,1));cgeo.computeVertexNormals();
      const clavicle=new THREE.Mesh(cgeo,material);clavicle.name=g.clavicle.id;clavicle.castShadow=true;
      this.bones.chest.add(clavicle);this.boneObjects.push(clavicle);this.disposables.push(cgeo);
      const m=scapulaSource;
      const positions=m.positions.slice(),indices=m.indices.slice(),ac=g.clavicle.ac;
      for(let i=0;i<m.positions.length;i+=3){
        const p=scapulaWorld(g.scapula,[m.positions[i],m.positions[i+1],m.positions[i+2]]);
        positions[i]=(p[0]-ac[0])*.001;positions[i+1]=(p[1]-ac[1])*.001;positions[i+2]=(p[2]-ac[2])*.001;
      }
      // Right-sided reflection reverses triangle winding.
      if(side==='right')for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
      const sgeo=new THREE.BufferGeometry();
      sgeo.setAttribute('position',new THREE.BufferAttribute(positions,3));
      sgeo.setIndex(new THREE.BufferAttribute(indices,1));sgeo.computeVertexNormals();
      const scapula=new THREE.Mesh(sgeo,material);scapula.name=g.scapula.id;scapula.castShadow=true;
      this.bones[side==='left'?'shoulderL':'shoulderR'].add(scapula);
      this.boneObjects.push(scapula);this.disposables.push(sgeo);
    }
    this.spinePreviewBuilt=true;
  }

  setSkeletonVisible(v: boolean): void {
    this.showSkeleton = v;
    if(v){this.ensurePelvisPreview();this.ensureSpinePreview();}
    if (this.skeletonHelper) this.skeletonHelper.visible = v;
    for(const obj of this.skinObjects) obj.visible=!v;
    for(const obj of this.boneObjects) obj.visible=v;
  }

  setWireframe(v: boolean): void {
    this.wireframe = v;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const m = obj.material as THREE.MeshStandardMaterial;
        if ('wireframe' in m) {
          m.wireframe = v;
          m.needsUpdate = true;
        }
      }
    });
  }

  getLatest(): { rig: AnatomyRig; qa: AnatomyQAReport; skin: ExtractedMesh; bone: ExtractedMesh } | null {
    if (!this.lastRig || !this.lastQA || !this.lastSkin || !this.lastBone) return null;
    return { rig: this.lastRig, qa: this.lastQA, skin: this.lastSkin, bone: this.lastBone };
  }

  private clear(): void {
    this.group.clear();
    this.bones = {};
    this.boneList = [];
    this.skinObjects=[];this.boneObjects=[];this.pelvicPreviewBuilt=false;this.spinePreviewBuilt=false;
    if (this.skeletonHelper) {
      this.skeletonHelper.dispose();
      this.skeletonHelper = null;
    }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }

  dispose(): void {
    this.clear();
  }
}
