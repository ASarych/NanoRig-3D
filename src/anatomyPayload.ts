// Pure-data anatomical payload builder shared by synchronous APIs and the
// background Web Worker. Runs the exact topological pipeline:
//   solveAnatomyRig -> buildBodySoftTissue ->
//   buildBodyEnvelope(..., { skinOnly: true }) ->
//   buildUnifiedBodyEnvelope(..., { outerOnly: true, skinOnly: true, fair: true }) ->
//   bodyColorMask + buildAnatomyHeadSkin + bindFace + anatomyReceipt
// Outer-surface triangles ONLY; internal volumes remain pure math.

import {
  buildAnatomyHeadSkin,
  DEFAULT_ANATOMY_PARAMS,
  solveAnatomyRig,
  type AnatomyInput,
  type AnatomyParams,
  type AnatomyQAReport,
  type AnatomyRig,
  type ExtractedMesh,
} from './anatomy';
import {
  editAnatomy,
  readRecipe,
  VERSION,
  type AnatomyRecipe,
} from './anatomyRecipe';
import { anatomyReceipt } from './anatomyAgent';
import { bindFace, type FaceBinding } from './faceSkin';
import {
  buildBodySoftTissue,
  reapplyHeadNeckSupport,
  type BodySoftTissue,
} from './bodySoftTissue';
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

export type AnatomyReceipt = ReturnType<typeof anatomyReceipt>;

export interface ComputedAnatomyPayload {
  rig: AnatomyRig;
  qa: AnatomyQAReport;
  headSkinMesh: ExtractedMesh;
  faceBinding: FaceBinding;
  receipt: AnatomyReceipt;
  metrics: OuterBodyMetrics;
  bodyPositionsM: Float32Array;
  bodyIndices: Uint32Array;
  bodySkinIndexCount: number;
  bodySkinIndices: Uint16Array;
  bodySkinWeights: Float32Array;
  bodyRegions: Uint8Array;
}

export type AnatomyComputeStage = 'skeleton' | 'tissue' | 'skin' | 'head';

interface CachedBodySkinResult {
  metrics: OuterBodyMetrics;
  receipt: AnatomyReceipt;
  bodyPositionsM: Float32Array;
  bodyIndices: Uint32Array;
  bodySkinIndexCount: number;
  bodySkinIndices: Uint16Array;
  bodySkinWeights: Float32Array;
  bodyRegions: Uint8Array;
}

interface CachedHeadResult {
  headSkinMesh: ExtractedMesh;
  qa: AnatomyQAReport;
}

export interface AnatomyStageCache {
  rigKey: string | null;
  rig: AnatomyRig | null;
  softKey: string | null;
  soft: BodySoftTissue | null;
  bodySkinKey: string | null;
  bodySkin: CachedBodySkinResult | null;
  headKey: string | null;
  head: CachedHeadResult | null;
  faceKey: string | null;
  faceBinding: FaceBinding | null;
}

export function createAnatomyStageCache(): AnatomyStageCache {
  return {
    rigKey: null,
    rig: null,
    softKey: null,
    soft: null,
    bodySkinKey: null,
    bodySkin: null,
    headKey: null,
    head: null,
    faceKey: null,
    faceBinding: null,
  };
}

const BONE_INDEX: Record<string, number> = Object.fromEntries(
  ANATOMY_BONE_NAMES.map((name, i) => [name, i])
);

const SOFT_TISSUE_KEYS: (keyof AnatomyParams)[] = [
  'sexProfile',
  'adiposity',
  'muscleMass',
  'muscleDevelopment',
  'glutealDevelopment',
  'shoulderDevelopment',
  'armDevelopment',
  'bicepsDevelopment',
  'tricepsDevelopment',
  'chestDevelopment',
  'backDevelopment',
  'thighDevelopment',
  'calfDevelopment',
  'abdominalDevelopment',
  'armAdiposity',
  'chestAdiposity',
  'abdominalAdiposity',
  'backAdiposity',
  'glutealAdiposity',
  'thighAdiposity',
  'calfAdiposity',
  'femurLength',
  'humerusLength',
  'pelvicBreadth',
  'shoulderBreadthControl',
  'hipBreadthControl',
  'acetabularVersion',
  'acetabularInclination',
  'spineReference',
  'ribAge',
  'ribWeight',
  'costalArchAttachment',
  'chestCircumferenceMm',
  'waistCircumferenceMm',
  'hipCircumferenceMm',
  'bodyStatureMm',
  'bodyWeightKg',
  'bodyAgeYears',
  'age',
];

const MAMMARY_KEYS: (keyof AnatomyParams)[] = [
  'breastVolumeMl',
  'breastProjectionMm',
  'areolaDiameterMm',
  'nippleDiameterMm',
  'nippleProjectionMm',
];

const HEAD_KEYS: (keyof AnatomyParams)[] = [
  'sexProfile',
  'breadth',
  'length',
  'vault',
  'parietal',
  'ridge',
  'asymmetry',
  'jaw',
  'jawSpan',
  'ramus',
  'jawDepth',
  'brow',
  'occiput',
  'temple',
  'age',
  'midface',
  'nose',
  'cheek',
  'adiposity',
  'blink',
  'jawOpen',
];

function isRecipe(input: AnatomyInput): input is AnatomyRecipe {
  return (
    typeof input === 'object' &&
    input !== null &&
    'version' in input &&
    (input as AnatomyRecipe).version === VERSION
  );
}

