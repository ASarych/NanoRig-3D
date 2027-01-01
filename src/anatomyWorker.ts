// Web Worker running the real topological anatomical solver off the UI thread,
// with persistent stage-by-stage caching (skeleton -> tissue -> bodySkin -> head -> faceBinding).
import type { AnatomyRecipe } from './anatomyRecipe';
import {
  computeAnatomyPayload,
  createAnatomyStageCache,
  type AnatomyComputeStage,
  type ComputedAnatomyPayload,
} from './anatomyPayload';

export interface AnatomyWorkerRequest {
  id: number;
  recipe: AnatomyRecipe;
  skinColor: string;
  headStep: number;
  bodyStep: number;
}

export type AnatomyWorkerResponse =
  | { type: 'stage'; id: number; stage: AnatomyComputeStage }
  | { type: 'done'; id: number; payload: ComputedAnatomyPayload }
  | { type: 'error'; id: number; message: string };

const stageCache = createAnatomyStageCache();

self.onmessage = (event: MessageEvent<AnatomyWorkerRequest>) => {
  const { id, recipe, skinColor, headStep, bodyStep } = event.data;
  try {
    const cached = computeAnatomyPayload(
      recipe,
      skinColor,
      headStep,
      bodyStep,
      (stage) => {
        const msg: AnatomyWorkerResponse = { type: 'stage', id, stage };
        self.postMessage(msg);
      },
      stageCache
    );

    // Clone cached TypedArrays before zero-copy transfer so the worker's
    // stageCache retains live (non-neutered) buffers for subsequent edits.
    const wirePayload: ComputedAnatomyPayload = {
      rig: cached.rig,
      qa: cached.qa,
      receipt: cached.receipt,
      metrics: cached.metrics,
      bodySkinIndexCount: cached.bodySkinIndexCount,
      bodyPositionsM: cached.bodyPositionsM.slice(),
      bodyIndices: cached.bodyIndices.slice(),
      bodySkinIndices: cached.bodySkinIndices.slice(),
      bodySkinWeights: cached.bodySkinWeights.slice(),
      bodyRegions: cached.bodyRegions.slice(),
      headSkinMesh: {
        ...cached.headSkinMesh,
        positions: cached.headSkinMesh.positions.slice(),
        normals: cached.headSkinMesh.normals.slice(),
        colors: cached.headSkinMesh.colors.slice(),
        indices: cached.headSkinMesh.indices.slice(),
      },
      faceBinding: {
        meshId: cached.faceBinding.meshId,
        joints: cached.faceBinding.joints,
        skinIndex: cached.faceBinding.skinIndex.slice(),
        skinWeight: cached.faceBinding.skinWeight.slice(),
        tongue: {
          positions: cached.faceBinding.tongue.positions.slice(),
          indices: cached.faceBinding.tongue.indices.slice(),
          skinIndex: cached.faceBinding.tongue.skinIndex.slice(),
          skinWeight: cached.faceBinding.tongue.skinWeight.slice(),
        },
      },
    };

    const transfer: Transferable[] = [
      wirePayload.bodyPositionsM.buffer,
      wirePayload.bodyIndices.buffer,
      wirePayload.bodySkinIndices.buffer,
      wirePayload.bodySkinWeights.buffer,
      wirePayload.bodyRegions.buffer,
      wirePayload.headSkinMesh.positions.buffer,
      wirePayload.headSkinMesh.normals.buffer,
      wirePayload.headSkinMesh.colors.buffer,
      wirePayload.headSkinMesh.indices.buffer,
      wirePayload.faceBinding.skinIndex.buffer,
      wirePayload.faceBinding.skinWeight.buffer,
      wirePayload.faceBinding.tongue.positions.buffer,
      wirePayload.faceBinding.tongue.indices.buffer,
      wirePayload.faceBinding.tongue.skinIndex.buffer,
      wirePayload.faceBinding.tongue.skinWeight.buffer,
    ];
    const msg: AnatomyWorkerResponse = { type: 'done', id, payload: wirePayload };
    (self as unknown as Worker).postMessage(msg, transfer);
  } catch (err) {
    const msg: AnatomyWorkerResponse = {
      type: 'error',
      id,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(msg);
  }
};
