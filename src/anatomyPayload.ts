// Pure-data anatomical payload builder shared by synchronous APIs and the
// background Web Worker. Runs the exact topological pipeline:
//   solveAnatomyRig -> buildBodySoftTissue ->
//   buildBodyEnvelope(..., { skinOnly: true }) ->
//   buildUnifiedBodyEnvelope(..., { skinOnly: true }) ->
//   bodyColorMask + buildAnatomyHeadSkinOnly
// Outer-surface triangles ONLY; internal volumes remain pure math.

import {
  buildAnatomyHeadSkinOnly,
  solveAnatomyRig,
  type AnatomyParams,
  type AnatomyQAReport,
  type AnatomyRig,
  type ExtractedMesh,
} from './anatomy';
import { buildBodySoftTissue } from './bodySoftTissue';
import {
  buildBodyEnvelope,
  buildUnifiedBodyEnvelope,
  type BodyEnvelope,
  type UnifiedBodyEnvelope,
} from './bodyEnvelope';
import { bodyColorMask } from './bodyGarment';
import { buttockTapeLandmarkY } from './skinSurfaceFit';

export const ANATOMY_BONE_NAMES = [
  'root',
  'spine1',
  'spine2',
  'chest',
  'neck',
  'head',
  'shoulderL',
  'upperArmL',
  'forearmL',
  'handL',
  'shoulderR',
  'upperArmR',
  'forearmR',
  'handR',
  'thighL',
  'calfL',
  'footL',
  'thighR',
  'calfR',
  'footR',
] as const;

export interface OuterBodyMetrics {
  bustCircumferenceMm: number;
  waistCircumferenceMm: number;
  hipCircumferenceMm: number;
  outerShoulderWidthMm: number;
  outerHipWidthMm: number;
}

export interface ComputedAnatomyPayload {
  rig: AnatomyRig;
  qa: AnatomyQAReport;
  headSkinMesh: ExtractedMesh;
  metrics: OuterBodyMetrics;
  bodyPositionsM: Float32Array;
  bodyIndices: Uint32Array;
  bodySkinIndexCount: number;
  bodySkinIndices: Uint16Array;
  bodySkinWeights: Float32Array;
  bodyRegions: Uint8Array;
}

export type AnatomyComputeStage = 'skeleton' | 'tissue' | 'skin' | 'head';

const BONE_INDEX: Record<string, number> = Object.fromEntries(
  ANATOMY_BONE_NAMES.map((name, i) => [name, i])
);

function measureOuterMetrics(
  rig: AnatomyRig,
  env: BodyEnvelope,
  unified: UnifiedBodyEnvelope
): OuterBodyMetrics {
  const findDirect = (tag: string) =>
    env.directGirthFit.find((w) => w.tag === tag)?.actualRegionalTapeMm;
  const bustCircumferenceMm =
    findDirect('chestcircumference') ??
    env.girths.chestcircumference ??
    env.sourceTargets.chestcircumference;
  const waistCircumferenceMm =
    findDirect('waistcircumference') ??
    env.girths.waistcircumference ??
    env.sourceTargets.waistcircumference;
  const hipCircumferenceMm =
    findDirect('buttockcircumference') ??
    env.girths.buttockcircumference ??
    env.sourceTargets.buttockcircumference;

  const pos = unified.skin.positions;
  const shY = (rig.body.left.shoulder[1] + rig.body.right.shoulder[1]) * 0.5;
  const hipY = buttockTapeLandmarkY(rig, env.sourceTargets.hipbreadth);
  let shMinX = Infinity;
  let shMaxX = -Infinity;
  let hipMinX = Infinity;
  let hipMaxX = -Infinity;

  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i];
    const y = pos[i + 1];
    if (y >= shY - 35 && y <= shY + 35) {
      if (x < shMinX) shMinX = x;
      if (x > shMaxX) shMaxX = x;
    }
    if (y >= hipY - 35 && y <= hipY + 35) {
      if (x < hipMinX) hipMinX = x;
      if (x > hipMaxX) hipMaxX = x;
    }
  }

  const outerShoulderWidthMm = Number.isFinite(shMaxX - shMinX)
    ? shMaxX - shMinX
    : rig.bodyInverse?.predicted.biacromialbreadth ??
      Math.abs(rig.body.left.shoulder[0] - rig.body.right.shoulder[0]) + 70;
  const outerHipWidthMm = Number.isFinite(hipMaxX - hipMinX)
    ? hipMaxX - hipMinX
    : env.sourceTargets.hipbreadth;

  return {
    bustCircumferenceMm,
    waistCircumferenceMm,
    hipCircumferenceMm,
    outerShoulderWidthMm,
    outerHipWidthMm,
  };
}

