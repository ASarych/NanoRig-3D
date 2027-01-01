import {solveAnatomyRig, type AnatomyRig} from './anatomy.ts';
import {siteFatControl, siteFatMm} from './bodyComposition.ts';
import {measureBodyBoneVolumes, targetVolume} from './bodySoftTissue.ts';
import {MUSCLE_VOLUME_FIT} from './bodySoftFit.ts';
import {difference} from './postcranial.ts';
import {type AnatomyRecipe, readRecipe, describeAnatomy, AXES} from './anatomyRecipe.ts';
import {effectiveBodyParameters} from './bodyInverse.ts';
import type {BodySoftTissue} from './bodySoftTissue.ts';
import type {BodyEnvelope} from './bodyEnvelope.ts';
import {faceRest,poseFace} from './faceRig.ts';

const sites = [
  'upperArmFront','upperArmBack','forearmFront','forearmBack','chest','abdomen','back','hip','buttock',
  'thighFront','thighOuter','calfMedial','calfLateral','neck','hand','foot',
] as const;
const names = Object.keys(MUSCLE_VOLUME_FIT) as (keyof typeof MUSCLE_VOLUME_FIT)[];

// One private entry per process. Never expose the cached rig to geometry builders or callers.
let last: {key: string; rig: AnatomyRig; volumes: ReturnType<typeof measureBodyBoneVolumes>} | undefined;
export function inspectAnatomy(state: AnatomyRecipe) {
  const {base, params, followers} = readRecipe(state);
  const key = JSON.stringify([base, state.seed, describeAnatomy().skeleton.map(k => params[k]),
    AXES.map(k => followers[k]), params.jawOpen]);
  if (last?.key !== key) {
    const rig = solveAnatomyRig(state);
    last = {key, rig, volumes: measureBodyBoneVolumes(rig)};
  }
  const {volumes} = last;
  const rig = {...last.rig, recipe: state, requested: params,
    params: effectiveBodyParameters(params, last.rig.bodyInverse)};
  const p = rig.requested, prior = rig.bodyInverse;
  const targetMl = (side: 'left' | 'right') => {
    const j = rig.body[side];
    const length = Math.hypot(...difference(j.hip, j.knee)) + Math.hypot(...difference(j.knee, j.ankle));
    return Object.fromEntries(names.map(name => {
      const {volume} = targetVolume(rig, name, volumes[side], length);
      if (!(volume > 0 && Number.isFinite(volume))) throw Error('Invalid target volume for ' + name);
      return [name, volume];
    }));
  };
  const extrapolatedFatSites = sites.filter(site => {
    const q = siteFatControl(rig, site);
    return q.requested !== q.anchor;
  });
  const joints = faceRest(rig,undefined,state.face?.fit);
  return {
    face:{stage:'landmarks',joints,pose:poseFace(rig,joints,state.face),weights:'computed on generated head.skin'},
    stage: 'targets', skeletonMm: {...rig.postcranial, XCB: rig.cranial.XCB, GOL: rig.cranial.GOL,
      BBH: rig.cranial.BBH, statureProxy: rig.statureProxyMm},
    referenceWeightKg: prior?.predicted.weightkg ?? null, weightIsPrior: !p.bodyWeightKg,
    muscleTargetsMl: {left: targetMl('left'), right: targetMl('right')},
    siteFatMm: Object.fromEntries(sites.map(k => [k, siteFatMm(rig, k)])),
    girthTargetsMm: {chest: p.chestCircumferenceMm || null, waist: p.waistCircumferenceMm || null,
      hip: p.hipCircumferenceMm || null},
    measuredGirthsMm: null, measuredWeightKg: null,
    extrapolated: !!prior?.extrapolated || extrapolatedFatSites.length > 0, extrapolatedFatSites,
    clipped: prior?.clippedPredictions.slice() ?? [],
    axisLimits: prior?.skeletalCalibration?.bounded.slice() ?? [],
  };
}

// Called only when the caller already built geometry. Regional tapes are distinct from export measurements.
export function anatomyReceipt(rig: AnatomyRig, soft: BodySoftTissue, envelope: BodyEnvelope) {
  const d = soft.development;
  return {
    stage: 'packed', mode: soft.mode ?? 'detailed', state: rig.recipe ?? null, requested: rig.requested, regionalTape: envelope.directGirthFit,
    muscleTargetsByRegion: d.regionalGroups,
    targetMinusNeutralMl: d.modeledAdditionalVolumeMl,
    packedMinusNeutralTargetMl: d.actualMinusNeutralTargetVolumeMl,
    unfilledMl: d.unfilledRequestedVolumeMl,
  };
}
