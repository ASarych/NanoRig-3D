import {once} from 'node:events';
import {faceIndex,poseFace} from '../../src/faceRig.ts';
import {skinFace} from '../../src/faceSkin.ts';

// Keep native position/index buffers until export. Huge meshes can exceed V8's
// maximum single string length even when the original geometry fits in memory.
export function previewObject(id, layer, mesh, offset = [0, 0, 0]) {
  return {id, layer, p:mesh.positions, i:mesh.indices, offset};
}

export function previewFace(objects,rig,binding) {
  const {joints,tongue}=binding, origin=rig.body.headOrigin;
  if (objects.some(o=>o.id==='head.skin')) objects.push(previewObject('head.tongue','tongue',tongue,origin));
  for (const o of objects) {
    const skin=o.id==='head.skin'?binding:o.id==='head.tongue'?tongue:
      o.id.startsWith('head.')?skinFace(rig,joints,o.p):null;
    if (skin) {
      o.skinIndex=skin.skinIndex;o.skinWeight=skin.skinWeight;
    }
    if (o.id==='mandible') o.joint=faceIndex('jaw');
    if (/^(eye|iris)\.-?1$/.test(o.id)) o.joint=faceIndex(o.id.endsWith('-1')?'eyeRight':'eyeLeft');
  }
  return {meshId:binding.meshId,space:'head-local mm',headOriginMm:origin,vertices:'world rest mm',influences:4,
    joints,pose:poseFace(rig,joints,rig.recipe?.face)};
}

function* numbers(buffer, offset) {
  const block = 16384;
  yield '[';
  for (let i = 0; i < buffer.length; i += block) {
    const n = Math.min(block, buffer.length - i);
    const values = new Array(n);
    for (let j = 0; j < n; j++) {
      const k = i + j;
      values[j] = offset ? buffer[k] + offset[k % 3] : buffer[k];
    }
    yield (i ? ',' : '') + JSON.stringify(values).slice(1, -1);
  }
  yield ']';
}

export function* previewChunks(payload) {
  yield '{';
  let comma = '';
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    yield comma + JSON.stringify(key) + ':';
    comma = ',';
    if (key !== 'objects') {
      yield JSON.stringify(value);
      continue;
    }
    yield '[';
    for (const [index, object] of value.entries()) {
      const {id, layer, p, i, offset, colorMask, joint} = object;
      yield (index ? ',' : '') + JSON.stringify({id, layer, joint}).slice(0, -1) + ',"p":';
      yield* numbers(p, offset);
      yield ',"i":';
      yield* numbers(i);
      if (object.skinIndex) {
        yield ',"skinIndex":';
        yield* numbers(object.skinIndex);
        yield ',"skinWeight":';
        yield* numbers(object.skinWeight);
      }
      if (colorMask !== undefined) {
        yield ',"colorMask":';
        yield* numbers(colorMask);
      }
      yield '}';
    }
    yield ']';
  }
  yield '}\n';
}

export async function writePreview(payload, stream = process.stdout) {
  for (const chunk of previewChunks(payload)) {
    if (!stream.write(chunk)) await once(stream, 'drain');
  }
}