export function computeAnatomyPayload(
  params: Partial<AnatomyParams>,
  skinColor: string,
  headStep = 3.2,
  bodyStep = 5,
  onStage?: (stage: AnatomyComputeStage) => void
): ComputedAnatomyPayload {
  onStage?.('skeleton');
  const rig = solveAnatomyRig(params);

  onStage?.('tissue');
  const soft = buildBodySoftTissue(rig);

  onStage?.('skin');
  const env = buildBodyEnvelope(rig, soft, { skinOnly: true });
  const unified = buildUnifiedBodyEnvelope(rig, env, bodyStep, { skinOnly: true });
  const mask = bodyColorMask(rig, env, unified);
  const metrics = measureOuterMetrics(rig, env, unified);

  onStage?.('head');
  const { skinMesh: headSkinMesh, qa } = buildAnatomyHeadSkinOnly(rig, headStep, skinColor);

  const mesh = unified.skin;
  const vCount = mesh.positions.length / 3;
  const bodyPositionsM = new Float32Array(mesh.positions.length);
  const bodySkinIndices = new Uint16Array(vCount * 4);
  const bodySkinWeights = new Float32Array(vCount * 4);

  for (let i = 0; i < vCount; i++) {
    const x = mesh.positions[i * 3];
    const y = mesh.positions[i * 3 + 1];
    const z = mesh.positions[i * 3 + 2];
    bodyPositionsM[i * 3] = x * 0.001;
    bodyPositionsM[i * 3 + 1] = y * 0.001;
    bodyPositionsM[i * 3 + 2] = z * 0.001;

    const weights = unified.binding([x, y, z]);
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const entry = weights[k];
      if (entry && BONE_INDEX[entry[0]] !== undefined) {
        bodySkinIndices[i * 4 + k] = BONE_INDEX[entry[0]];
        bodySkinWeights[i * 4 + k] = entry[1];
        sum += entry[1];
      } else {
        bodySkinIndices[i * 4 + k] = 0;
        bodySkinWeights[i * 4 + k] = 0;
      }
    }
    if (sum > 1e-6) {
      for (let k = 0; k < 4; k++) bodySkinWeights[i * 4 + k] /= sum;
    } else {
      bodySkinIndices[i * 4] = 0;
      bodySkinWeights[i * 4] = 1;
    }
  }

  const triCount = mesh.indices.length / 3;
  let skinTriCount = 0;
  for (let t = 0; t < triCount; t++) {
    if (!mask[t]) skinTriCount++;
  }
  const bodyIndices = new Uint32Array(mesh.indices.length);
  let skinOff = 0;
  let maskOff = skinTriCount * 3;
  for (let t = 0; t < triCount; t++) {
    const a = mesh.indices[t * 3];
    const b = mesh.indices[t * 3 + 1];
    const c = mesh.indices[t * 3 + 2];
    if (!mask[t]) {
      bodyIndices[skinOff++] = a;
      bodyIndices[skinOff++] = b;
      bodyIndices[skinOff++] = c;
    } else {
      bodyIndices[maskOff++] = a;
      bodyIndices[maskOff++] = b;
      bodyIndices[maskOff++] = c;
    }
  }

  return {
    rig,
    qa,
    headSkinMesh,
    metrics,
    bodyPositionsM,
    bodyIndices,
    bodySkinIndexCount: skinTriCount * 3,
    bodySkinIndices,
    bodySkinWeights,
    bodyRegions: unified.skinRegions,
  };
}
