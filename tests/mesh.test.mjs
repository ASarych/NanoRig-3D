// node --test tests/mesh.test.mjs (Node 24)
import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanMesh} from '../src/mesh.ts';

function fixture(){
  const arrays=[new Float32Array([-1,0,0,1,0,0,0,1,0]),new Float32Array([0,0,1,0,0,1,0,0,1]),
    new Uint16Array(12).fill(65535),new Uint16Array([0,1,2])];
  let size=0;
  const bufferViews=arrays.map(a=>{
    const byteOffset=size;
    size+=a.byteLength;
    return {buffer:0,byteOffset,byteLength:a.byteLength};
  });
  const json={asset:{version:'2.0'},nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
    meshes:[{primitives:[{indices:3,attributes:{POSITION:0,NORMAL:1,COLOR_0:2}}]}],
    buffers:[{byteLength:size}],bufferViews,
    accessors:['VEC3','VEC3','VEC4','SCALAR'].map((type,i)=>({
      type,count:3,bufferView:i,componentType:i<2?5126:5123,normalized:i===2
    }))};
  const txt=JSON.stringify(json), n=(txt.length+3)&~3;
  const buf=Buffer.alloc(28+n+((size+3)&~3));
  [0x46546c67,2,buf.length,n,0x4e4f534a].forEach((v,i)=>buf.writeUInt32LE(v,i*4));
  buf.write(txt.padEnd(n),20);
  buf.writeUInt32LE(buf.length-28-n,20+n);buf.writeUInt32LE(0x004e4942,24+n);
  arrays.forEach((a,i)=>buf.set(new Uint8Array(a.buffer),28+n+bufferViews[i].byteOffset));
  return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);
}

test('static GLB edits are absolute, reversible and survive export',()=>{
  const mesh=cleanMesh(fixture()), base=mesh.positions.slice();
  assert.equal(mesh.info.quality.open,3);
  const edit={moves:[[0,1,0,.1,.1,.1,0,0,.1]]};
  mesh.apply(edit);
  assert.ok(mesh.positions[8]>.09);
  const updated=cleanMesh(mesh.exportGLB());
  mesh.apply(edit);
  for(const k of ['positions','directions','index','colors']) assert.deepEqual(mesh[k],updated[k]);
  mesh.apply({});
  assert.deepEqual(mesh.positions,base);
});

test('reject broken files and invalid edits without modifying the mesh',()=>{
  assert.throws(()=>cleanMesh(fixture().slice(0,-1)));
  const mesh=cleanMesh(fixture()),base=mesh.positions.slice();
  for(const edit of [{foo:1},{head:2},{width:NaN},{moves:[[0]]}]){
    assert.throws(()=>mesh.apply(edit));
    assert.deepEqual(mesh.positions,base);
  }
});

