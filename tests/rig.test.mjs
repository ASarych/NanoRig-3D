import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBody,walkClip,rigGLB,humanoid,motions,extraMotions,allMotions,builds,library,motionClip,bonePresets,auditRig} from '../src/rig.mjs';
import {cleanMesh} from '../src/mesh.ts';
import {equipmentPatches} from '../src/equipment.mjs';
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

// Disconnected surfaces need separate controls even when they nearly touch in x/y/z.
test('two shoulder panels and a cloth stay distinct; stiffness is a validated per-patch control',()=>{
  const m=dummy(),xyz=Array.from(m.neutral),panels=[];
  for(const [cx,cy,z,w,h] of [[.14,.757,.09,.06,.045],[.14,.757,.094,.06,.045],[0,.30,.10,.08,.09],[.28,.34,.10,.04,.04]]){
    const a=xyz.length/3;panels.push(a);
    for(let j=0;j<=6;j++)for(let i=0;i<=6;i++){
      const v=xyz.length/3;xyz.push(cx+w*(i/6-.5),cy+h*(j/6-.5),z);
      if(i&&j)m.index.push(v-8,v-7,v,v-8,v,v-1);
    }
  }
  const seam=xyz.length/3;xyz.push(...xyz.slice(3*panels[0],3*panels[0]+3));
  m.neutral=Float32Array.from(xyz);m.positions=m.neutral.slice();m.info.vertices=seam+1;
  const run=equipment=>bindBody(m,{equipment})(),r=run(true),{labels,parts}=r.equipment;
  assert.equal(labels[panels[3]],0,'a hanging hand is not a leg panel');
  const ids=panels.slice(0,3).map(v=>labels[v]);
  assert.ok(ids.every(Boolean));assert.equal(new Set(ids).size,3);
  const [p,q,cloth]=ids.map(n=>parts[n-1]);
  assert.equal(p.kind,'shoulder-shell');assert.equal(q.kind,p.kind);
  assert.equal(cloth.kind,'hanging-cloth');assert.ok(p.stiffness>cloth.stiffness);
  assert.equal(p.vertices,49);assert.equal(labels[seam],labels[panels[0]]);
  assert.deepEqual(r.ws.slice(4*seam,4*seam+4),r.ws.slice(4*panels[0],4*panels[0]+4));
  const allZero=Object.fromEntries(parts.map(p=>[p.id,0]));
  const base=run(false),zero=run(allZero),custom=run({...allZero,[p.id]:1});
  assert.deepEqual(zero.ws,base.ws);assert.deepEqual(zero.ji,base.ji);
  assert.notDeepEqual(custom.ws,zero.ws);
  assert.deepEqual(custom.ws.slice(4*panels[1],4*(panels[1]+49)),zero.ws.slice(4*panels[1],4*(panels[1]+49)));
  assert.deepEqual(custom.equipment.labels,labels);assert.equal(custom.equipment.parts[ids[0]-1].stiffness,1);
  for(const o of [{bad:1},{[p.id]:1.01},{[p.id]:NaN},null,[]])assert.throws(()=>run(o),/equipment/i);
  assert.deepEqual(run(false).equipment.parts,[]);
});