function normalizeRecipe(input: AnatomyInput): AnatomyRecipe {
  if (isRecipe(input)) {
    readRecipe(input);
    return input;
  }
  return editAnatomy({ reference: input }).state;
}

function pickKey(full: AnatomyParams, keys: (keyof AnatomyParams)[]): string {
  const parts: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    const v = full[keys[i]];
    parts.push(typeof v === 'number' ? Number(v.toFixed(4)).toString() : String(v));
  }
  return parts.join('|');
}

function rigPostcranialSignature(rig: AnatomyRig): string {
  const ho = rig.body.headOrigin;
  const sh = rig.body.left.shoulder;
  const hip = rig.body.left.hip;
  return [
    ho[0].toFixed(2),
    ho[1].toFixed(2),
    ho[2].toFixed(2),
    sh[0].toFixed(2),
    sh[1].toFixed(2),
    hip[0].toFixed(2),
    hip[1].toFixed(2),
    rig.sy.toFixed(4),
    rig.sz.toFixed(4),
  ].join(',');
}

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
  input: AnatomyInput,
  skinColor: string,
  headStep = 2.5,
  bodyStep = 5,
  onStage?: (stage: AnatomyComputeStage) => void,
  cache?: AnatomyStageCache
): ComputedAnatomyPayload {
  const recipe = normalizeRecipe(input);
  const full: AnatomyParams = { ...DEFAULT_ANATOMY_PARAMS, ...readRecipe(recipe).params };
  const rigKey = JSON.stringify([recipe.reference, recipe.seed, recipe.edits, recipe.followers]);

  let rig: AnatomyRig;
  if (cache && cache.rigKey === rigKey && cache.rig) {
    rig = { ...cache.rig, recipe };
  } else {
    onStage?.('skeleton');
    rig = solveAnatomyRig(recipe);
    if (cache) {
      cache.rigKey = rigKey;
      cache.rig = rig;
    }
  }

  const softKey = `${pickKey(full, SOFT_TISSUE_KEYS)}##${rigPostcranialSignature(rig)}`;
  let soft: BodySoftTissue;
  if (cache && cache.softKey === softKey && cache.soft) {
    soft = cache.soft;
    // Re-attach exact neck tissue points onto the current rig instance so
    // the cranial-cervical skin membrane shares the identical collar support.
    reapplyHeadNeckSupport(rig, soft);
  } else {
    onStage?.('tissue');
    soft = buildBodySoftTissue(rig, { mode: 'implicit-outer', supportOnly: true });
    if (cache) {
      cache.softKey = softKey;
      cache.soft = soft;
    }
  }

  const bodySkinKey = `${softKey}##${pickKey(full, MAMMARY_KEYS)}##${bodyStep.toFixed(3)}`;
  let bodySkin: CachedBodySkinResult;
  if (cache && cache.bodySkinKey === bodySkinKey && cache.bodySkin) {
    bodySkin = cache.bodySkin;
  } else {
    onStage?.('skin');
    const env = buildBodyEnvelope(rig, soft, { skinOnly: true });
    const unified = buildUnifiedBodyEnvelope(rig, env, bodyStep, {
      outerOnly: true,
      skinOnly: true,
      fair: true,
    });
    const mask = bodyColorMask(rig, env, unified);
    const metrics = measureOuterMetrics(rig, env, unified);
    const receipt = anatomyReceipt(rig, soft, env);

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

    bodySkin = {
      metrics,
      receipt,
      bodyPositionsM,
      bodyIndices,
      bodySkinIndexCount: skinTriCount * 3,
      bodySkinIndices,
      bodySkinWeights,
      bodyRegions: unified.skinRegions,
    };
    if (cache) {
      cache.bodySkinKey = bodySkinKey;
      cache.bodySkin = bodySkin;
    }
  }

  const headKey = `${pickKey(full, HEAD_KEYS)}##${headStep.toFixed(3)}##${skinColor}##${softKey}`;
  let head: CachedHeadResult;
  if (cache && cache.headKey === headKey && cache.head) {
    head = cache.head;
  } else {
    onStage?.('head');
    const { skinMesh: headSkinMesh, qa } = buildAnatomyHeadSkin(rig, headStep, skinColor);
    head = { headSkinMesh, qa };
    if (cache) {
      cache.headKey = headKey;
      cache.head = head;
    }
  }

  const faceKey = `${headKey}##${JSON.stringify([recipe.face?.fit, recipe.face?.weights])}`;
  let faceBinding: FaceBinding;
  if (cache && cache.faceKey === faceKey && cache.faceBinding) {
    faceBinding = cache.faceBinding;
  } else {
    faceBinding = bindFace(rig, head.headSkinMesh.positions, recipe.face ?? {});
    if (cache) {
      cache.faceKey = faceKey;
      cache.faceBinding = faceBinding;
    }
  }

  return {
    rig,
    qa: head.qa,
    headSkinMesh: head.headSkinMesh,
    faceBinding,
    receipt: { ...bodySkin.receipt, state: recipe },
    metrics: bodySkin.metrics,
    bodyPositionsM: bodySkin.bodyPositionsM,
    bodyIndices: bodySkin.bodyIndices,
    bodySkinIndexCount: bodySkin.bodySkinIndexCount,
    bodySkinIndices: bodySkin.bodySkinIndices,
    bodySkinWeights: bodySkin.bodySkinWeights,
    bodyRegions: bodySkin.bodyRegions,
  };
}
