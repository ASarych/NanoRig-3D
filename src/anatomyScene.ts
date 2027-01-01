import {createFaceScene} from './faceScene.ts';
import {poseFace} from './faceRig.ts';
import {exportFaceGLB} from './faceGLB.ts';
import type {AnatomyRecipe} from './anatomyRecipe.ts';
import {buildHeadCartilage} from './headCartilage.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import {buildAnatomyModel} from './anatomyBuild.ts';
import {DEFAULT_ANATOMY_MODE, type AnatomyMode} from './anatomyRecipe.ts';
import {bodyColorMask} from './bodyGarment.ts';
import {bodyBindingWeights,type EnvelopeRegion} from './bodyEnvelope.ts';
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
  buildAnatomyHeadBones,
  type AnatomyInput,
  type AnatomyQAReport,
  type AnatomyRig,
  type ExtractedMesh,
  type Vec3,
} from './anatomy';

import type {anatomyReceipt} from './anatomyAgent.ts';
export type AnatomyTissueView = 'skin' | 'bone' | 'muscle' | 'fat' | 'cartilage';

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
  boneMesh: ExtractedMesh | null;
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
  private face: ReturnType<typeof createFaceScene> | null = null;
  private boneList: THREE.Bone[] = [];
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private skinObjects: THREE.Object3D[]=[];
  private boneObjects: THREE.Object3D[]=[];
  private muscleObjects: THREE.Object3D[]=[];
  private fatObjects: THREE.Object3D[]=[];
  private cartilageObjects: THREE.Object3D[]=[];
  private mode: AnatomyMode = DEFAULT_ANATOMY_MODE;
  private tissueView:AnatomyTissueView='skin';
  private pelvicPreviewBuilt=false;
  private spinePreviewBuilt=false;
  private disposables: { dispose(): void }[] = [];
  private lastSkin: ExtractedMesh | null = null;
  private lastBone: ExtractedMesh | null = null;
  private lastRig: AnatomyRig | null = null;
  private receipt: ReturnType<typeof anatomyReceipt> | null = null;
  private lastQA: AnatomyQAReport | null = null;
  private restRootY = 0.92;
  private wireframe = false;
  private showSkeleton = false;

  rebuild(
    params: AnatomyInput,
    appearance: HumanAppearance = DEFAULT_HUMAN_APPEARANCE,
    opts: { mode?: AnatomyMode; step?: number; wireframe?: boolean; showSkeleton?: boolean; tissueView?:AnatomyTissueView } = {}
  ): AnatomyBuildResult {
    const step = opts.step ?? 4.5;
    if (opts.wireframe !== undefined) this.wireframe = opts.wireframe;
    if (opts.showSkeleton !== undefined) this.showSkeleton = opts.showSkeleton;
    if(opts.tissueView!==undefined)this.tissueView=opts.tissueView;else if(opts.showSkeleton!==undefined)this.tissueView=opts.showSkeleton?'bone':'skin';

    const model = buildAnatomyModel(params, {mode: opts.mode, step, skinColor: appearance.skinColor});
    const {rig, soft, envelope, unified, head: {skinMesh, qa}} = model;
    const skull = model.mode === 'detailed' ? buildAnatomyHeadBones(rig) : null;
    const boneMesh = skull?.boneMesh ?? null;
    this.clear();
    this.mode = model.mode;
    if (this.mode === 'implicit-outer') {
      this.tissueView = 'skin';
      this.showSkeleton = false;
    }

    this.lastRig = rig;
    this.lastSkin = skinMesh;
    this.lastBone = boneMesh;
    this.lastQA = qa;

    const { body, profile, postcranial } = rig;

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
      vertexColors:true,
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

    // 3–5. Source-conditioned muscle/fat/skin geometry in the same
    // existing animation hierarchy. All emitted neutral meshes are
    // also available to the independent CPU witness.
    this.receipt = model.anatomy;
    const face = createFaceScene(bones.head,rig,skinMesh.positions,model.face);
    this.face = face;
    this.disposables.push(face);
    const addTissue=(id:string,mesh:TissueMesh,material:THREE.Material|THREE.Material[],region:EnvelopeRegion,side:'left'|'right'|undefined,objects:THREE.Object3D[],unifiedWeights=false,regions?:Uint8Array,mask?:Uint8Array)=>{
      const geo=new THREE.BufferGeometry(),positions=mesh.positions.map(v=>v*.001);
      const n=positions.length/3,si=new Uint16Array(n*4),sw=new Float32Array(n*4);
      for(let i=0;i<n;i++){
        const p:Vec3=[mesh.positions[i*3],mesh.positions[i*3+1],mesh.positions[i*3+2]],w=unifiedWeights?unified.binding(p):bodyBindingWeights(rig,p,region,side);
        for(let j=0;j<w.length;j++){si[i*4+j]=idx[w[j][0]];sw[i*4+j]=w[j][1];}
      }
      geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
      if(regions){const color=new Float32Array(n*3);for(let i=0;i<n;i++)color.set(regions[i]===2?[.68,.55,.51]:regions[i]===1?[.73,.64,.61]:[1,1,1],i*3);geo.setAttribute('color',new THREE.BufferAttribute(color,3));}
      geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
      if(mask){const ordered=new Uint32Array(mesh.indices.length);let k=0;for(const color of [0,1]){const start=k;for(let i=0;i<mask.length;i++)if(mask[i]===color){ordered[k++]=mesh.indices[3*i];ordered[k++]=mesh.indices[3*i+1];ordered[k++]=mesh.indices[3*i+2];}geo.addGroup(start,k-start,color);}geo.setIndex(new THREE.BufferAttribute(ordered,1));}
      else geo.setIndex(new THREE.BufferAttribute(mesh.indices,1));geo.computeVertexNormals();
      const m=new THREE.SkinnedMesh(geo,material);m.name=id;m.castShadow=m.receiveShadow=true;m.frustumCulled=false;
      this.group.add(m);m.bind(skeleton);objects.push(m);this.disposables.push(geo);
    };
    const garmentMat=new THREE.MeshStandardMaterial({color:0x385268,roughness:.83,wireframe:this.wireframe});this.disposables.push(garmentMat);
    const mask = model.mode === 'implicit-outer' ? model.mask : bodyColorMask(rig,envelope,unified);
    addTissue('body.skin',unified.skin,[bodySkinMat,garmentMat],'torso',undefined,this.skinObjects,true,unified.skinRegions,mask);
    if (model.mode === 'detailed') {
      const {volume} = model.head;
      const muscleMat=new THREE.MeshStandardMaterial({color:'#9a4635',roughness:.76,wireframe:this.wireframe});
      const tendonMat=new THREE.MeshStandardMaterial({color:'#e2d3b5',roughness:.70,wireframe:this.wireframe});
      const fatMat=new THREE.MeshStandardMaterial({color:'#d9aa50',roughness:.78,wireframe:this.wireframe});
      const cartilageMat=new THREE.MeshStandardMaterial({color:'#82bac9',roughness:.69,wireframe:this.wireframe});
      const visceraMat=new THREE.MeshStandardMaterial({color:'#925d52',roughness:.88,wireframe:this.wireframe});this.disposables.push(visceraMat);
      this.disposables.push(muscleMat,tendonMat,fatMat,cartilageMat);
      addTissue('body.fat.outer',unified.fat,fatMat,'torso',undefined,this.fatObjects,true);
      for(const p of envelope.parts)for(const [i,m] of (p.mammaryMeshes??[]).entries())addTissue('mammary.support.'+i,m,fatMat,'torso',undefined,this.fatObjects,true);
      for(const m of soft.cartilageMeshes){
        const region:EnvelopeRegion=(m.kind==='articular'||m.kind==='meniscus')?(m.id.includes('.SI.')||m.id.startsWith('pubic.')?'torso':m.id.includes('.MCP.')||m.id.includes('.PIP.')&&!m.id.includes('.toe')||m.id.includes('.CMC.')?'hand':m.id.includes('.toe')?'foot':m.id.includes('.hip.')||m.id.includes('.knee.')||m.id.includes('.patellofemoral.')?'thigh':m.id.includes('.ankle.')?'calf':m.id.includes('.wrist.')?'forearm':'upperArm'):'torso';
        addTissue(m.id,m,cartilageMat,region,m.kind==='articular'||m.kind==='meniscus'?m.side:undefined,this.cartilageObjects);
      }
      addTissue(soft.viscera.id,soft.viscera,visceraMat,'torso',undefined,this.muscleObjects);
      for(const m of soft.wallMuscles)addTissue(m.id,m,muscleMat,'torso',undefined,this.muscleObjects);
      for(const m of soft.fasciaMeshes)addTissue(m.id,m,tendonMat,'torso',undefined,this.muscleObjects);
      for(const m of soft.handIntrinsic)addTissue(m.id,m,muscleMat,'hand',m.side,this.muscleObjects);
      for(const m of soft.muscles){
        addTissue(m.id,m,muscleMat,m.region,m.side,this.muscleObjects);
        for(let i=0;i<m.tendonMeshes.length;i++)addTissue(m.id+'.tendon'+i,m.tendonMeshes[i],tendonMat,m.region,m.side,this.muscleObjects);
      }
      // Independent craniofacial tissues: muscle/adipose fields and
      // explicit sub-voxel nasal and auricular cartilage plates.
      for(const [layer,material,objects] of [['muscle',muscleMat,this.muscleObjects],['fat',fatMat,this.fatObjects]] as const){
        const m=extractAnatomyLayer(volume,layer,appearance.skinColor),geo=buildHeadGeometry(m),obj=face.add(geo,material,'layer',m.positions);
        obj.name='head.'+layer;obj.castShadow=obj.receiveShadow=true;objects.push(obj);this.disposables.push(geo);
      }
      for(const p of buildHeadCartilage(rig)){
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(p.mesh.positions.map(x=>x*.001),3));
        geo.setIndex(new THREE.BufferAttribute(p.mesh.indices,1));geo.computeVertexNormals();
        const obj=face.add(geo,cartilageMat,'layer',p.mesh.positions);obj.name='head.'+p.id;obj.castShadow=obj.receiveShadow=true;
        this.cartilageObjects.push(obj);this.disposables.push(geo);
      }
    }

    // Head skin and tongue share the facial skeleton. Globes follow their own pivots.
    const headGeo = buildHeadGeometry(skinMesh);
    this.disposables.push(headGeo);
    const headMeshObj = face.add(headGeo,headSkinMat,'head');
    headMeshObj.name = 'head.skin';
    headMeshObj.castShadow = true;
    headMeshObj.receiveShadow = true;
    const tongueGeo = new THREE.BufferGeometry();
    tongueGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(model.face.tongue.positions.length),3));
    tongueGeo.setIndex(new THREE.BufferAttribute(model.face.tongue.indices,1));
    const tongueMat = new THREE.MeshStandardMaterial({color:'#b45b61',roughness:.58,wireframe:this.wireframe});
    const tongue = face.add(tongueGeo,tongueMat,'tongue');
    tongue.name = 'head.tongue';
    this.disposables.push(tongueGeo,tongueMat);
    this.skinObjects.push(headMeshObj,tongue);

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
      eye.name = 'eye.' + side;
      face.getBone(side===1?'eyeLeft':'eyeRight').add(eye);
      this.skinObjects.push(eye);
    }

    if (skull) {
      const {cranium, mandible} = skull;
      // Inspect actual generated bone surfaces in the same animated hierarchy.
      // Unmodelled skeletal regions remain helper lines, not forged anatomy.
      const boneMat=new THREE.MeshStandardMaterial({color:'#d8c8a0',roughness:.75});
      const headMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75});
      this.disposables.push(boneMat,headMat);
      for(const [id,m] of [['cranium',cranium],['mandible',mandible]] as const){
        const geo=buildHeadGeometry(m),obj=new THREE.Mesh(geo,headMat);
        obj.name=id;this.disposables.push(geo);
        if (id==='mandible') face.attachJaw(obj);
        else bones.head.add(obj);
        this.boneObjects.push(obj);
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
    }
    this.setTissueView(this.tissueView);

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

  setSkeletonVisible(v: boolean): void {this.setTissueView(v?'bone':'skin');}

  setTissueView(view:AnatomyTissueView):void{
    if (this.mode === 'implicit-outer') view = 'skin';
    this.tissueView=view;this.showSkeleton=view==='bone';
    if(view==='bone'||view==='muscle'||view==='cartilage'){this.ensurePelvisPreview();this.ensureSpinePreview();}
    if(this.skeletonHelper)this.skeletonHelper.visible=view==='bone';
    for(const obj of this.skinObjects)obj.visible=view==='skin';
    for(const obj of this.boneObjects)obj.visible=view==='bone'||view==='muscle'||view==='cartilage'||(view==='fat'&&['cranium','mandible'].includes(obj.name));
    for(const obj of this.muscleObjects)obj.visible=view==='muscle';
    for(const obj of this.fatObjects)obj.visible=view==='fat';
    for(const obj of this.cartilageObjects)obj.visible=view==='cartilage'||view==='muscle';
  }

  setWireframe(v: boolean): void {
    this.wireframe = v;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const materials=Array.isArray(obj.material)?obj.material:[obj.material];
        for(const m of materials)if('wireframe' in m){
          (m as THREE.MeshStandardMaterial).wireframe=v;
          m.needsUpdate=true;
        }
      }
    });
  }

  applyFace(recipe:AnatomyRecipe) {
    this.face?.apply(recipe);
    if (this.receipt) this.receipt.state=recipe;
  }
  readFace(weights=false) {
    if (!this.face || !this.lastRig) return null;
    const {joints,meshId,skinIndex,skinWeight}=this.face.binding();
    return {joints,meshId,pose:poseFace(this.lastRig,joints,this.lastRig.recipe?.face),
      vertices:skinIndex.length/4,...(weights?{skinIndex,skinWeight}:{})};
  }
  exportFace() {
    if (!this.face || !this.lastRig || !this.lastSkin) throw Error('Build a face first');
    return exportFaceGLB(this.lastRig,this.lastSkin,this.face.binding());
  }
  getReceipt() { return this.receipt; }

  getLatest(): { rig: AnatomyRig; qa: AnatomyQAReport; skin: ExtractedMesh; bone: ExtractedMesh | null } | null {
    if (!this.lastRig || !this.lastQA || !this.lastSkin) return null;
    return { rig: this.lastRig, qa: this.lastQA, skin: this.lastSkin, bone: this.lastBone };
  }

  private clear(): void {
    this.group.clear();
    this.bones = {};
    this.boneList = [];
    this.face = null;
    this.skinObjects=[];this.boneObjects=[];this.muscleObjects=[];this.fatObjects=[];this.cartilageObjects=[];this.pelvicPreviewBuilt=false;this.spinePreviewBuilt=false;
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
