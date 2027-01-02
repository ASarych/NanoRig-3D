// Topological anatomical Human (Three.js):
// - Driven directly by solveAnatomyRig -> buildBodySoftTissue ->
//   buildBodyEnvelope(..., { skinOnly: true }) ->
//   buildUnifiedBodyEnvelope(..., { outerOnly: true, skinOnly: true, fair: true })
//   + buildAnatomyHeadSkin + 67-bone P61 Face Rig (createFaceScene).
// - Outer-surface triangles ONLY are mounted in Three.js (internal skeleton,
//   viscera, fascia, muscle, and fat volumes remain pure mathematical fields).
// - Supports synchronous rebuild(), non-blocking applyComputedPayload() from
//   the Web Worker, 0ms live applyFace() expression updates, and face GLB export.

import * as THREE from 'three';
import {
  buildAnatomyHeadBones,
  type AnatomyInput,
  type AnatomyQAReport,
  type AnatomyRig,
  type ExtractedMesh,
  type Vec3,
} from './anatomy';
import type { AnatomyRecipe } from './anatomyRecipe';
import { createFaceScene } from './faceScene';
import { exportFaceGLB } from './faceGLB';
import { poseFace } from './faceRig';
import {
  ANATOMY_BONE_NAMES,
  computeAnatomyPayload,
  createAnatomyStageCache,
  type AnatomyReceipt,
  type ComputedAnatomyPayload,
  type OuterBodyMetrics,
} from './anatomyPayload';

export type { AnatomyReceipt, ComputedAnatomyPayload, OuterBodyMetrics };

export type AnatomyTissueView = 'skin' | 'bone' | 'muscle' | 'fat' | 'cartilage';

export interface HumanAppearance {
  skinColor: string;
  eyeColor: string;
}

export const DEFAULT_HUMAN_APPEARANCE: HumanAppearance = {
  skinColor: '#e4bfa7',
  eyeColor: '#4c6d63',
};

export interface AnatomyBuildResult {
  rig: AnatomyRig;
  qa: AnatomyQAReport;
  skinMesh: ExtractedMesh;
  metrics: OuterBodyMetrics;
  receipt: AnatomyReceipt;
}

function createIrisTexture(eyeHex: string): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm natural sclera with subtle peripheral vascular shading
  ctx.fillStyle = '#f3efe8';
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.5;
  // Equirectangular sphere UV spans 2*PI in X and PI in Y:
  // Human iris half-angle is ~29.4 deg (11.8 mm on 24 mm globe), so
  // ry = (0.513 / PI) * height ≈ 0.164 * height, and rx = ry in pixel space
  // because width = 2 * height!
  const irisR = height * 0.164;

  const base = new THREE.Color(eyeHex);
  const dark = base.clone().multiplyScalar(0.36);
  const rim = base.clone().multiplyScalar(0.18);
  const light = base.clone().lerp(new THREE.Color('#fff5e6'), 0.30);

  // Soft scleral shadow around limbus
  const scleraShade = ctx.createRadialGradient(cx, cy, irisR * 0.92, cx, cy, irisR * 1.45);
  scleraShade.addColorStop(0.0, 'rgba(70, 58, 52, 0.22)');
  scleraShade.addColorStop(1.0, 'rgba(70, 58, 52, 0.0)');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = scleraShade;
  ctx.fill();

  const grad = ctx.createRadialGradient(cx, cy, irisR * 0.22, cx, cy, irisR);
  grad.addColorStop(0.0, `#${dark.getHexString()}`);
  grad.addColorStop(0.36, `#${light.getHexString()}`);
  grad.addColorStop(0.76, `#${base.getHexString()}`);
  grad.addColorStop(0.92, `#${rim.getHexString()}`);
  grad.addColorStop(1.0, `#${rim.getHexString()}`);
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Radial iris stroma fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,244,225,0.22)' : 'rgba(6,8,14,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * irisR * 0.34, Math.sin(a) * irisR * 0.34);
    ctx.lineTo(Math.cos(a) * irisR * 0.90, Math.sin(a) * irisR * 0.90);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp dark pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = '#050608';
  ctx.fill();

  // Specular corneal catchlight
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.24, cy - irisR * 0.24, irisR * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.22, cy + irisR * 0.20, irisR * 0.06, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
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

