import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {previewInput} from '../tools/anatomy/preview-input.mjs';

const cli = fileURLToPath(new URL('../tools/anatomy/recipe.mjs', import.meta.url));
function run(args, input, status=0) {
  const result = spawnSync(process.execPath, [cli,...args], {input,encoding:'utf8'});
  assert.equal(result.status, status, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

test('CLI returns reusable JSON by argument, stdin and --next', () => {
  const first = run([], '{"set":{"bicepsDevelopment":0.3}}');
  const second = run(['--next','{"linked":false,"set":{"bicepsDevelopment":0.7}}'], JSON.stringify(first));
  assert.equal(second.state.edits.tricepsDevelopment,.3);
  assert.equal(second.state.edits.bicepsDevelopment,.7);
  assert.equal(run(['--describe']).version,first.state.version);
  const reader = new URL('../tools/anatomy/preview-input.mjs',import.meta.url).href;
  const code = 'import {previewInput} from ' + JSON.stringify(reader) +
    '; console.log(JSON.stringify(previewInput(["--recipe=-"])))';
  const exported = spawnSync(process.execPath,['--input-type=module','-e',code],
    {input:JSON.stringify(second),encoding:'utf8'});
  assert.equal(exported.status,0,exported.stderr);
  assert.deepEqual(JSON.parse(exported.stdout),second.state);
  assert.match(run(['{"set":{"invalid":1}}'],undefined,2).error,/invalid/);
  assert.ok(run([],Buffer.from([255]),2).error);
});

test('both preview exporters use the same flags and avoid hidden preset values', () => {
  assert.equal(previewInput(['--906090']).sexProfile,'female');
  const direct = previewInput(['female','--girths=900,600,900']);
  assert.equal(direct.waistCircumferenceMm,600);
  assert.equal(direct.glutealDevelopment,0);
  assert.equal(direct.breastProjectionMm,0);
  for (const flags of [['male','--906090'],['--906090','--girths=900,600,900'],
    ['--girths=900,600'],['--girths=900,,900'],['female','--recipe=-']]) {
    assert.throws(()=>previewInput(flags));
  }
});
