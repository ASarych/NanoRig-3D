import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBody,walkClip,rigGLB} from '../src/rig.mjs';
import {cleanMesh} from '../src/mesh.ts';
import {readFileSync} from 'node:fs';

function dummy(){
  const xyz=[],index=[];
  for(let y=0;y<=100;y+=2)for(const s of [-1,1]){
    const x=y<50 ? .08 : y<82 ? .27-(y-50)*.005:.04;
    const i=xyz.length/3;
    xyz.push(s*x,y/100,0,s*x,y/100,.03,s*x+.01,y/100,0);
    index.push(i,i+1,i+2);
  }
  const neutral=new Float32Array(xyz);
  return {neutral,index,positions:neutral.slice(),info:{vertices:xyz.length/3,min:[-.3,0,0],max:[.3,1,.03]}};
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