function fillBodyVertexColors(
  colors: Float32Array,
  regions: Uint8Array,
  skinHex: string
): void {
  const vCount = colors.length / 3;
  const baseColor = new THREE.Color(skinHex);
  const areolaColor = baseColor.clone().lerp(new THREE.Color('#b6786b'), 0.42);
  const nippleColor = baseColor.clone().lerp(new THREE.Color('#9c5f55'), 0.56);
  for (let i = 0; i < vCount; i++) {
    const region = regions[i] ?? 0;
    const c = region === 2 ? nippleColor : region === 1 ? areolaColor : baseColor;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
}

function buildUnifiedBodyGeometry(
  payload: ComputedAnatomyPayload,
  skinHex: string
): THREE.BufferGeometry {
  const vCount = payload.bodyPositionsM.length / 3;
  const colors = new Float32Array(vCount * 3);
  fillBodyVertexColors(colors, payload.bodyRegions, skinHex);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(payload.bodyPositionsM.slice(), 3));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(payload.bodySkinIndices.slice(), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(payload.bodySkinWeights.slice(), 4));
  g.setIndex(new THREE.BufferAttribute(payload.bodyIndices.slice(), 1));
  g.computeVertexNormals();
  g.addGroup(0, payload.bodySkinIndexCount, 0);
  if (payload.bodyIndices.length > payload.bodySkinIndexCount) {
    g.addGroup(
      payload.bodySkinIndexCount,
      payload.bodyIndices.length - payload.bodySkinIndexCount,
      1
    );
  }
  g.computeBoundingSphere();
  return g;
}

function mm3(p: Vec3): [number, number, number] {
  return [p[0] * 0.001, p[1] * 0.001, p[2] * 0.001];
}

export class SkinnedAnatomyHuman {
  readonly group = new THREE.Group();
  private bones: Record<string, THREE.Bone> = {};
  private boneList: THREE.Bone[] = [];
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private disposables: { dispose(): void }[] = [];
  private face: ReturnType<typeof createFaceScene> | null = null;
  private receipt: AnatomyReceipt | null = null;
  private lastSkin: ExtractedMesh | null = null;
  private lastBone: ExtractedMesh | null = null;
  private lastRig: AnatomyRig | null = null;
  private lastQA: AnatomyQAReport | null = null;
  private lastMetrics: OuterBodyMetrics | null = null;
  private lastBodyRegions: Uint8Array | null = null;
  private bodyGeo: THREE.BufferGeometry | null = null;
  private headSkinMat: THREE.MeshPhysicalMaterial | null = null;
  private eyeMat: THREE.MeshPhysicalMaterial | null = null;
  private lastHeadSkinColor = DEFAULT_HUMAN_APPEARANCE.skinColor;
  private restRootY = 0.92;
  private wireframe = false;
  private showSkeleton = false;

  private syncCache = createAnatomyStageCache();

  rebuild(
    input: AnatomyInput,
    appearance: HumanAppearance = DEFAULT_HUMAN_APPEARANCE,
    opts: {
      step?: number;
      bodyStep?: number;
      wireframe?: boolean;
      showSkeleton?: boolean;
      tissueView?: AnatomyTissueView;
    } = {}
  ): AnatomyBuildResult {
    const headStep = opts.step ?? 2.5;
    const bodyStep = opts.bodyStep ?? 5;
    const payload = computeAnatomyPayload(
      input,
      appearance.skinColor,
      headStep,
      bodyStep,
      undefined,
      this.syncCache
    );
    return this.applyComputedPayload(payload, appearance, opts);
  }