test('PBR-textured GLB with TEXCOORD_0, embedded PNG and uint32 indices survives edit and export',()=>{
  // Minimal valid 1x1 PNG bytes
  const png=Uint8Array.from([
    0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00,0x00,0x00,0x0d,0x49,0x48,0x44,0x52,
    0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,
    0xde,0x00,0x00,0x00,0x0c,0x49,0x44,0x41,0x54,0x08,0xd7,0x63,0xf8,0xcf,0xc0,0x00,
    0x00,0x03,0x01,0x01,0x00,0x18,0xdd,0x8d,0xb0,0x00,0x00,0x00,0x00,0x49,0x45,0x4e,
    0x44,0xae,0x42,0x60,0x82
  ]);
  const arrays=[
    new Float32Array([-0.5,0,0, 0.5,0,0, 0,1,0]),
    new Float32Array([0,0,1, 0,0,1, 0,0,1]),
    new Float32Array([0,0, 1,0, 0.5,1]),
    new Uint32Array([0,1,2]),
    png
  ];
  let size=0;
  const bufferViews=arrays.map(a=>{
    const pad=(4-(size&3))&3; size+=pad;
    const byteOffset=size; size+=a.byteLength;
    return {buffer:0,byteOffset,byteLength:a.byteLength};
  });
  const totalBin=(size+3)&~3;
  const json={
    asset:{version:'2.0'},nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
    meshes:[{primitives:[{indices:3,material:0,attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2}}]}],
    materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},roughnessFactor:0.6,metallicFactor:0.1}}],
    textures:[{source:0}],
    images:[{bufferView:4,mimeType:'image/png'}],
    buffers:[{byteLength:totalBin}],
    bufferViews,
    accessors:[
      {type:'VEC3',count:3,bufferView:0,componentType:5126},
      {type:'VEC3',count:3,bufferView:1,componentType:5126},
      {type:'VEC2',count:3,bufferView:2,componentType:5126},
      {type:'SCALAR',count:3,bufferView:3,componentType:5125}
    ]
  };
  const txt=JSON.stringify(json), n=(txt.length+3)&~3;
  const buf=Buffer.alloc(28+n+totalBin);
  [0x46546c67,2,buf.length,n,0x4e4f534a].forEach((v,i)=>buf.writeUInt32LE(v,i*4));
  buf.write(txt.padEnd(n),20);
  buf.writeUInt32LE(totalBin,20+n);buf.writeUInt32LE(0x004e4942,24+n);
  arrays.forEach((a,i)=>buf.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),28+n+bufferViews[i].byteOffset));
  const glb=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);

  const mesh=cleanMesh(glb);
  assert.equal(mesh.info.hasTextures,true);
  assert.equal(mesh.info.hasUV,true);
  assert.equal(mesh.info.hasVertexColors,false);
  assert.deepEqual(Array.from(mesh.uv),Array.from(arrays[2]));
  assert.deepEqual(mesh.textures.baseColor.bytes,png);
  assert.equal(mesh.textures.roughnessFactor,0.6);

  mesh.apply({height:0.2});
  const re=cleanMesh(mesh.exportGLB());
  assert.equal(re.info.hasTextures,true);
  assert.equal(re.info.hasUV,true);
  assert.deepEqual(re.textures.baseColor.bytes,png);
  assert.deepEqual(re.positions,mesh.positions);
  assert.deepEqual(re.uv,mesh.uv);
});

function buildHumanoidHeadGLB(){
  // Upright humanoid body (y: 0..0.82), narrow neck (y: 0.82..0.85), head sphere (y: 0.85..1.0) with +Z nose peak
  const pos=[], norm=[], idx=[];
  const ring=(y,rx,rz,segs,noseBump=0)=>{
    const base=pos.length/3;
    for(let i=0;i<segs;i++){
      const a=(i/segs)*Math.PI*2;
      const sx=Math.sin(a), cz=Math.cos(a);
      const bump=cz>0.85?noseBump*((cz-0.85)/0.15):0;
      const x=sx*rx, z=cz*rz+bump;
      const len=Math.hypot(x,0,z)||1;
      pos.push(x,y,z);
      norm.push(x/len,0,z/len);
    }
    return base;
  };
  const segs=24;
  const levels=[
    [0.00,0.09,0.07,0],
    [0.45,0.12,0.08,0],
    [0.74,0.16,0.09,0],
    [0.83,0.032,0.032,0],
    [0.86,0.048,0.052,0],
    [0.885,0.054,0.058,0],
    [0.915,0.058,0.062,0.018],
    [0.942,0.057,0.060,0],
    [0.968,0.052,0.054,0],
    [1.00,0.018,0.018,0],
  ];
  const bases=levels.map(([y,rx,rz,nb])=>ring(y,rx,rz,segs,nb));
  for(let r=0;r<bases.length-1;r++){
    for(let i=0;i<segs;i++){
      const a=bases[r]+i, b=bases[r]+((i+1)%segs);
      const c=bases[r+1]+i, d=bases[r+1]+((i+1)%segs);
      idx.push(a,b,d,a,d,c);
    }
  }
  const arrays=[
    new Float32Array(pos),
    new Float32Array(norm),
    new Uint16Array((pos.length/3)*4).fill(65535),
    new Uint16Array(idx),
  ];
  let size=0;
  const bufferViews=arrays.map(a=>{
    const pad=(4-(size&3))&3; size+=pad;
    const byteOffset=size; size+=a.byteLength;
    return {buffer:0,byteOffset,byteLength:a.byteLength};
  });
  const totalBin=(size+3)&~3;
  const count=pos.length/3;
  const json={
    asset:{version:'2.0'},nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
    meshes:[{primitives:[{indices:3,attributes:{POSITION:0,NORMAL:1,COLOR_0:2}}]}],
    buffers:[{byteLength:totalBin}],bufferViews,
    accessors:[
      {type:'VEC3',count,bufferView:0,componentType:5126},
      {type:'VEC3',count,bufferView:1,componentType:5126},
      {type:'VEC4',count,bufferView:2,componentType:5123,normalized:true},
      {type:'SCALAR',count:idx.length,bufferView:3,componentType:5123},
    ],
  };
  const txt=JSON.stringify(json), n=(txt.length+3)&~3;
  const buf=Buffer.alloc(28+n+totalBin);
  [0x46546c67,2,buf.length,n,0x4e4f534a].forEach((v,i)=>buf.writeUInt32LE(v,i*4));
  buf.write(txt.padEnd(n),20);
  buf.writeUInt32LE(totalBin,20+n);buf.writeUInt32LE(0x004e4942,24+n);
  arrays.forEach((a,i)=>buf.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),28+n+bufferViews[i].byteOffset));
  return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);
}

