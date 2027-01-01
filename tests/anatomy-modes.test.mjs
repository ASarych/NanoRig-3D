import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeSync} from 'node:fs';
import {basename, join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {Writable} from 'node:stream';
import {finished} from 'node:stream/promises';
import {runAnatomy, anatomyTool} from '../src/anatomyRecipe.ts';
import {nodeExporter, runAgent} from '../tools/anatomy/agent.mjs';
import {previewObject, writePreview} from '../tools/anatomy/preview-output.mjs';

const first = runAgent({reference:{sexProfile:'female',bodyStatureMm:1650,bodyWeightKg:65},seed:42,
  linked:false,locks:['skeleton'],set:{bicepsDevelopment:.4,abdominalAdiposity:-.25}});
const state = first.state;

test('one recipe, two plans, zero side effects', () => {
  const schema = runAgent({op:'describe'}), props = anatomyTool.inputSchema.properties;
  assert.deepEqual(schema.modes, ['detailed','implicit-outer']);
  assert.deepEqual(props.mode.enum, schema.modes);
  assert.deepEqual(props.op.enum, schema.operations);
  assert.equal(first.mode, 'detailed');
  assert.equal(Object.hasOwn(state, 'mode'),false);
  const unexpected = () => { throw Error('unexpected geometry or write'); };
  for (const mode of schema.modes) {
    const request = {state,op:'plan',mode,outputPath:'unused.json'};
    const result = runAnatomy(request,unexpected,unexpected);
    assert.deepEqual(result.state,state);
    assert.deepEqual(result.changes,[]);
    assert.equal(result.plan.mode,mode);
    assert.equal(result.plan.internalLayers,mode==='detailed');
    assert.equal(result.plan.buildsGeometry,false);
    assert.equal(result.plan.writesFile,false);
    const report = runAnatomy({state,op:'inspect',mode}, s=>({edits:s.edits}),unexpected);
    assert.deepEqual(report.report.edits,state.edits);
    assert.equal(report.mode,mode);
  }
  for (const request of [{op:'plan',mode:'fast'}, {mode:null}, {op:'export'},
    {op:'export',outputPath:' '}, {op:'edit',outputPath:'out.json'}, {op:'inspect',outputPath:'out.json'},
    {op:'export',outputPath:'out.json',state,set:{femurLength:.25}},
    {op:'plan',state:{...state,mode:'implicit-outer'}}, {op:'describe',mode:'detailed'}]) {
    assert.throws(()=>runAnatomy(request,unexpected,unexpected),e=>!e.message.includes('unexpected'));
  }
  assert.throws(()=>runAnatomy({op:'export',state,outputPath:'out.json'}),/CLI or MCP/);
});

test('CLI --next inherits mode from a response and can switch without editing the body', () => {
  const path = fileURLToPath(new URL('../tools/anatomy/recipe.mjs', import.meta.url));
  function run(previous, command) {
    const res = spawnSync(process.execPath,[path,'--next',JSON.stringify(command)],
      {input:JSON.stringify(previous),encoding:'utf8'});
    assert.equal(res.status,0,res.stderr || res.stdout);
    return JSON.parse(res.stdout);
  }
  const outer=run(first,{op:'plan',mode:'implicit-outer'});
  const again=run(outer,{op:'plan'});
  const detailed=run(again,{op:'plan',mode:'detailed'});
  assert.equal(again.mode,'implicit-outer');
  assert.equal(detailed.mode,'detailed');
  assert.deepEqual(outer.state,state);
  assert.deepEqual(detailed.state,state);
  assert.equal(run(outer.state,{op:'plan'}).mode,'detailed');
});

test('Node dispatches both real exporter paths, passes identical stdin and never replaces a file', () => {
  const dir=mkdtempSync(join(tmpdir(),'nanorig-modes-'));
  const path=join(dir,'model output.json');
  try {
    const routes=[];
    const simulated=nodeExporter((exe,args,opts)=>{
      assert.equal(exe,process.execPath);
      assert.equal(args[1],'--recipe=-');
      assert.equal(opts.windowsHide,true);
      assert.deepEqual(JSON.parse(opts.input),state);
      routes.push(basename(args[0]));
      // Only echo the tiny test recipe through a real child. No body construction.
      return spawnSync(exe,['-e',"process.stdin.pipe(process.stdout)"],opts);
    });
    for(const mode of ['detailed','implicit-outer']){
      const req={op:'export',state,mode,outputPath:path};
      const result=runAnatomy(req,undefined,simulated);
      const saved=readFileSync(path);
      assert.deepEqual(JSON.parse(saved),state);
      assert.deepEqual(result.artifact,{outputPath:path,mode,bytes:saved.length});
      assert.throws(()=>runAnatomy(req,undefined,simulated),{code:'EEXIST'});
      assert.deepEqual(readFileSync(path),saved);
      unlinkSync(path);
    }
    assert.deepEqual(routes,['export_soft_tissue_preview.mjs','export_implicit_outer_preview.mjs']);
    const broken=nodeExporter((_bin,_args,opts)=>{
      writeSync(opts.stdio[1],'partial');
      return {status:1,stderr:'calculation failed'};
    });
    assert.throws(()=>broken(state,'detailed',path),/calculation failed/);
    assert.throws(()=>nodeExporter(()=>({status:0}))(state,'implicit-outer',path),/empty/);
    assert.deepEqual(readdirSync(dir),[]);
  } finally {
    if(readdirSync(dir).includes('model output.json')) unlinkSync(path);
    rmdirSync(dir);
  }
});

test('head-only GLB respects the selected mode, preserves the recipe and writes binary stdout once', () => {
  const dir=mkdtempSync(join(tmpdir(),'nanorig-face-'));
  const path=join(dir,'head.GLB');
  const face=runAgent({state,facePose:{smileLeft:.4,blinkRight:.8},faceLinked:true}).state;
  try {
    const simulated=nodeExporter((_exe,args,opts)=>{
      assert.equal(basename(args[0]),'export_face.mjs');
      assert.equal(args[1],'--recipe=-');
      assert.deepEqual(JSON.parse(opts.input),face);
      writeSync(opts.stdio[1],Buffer.from([103,108,84,70,0,255,42]));
      return {status:0};
    });
    for (const mode of ['detailed','implicit-outer']) {
      const req={op:'export',state:face,mode,outputPath:path};
      const {artifact}=runAnatomy(req,undefined,simulated);
      assert.equal(artifact.mode,mode);
      assert.equal(artifact.bytes,7);
      assert.throws(()=>runAnatomy(req,undefined,simulated),{code:'EEXIST'});
      assert.equal(readFileSync(path)[5],255);
      unlinkSync(path);
    }
    const result=runAnatomy({op:'face',state:face,vertices:[2,9]},undefined,undefined,
      (s,vertices)=>({s,vertices}));
    assert.deepEqual(result.report,{s:face,vertices:[2,9]});
  } finally {
    if(readdirSync(dir).includes('head.GLB')) unlinkSync(path);
    rmdirSync(dir);
  }
});

test('streaming meshes preserves the original JSON, including offsets across chunk boundaries', async () => {
  const mesh={positions:Float32Array.from({length:16389},(_v,i)=>i/17),
    indices:Uint32Array.from({length:16389},(_v,i)=>i%5000)};
  const offset=[.25,-3.8,177], a=previewObject('head.skin','skin',mesh,offset);
  const b=previewObject('body.skin','skin',{positions:[],indices:[]});
  a.colorMask=new Uint8Array([1,0,1]);
  const parts=[];
  const dst=new Writable({highWaterMark:16, write(s,_encoding,next){parts.push(s);setImmediate(next);}});
  await writePreview({mode:'implicit-outer',gap:undefined,objects:[a,b],state},dst);
  dst.end();await finished(dst);
  const expected={mode:'implicit-outer',objects:[
    {id:'head.skin',layer:'skin',p:Array.from(mesh.positions,(v,i)=>v+offset[i%3]),
      i:Array.from(mesh.indices),colorMask:[1,0,1]},
    {id:'body.skin',layer:'skin',p:[],i:[]}
  ],state};
  assert.equal(Buffer.concat(parts).toString('utf8'),JSON.stringify(expected)+'\n');
});
