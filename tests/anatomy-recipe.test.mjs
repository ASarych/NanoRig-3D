import test from 'node:test';
import './face-checks.mjs';
import assert from 'node:assert/strict';
import {
  editAnatomy, readRecipe, runAnatomy, sameAnatomy, commandForPatch, anatomyTool,
} from '../src/anatomyRecipe.ts';

const edit = (state, patch) => editAnatomy({state, ...patch});
const read = s => readRecipe(s).params;
const near = (n, v) => assert.ok(Math.abs(n - v) < 1e-10, n + ' != ' + v);

test('manual, linked, local and reconnected changes survive JSON round trips', () => {
  const a = editAnatomy({set: {bicepsDevelopment: .5, abdominalAdiposity: -.2}}).state;
  assert.equal(read(a).tricepsDevelopment, .5);
  assert.equal(read(a).thighAdiposity, -.2);
  const b = edit(a, {linked: false}).state;
  assert.ok(sameAnatomy(a,b));
  const c = edit(b, {set: {bicepsDevelopment: .8, abdominalAdiposity: .1}}).state;
  assert.equal(read(c).tricepsDevelopment, .5);
  assert.equal(read(c).thighAdiposity, -.2);
  const d = edit(JSON.parse(JSON.stringify(c)), {linked: true}).state;
  assert.ok(sameAnatomy(c,d));
  const e = edit(d,{set:{bicepsDevelopment: .9, abdominalAdiposity: .2}}).state;
  near(read(e).tricepsDevelopment, .6);
  near(read(e).thighAdiposity, -.1);
  assert.deepEqual(edit(e, {set: e.edits}).state, e);
});

test('propagation uses the accepted delta in dependency order, with explicit overrides', () => {
  const links = [
    {from:'tricepsDevelopment',to:'chestDevelopment',gain:-.5},
    {from:'bicepsDevelopment',to:'tricepsDevelopment',gain:2},
  ];
  const {state,changes} = editAnatomy({links, set:{bicepsDevelopment:.75}});
  assert.equal(read(state).tricepsDevelopment, 1);
  assert.equal(read(state).chestDevelopment, -.5);
  assert.equal(changes[1].requested, 1.5);
  const x = edit(state,{set:{tricepsDevelopment: .25, bicepsDevelopment: .8}}).state;
  near(read(x).chestDevelopment, -.125);
  assert.equal(read(x).tricepsDevelopment,.25);
  assert.equal(read(edit(state,{links:[], set:{bicepsDevelopment:0}}).state).tricepsDevelopment,1);
});

test('locks reject direct writes atomically and suppress linked writes', () => {
  const a = editAnatomy({locks:['skeleton','tricepsDevelopment']}).state;
  const original = JSON.stringify(a);
  assert.throws(() => edit(a,{set:{bicepsDevelopment:.5, femurLength:.25}}), /Locked/);
  assert.throws(() => edit(a,{set:{tricepsDevelopment:.5}}), /Locked/);
  assert.throws(() => commandForPatch(a,{bodyWeightKg:70}), /Locked/);
  const b = edit(a,{set:{bicepsDevelopment:.4}});
  assert.deepEqual(b.blocked,['tricepsDevelopment']);
  assert.equal(read(b.state).tricepsDevelopment,0);
  assert.equal(JSON.stringify(a), original);
});

test('held axes and girths stay independent from the identity', () => {
  const a = editAnatomy({reference:{sexProfile:'female',bodyWeightKg:60,waistCircumferenceMm:700},
    seed:0, set:{femurLength:.25}}).state;
  const b = edit(a,{linked:false,set:{femurLength:.5,waistCircumferenceMm:790}}).state;
  const c = edit(b,{linked:true,set:{femurLength:.6}}).state;
  assert.equal(readRecipe(b).followers.femurLength,.25);
  near(readRecipe(c).followers.femurLength,.35);
  assert.equal(c.reference.waistCircumferenceMm,700);
  assert.equal(read(c).waistCircumferenceMm,790);
  assert.equal(c.seed,0);
  assert.throws(() => edit(a,{set:{bodyWeightKg:80}}), /reference/);
});

test('strict request validation and self-description', () => {
  const a = editAnatomy().state;
  for(const bad of [null, [], {set:{typo:0}}, {set:{armDevelopment:NaN}}, {set:{muscleDevelopment:-.1}},
    {set:{waistCircumferenceMm:100}}, {seed:1}, {seed:-1}, {linked:1}, {locks:['foo']},
    {state:{...a,version:'wrong'}}, {state:{...a,followers:{ribAge:0}}},
    {state:a,reference:{}}, {reference:{sexProfile:'x'}}, {reference:{bodyAgeYears:88}},
    {links:[{from:'armDevelopment',to:'armAdiposity',gain:1}]},
    {links:[{from:'armDevelopment',to:'armDevelopment',gain:1}]},
    {links:[...a.links,...a.links]}, {links:[{...a.links[0],gain:Infinity}]},
    JSON.parse('{"set":{"__proto__":{"linked":false}}}')]) assert.throws(()=>editAnatomy(bad));
  assert.throws(()=>runAnatomy({op:'typo'}));
  assert.equal(runAnatomy({op:'describe'}).version, a.version);
  assert.deepEqual(Object.keys(anatomyTool.inputSchema.properties.set.properties),runAnatomy({op:'describe'}).editable);
});
