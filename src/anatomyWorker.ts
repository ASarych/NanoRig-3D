// Web Worker running the real topological anatomical solver off the UI thread.
import type { AnatomyParams } from './anatomy';
import {
  computeAnatomyPayload,
  type AnatomyComputeStage,
  type ComputedAnatomyPayload,
} from './anatomyPayload';

export interface AnatomyWorkerRequest {
  id: number;
  params: Partial<AnatomyParams>;
  skinColor: string;
  headStep: number;
  bodyStep: number;
}

export type AnatomyWorkerResponse =
  | { type: 'stage'; id: number; stage: AnatomyComputeStage }
  | { type: 'done'; id: number; payload: ComputedAnatomyPayload }
  | { type: 'error'; id: number; message: string };

self.onmessage = (event: MessageEvent<AnatomyWorkerRequest>) => {
  const { id, params, skinColor, headStep, bodyStep } = event.data;
  try {
    const payload = computeAnatomyPayload(params, skinColor, headStep, bodyStep, (stage) => {
      const msg: AnatomyWorkerResponse = { type: 'stage', id, stage };
      self.postMessage(msg);
    });
    const transfer: Transferable[] = [
      payload.bodyPositionsM.buffer,
      payload.bodyIndices.buffer,
      payload.bodySkinIndices.buffer,
      payload.bodySkinWeights.buffer,
      payload.bodyRegions.buffer,
      payload.headSkinMesh.positions.buffer,
      payload.headSkinMesh.normals.buffer,
      payload.headSkinMesh.colors.buffer,
      payload.headSkinMesh.indices.buffer,
    ];
    const msg: AnatomyWorkerResponse = { type: 'done', id, payload };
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
