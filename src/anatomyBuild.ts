import {buildAnatomyHead, solveAnatomyRig, type AnatomyInput} from './anatomy.ts';
import {buildBodySoftTissue} from './bodySoftTissue.ts';
import {buildBodyEnvelope, buildUnifiedBodyEnvelope} from './bodyEnvelope.ts';
import {buildOuterAnatomy} from './outerAnatomy.ts';
import {anatomyReceipt} from './anatomyAgent.ts';
import {anatomyMode, type AnatomyMode} from './anatomyRecipe.ts';
import {bindFace} from './faceSkin.ts';

export interface AnatomyBuildOptions {
  mode?: AnatomyMode;
  step?: number;
  skinColor?: string;
}

// One explicit heavy entry for the preview exporters and the scene.
// Neither planning nor inspection imports the renderer or invokes this function.
export function buildAnatomyModel(input: AnatomyInput = {}, options: AnatomyBuildOptions = {}) {
  const mode = anatomyMode(options.mode);
  if (mode === 'implicit-outer') {
    const model = buildOuterAnatomy(input, options);
    return {mode, ...model, face:bindFace(model.rig,model.head.skinMesh.positions)} as const;
  }
  const rig = solveAnatomyRig(input);
  const soft = buildBodySoftTissue(rig, {mode});
  const envelope = buildBodyEnvelope(rig, soft);
  const head = buildAnatomyHead(rig, options.step, options.skinColor);
  const unified = buildUnifiedBodyEnvelope(rig, envelope);
  return {mode, rig, soft, envelope, head, unified, face:bindFace(rig,head.skinMesh.positions),
    anatomy: anatomyReceipt(rig, soft, envelope)} as const;
}
