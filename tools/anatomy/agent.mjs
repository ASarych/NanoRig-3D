// Node bindings for the same JSON contract used in the browser. Load geometry lazily.
import {spawnSync} from 'node:child_process';
import {closeSync, fstatSync, lstatSync, openSync, unlinkSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {anatomyMode, isFaceGLB, runAnatomy} from '../../src/anatomyRecipe.ts';

const load = createRequire(import.meta.url);
const inspect = state => load('../../src/anatomyAgent.ts').inspectAnatomy(state);
const face = (state,vertices) => load('../../src/anatomyFace.ts').inspectFace(state,vertices);
const exporters = {
  detailed: 'export_soft_tissue_preview.mjs',
  'implicit-outer': 'export_implicit_outer_preview.mjs',
};

// Pass stdout directly to the file. Neither the agent nor MCP buffers the mesh.
// A factory makes the transport testable without generating a full specimen.
export function nodeExporter(run = spawnSync) {
  return (state, mode, destination) => {
    const full = exporters[anatomyMode(mode)];
    const entry = fileURLToPath(new URL(isFaceGLB(destination)?'export_face.mjs':full, import.meta.url));
    const outputPath = resolve(destination);
    const input = JSON.stringify(state);
    const fd = openSync(outputPath, 'wx', 0o600);
    let created, complete = false;
    try {
      created = fstatSync(fd, {bigint:true});
      const result = run(process.execPath, [entry, '--recipe=-'], {
        input, windowsHide: true, stdio: ['pipe', fd, 'pipe'], encoding: 'utf8', maxBuffer: 1024 * 1024,
      });
      if (result.error) throw result.error;
      if (result.status !== 0) {
        const why = result.stderr?.trim().slice(-2048) || result.signal || 'exit ' + result.status;
        throw Error('NanoRig ' + mode + ' export failed: ' + why);
      }
      const bytes = fstatSync(fd).size;
      if (!bytes) throw Error('Exporter returned an empty file');
      complete = true;
      return {mode, outputPath, bytes};
    } finally {
      closeSync(fd);
      if (!complete && created) {
        // A failing child can leave a partial file. Only remove the file we opened.
        const file = lstatSync(outputPath, {bigint:true, throwIfNoEntry:false});
        if (file && file.dev === created.dev && file.ino === created.ino) unlinkSync(outputPath);
      }
    }
  };
}

export const exportAnatomy = nodeExporter();
export const runAgent = request => runAnatomy(request, inspect, exportAnatomy, face);
