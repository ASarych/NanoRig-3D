import {previewInput} from './preview-input.mjs';
import {buildFace} from '../../src/anatomyFace.ts';
import {exportFaceGLB} from '../../src/faceGLB.ts';

// The solver and the head pipeline are shared by both modes. Skip body packing.
const {rig,skinMesh,binding} = buildFace(previewInput(process.argv.slice(2)));
process.stdout.write(new Uint8Array(exportFaceGLB(rig,skinMesh,binding)));