test('jointOffsets, rigidAttach, extra clips, bone retargeting and auditRig work together',()=>{
  const m=dummy();
  // Create a GLB-exportable mesh wrapper for rigGLB retargeting check
  const glbMesh=(()=>{
    const pos=m.neutral, norm=new Float32Array(pos.length), idx=new Uint16Array(m.index);
    for(let i=2;i<norm.length;i+=3)norm[i]=1;
    const arrays=[pos,norm,idx];
    let size=0;
    const bufferViews=arrays.map(a=>{const byteOffset=size;size+=a.byteLength;return {buffer:0,byteOffset,byteLength:a.byteLength};});
    const total=(size+3)&~3;
    const json={asset:{version:'2.0'},nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
      meshes:[{primitives:[{indices:2,attributes:{POSITION:0,NORMAL:1}}]}],
      buffers:[{byteLength:total}],bufferViews,
      accessors:[
        {type:'VEC3',count:pos.length/3,bufferView:0,componentType:5126},
        {type:'VEC3',count:pos.length/3,bufferView:1,componentType:5126},
        {type:'SCALAR',count:idx.length,bufferView:2,componentType:5123}
      ]};
    const txt=JSON.stringify(json), n=(txt.length+3)&~3;
    const buf=Buffer.alloc(28+n+total);
    [0x46546c67,2,buf.length,n,0x4e4f534a].forEach((v,i)=>buf.writeUInt32LE(v,i*4));
    buf.write(txt.padEnd(n),20);
    buf.writeUInt32LE(total,20+n);buf.writeUInt32LE(0x004e4942,24+n);
    arrays.forEach((a,i)=>buf.set(new Uint8Array(a.buffer),28+n+bufferViews[i].byteOffset));
    return cleanMesh(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
  })();

  // 1. jointOffsets shift fitted joint and reject invalid values
  const base=bindBody(glbMesh)();
  const shifted=bindBody(glbMesh,{jointOffsets:{Head:[0,0.03,-0.01]}})();
  assert.ok(Math.abs(shifted.points[4][1]-(base.points[4][1]+0.03))<1e-6);
  assert.ok(Math.abs(shifted.points[4][2]-(base.points[4][2]-0.01))<1e-6);
  assert.throws(()=>bindBody(glbMesh,{jointOffsets:{NoBone:[0,0,0]}}));
  assert.throws(()=>bindBody(glbMesh,{jointOffsets:{Head:[0,0.5,0]}}));

  // 2. rigidAttach locks vertices inside box 100% to target bone
  const locked=bindBody(glbMesh,{rigidAttach:[{bone:'Head',box:[-0.2,0.88,-0.1,0.2,1.02,0.2]}]})(), headId=4;
  let matched=0;
  for(let i=0;i<glbMesh.info.vertices;i++){
    if(glbMesh.neutral[3*i+1]>=0.88){
      matched++;
      assert.equal(locked.ji[4*i],headId);
      assert.equal(locked.ws[4*i],1);
      assert.equal(locked.ws[4*i+1],0);
    }
  }
  assert.ok(matched>0);

  // 3. Extra game clips + library({ includeExtra: true })
  const full=library(base,'neutral',{includeExtra:true});
  assert.equal(full.length,allMotions.length);
  assert.equal(full.length,motions.length+extraMotions.length);
  for(const clip of full){
    for(const {id,width,data} of clip.channels){
      assert.ok(id>=0&&id<19&&data.every(Number.isFinite));
      assert.deepEqual(data.slice(0,width),data.slice(-width));
    }
  }

  // 4. Bone name retargeting in rigGLB
  for(const std of ['mixamo','ue','unity']){
    const out=Buffer.from(rigGLB(glbMesh,base,motionClip(base,'tpose'),{bones:std}));
    const json=JSON.parse(out.subarray(20,20+out.readUInt32LE(12)).toString());
    assert.equal(json.skins[0].extras.boneStandard,std);
    const exportedBoneNames=json.skins[0].joints.map(i=>json.nodes[i].name);
    assert.deepEqual(exportedBoneNames,bonePresets[std]);
  }
  assert.throws(()=>rigGLB(glbMesh,base,undefined,{bones:'unknown'}));

  // 5. Headless auditRig returns finite metrics and per-vertex stretch
  const report=auditRig(glbMesh,base,{modes:['walk','sprint'],includeVertexStretch:true});
  assert.equal(typeof report.ok,'boolean');
  assert.ok(Number.isFinite(report.maxEdgeStretch)&&report.maxEdgeStretch>=0);
  assert.ok(Number.isFinite(report.p99EdgeStretch)&&report.p99EdgeStretch>=0);
  assert.ok(Number.isFinite(report.footFloorPenetrationMm));
  assert.ok(Number.isFinite(report.jointSymmetryDelta));
  assert.ok(Array.isArray(report.warnings)&&Array.isArray(report.hotspots));
  assert.equal(report.vertexStretch.length,glbMesh.info.vertices);
});


test('auditRig samples every clip inside its own frame range',()=>{
  const m=dummy(),rig=bindBody(m)();
  for(const mode of allMotions){
    const r=auditRig(m,rig,{modes:[mode]});
    for(const k of ['maxEdgeStretch','p99EdgeStretch','jointSymmetryDelta','limbTorsoCollision'])
      assert.ok(Number.isFinite(r[k]),mode+' '+k);
  }
  assert.throws(()=>auditRig(m,rig,{modes:[]}),/clips/);
});

test('equipment patches do not depend on vertex numbering above 65535',()=>{
  const m=dummy(),xyz=Array.from(m.neutral);
  for(const [cx,cy,z,w,h] of [[.14,.757,.09,.06,.045],[.14,.757,.094,.06,.045],[0,.30,.10,.08,.09],[.28,.34,.10,.04,.04]]){
    for(let j=0;j<=6;j++)for(let i=0;i<=6;i++){
      const v=xyz.length/3;xyz.push(cx+w*(i/6-.5),cy+h*(j/6-.5),z);
      if(i&&j)m.index.push(v-8,v-7,v,v-8,v,v-1);
    }
  }
  const n=xyz.length/3,points=Array.from({length:n},(_,i)=>xyz.slice(3*i,3*i+3));
  const joints=bindBody({...m,neutral:Float32Array.from(xyz),positions:Float32Array.from(xyz),
    info:{...m.info,vertices:n}})().points;
  // Spread the same vertices over 0..200k with a fixed stride; unused slots stay far away.
  const slot=i=>(i*977)%200003,run=sparse=>{
    const all=sparse?Array.from({length:200003},()=>[9,9,9]):points.slice();
    if(sparse)points.forEach((p,i)=>{all[slot(i)]=p});
    const idx=sparse?m.index.map(slot):m.index;
    return equipmentPatches(all,idx,all.map((_,i)=>i),joints,.02,true);
  };
  const small=run(false),large=run(true);
  assert.ok(small.parts.length>0);
  assert.deepEqual(large.parts.map(p=>[p.kind,p.vertices,p.stiffness]),small.parts.map(p=>[p.kind,p.vertices,p.stiffness]));
  assert.deepEqual(points.map((_,i)=>large.labels[slot(i)]),Array.from(small.labels));
});