test('GLB facial landmarks and eyes/nose/lips/mouth/jaw warps deform front face cleanly',()=>{
  const mesh=cleanMesh(buildHumanoidHeadGLB());
  const base=mesh.positions.slice();
  const f=mesh.info.face;
  assert.ok(f.chinY>0.80 && f.chinY<0.88,'detected chinY near neck pinch');
  assert.ok(Math.abs(f.noseY-0.915)<0.025,'detected nose peak height');
  assert.ok(f.eyeY>f.noseY && f.mouthY<f.noseY,'ordered eyeY > noseY > mouthY');

  const nearest=(tx,ty,tz)=>{
    let best=0, bestD=Infinity;
    for(let i=0;i<base.length;i+=3){
      const d=Math.hypot(base[i]-tx,base[i+1]-ty,base[i+2]-tz);
      if(d<bestD){bestD=d;best=i;}
    }
    return best;
  };
  const noseIdx=nearest(0,f.noseY,f.faceZ);
  const mouthCenterIdx=nearest(0,f.mouthY,f.faceZ*0.9);
  const mouthCornerIdx=nearest(f.mouthHalfW,f.mouthY,f.faceZ*0.75);
  const eyeIdx=nearest(f.eyeX,f.eyeY,f.faceZ*0.8);
  const jawIdx=nearest(f.headHalfW*0.72,f.jawY,f.faceZ*0.4);
  const backHeadIdx=nearest(0,f.noseY,-f.faceZ);

  // Nose bridge pushes nose forward (+Z) without touching back of head
  mesh.apply({noseBridge:1});
  assert.ok(mesh.positions[noseIdx+2]-base[noseIdx+2]>0.005,'noseBridge pushes nose tip +Z');
  assert.ok(Math.abs(mesh.positions[backHeadIdx+2]-base[backHeadIdx+2])<1e-6,'back of head untouched');

  // Lip fullness pushes central lips forward (+Z)
  mesh.apply({lipFullness:1});
  assert.ok(mesh.positions[mouthCenterIdx+2]-base[mouthCenterIdx+2]>0.003,'lipFullness protrudes lips');

  // Mouth curve lifts mouth corners (+Y)
  mesh.apply({mouthCurve:1});
  assert.ok(mesh.positions[mouthCornerIdx+1]-base[mouthCornerIdx+1]>0.002,'mouthCurve lifts mouth corner');

  // Eye spacing widens eye X outward (+X for right eye)
  mesh.apply({eyeSpacing:1});
  assert.ok(mesh.positions[eyeIdx]-base[eyeIdx]>0.002,'eyeSpacing moves eye outward');

  // Jaw width widens jaw X outward
  mesh.apply({jawWidth:1});
  assert.ok(mesh.positions[jawIdx]-base[jawIdx]>0.002,'jawWidth widens jaw');

  // Combined edit survives exportGLB() and keeps unit normals, then resets cleanly
  const combo={eyeSize:0.4,noseBridge:0.6,lipFullness:0.5,mouthCurve:0.4,jawWidth:-0.3};
  mesh.apply(combo);
  for(let i=0;i<mesh.directions.length;i+=3){
    const len=Math.hypot(mesh.directions[i],mesh.directions[i+1],mesh.directions[i+2]);
    assert.ok(Math.abs(len-1)<1e-3,'recomputed normal stays unit length');
  }
  const roundTrip=cleanMesh(mesh.exportGLB());
  assert.deepEqual(roundTrip.positions,mesh.positions);

  mesh.apply({});
  assert.deepEqual(mesh.positions,base);
});


