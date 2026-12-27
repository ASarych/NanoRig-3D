import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBody,walkClip,rigGLB,humanoid,motions,builds,library,motionClip} from '../src/rig.mjs';
import {cleanMesh} from '../src/mesh.ts';
import {readFileSync} from 'node:fs';

function dummy(){
  const xyz=[],index=[];
  for(let y=0;y<=100;y+=2)for(const s of [-1,1]){
    const x=y<50 ? .08 : y<82 ? .27-(y-50)*.005:.04;
    const i=xyz.length/3;
    xyz.push(s*x,y/100,0,s*x,y/100,.09,s*x+.01,y/100,0);
    index.push(i,i+1,i+2);
  }
  const neutral=new Float32Array(xyz);
  return {neutral,index,positions:neutral.slice(),info:{vertices:xyz.length/3,min:[-.3,0,0],max:[.3,1,.09]}};
}

test('A-pose weights are normalized and joint anchors follow edits',()=>{
  const mesh=dummy(),fit=bindBody(mesh),rest=fit();
  assert.equal(rest.names.length,19);
  for(let i=0;i<rest.ws.length;i+=4){
    assert.ok(Math.abs(rest.ws.slice(i,i+4).reduce((s,v)=>s+v,0)-1)<1e-6);
  }
  assert.ok(rest.ji.every(id=>id<19));
  mesh.positions.forEach((v,i)=>{if(i%3===1)mesh.positions[i]=v*1.2});
  assert.ok(fit().points[4][1]>rest.points[4][1]+.12);
});

test('walk loops with normalized rotations and finite keys at allowed limits',()=>{
  const rig=bindBody(dummy())();
  for(const stride of [.2,.5,.8]){
    const clip=walkClip(rig,{stride,seconds:1});
    assert.equal(clip.period,1);
    for(const {id,width,data} of clip.channels){
      assert.ok(id>=0 && data.every(Number.isFinite));
      assert.deepEqual(data.slice(0,width),data.slice(-width));
      if(width===4)for(let j=0;j<data.length;j+=4)
        assert.ok(Math.abs(Math.hypot(...data.slice(j,j+4))-1)<1e-6);
    }
  }
  assert.throws(()=>walkClip(rig,{seconds:0}));
});

// Optional real-asset round trip. No model is distributed with the rig.
if(process.env.NANORIG_BODY)test('walk GLB contains skin and all channels',()=>{
  const data=readFileSync(process.env.NANORIG_BODY);
  const m=cleanMesh(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  const rig=bindBody(m)(),clip=walkClip(rig);
  const bytes=Buffer.from(rigGLB(m,rig,clip));
  assert.equal(bytes.length,bytes.readUInt32LE(8));
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  assert.equal(json.skins[0].joints.length,19);
  assert.equal(json.animations[0].channels.length,clip.channels.length);
  assert.equal(json.animations[0].extras.stride,clip.distance);
});

test('one hierarchy supports all profiles, with seamless normalized motion tracks',()=>{
  const rig=bindBody(dummy())();
  assert.equal(rig.names,humanoid.names);
  assert.equal(rig.parents,humanoid.parents);
  for(const profile of builds){
    const clips=library(rig,profile);
    assert.equal(clips.length,9);
    assert.deepEqual(clips.map(c=>c.name.toLowerCase()),motions);
    for(const clip of clips){
      assert.equal(clip.profile,profile);
      const keys=new Set();
      for(const {id,data,width,path} of clip.channels){
        assert.ok(id>=0&&id<19&&data.every(Number.isFinite));
        assert.equal(data.length,clip.times.length*width);
        assert.deepEqual(data.slice(0,width),data.slice(-width));
        keys.add(id+path);
        if(width===4)for(let i=0;i<data.length;i+=4)
          assert.ok(Math.abs(Math.hypot(...data.slice(i,i+4))-1)<1e-5);
      }
      assert.equal(keys.size,clip.channels.length);
    }
  }
});
test('pelvis breadth, sway, profile and knee swivel are independently adjustable',()=>{
  const r=bindBody(dummy())();
  const track=(m,o={},rig=r,id=0)=>motionClip(rig,m,o).channels.find(c=>c.id===id&&c.path==='rotation').data;
  assert.notDeepEqual(track('sway'),track('walk'));
  assert.notDeepEqual(track('sway'),track('sway',{}, {...r,width:.18}));
  assert.notDeepEqual(track('sway'),track('sway',{hipSwing:0}));
  assert.notDeepEqual(track('swagger',{bow:0},r,9),track('swagger',{bow:1},r,9));
  assert.notDeepEqual(track('run',{profile:'male'}),track('run',{profile:'female'}));
  for(const settings of [{bow:2},{profile:'bad'},{hipSwing:NaN},{stride:3}])
    assert.throws(()=>motionClip(r,'run',settings));
  assert.throws(()=>motionClip(r,'bad'));
});

test('unequal boot heights and the edited pelvis are measured at refit time',()=>{
  const mesh=dummy(),fit=bindBody(mesh),before=fit();
  for(let i=0;i<mesh.positions.length;i+=3){
    if(mesh.positions[i]<0)mesh.positions[i+1]+=.006;
    mesh.positions[i]*=1.15;
  }
  const after=fit();
  assert.ok(Math.abs(after.soles[1]-.006)<1e-6);
  assert.equal(after.soles[0],0);
  assert.ok(after.width>before.width);
});

test('a continuous tabard shares load across the legs and keeps split seams welded',()=>{
  const m=dummy(),xyz=Array.from(m.neutral),start=xyz.length/3;
  for(let x=-12;x<=12;x++){
    const i=xyz.length/3;
    xyz.push(x*.01,.32,.10,x*.01,.34,.10);
    if(x>-12)m.index.push(i-2,i-1,i,i,i-1,i+1);
  }
  const seam=xyz.length/3;
  xyz.push(...xyz.slice(3*(start+22),3*(start+23)));
  m.neutral=new Float32Array(xyz);m.positions=m.neutral.slice();m.info.vertices=seam+1;
  const {ws,ji}=bindBody(m)();
  assert.ok(ws.every(w=>w>=0&&w<=1));
  for(const a of [ws,ji])assert.deepEqual(a.slice(4*seam),a.slice(4*(start+22),4*(start+23)));
  // Opposing leg translations of 10% of body height.
  function shift(i){
    let z=0;
    for(let j=i*4;j<i*4+4;j++)z+=ws[j]*(ji[j]>=16?-.1:ji[j]>=9&&ji[j]<=11?.1:0);
    return z;
  }
  let peak=0;
  for(let i=start+2;i<seam;i++)peak=Math.max(peak,Math.hypot(.01,shift(i)-shift(i-2))/.01);
  assert.ok(peak<1.5,'tabard edge ratio '+peak);
  assert.equal(ws[0],1);
  assert.equal(ji[0],18);
});