  applyComputedPayload(
    payload: ComputedAnatomyPayload,
    appearance: HumanAppearance = DEFAULT_HUMAN_APPEARANCE,
    opts: { wireframe?: boolean; showSkeleton?: boolean } = {}
  ): AnatomyBuildResult {
    if (opts.wireframe !== undefined) this.wireframe = opts.wireframe;
    if (opts.showSkeleton !== undefined) this.showSkeleton = opts.showSkeleton;

    this.clear();

    const { rig, qa, headSkinMesh: skinMesh, metrics, receipt } = payload;

    this.lastRig = rig;
    this.lastSkin = skinMesh;
    this.lastBone = null;
    this.lastQA = qa;
    this.lastMetrics = metrics;
    this.receipt = receipt;
    this.lastBodyRegions = payload.bodyRegions;
    this.lastHeadSkinColor = appearance.skinColor;

    const { body } = rig;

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

    const bones: Record<string, THREE.Bone> = {};
    const boneList: THREE.Bone[] = [];

    for (const name of ANATOMY_BONE_NAMES) {
      const bone = new THREE.Bone();
      bone.name = name;
      bones[name] = bone;
      boneList.push(bone);
    }

    for (const name of ANATOMY_BONE_NAMES) {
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

    const headSkinMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      color: '#ffffff',
      roughness: 0.48,
      metalness: 0.0,
      clearcoat: 0.05,
      clearcoatRoughness: 0.56,
      sheen: 0.30,
      sheenRoughness: 0.70,
      sheenColor: new THREE.Color('#ffccb2'),
      wireframe: this.wireframe,
    });
    const bodySkinMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      color: '#ffffff',
      roughness: 0.50,
      metalness: 0.0,
      clearcoat: 0.05,
      clearcoatRoughness: 0.58,
      sheen: 0.30,
      sheenRoughness: 0.70,
      sheenColor: new THREE.Color('#ffccb2'),
      wireframe: this.wireframe,
    });
    const modestyMat = new THREE.MeshStandardMaterial({
      color: 0x35495e,
      roughness: 0.82,
      metalness: 0.0,
      wireframe: this.wireframe,
    });
    const tongueMat = new THREE.MeshPhysicalMaterial({
      color: '#a84f58',
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      wireframe: this.wireframe,
    });
    this.headSkinMat = headSkinMat;
    this.disposables.push(headSkinMat, bodySkinMat, modestyMat, tongueMat);

    // Single unified outer-skin SkinnedMesh (ZERO internal bone/muscle/fat meshes!)
    const bodyGeo = buildUnifiedBodyGeometry(payload, appearance.skinColor);
    this.bodyGeo = bodyGeo;
    this.disposables.push(bodyGeo);
    const bodySkinnedMesh = new THREE.SkinnedMesh(bodyGeo, [bodySkinMat, modestyMat]);
    bodySkinnedMesh.name = 'body.skin';
    bodySkinnedMesh.castShadow = true;
    bodySkinnedMesh.receiveShadow = true;
    bodySkinnedMesh.bind(skeleton);
    this.group.add(bodySkinnedMesh);

    // 67-bone facial rig mounted under `bones.head` with skinned head.skin, tongue, and eyes
    const face = createFaceScene(bones.head, rig, skinMesh.positions, payload.faceBinding);
    this.face = face;
    this.disposables.push(face);

    const headGeo = buildHeadGeometry(skinMesh);
    this.disposables.push(headGeo);
    const headMeshObj = face.add(headGeo, headSkinMat, 'head');
    headMeshObj.name = 'head.skin';
    headMeshObj.castShadow = true;
    headMeshObj.receiveShadow = true;

    const tongueGeo = new THREE.BufferGeometry();
    tongueGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(payload.faceBinding.tongue.positions.length), 3)
    );
    tongueGeo.setIndex(new THREE.BufferAttribute(payload.faceBinding.tongue.indices.slice(), 1));
    this.disposables.push(tongueGeo);
    const tongueObj = face.add(tongueGeo, tongueMat, 'tongue');
    tongueObj.name = 'head.tongue';

    const irisTex = createIrisTexture(appearance.eyeColor);
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.07,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      wireframe: this.wireframe,
    });
    this.eyeMat = eyeMat;
    const eyeGeo = new THREE.SphereGeometry(rig.orbit.radius * 0.001, 24, 18);
    eyeGeo.rotateY(-Math.PI * 0.5);
    this.disposables.push(irisTex, eyeMat, eyeGeo);

    for (const [side, boneName] of [
      [-1, 'eyeRight'],
      [1, 'eyeLeft'],
    ] as const) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.name = side < 0 ? 'eye.right' : 'eye.left';
      face.getBone(boneName).add(eye);
    }

    this.skeletonHelper = new THREE.SkeletonHelper(bones.root);
    this.skeletonHelper.visible = this.showSkeleton;
    this.group.add(this.skeletonHelper);

    return { rig, qa, skinMesh, metrics, receipt };
  }

  applyFace(recipe: AnatomyRecipe): void {
    this.face?.apply(recipe);
    if (this.receipt) {
      this.receipt = { ...this.receipt, state: recipe };
    }
  }

  readFace(weights = false) {
    if (!this.face || !this.lastRig || !this.lastSkin) return null;
    const binding = this.face.binding();
    return {
      joints: binding.joints,
      meshId: binding.meshId,
      pose: poseFace(this.lastRig, binding.joints, this.lastRig.recipe?.face),
      vertices: this.lastSkin.vertexCount,
      ...(weights
        ? {
            skinIndex: Array.from(binding.skinIndex),
            skinWeight: Array.from(binding.skinWeight),
          }
        : {}),
    };
  }

  exportFace(): ArrayBuffer {
    if (!this.face || !this.lastRig || !this.lastSkin) {
      throw Error('Anatomy face rig not built');
    }
    return exportFaceGLB(this.lastRig, this.lastSkin, this.face.binding());
  }

  getReceipt(): AnatomyReceipt | null {
    return this.receipt;
  }

  updateAppearance(appearance: HumanAppearance): void {
    if (this.bodyGeo && this.lastBodyRegions) {
      const colAttr = this.bodyGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (colAttr) {
        fillBodyVertexColors(
          colAttr.array as Float32Array,
          this.lastBodyRegions,
          appearance.skinColor
        );
        colAttr.needsUpdate = true;
      }
    }
    if (this.headSkinMat) {
      const prev = new THREE.Color(this.lastHeadSkinColor);
      const next = new THREE.Color(appearance.skinColor);
      this.headSkinMat.color.setRGB(
        next.r / Math.max(0.05, prev.r),
        next.g / Math.max(0.05, prev.g),
        next.b / Math.max(0.05, prev.b)
      );
      this.headSkinMat.needsUpdate = true;
    }
    if (this.eyeMat) {
      const oldTex = this.eyeMat.map;
      const newTex = createIrisTexture(appearance.eyeColor);
      this.eyeMat.map = newTex;
      this.eyeMat.needsUpdate = true;
      this.disposables.push(newTex);
      oldTex?.dispose();
    }
  }

  update(t: number, animId: string): void {
    const b = this.bones;
    if (!b.root) return;
    for (const bn of this.boneList) bn.rotation.set(0, 0, 0);
    b.root.position.set(0, this.restRootY, 0);
    const female = this.lastRig?.profile.id === 'female';

    if (animId === 'idle') {
      const br = Math.sin(t * 1.85);
      b.root.position.y = this.restRootY + br * 0.005;
      b.root.rotation.y = -0.07;
      b.spine1.rotation.y = 0.02;
      b.spine2.rotation.y = 0.02;
      b.chest.rotation.y = 0.03;
      b.chest.rotation.x = br * 0.015;
      b.neck.rotation.y = 0.015;
      b.head.rotation.y = 0.02 + Math.sin(t * 0.65) * 0.08;
      b.head.rotation.z = Math.sin(t * 0.45) * 0.018;
      b.shoulderL.rotation.z = br * 0.014;
      b.shoulderR.rotation.z = -br * 0.014;
      b.upperArmL.rotation.z = (female ? 0.05 : 0.065) + br * 0.008;
      b.upperArmR.rotation.z = -(female ? 0.05 : 0.065) - br * 0.008;
      b.forearmL.rotation.x = -0.12;
      b.forearmR.rotation.x = -0.15;
    } else if (animId === 'walk') {
      const s = t * 4.6;
      const stride = Math.sin(s);
      const lift = Math.cos(s);
      const swayAmp = female ? 0.075 : 0.042;
      b.root.position.y = this.restRootY + Math.abs(Math.cos(s)) * 0.018 - 0.01;
      b.root.rotation.z = stride * swayAmp;
      b.root.rotation.y = -stride * 0.085;
      b.spine1.rotation.z = -stride * swayAmp * 0.45;
      b.spine1.rotation.y = stride * 0.035;
      b.spine2.rotation.z = -stride * swayAmp * 0.35;
      b.spine2.rotation.y = stride * 0.04;
      b.chest.rotation.y = stride * 0.045;
      b.neck.rotation.y = -stride * 0.02;
      b.head.rotation.y = -stride * 0.025;
      b.thighL.rotation.x = stride * 0.40;
      b.thighR.rotation.x = -stride * 0.40;
      b.calfL.rotation.x = Math.max(0, -lift * 0.56 + 0.14);
      b.calfR.rotation.x = Math.max(0, lift * 0.56 + 0.14);
      b.footL.rotation.x = -stride * 0.16;
      b.footR.rotation.x = stride * 0.16;
      // Distribute shoulder swing between clavicle and glenohumeral joint to prevent axillary pinching.
      b.shoulderL.rotation.y = stride * 0.06;
      b.shoulderR.rotation.y = stride * 0.06;
      b.shoulderL.rotation.z = 0.015;
      b.shoulderR.rotation.z = -0.015;
      b.upperArmL.rotation.x = -stride * 0.30;
      b.upperArmR.rotation.x = stride * 0.30;
      b.upperArmL.rotation.z = 0.055;
      b.upperArmR.rotation.z = -0.055;
      b.forearmL.rotation.x = -0.22 - Math.max(0, -stride) * 0.22;
      b.forearmR.rotation.x = -0.22 - Math.max(0, stride) * 0.22;
    } else if (animId === 'run') {
      const s = t * 7.6;
      const stride = Math.sin(s);
      const lift = Math.cos(s);
      b.root.position.y = this.restRootY - 0.03 + Math.abs(Math.cos(s)) * 0.045;
      b.spine1.rotation.x = 0.08;
      b.spine2.rotation.x = 0.07;
      b.root.rotation.y = -stride * 0.13;
      b.spine1.rotation.y = stride * 0.06;
      b.spine2.rotation.y = stride * 0.07;
      b.chest.rotation.y = stride * 0.08;
      b.thighL.rotation.x = stride * 0.68 - 0.1;
      b.thighR.rotation.x = -stride * 0.68 - 0.1;
      b.calfL.rotation.x = Math.max(0.08, -lift * 0.92 + 0.32);
      b.calfR.rotation.x = Math.max(0.08, lift * 0.92 + 0.32);
      b.shoulderL.rotation.y = stride * 0.11;
      b.shoulderR.rotation.y = stride * 0.11;
      b.shoulderL.rotation.z = 0.03;
      b.shoulderR.rotation.z = -0.03;
      b.upperArmL.rotation.x = -stride * 0.58;
      b.upperArmR.rotation.x = stride * 0.58;
      b.upperArmL.rotation.z = 0.06;
      b.upperArmR.rotation.z = -0.06;
      b.forearmL.rotation.x = -1.08;
      b.forearmR.rotation.x = -1.08;
    } else if (animId === 'combat') {
      const br = Math.sin(t * 3.6);
      b.root.position.y = this.restRootY - 0.072 + br * 0.014;
      b.root.rotation.y = -0.38;
      b.spine1.rotation.set(0.07, 0.09, 0);
      b.spine2.rotation.set(0.06, 0.09, 0);
      b.chest.rotation.y = 0.10;
      b.neck.rotation.y = 0.08;
      b.head.rotation.y = 0.14;
      b.thighL.rotation.x = -0.36;
      b.calfL.rotation.x = 0.56;
      b.thighR.rotation.x = 0.22;
      b.calfR.rotation.x = 0.32;
      // Scapular/clavicular elevation & protraction follow-through for high guard pose.
      b.shoulderL.rotation.set(-0.08, 0.12, 0.09 + br * 0.015);
      b.shoulderR.rotation.set(-0.06, -0.14, -0.11 - br * 0.015);
      b.upperArmL.rotation.set(-0.62 + br * 0.04, 0.14, 0.24);
      b.forearmL.rotation.x = -1.16;
      b.upperArmR.rotation.set(-0.46 - br * 0.04, -0.18, -0.30);
      b.forearmR.rotation.x = -1.26;
    }
  }

  setSkeletonVisible(v: boolean): void {
    this.showSkeleton = v;
    if (this.skeletonHelper) this.skeletonHelper.visible = v;
  }

  setTissueView(view: AnatomyTissueView): void {
    this.setSkeletonVisible(view === 'bone');
  }

  setWireframe(v: boolean): void {
    this.wireframe = v;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of materials) {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = v;
            m.needsUpdate = true;
          }
        }
      }
    });
  }

  getLatest(): {
    rig: AnatomyRig;
    qa: AnatomyQAReport;
    skin: ExtractedMesh;
    bone: ExtractedMesh;
    metrics: OuterBodyMetrics;
    receipt: AnatomyReceipt | null;
  } | null {
    if (!this.lastRig || !this.lastQA || !this.lastSkin || !this.lastMetrics) return null;
    const rig = this.lastRig;
    const self = this;
    return {
      rig,
      qa: this.lastQA,
      skin: this.lastSkin,
      metrics: this.lastMetrics,
      receipt: this.receipt,
      get bone(): ExtractedMesh {
        if (!self.lastBone) {
          self.lastBone = buildAnatomyHeadBones(rig).boneMesh;
        }
        return self.lastBone;
      },
    };
  }

  private clear(): void {
    this.group.clear();
    this.bones = {};
    this.boneList = [];
    this.face = null;
    this.receipt = null;
    this.bodyGeo = null;
    this.headSkinMat = null;
    this.eyeMat = null;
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
